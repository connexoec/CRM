/**
 * Bandeja y carga de Dirección General. Lógica pura.
 *
 * **Bandeja** = lo que está esperando una decisión o un empujón del CEO, con un enlace a donde se resuelve. **Carga** = cuánto trabajo
 * abierto tiene cada persona entre Diseño, Audiovisual, Sistemas, SEO y las tareas que Dirección le asignó en Mi espacio. Las dos se arman con listas que
 * el CEO ya puede leer (RLS), así que no necesitan ni migración ni permisos nuevos.
 *
 * Qué cuenta como «hecha»: en `tasks` el estado `APROBADO`; en `user_tasks`, `HECHA`. Las ideas de video no son trabajo pendiente.
 */
import { sinIdeas } from '@/lib/audiovisual';
import { esAsignada, estaAbierta, plazoDe } from '@/lib/miEspacio';
import { esInforme } from '@/lib/pedidos';
import { sinAtender, tareaHecha, tareaVencida } from '@/lib/sistemas';
import type { Campaign, InformeEscrito, Lead, Profile, SysError, Task, UserTask } from '@/types/domain';

export interface PendienteCeo {
  id: string;
  tono: 'danger' | 'warning' | 'info';
  titulo: string;
  detalle: string;
  /** Ruta a la que lleva (ya con su deep link). */
  enlace: string;
  /** Cuántos elementos agrupa. */
  cuenta: number;
}

interface EntradaBandeja {
  campanas: Campaign[];
  leads: Lead[];
  errores: SysError[];
  tareasDiseno: Task[];
  tareasVideo?: Task[];
  tareasSistemas: Task[];
  /** Tareas de Mi espacio que el CEO puede ver (las asignadas por él; las personales de otros no llegan). */
  miTareas: UserTask[];
  /** Lo escrito en los informes pedidos. Sin cargar (o sin la 0016) no se cuenta ninguno. */
  informes?: InformeEscrito[];
  hoy?: Date;
}

const DIA = 86_400_000;
/** Días que una tarea asignada puede seguir sin abrirse antes de pedir atención. */
export const DIAS_SIN_ABRIR = 2;

const ORDEN = { danger: 0, warning: 1, info: 2 } as const;
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Lo que espera al CEO, lo más grave primero. Solo incluye lo que hay: un día tranquilo da una lista vacía. */
export function bandejaDelCeo({ campanas, leads, errores, tareasDiseno, tareasVideo = [], tareasSistemas, miTareas, informes = [], hoy = new Date() }: EntradaBandeja): PendienteCeo[] {
  const out: PendienteCeo[] = [];

  // 0. Diseños en revisión: aprobar es solo suyo.
  const enRevision = tareasDiseno.filter((t) => t.estado === 'EN_REVISION');
  if (enRevision.length > 0) {
    out.push({
      id: 'disenos-por-aprobar',
      tono: 'warning',
      titulo: enRevision.length === 1 ? `«${enRevision[0].titulo}» espera tu aprobación` : `${enRevision.length} diseños esperan tu aprobación`,
      detalle: 'Apruébalos o pide ajustes.',
      enlace: enRevision.length === 1 ? `/diseno?tarea=${enRevision[0].id}` : '/diseno',
      cuenta: enRevision.length,
    });
  }

  // Videos en revisión: igual que los diseños, solo Dirección los aprueba.
  const videosEnRevision = tareasVideo.filter((t) => t.estado === 'EN_REVISION');
  if (videosEnRevision.length > 0) {
    out.push({
      id: 'videos-por-aprobar',
      tono: 'warning',
      titulo: videosEnRevision.length === 1 ? `«${videosEnRevision[0].titulo}» espera tu aprobación` : `${videosEnRevision.length} videos esperan tu aprobación`,
      detalle: 'Míralos, y aprueba o pide ajustes.',
      enlace: videosEnRevision.length === 1 ? `/audiovisual?tarea=${videosEnRevision[0].id}` : '/audiovisual',
      cuenta: videosEnRevision.length,
    });
  }

  // Informes que ya llegaron y no se han aprobado ni devuelto.
  const escritos = new Map(informes.map((i) => [i.task_id, i]));
  const porRevisar = miTareas.filter((t) => {
    const i = escritos.get(t.id);
    return !!i && esInforme(t) && t.estado === 'HECHA' && !i.aprobado_en;
  });
  if (porRevisar.length > 0) {
    out.push({
      id: 'informes-por-revisar',
      tono: 'warning',
      titulo: porRevisar.length === 1 ? `«${porRevisar[0].titulo}» llegó y espera tu revisión` : `${porRevisar.length} informes esperan tu revisión`,
      detalle: 'Apruébalos o devuélvelos con una nota.',
      enlace: porRevisar.length === 1 ? `/admin/informes?tab=pedidos&informe=${porRevisar[0].id}` : '/admin/informes?tab=pedidos',
      cuenta: porRevisar.length,
    });
  }

  // 1. Campañas esperando su aprobación (la decisión es solo suya).
  const porAprobar = campanas.filter((c) => c.estado === 'PENDIENTE_APROBACION').sort((a, b) => a.actualizado_en.localeCompare(b.actualizado_en));
  if (porAprobar.length > 0) {
    const total = porAprobar.reduce((s, c) => s + c.presupuesto, 0);
    const espera = Math.floor((hoy.getTime() - new Date(porAprobar[0].actualizado_en).getTime()) / DIA);
    out.push({
      id: 'campanas-por-aprobar',
      tono: espera >= 3 ? 'danger' : 'warning',
      titulo: porAprobar.length === 1 ? `«${porAprobar[0].nombre}» espera tu aprobación` : `${porAprobar.length} campañas esperan tu aprobación`,
      detalle: `$${Math.round(total).toLocaleString('es-EC')} en total${espera >= 1 ? ` · la más antigua lleva ${plural(espera, 'día', 'días')}` : ''}.`,
      enlace: porAprobar.length === 1 ? `/marketing?tab=campanas&campana=${porAprobar[0].id}` : '/marketing?tab=campanas',
      cuenta: porAprobar.length,
    });
  }

  // 2. Errores graves que nadie reconoció.
  const graves = errores.filter(sinAtender);
  if (graves.length > 0) {
    const criticos = graves.filter((e) => e.nivel === 'CRITICO').length;
    out.push({
      id: 'errores-sin-atender',
      tono: criticos > 0 ? 'danger' : 'warning',
      titulo: `${plural(graves.length, 'error grave sin atender', 'errores graves sin atender')}`,
      detalle: criticos > 0 ? `${plural(criticos, 'es crítico', 'son críticos')}. Sistemas debería reconocerlos.` : 'Nadie los ha reconocido todavía.',
      enlace: graves.length === 1 ? `/sistemas?tab=errores&error=${graves[0].id}` : '/sistemas?tab=errores',
      cuenta: graves.length,
    });
  }

  // 3. Trabajo de Sistemas sin responsable.
  const sistemasSinDueno = tareasSistemas.filter((t) => !tareaHecha(t) && !t.asignado_a);
  if (sistemasSinDueno.length > 0) {
    out.push({
      id: 'sistemas-sin-responsable',
      tono: 'warning',
      titulo: `${plural(sistemasSinDueno.length, 'tarea de Sistemas sin responsable', 'tareas de Sistemas sin responsable')}`,
      detalle: 'Asígnalas para que alguien las tome.',
      enlace: sistemasSinDueno.length === 1 ? `/sistemas?tab=tareas&tarea=${sistemasSinDueno[0].id}` : '/sistemas?tab=tareas',
      cuenta: sistemasSinDueno.length,
    });
  }

  // 4. Prospectos sin vendedor.
  const sinVendedor = leads.filter((l) => l.estado === 'EN_CURSO' && !l.vendedor_id);
  if (sinVendedor.length > 0) {
    out.push({
      id: 'prospectos-sin-vendedor',
      tono: 'warning',
      titulo: sinVendedor.length === 1 ? 'Un prospecto espera vendedor' : `${sinVendedor.length} prospectos esperan vendedor`,
      detalle: 'Sin vendedor no avanzan: reparte o asígnalos desde Prospectos.',
      enlace: sinVendedor.length === 1 ? `/crm?tab=leads&lead=${sinVendedor[0].id}` : '/crm?tab=leads',
      cuenta: sinVendedor.length,
    });
  }

  // 5. Tareas que Dirección asignó y siguen vencidas o sin abrir.
  const asignadas = miTareas.filter((t) => esAsignada(t) && estaAbierta(t));
  const vencidas = asignadas.filter((t) => plazoDe(t, hoy) === 'VENCIDA');
  if (vencidas.length > 0) {
    out.push({
      id: 'asignadas-vencidas',
      tono: 'danger',
      titulo: `${plural(vencidas.length, 'tarea asignada vencida', 'tareas asignadas vencidas')}`,
      detalle: 'Pregúntale a cada persona qué la detiene.',
      enlace: '/mi-espacio?tab=equipo',
      cuenta: vencidas.length,
    });
  }
  const sinAbrir = asignadas.filter((t) => !t.visto_en && hoy.getTime() - new Date(t.creado_en).getTime() > DIAS_SIN_ABRIR * DIA);
  if (sinAbrir.length > 0) {
    out.push({
      id: 'asignadas-sin-abrir',
      tono: 'info',
      titulo: `${plural(sinAbrir.length, 'tarea asignada sin abrir', 'tareas asignadas sin abrir')}`,
      detalle: `Llevan más de ${DIAS_SIN_ABRIR} días sin que la persona las vea.`,
      enlace: '/mi-espacio?tab=equipo',
      cuenta: sinAbrir.length,
    });
  }

  // 6. Requerimientos de Diseño que ya pasaron su fecha.
  const disenoVencidos = tareasDiseno.filter((t) => tareaVencida(t, hoy));
  if (disenoVencidos.length > 0) {
    out.push({
      id: 'diseno-vencidos',
      tono: 'warning',
      titulo: `${plural(disenoVencidos.length, 'requerimiento de Diseño vencido', 'requerimientos de Diseño vencidos')}`,
      detalle: 'Pasó su fecha límite y siguen abiertos.',
      enlace: disenoVencidos.length === 1 ? `/diseno?tarea=${disenoVencidos[0].id}` : '/diseno',
      cuenta: disenoVencidos.length,
    });
  }

  const videosVencidos = sinIdeas(tareasVideo).filter((t) => tareaVencida(t, hoy));
  if (videosVencidos.length > 0) {
    out.push({
      id: 'videos-vencidos',
      tono: 'warning',
      titulo: `${plural(videosVencidos.length, 'video con la entrega vencida', 'videos con la entrega vencida')}`,
      detalle: 'Pasó su fecha de entrega y siguen abiertos.',
      enlace: videosVencidos.length === 1 ? `/audiovisual?tarea=${videosVencidos[0].id}` : '/audiovisual',
      cuenta: videosVencidos.length,
    });
  }

  return out.sort((a, b) => ORDEN[a.tono] - ORDEN[b.tono]);
}

// ── Carga del equipo ────────────────────────────────────────────────────────

export interface CargaPersona {
  persona: Profile;
  diseno: number;
  videos: number;
  sistemas: number;
  seo: number;
  /** Tareas de Mi espacio que Dirección le asignó y siguen abiertas. */
  asignadas: number;
  vencidas: number;
  /** Lo que aún no ha abierto (solo tareas asignadas). */
  sinAbrir: number;
  total: number;
}

interface EntradaCarga {
  perfiles: Profile[];
  tareasDiseno: Task[];
  tareasVideo?: Task[];
  tareasSistemas: Task[];
  tareasSeo?: Task[];
  miTareas: UserTask[];
  hoy?: Date;
}

/**
 * Cuánto tiene cada persona activa (menos el CEO). Quien tiene más vencidas y, luego, más trabajo va primero; quien está libre queda al
 * final, en orden alfabético. No mide horas ni esfuerzo: solo cuenta lo abierto, porque el Hub no tiene estimaciones.
 */
export function cargaDelEquipo({ perfiles, tareasDiseno, tareasVideo = [], tareasSistemas, tareasSeo = [], miTareas, hoy = new Date() }: EntradaCarga): CargaPersona[] {
  const abiertasTareas = [...tareasDiseno, ...sinIdeas(tareasVideo), ...tareasSistemas, ...tareasSeo].filter((t) => !tareaHecha(t));
  const asignadas = miTareas.filter((t) => esAsignada(t) && estaAbierta(t));
  return perfiles
    .filter((p) => p.activo && p.rol_principal !== 'CEO')
    .map((persona) => {
      const suyas = abiertasTareas.filter((t) => t.asignado_a === persona.id);
      const asig = asignadas.filter((t) => t.asignado_a === persona.id);
      const vencidas = suyas.filter((t) => tareaVencida(t, hoy)).length + asig.filter((t) => plazoDe(t, hoy) === 'VENCIDA').length;
      const diseno = suyas.filter((t) => t.area === 'DISENO').length;
      const videos = suyas.filter((t) => t.area === 'AUDIOVISUAL').length;
      const sistemas = suyas.filter((t) => t.area === 'SISTEMAS').length;
      const seo = suyas.filter((t) => t.area === 'SEO').length;
      return {
        persona,
        diseno,
        videos,
        sistemas,
        seo,
        asignadas: asig.length,
        vencidas,
        sinAbrir: asig.filter((t) => !t.visto_en).length,
        total: diseno + videos + sistemas + seo + asig.length,
      };
    })
    .sort((a, b) => b.vencidas - a.vencidas || b.total - a.total || a.persona.nombre.localeCompare(b.persona.nombre, 'es'));
}
