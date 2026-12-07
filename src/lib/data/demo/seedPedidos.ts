import { diaEc } from '@/lib/informes';
import { periodoDeFecha, sumarDias, sumarMeses } from '@/lib/jornada';
import { avisosDeMiTarea } from '@/lib/notificaciones';
import type { InformeEscrito, Notificacion, PedidoProgramado, Profile, Rol, UserTask, UserTaskComment } from '@/types/domain';

/** Lo que `ensurePedidos` necesita de la base de la demo (sin importar `DemoDB`, para no crear un ciclo). */
export interface BaseConPedidos {
  profiles: Profile[];
  miTareas: UserTask[];
  miTareasComentarios: UserTaskComment[];
  notificaciones: Notificacion[];
  informes?: InformeEscrito[];
  pedidos?: PedidoProgramado[];
}

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

/**
 * Añade ejemplos de pedidos (un informe pedido a cuatro áreas, una orden y un informe mensual programado) a una base de la demo que todavía
 * no los tiene, sin subir `DEMO_VERSION`. Devuelve `true` si cambió algo.
 */
export function ensurePedidos(db: BaseConPedidos): boolean {
  if (db.pedidos) return false;
  db.pedidos = [];
  db.informes = [];

  const por = (rol: Rol) => db.profiles.find((p) => p.rol_principal === rol && p.activo)?.id;
  const ceo = por('CEO');
  if (!ceo) return true;

  const hoy = diaEc(Date.now());
  const mes = periodoDeFecha(hoy);
  const desde = sumarMeses(mes, -1);
  const hasta = sumarDias(mes, -1);

  let n = 0;
  const pedir = (para: string | undefined, t: Partial<UserTask> & Pick<UserTask, 'titulo' | 'lote_id'>, horas: number, avisar: boolean) => {
    if (!para) return null;
    const tarea: UserTask = {
      id: `pd-${String(++n).padStart(2, '0')}`,
      descripcion: null,
      estado: 'PENDIENTE',
      prioridad: 'MEDIA',
      fecha_limite: null,
      creado_por: ceo,
      asignado_a: para,
      visto_en: null,
      completada_en: null,
      creado_en: hace(horas),
      actualizado_en: hace(horas),
      tipo: 'TAREA',
      cubre_desde: null,
      cubre_hasta: null,
      ...t,
    };
    db.miTareas.push(tarea);
    if (avisar) {
      for (const a of avisosDeMiTarea(null, tarea, ceo).crear) {
        db.notificaciones.push({ id: `pdn-${tarea.id}`, ...a, creado_en: tarea.creado_en, leido_en: null });
      }
    }
    return tarea;
  };

  const informe = {
    titulo: 'Informe del mes pasado',
    descripcion: 'Cuéntame qué se hizo, qué quedó pendiente y qué necesitas para este mes.',
    prioridad: 'ALTA' as const,
    tipo: 'INFORME' as const,
    lote_id: 'lote-informe',
    fecha_limite: sumarDias(hoy, 3),
    cubre_desde: desde,
    cubre_hasta: hasta,
  };
  const escrito = (tarea: UserTask, texto: Pick<InformeEscrito, 'hecho' | 'pendiente' | 'necesito' | 'enlaces'>, extra: Partial<InformeEscrito>, horas: number) =>
    db.informes!.push({ task_id: tarea.id, ...texto, enviado_en: null, devuelto_en: null, aprobado_en: null, actualizado_en: hace(horas), ...extra });

  // Diseño: entregado, espera revisión.
  const dis = pedir(por('DISENO'), { ...informe, estado: 'HECHA', visto_en: hace(30), completada_en: hace(5) }, 48, false);
  if (dis) {
    escrito(
      dis,
      {
        hecho: 'Se entregó el pack de piezas de fin de año y 14 requerimientos de Redes. La plantilla de historias quedó aprobada.',
        pendiente: 'La portada de Facebook de enero y dos reels que esperan guion.',
        necesito: 'Los textos finales de la campaña antes del viernes.',
        enlaces: ['https://drive.google.com/drive/folders/piezas-fin-de-anio'],
      },
      { enviado_en: hace(5) },
      5,
    );
    db.notificaciones.push({
      id: 'pdn-entrega',
      user_id: ceo,
      tipo: 'TAREA_COMPLETADA',
      entidad_tipo: 'MI_TAREA',
      entidad_id: dis.id,
      actor_id: dis.asignado_a,
      datos: { titulo: dis.titulo, informe: true },
      creado_en: hace(5),
      leido_en: null,
    });
  }

  // Marketing: aprobado.
  const mkt = pedir(por('MARKETING'), { ...informe, estado: 'HECHA', visto_en: hace(40), completada_en: hace(22) }, 48, false);
  if (mkt) {
    escrito(
      mkt,
      { hecho: 'Campañas de diciembre activas en Meta y TikTok. Se cargaron las métricas al día.', pendiente: 'Cerrar el tope de Google.', necesito: '', enlaces: [] },
      { enviado_en: hace(22), aprobado_en: hace(20) },
      20,
    );
    db.miTareasComentarios.push({ id: 'pdc-01', task_id: mkt.id, user_id: ceo, contenido: 'Informe aprobado.', creado_en: hace(20) });
  }

  // Ventas: todavía no lo empieza (le llega el aviso).
  pedir(por('VENTAS'), informe, 48, true);

  // RR. HH.: borrador a medias.
  const rrhh = pedir(por('RRHH'), { ...informe, estado: 'EN_CURSO', visto_en: hace(26) }, 48, false);
  if (rrhh) escrito(rrhh, { hecho: 'Entraron 6 postulantes y 2 pasaron a práctica.', pendiente: '', necesito: '', enlaces: [] }, {}, 4);

  // Una orden a dos áreas.
  const orden = { titulo: 'Enviar la lista de equipos de cada área', descripcion: 'Qué computadora y qué teléfono usa cada persona.', lote_id: 'lote-orden', fecha_limite: sumarDias(hoy, 1) };
  pedir(por('SISTEMAS'), { ...orden, estado: 'HECHA', visto_en: hace(20), completada_en: hace(3) }, 26, false);
  pedir(por('VENTAS'), orden, 26, true);

  const primero = sumarMeses(mes, 1);
  const destinatarios = (['DISENO', 'MARKETING', 'VENTAS', 'RRHH', 'SISTEMAS'] as const).map(por).filter((x): x is string => !!x);
  if (destinatarios.length > 0) {
    db.pedidos.push({
      id: 'pp-01',
      tipo: 'INFORME',
      titulo: 'Informe mensual',
      descripcion: 'Qué se hizo, qué quedó pendiente y qué se necesita.',
      prioridad: 'MEDIA',
      destinatarios,
      frecuencia: 'MENSUAL',
      cada_dias: null,
      plazo_dias: 5,
      inicio: primero,
      proximo: primero,
      activo: true,
      ultimo_envio: null,
      error_envio: null,
      creado_por: ceo,
      creado_en: hace(48),
      actualizado_en: hace(48),
    });
  }
  return true;
}
