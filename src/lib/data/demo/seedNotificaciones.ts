import { ESTADOS_QUE_AVISAN, FRAGMENTO_MAX, recortar, TITULO_AVISO_MAX, veArea } from '@/lib/notificaciones';
import type {
  DatosNotificacion,
  EntidadNotificacion,
  ModulePermission,
  Notificacion,
  Profile,
  Task,
  TaskComment,
  TipoNotificacion,
  UserTask,
  UserTaskComment,
} from '@/types/domain';

/** Lo que `ensureNotificaciones` necesita de la base de la demo (sin importar `DemoDB`, para no crear un ciclo). */
export interface BaseConNotificaciones {
  profiles: Profile[];
  permissions: ModulePermission[];
  tasks: Task[];
  comments: TaskComment[];
  miTareas: UserTask[];
  miTareasComentarios: UserTaskComment[];
  notificaciones?: Notificacion[];
}

const HORA = 3_600_000;
/** Lo que nació hace menos de esto queda sin leer; lo anterior ya «se leyó». */
const SIN_LEER_HASTA_H = 36;
/** Solo se siembran avisos de lo reciente: de lo viejo, la campana no sabría qué decir. */
const ANTIGUEDAD_MAX_H = 24 * 4;
const MAX_POR_PERSONA = 30;

/**
 * Añade la campana (avisos de ejemplo) a una base de la demo que todavía no la tiene. Los avisos salen de lo que YA hay
 * (tareas asignadas, comentarios, requerimientos recientes), como los habrían generado los triggers; nada con fecha
 * futura. Se usa al sembrar y al cargar una base ya guardada, así no hace falta subir `DEMO_VERSION`.
 * Devuelve `true` si cambió algo.
 */
export function ensureNotificaciones(db: BaseConNotificaciones): boolean {
  if (db.notificaciones) return false;
  const ahora = Date.now();
  const lista: Notificacion[] = [];
  let n = 0;

  const agregar = (
    user_id: string | null | undefined,
    tipo: TipoNotificacion,
    entidad_tipo: EntidadNotificacion,
    entidad_id: string,
    actor_id: string | null,
    datos: DatosNotificacion,
    cuando: string,
    sinLeer?: boolean,
  ) => {
    if (!user_id || user_id === actor_id) return;
    if (!db.profiles.some((p) => p.id === user_id && p.activo)) return;
    const t = Math.min(Date.parse(cuando), ahora);
    if (ahora - t > ANTIGUEDAD_MAX_H * HORA) return;
    const creado_en = new Date(t).toISOString();
    const sin = sinLeer ?? ahora - t < SIN_LEER_HASTA_H * HORA;
    lista.push({
      id: `nt-${String(++n).padStart(3, '0')}`,
      user_id,
      tipo,
      entidad_tipo,
      entidad_id,
      actor_id,
      datos,
      creado_en,
      leido_en: sin ? null : new Date(Math.min(t + HORA, ahora)).toISOString(),
    });
  };

  // «Mi espacio»: asignaciones, tareas hechas y comentarios.
  for (const t of db.miTareas) {
    if (t.creado_por === t.asignado_a) continue;
    const datos: DatosNotificacion = { titulo: recortar(t.titulo, TITULO_AVISO_MAX) };
    // «Sin leer» coincide con «nueva» en el menú: una tarea que la persona ya abrió no deja el aviso pendiente.
    agregar(t.asignado_a, 'TAREA_ASIGNADA', 'MI_TAREA', t.id, t.creado_por, datos, t.creado_en, !t.visto_en);
    if (t.estado === 'HECHA' && t.completada_en) agregar(t.creado_por, 'TAREA_COMPLETADA', 'MI_TAREA', t.id, t.asignado_a, datos, t.completada_en);
  }
  for (const c of db.miTareasComentarios) {
    const t = db.miTareas.find((x) => x.id === c.task_id);
    if (!t || t.creado_por === t.asignado_a) continue;
    const datos: DatosNotificacion = { titulo: recortar(t.titulo, TITULO_AVISO_MAX), fragmento: recortar(c.contenido, FRAGMENTO_MAX) };
    for (const user of new Set([t.creado_por, t.asignado_a])) agregar(user, 'TAREA_COMENTARIO', 'MI_TAREA', t.id, c.user_id, datos, c.creado_en);
  }

  // Diseño y Sistemas: lo reciente.
  const ve = (id: string | null, t: Task) => !!id && veArea(db.profiles.find((p) => p.id === id), db.permissions, t.area);
  for (const t of db.tasks) {
    const datos: DatosNotificacion = { titulo: recortar(t.titulo, TITULO_AVISO_MAX), area: t.area };
    if (t.asignado_a && t.asignado_a !== t.creado_por && ve(t.asignado_a, t)) agregar(t.asignado_a, 'REQ_ASIGNADO', 'TAREA', t.id, t.creado_por, datos, t.creado_en);
    if (ESTADOS_QUE_AVISAN.includes(t.estado) && t.asignado_a && t.asignado_a !== t.creado_por && ve(t.creado_por, t)) {
      agregar(t.creado_por, 'REQ_ESTADO', 'TAREA', t.id, t.asignado_a, { ...datos, estado: t.estado }, t.actualizado_en);
    }
  }
  for (const c of db.comments) {
    const t = db.tasks.find((x) => x.id === c.task_id);
    if (!t) continue;
    const datos: DatosNotificacion = { titulo: recortar(t.titulo, TITULO_AVISO_MAX), area: t.area, fragmento: recortar(c.contenido, FRAGMENTO_MAX) };
    for (const user of new Set([t.creado_por, t.asignado_a])) {
      if (ve(user, t)) agregar(user, 'REQ_COMENTARIO', 'TAREA', t.id, c.user_id, datos, c.creado_en);
    }
  }

  // Lo más reciente primero y, por persona, no más de MAX_POR_PERSONA.
  lista.sort((a, b) => b.creado_en.localeCompare(a.creado_en));
  const cuenta = new Map<string, number>();
  db.notificaciones = lista.filter((a) => {
    const k = (cuenta.get(a.user_id) ?? 0) + 1;
    cuenta.set(a.user_id, k);
    return k <= MAX_POR_PERSONA;
  });
  return true;
}
