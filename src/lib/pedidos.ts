/**
 * Pedidos de Dirección General: órdenes e informes que se envían a las áreas. Lógica pura.
 *
 * Un pedido es una tarea de «Mi espacio» (`user_tasks`) que Dirección manda a una o varias personas. Las reglas son LAS MISMAS que impone la
 * base (`supabase/migrations/0016_hub_pedidos_e_informes.sql`) y las que espeja la demo (`demoRepo.ts`): si cambias una, cámbiala en los tres.
 *
 *  · Solo Dirección General pide. Sin un pedido a su nombre nadie tiene dónde escribir un informe.
 *  · El informe lo escribe quien lo tiene, mientras no lo haya enviado; Dirección lo aprueba o lo devuelve con una nota.
 *  · El borrador es de la persona: Dirección lo ve desde el primer envío.
 *  · Un pedido que se repite, si es informe, cubre el periodo anterior al día en que se envía.
 */
import { fmtDuracion, periodoDeFecha, sumarDias, sumarMeses } from '@/lib/jornada';
import { fmtInt, fmtUsd } from '@/lib/format';
import { diaEc, informeComercial, informeJornadas, informePersonasSistemas, informeTrabajo, type Rango } from '@/lib/informes';
import { isCeo, rolesDe } from '@/lib/permissions';
import { DETALLE_MAX, validarTitulo } from '@/lib/miEspacio';
import type {
  Campaign,
  Candidate,
  ChannelBudget,
  ContenidoInforme,
  EstadoMiTarea,
  FrecuenciaPedido,
  InformeEscrito,
  Lead,
  MarketingMetric,
  NuevoPedido,
  PedidoProgramado,
  Profile,
  SocialPost,
  SysError,
  Task,
  UserTask,
  Vendedor,
  Venta,
  WorkActivity,
  WorkSchedule,
  WorkSession,
} from '@/types/domain';

export const DESTINATARIOS_MAX = 50;
export const ENLACES_MAX = 10;
export const ENLACE_LARGO_MAX = 500;
export const HECHO_MAX = 6000;
export const PENDIENTE_MAX = 4000;
export const NECESITO_MAX = 4000;
export const NOTA_REVISION_MAX = 2000;
export const PLAZO_MAX = 90;
export const CADA_DIAS_MAX = 365;

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const ENLACE_RE = /^https?:\/\/\S+$/i;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const esInforme = (t: Pick<UserTask, 'tipo'>): boolean => t.tipo === 'INFORME';

// ── Lo que escribe la persona ───────────────────────────────────────────────

export const limpiarEnlaces = (enlaces: string[]): string[] => enlaces.map((e) => e.trim()).filter(Boolean);

/** Solo `http(s)`: así un enlace pegado nunca puede ser `javascript:` u otra cosa que se ejecute al pulsarlo. */
export const enlaceValido = (e: string): boolean => e.length <= ENLACE_LARGO_MAX && ENLACE_RE.test(e);

export function validarContenido(c: ContenidoInforme, enviar: boolean): string | null {
  const enlaces = limpiarEnlaces(c.enlaces);
  if (enlaces.length > ENLACES_MAX) return `Son como máximo ${ENLACES_MAX} enlaces.`;
  if (enlaces.some((e) => !enlaceValido(e))) return 'Cada enlace debe empezar por http:// o https:// y no llevar espacios.';
  if (c.hecho.length > HECHO_MAX || c.pendiente.length > PENDIENTE_MAX || c.necesito.length > NECESITO_MAX) return 'El texto es demasiado largo.';
  if (enviar && !c.hecho.trim()) return 'Escribe qué se hizo antes de enviarlo.';
  return null;
}

export type ResultadoInforme = { informe: InformeEscrito; estado: EstadoMiTarea } | { error: string };

/** Espejo de `informe_guardar`: borrador o envío. `actual` es lo que ya había (nulo la primera vez). */
export function guardarContenido(
  tarea: UserTask,
  actual: InformeEscrito | null,
  contenido: ContenidoInforme,
  enviar: boolean,
  actor: Profile,
  ahora: Date,
): ResultadoInforme {
  if (!actor.activo || !esInforme(tarea) || tarea.asignado_a !== actor.id) return { error: 'Ese informe no está pedido a tu nombre.' };
  if (actual?.enviado_en) return { error: 'Ya lo enviaste. Si hace falta un cambio, Dirección General te lo devuelve.' };
  const error = validarContenido(contenido, enviar);
  if (error) return { error };
  const iso = ahora.toISOString();
  return {
    informe: {
      task_id: tarea.id,
      hecho: contenido.hecho.trim(),
      pendiente: contenido.pendiente.trim(),
      necesito: contenido.necesito.trim(),
      enlaces: limpiarEnlaces(contenido.enlaces),
      enviado_en: enviar ? iso : null,
      devuelto_en: enviar ? null : (actual?.devuelto_en ?? null),
      aprobado_en: null,
      actualizado_en: iso,
    },
    estado: enviar ? 'HECHA' : tarea.estado === 'PENDIENTE' ? 'EN_CURSO' : tarea.estado,
  };
}

export type ResultadoRevision = { informe: InformeEscrito; estado: EstadoMiTarea; comentario: string } | { error: string };

/** Espejo de `informe_revisar`: aprobar (nota opcional) o devolver (nota obligatoria). */
export function revisarContenido(
  tarea: UserTask,
  actual: InformeEscrito | null,
  aprobar: boolean,
  nota: string | null,
  actor: Profile,
  ahora: Date,
): ResultadoRevision {
  if (!isCeo(actor)) return { error: 'Solo Dirección General revisa los informes.' };
  if (!esInforme(tarea)) return { error: 'Ese informe ya no existe.' };
  if (!actual?.enviado_en) return { error: 'Todavía no te lo han enviado.' };
  const texto = nota?.trim() || null;
  if ((texto?.length ?? 0) > NOTA_REVISION_MAX) return { error: `La nota es demasiado larga (máximo ${NOTA_REVISION_MAX} caracteres).` };
  const iso = ahora.toISOString();
  if (aprobar) {
    if (actual.aprobado_en) return { error: 'Ya está aprobado.' };
    return { informe: { ...actual, aprobado_en: iso, actualizado_en: iso }, estado: tarea.estado, comentario: texto ?? 'Informe aprobado.' };
  }
  if (!texto) return { error: 'Escribe qué falta para devolverlo.' };
  return {
    informe: { ...actual, devuelto_en: iso, enviado_en: null, aprobado_en: null, actualizado_en: iso },
    estado: 'PENDIENTE',
    comentario: texto,
  };
}

/** Espejo de la política `user_task_informes_select`. */
export function puedeVerInforme(t: UserTask, i: InformeEscrito, p: Profile | null | undefined): boolean {
  if (!p || !p.activo) return false;
  return t.asignado_a === p.id || (isCeo(p) && !!(i.enviado_en || i.devuelto_en));
}

// ── Periodos y repetición ───────────────────────────────────────────────────

const dosCifras = (x: number) => String(x).padStart(2, '0');
const ultimoDiaDelMes = (periodo: string) => Number(sumarDias(sumarMeses(periodo, 1), -1).slice(8, 10));

/** El mismo día del mes `n` meses antes o después (o el último, si no existe). */
function mismoDia(fecha: string, n: number, dia = Number(fecha.slice(8, 10))): string {
  const mes = sumarMeses(periodoDeFecha(fecha), n);
  return `${mes.slice(0, 8)}${dosCifras(Math.min(dia, ultimoDiaDelMes(mes)))}`;
}

/** Espejo de `pedidos__siguiente`. El mensual conserva el día del primer envío. */
export function siguienteEnvio(actual: string, inicio: string, frecuencia: FrecuenciaPedido, cadaDias: number | null): string {
  if (frecuencia === 'SEMANAL') return sumarDias(actual, 7);
  if (frecuencia === 'CADA_N_DIAS') return sumarDias(actual, cadaDias ?? 1);
  return mismoDia(actual, 1, Number(inicio.slice(8, 10)));
}

/** El periodo que cubre un informe repetido que sale el día `envio`. */
export function periodoCubierto(frecuencia: FrecuenciaPedido, envio: string, cadaDias: number | null): Rango {
  const desde = frecuencia === 'SEMANAL' ? sumarDias(envio, -7) : frecuencia === 'CADA_N_DIAS' ? sumarDias(envio, -(cadaDias ?? 1)) : mismoDia(envio, -1);
  return { desde, hasta: sumarDias(envio, -1) };
}

export type PresetPeriodo = 'MES_PASADO' | 'ESTE_MES' | 'ULTIMOS_DIAS' | 'FECHAS';

/** El periodo de un informe de una sola vez. `FECHAS` lo escribe la persona. */
export function rangoDePreset(preset: Exclude<PresetPeriodo, 'FECHAS'>, hoy: string, dias: number): Rango {
  const mes = periodoDeFecha(hoy);
  if (preset === 'MES_PASADO') return { desde: sumarMeses(mes, -1), hasta: sumarDias(mes, -1) };
  if (preset === 'ESTE_MES') return { desde: mes, hasta: hoy };
  const n = Math.max(1, Math.min(CADA_DIAS_MAX, Math.floor(dias) || 1));
  return { desde: sumarDias(hoy, 1 - n), hasta: hoy };
}

const diaYMes = (d: string) => `${Number(d.slice(8, 10))} de ${MESES[Number(d.slice(5, 7)) - 1]}`;

/** «Del 1 al 30 de noviembre de 2026». */
export function fmtPeriodoCubierto(desde: string, hasta: string): string {
  if (desde === hasta) return `El ${diaYMes(desde)} de ${desde.slice(0, 4)}`;
  const mismoAnio = desde.slice(0, 4) === hasta.slice(0, 4);
  const inicio = desde.slice(0, 7) === hasta.slice(0, 7) ? String(Number(desde.slice(8, 10))) : diaYMes(desde);
  return `Del ${inicio}${mismoAnio ? '' : ` de ${desde.slice(0, 4)}`} al ${diaYMes(hasta)} de ${hasta.slice(0, 4)}`;
}

export function fmtFrecuencia(p: { frecuencia: FrecuenciaPedido; cada_dias: number | null }): string {
  if (p.frecuencia === 'SEMANAL') return 'Cada semana';
  if (p.frecuencia === 'MENSUAL') return 'Cada mes';
  return p.cada_dias === 1 ? 'Cada día' : `Cada ${p.cada_dias} días`;
}

// ── Pedir ───────────────────────────────────────────────────────────────────

const enteroEntre = (x: number | null, min: number, max: number) => x != null && Number.isInteger(x) && x >= min && x <= max;

export function validarPedido(p: NuevoPedido, hoy: string): string | null {
  const titulo = validarTitulo(p.titulo);
  if (titulo) return titulo === 'La tarea necesita un título.' ? 'Escribe qué estás pidiendo.' : titulo;
  if ((p.descripcion?.length ?? 0) > DETALLE_MAX) return `El detalle es demasiado largo (máximo ${DETALLE_MAX} caracteres).`;
  if (p.destinatarios.length === 0) return 'Elige al menos una persona.';
  if (p.destinatarios.length > DESTINATARIOS_MAX) return `Son como máximo ${DESTINATARIOS_MAX} personas.`;
  const informe = p.tipo === 'INFORME';

  if (p.repetir) {
    const r = p.repetir;
    if (r.frecuencia === 'CADA_N_DIAS' && !enteroEntre(r.cada_dias, 1, CADA_DIAS_MAX)) return `Escribe cada cuántos días (entre 1 y ${CADA_DIAS_MAX}).`;
    if (informe && r.plazo_dias == null) return 'Escribe cuántos días tienen para entregarlo.';
    if (r.plazo_dias != null && !enteroEntre(r.plazo_dias, 0, PLAZO_MAX)) return `El plazo va de 0 a ${PLAZO_MAX} días.`;
    if (!FECHA_RE.test(r.primer_envio) || r.primer_envio < hoy || r.primer_envio > sumarDias(hoy, 400)) return 'El primer envío debe ser entre hoy y dentro de 400 días.';
    return null;
  }

  if (informe && !p.fecha_limite) return 'Pon la fecha en que lo necesitas.';
  if (p.fecha_limite && (!FECHA_RE.test(p.fecha_limite) || p.fecha_limite < hoy)) return 'La fecha de entrega no puede ser anterior a hoy.';
  if (informe) {
    if (!p.cubre_desde || !p.cubre_hasta || !FECHA_RE.test(p.cubre_desde) || !FECHA_RE.test(p.cubre_hasta)) return 'Elige el periodo que deben contar.';
    if (p.cubre_desde > p.cubre_hasta) return 'El periodo empieza después de terminar.';
  }
  return null;
}

/** Las filas de `user_tasks` de un envío único (una por persona, con el mismo lote). */
export function filasDelPedido(p: NuevoPedido, creadoPor: string, lote: string) {
  const informe = p.tipo === 'INFORME';
  return p.destinatarios
    .filter((id) => id !== creadoPor)
    .map((asignado_a) => ({
      titulo: p.titulo.trim(),
      descripcion: p.descripcion?.trim() || null,
      estado: 'PENDIENTE' as const,
      prioridad: p.prioridad,
      fecha_limite: p.fecha_limite || null,
      creado_por: creadoPor,
      asignado_a,
      tipo: p.tipo,
      lote_id: lote,
      cubre_desde: informe ? p.cubre_desde : null,
      cubre_hasta: informe ? p.cubre_hasta : null,
    }));
}

export interface EnvioProgramado {
  programado: PedidoProgramado;
  filas: ReturnType<typeof filasDelPedido>;
}

/** Espejo de `pedidos__enviar_uno`: qué tareas salen hoy y cómo queda el pedido programado. */
export function enviarProgramado(prog: PedidoProgramado, perfiles: Profile[], hoy: string, lote: string): EnvioProgramado {
  if (!prog.activo || prog.proximo > hoy) return { programado: prog, filas: [] };
  const creador = perfiles.find((p) => p.id === prog.creado_por);
  if (!creador || !isCeo(creador)) return { programado: { ...prog, activo: false, error_envio: 'Quien lo creó ya no es Dirección General.' }, filas: [] };

  const activos = prog.destinatarios.filter((id) => id !== prog.creado_por && perfiles.some((p) => p.id === id && p.activo));
  const periodo = prog.tipo === 'INFORME' ? periodoCubierto(prog.frecuencia, prog.proximo, prog.cada_dias) : null;
  const filas = filasDelPedido(
    {
      tipo: prog.tipo,
      titulo: prog.titulo,
      descripcion: prog.descripcion,
      prioridad: prog.prioridad,
      destinatarios: activos,
      fecha_limite: prog.plazo_dias == null ? null : sumarDias(hoy, prog.plazo_dias),
      cubre_desde: periodo?.desde ?? null,
      cubre_hasta: periodo?.hasta ?? null,
      repetir: null,
    },
    prog.creado_por,
    lote,
  );

  let proximo = siguienteEnvio(prog.proximo, prog.inicio, prog.frecuencia, prog.cada_dias);
  while (proximo <= hoy) proximo = siguienteEnvio(proximo, prog.inicio, prog.frecuencia, prog.cada_dias);
  return {
    programado: {
      ...prog,
      proximo,
      ultimo_envio: filas.length > 0 ? hoy : prog.ultimo_envio,
      error_envio: filas.length > 0 ? null : 'Ninguna de las personas elegidas tiene la cuenta activa.',
    },
    filas,
  };
}

/** Pausar o reanudar. Al reanudar no se mandan los atrasados (espejo de `trg_pedidos_programados_guard`). */
export function cambiarActivo(prog: PedidoProgramado, activo: boolean, hoy: string): PedidoProgramado {
  if (!activo || prog.activo) return { ...prog, activo };
  let proximo = prog.proximo;
  while (proximo < hoy || proximo === prog.ultimo_envio) proximo = siguienteEnvio(proximo, prog.inicio, prog.frecuencia, prog.cada_dias);
  return { ...prog, activo, proximo, error_envio: null };
}

// ── Cómo va cada pedido ─────────────────────────────────────────────────────

export type EstadoPedido = 'PENDIENTE' | 'EN_CURSO' | 'ATRASADO' | 'DEVUELTO' | 'ENTREGADO' | 'APROBADO' | 'HECHA';

export const ESTADO_PEDIDO_LABEL: Record<EstadoPedido, string> = {
  PENDIENTE: 'Pendiente',
  EN_CURSO: 'En curso',
  ATRASADO: 'Atrasado',
  DEVUELTO: 'Devuelto',
  ENTREGADO: 'Por revisar',
  APROBADO: 'Aprobado',
  HECHA: 'Hecha',
};

const vencida = (t: UserTask, hoy: string) => !!t.fecha_limite && t.fecha_limite < hoy;

export function estadoDePedido(t: UserTask, i: InformeEscrito | null | undefined, hoy: string): EstadoPedido {
  if (esInforme(t)) {
    if (i?.aprobado_en) return 'APROBADO';
    if (t.estado === 'HECHA') return 'ENTREGADO';
    if (i?.devuelto_en) return 'DEVUELTO';
  } else if (t.estado === 'HECHA') return 'HECHA';
  if (vencida(t, hoy)) return 'ATRASADO';
  return t.estado === 'EN_CURSO' ? 'EN_CURSO' : 'PENDIENTE';
}

/** Ya llegó, pero después del día en que se necesitaba. */
export function llegoTarde(t: UserTask): boolean {
  return t.estado === 'HECHA' && !!t.completada_en && !!t.fecha_limite && diaEc(t.completada_en) > t.fecha_limite;
}

export interface FilaPedido {
  tarea: UserTask;
  informe: InformeEscrito | null;
  estado: EstadoPedido;
}

export interface Lote {
  id: string;
  tipo: 'TAREA' | 'INFORME';
  titulo: string;
  descripcion: string | null;
  fecha_limite: string | null;
  cubre_desde: string | null;
  cubre_hasta: string | null;
  creado_en: string;
  filas: FilaPedido[];
  /** Cumplidas: órdenes hechas, informes entregados o aprobados. */
  cumplidas: number;
  porRevisar: number;
  atrasadas: number;
  /** Nada pendiente de nadie (ni de Dirección). */
  cerrado: boolean;
}

/** Los envíos de Dirección, agrupados: primero lo que espera revisión, después lo abierto, al final lo cerrado. */
export function agruparPedidos(tareas: UserTask[], informes: InformeEscrito[], hoy: string): Lote[] {
  const porTarea = new Map(informes.map((i) => [i.task_id, i]));
  const grupos = new Map<string, UserTask[]>();
  for (const t of tareas) {
    if (!t.lote_id || t.creado_por === t.asignado_a) continue;
    const g = grupos.get(t.lote_id);
    if (g) g.push(t);
    else grupos.set(t.lote_id, [t]);
  }
  return [...grupos.entries()]
    .map(([id, ts]) => {
      const base = ts[0];
      const filas = ts.map((tarea) => {
        const informe = porTarea.get(tarea.id) ?? null;
        return { tarea, informe, estado: estadoDePedido(tarea, informe, hoy) };
      });
      const porRevisar = filas.filter((f) => f.estado === 'ENTREGADO').length;
      const cumplidas = filas.filter((f) => f.estado === 'ENTREGADO' || f.estado === 'APROBADO' || f.estado === 'HECHA').length;
      return {
        id,
        tipo: base.tipo ?? 'TAREA',
        titulo: base.titulo,
        descripcion: base.descripcion,
        fecha_limite: ts.map((t) => t.fecha_limite).filter((f): f is string => !!f).sort()[0] ?? null,
        cubre_desde: base.cubre_desde ?? null,
        cubre_hasta: base.cubre_hasta ?? null,
        creado_en: base.creado_en,
        filas,
        cumplidas,
        porRevisar,
        atrasadas: filas.filter((f) => vencida(f.tarea, hoy) && f.tarea.estado !== 'HECHA').length,
        cerrado: porRevisar === 0 && cumplidas === filas.length,
      };
    })
    .sort((a, b) => Number(a.cerrado) - Number(b.cerrado) || Number(b.porRevisar > 0) - Number(a.porRevisar > 0) || b.creado_en.localeCompare(a.creado_en));
}

// ── Las cifras del área, para Dirección ─────────────────────────────────────

export interface DatosCifras {
  perfiles: Profile[];
  tareasDiseno?: Task[];
  tareasVideo?: Task[];
  tareasSistemas?: Task[];
  tareasSeo?: Task[];
  miTareas?: UserTask[];
  horarios?: WorkSchedule[];
  sesiones?: WorkSession[];
  actividad?: WorkActivity[];
  ventas?: Venta[];
  leads?: Lead[];
  vendedores?: Vendedor[];
  campanas?: Campaign[];
  metricas?: MarketingMetric[];
  presupuestos?: ChannelBudget[];
  candidatos?: Candidate[];
  errores?: SysError[];
  posts?: SocialPost[];
}

export interface CifraArea {
  etiqueta: string;
  valor: string;
}

const puntualidad = (aTiempo: number, conFecha: number) => (conFecha === 0 ? '—' : `${fmtInt(aTiempo)} de ${fmtInt(conFecha)}`);

/**
 * Lo que el Hub sabe del área de esa persona en el periodo del informe: primero lo del área y después lo suyo. Se calcula en el navegador de
 * Dirección con listas que ya puede leer; la persona que escribe el informe no las ve.
 */
export function cifrasDelArea(persona: Profile, d: DatosCifras, r: Rango, ahora: number): CifraArea[] {
  const out: CifraArea[] = [];
  const dato = (etiqueta: string, valor: number | string) => out.push({ etiqueta, valor: typeof valor === 'number' ? fmtInt(valor) : valor });

  // Quien lleva varias áreas recibe las cifras de cada una.
  for (const rol of rolesDe(persona)) {
  switch (rol) {
    case 'DISENO': {
      const t = informeTrabajo({ perfiles: d.perfiles, tareasDiseno: d.tareasDiseno ?? [], tareasSistemas: [], miTareas: [] }, r, r, ahora).actual;
      dato('Requerimientos nuevos', t.creadas);
      dato('Requerimientos aprobados', t.terminadas);
      dato('Aprobados a tiempo', puntualidad(t.aTiempo, t.conFecha));
      break;
    }
    case 'AUDIOVISUAL': {
      const videos = d.tareasVideo ?? [];
      const t = informeTrabajo({ perfiles: d.perfiles, tareasDiseno: [], tareasVideo: videos, tareasSistemas: [], miTareas: [] }, r, r, ahora).actual;
      dato('Videos nuevos', t.creadas);
      dato('Videos aprobados', t.terminadas);
      dato('Aprobados a tiempo', puntualidad(t.aTiempo, t.conFecha));
      dato(
        'Enviados a Redes',
        videos.filter((v) => {
          const en = v.metadata_json?.enviado_redes?.en;
          return !!en && diaEc(en) >= r.desde && diaEc(en) <= r.hasta;
        }).length,
      );
      break;
    }
    case 'SEO': {
      const envios = (d.tareasSistemas ?? []).filter((t) => {
        if (!t.metadata_json?.seo_bloque_id || t.creado_por !== persona.id) return false;
        const dia = diaEc(t.creado_en);
        return dia >= r.desde && dia <= r.hasta;
      });
      dato('Cambios de la web enviados', envios.length);
      dato('De ellos, ya hechos', envios.filter((t) => t.estado === 'APROBADO').length);
      break;
    }
    case 'REDES': {
      const del = (d.posts ?? []).filter((p) => {
        const dia = diaEc(p.fecha_publicacion);
        return dia >= r.desde && dia <= r.hasta;
      });
      dato('Publicaciones del periodo', del.length);
      dato('Publicadas', del.filter((p) => p.estado === 'PUBLICADO').length);
      dato('Programadas', del.filter((p) => p.estado === 'PROGRAMADO').length);
      break;
    }
    case 'MARKETING':
    case 'VENTAS': {
      const c = informeComercial(
        {
          ventas: d.ventas ?? [],
          leads: d.leads ?? [],
          vendedores: d.vendedores ?? [],
          campanas: d.campanas ?? [],
          metricas: d.metricas ?? [],
          presupuestos: d.presupuestos ?? [],
          lecturas: [],
        },
        r,
        r,
        ahora,
      );
      if (rol === 'MARKETING') {
        dato('Gasto en pauta', fmtUsd(c.pauta.gasto));
        dato('Contactos de pauta', c.pauta.leads);
        dato('Conversiones', c.pauta.conversiones);
        dato('Días sin cargar resultados', c.diasSinCargar);
      } else {
        dato('Facturado', fmtUsd(c.actual.facturado));
        dato('Planes vendidos', c.actual.planes);
        dato('Prospectos nuevos', c.actual.prospectos);
        dato('Ganados', c.actual.ganados);
        dato('Perdidos', c.actual.perdidos);
      }
      break;
    }
    case 'RRHH':
    case 'SISTEMAS': {
      const x = informePersonasSistemas({ candidatos: d.candidatos ?? [], errores: d.errores ?? [], tareasSistemas: d.tareasSistemas ?? [] }, r, r, ahora);
      if (rol === 'RRHH') {
        dato('Postulantes nuevos', x.rrhh.actual.postulantes);
        dato('Vendedores activados', x.rrhh.actual.activados);
        dato('Descartados', x.rrhh.actual.descartados);
        dato('Bajas', x.rrhh.actual.bajas);
      } else {
        dato('Errores graves nuevos', x.sistemas.actual.erroresNuevos);
        dato('Errores resueltos', x.sistemas.actual.erroresResueltos);
        dato('Solicitudes recibidas', x.sistemas.actual.solicitudesRecibidas);
        dato('Tareas terminadas', x.sistemas.actual.tareasHechas);
      }
      break;
    }
    default:
      break;
  }
  }

  const suyo = informeTrabajo(
    { perfiles: d.perfiles, tareasDiseno: d.tareasDiseno ?? [], tareasVideo: d.tareasVideo ?? [], tareasSistemas: d.tareasSistemas ?? [], tareasSeo: d.tareasSeo ?? [], miTareas: d.miTareas ?? [] },
    r,
    r,
    ahora,
  ).personas.find((f) => f.id === persona.id);
  dato('Tareas que terminó', suyo?.terminadas ?? 0);
  dato('De ellas, a tiempo', puntualidad(suyo?.aTiempo ?? 0, suyo?.conFecha ?? 0));

  if (d.horarios && d.sesiones && d.actividad) {
    const j = informeJornadas({ perfiles: [persona], horarios: d.horarios, sesiones: d.sesiones, actividad: d.actividad }, r, r, ahora);
    if (!j.vacio) dato('Horas en el Hub', fmtDuracion(j.actual.trabajadoMs));
  }
  return out;
}
