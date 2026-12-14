/**
 * «Solicitar a Sistemas»: cualquier persona activa pide trabajo al equipo de Sistemas desde su propio módulo, aunque no tenga
 * permiso sobre Sistemas. Lógica pura: las mismas reglas que `sistemas_solicitar` y la política `tasks_select_solicitante` de la
 * migración 0010, para pintar la interfaz y emular la base en modo demo.
 *
 * Una solicitud ES una tarea de Sistemas (`tasks.area = 'SISTEMAS'`, `metadata_json.solicitud = true`), creada a nombre de quien
 * pide. Quien pide solo puede VER su solicitud y comentarla; moverla de estado, asignarla o borrarla es de quien tiene permiso en
 * Sistemas.
 */
import { CATEGORIAS_SISTEMAS } from '@/types/domain';
import type { NuevaSolicitud, Task } from '@/types/domain';

export const SOLICITUDES_MAX_24H = 10;
export const SOLICITUD_TITULO_MAX = 200;
export const SOLICITUD_DESCRIPCION_MAX = 4000;
const DIA = 86_400_000;

export const esSolicitud = (t: Pick<Task, 'area' | 'metadata_json'>) => t.area === 'SISTEMAS' && t.metadata_json?.solicitud === true;

/** Espejo de `tasks_select_solicitante`: ¿esta persona ve la tarea solo por haberla pedido ella? */
export const esMiSolicitud = (t: Pick<Task, 'area' | 'creado_por'>, yo: string | null | undefined) => !!yo && t.area === 'SISTEMAS' && t.creado_por === yo;

/**
 * Cómo ve el estado quien pidió: no usa el vocabulario del tablero («Por hacer») sino lo que le importa. Una solicitud nueva sin
 * responsable está «Recibida»; en cuanto Sistemas la toma, pasa por «Asignada», «En curso», «En pruebas» y «Hecha».
 */
export function estadoSolicitud(t: Pick<Task, 'estado' | 'asignado_a'>): { etiqueta: string; abierta: boolean } {
  switch (t.estado) {
    case 'PENDIENTE':
      return { etiqueta: t.asignado_a ? 'Asignada' : 'Recibida', abierta: true };
    case 'EN_DISENO':
      return { etiqueta: 'En curso', abierta: true };
    case 'EN_REVISION':
      return { etiqueta: 'En pruebas', abierta: true };
    case 'AJUSTES':
      return { etiqueta: 'Bloqueada', abierta: true };
    case 'APROBADO':
      return { etiqueta: 'Hecha', abierta: false };
  }
}

/** Mis solicitudes (las que creé en Sistemas), las abiertas primero y las más recientes arriba. */
export function misSolicitudes(tareas: Task[], yo: string | null | undefined): Task[] {
  return tareas
    .filter((t) => esMiSolicitud(t, yo))
    .sort((a, b) => Number(a.estado === 'APROBADO') - Number(b.estado === 'APROBADO') || b.creado_en.localeCompare(a.creado_en));
}

export function validarSolicitud(s: NuevaSolicitud): string | null {
  const t = s.titulo.trim();
  if (!t) return 'Escribe un título para la solicitud.';
  if (t.length > SOLICITUD_TITULO_MAX) return `El título es muy largo (máximo ${SOLICITUD_TITULO_MAX} caracteres).`;
  if ((s.descripcion ?? '').trim().length > SOLICITUD_DESCRIPCION_MAX) return `La descripción es muy larga (máximo ${SOLICITUD_DESCRIPCION_MAX} caracteres).`;
  if (s.categoria && !CATEGORIAS_SISTEMAS.includes(s.categoria)) return 'La categoría no es válida.';
  return null;
}

/** Espejo del freno del RPC: 10 solicitudes por persona en 24 horas (Dirección General sin tope). */
export function solicitudesRecientes(
  tareas: (Pick<Task, 'area' | 'creado_por' | 'creado_en'> & Partial<Pick<Task, 'metadata_json'>>)[],
  yo: string,
  ahora: Date = new Date(),
): number {
  const desde = ahora.getTime() - DIA;
  // Los envíos desde el mapa de SEO no cuentan para el límite.
  return tareas.filter((t) => t.area === 'SISTEMAS' && t.creado_por === yo && !t.metadata_json?.seo_bloque_id && new Date(t.creado_en).getTime() > desde).length;
}

export function superaLimite(tareas: (Pick<Task, 'area' | 'creado_por' | 'creado_en'> & Partial<Pick<Task, 'metadata_json'>>)[], yo: string, esCeo: boolean, ahora: Date = new Date()): boolean {
  return !esCeo && solicitudesRecientes(tareas, yo, ahora) >= SOLICITUDES_MAX_24H;
}

/** La tarea que crea `sistemas_solicitar`: pendiente, sin responsable y marcada como solicitud. */
export function tareaDeSolicitud(s: NuevaSolicitud, autor: string, id: string, ahora: string): Task {
  return {
    id,
    area: 'SISTEMAS',
    titulo: s.titulo.trim(),
    descripcion: s.descripcion?.trim() ? s.descripcion.trim() : null,
    estado: 'PENDIENTE',
    prioridad: s.prioridad ?? 'MEDIA',
    creado_por: autor,
    asignado_a: null,
    fecha_inicio: null,
    fecha_limite: s.fecha_limite ?? null,
    etiquetas: [],
    metadata_json: { ...(s.categoria ? { categoria: s.categoria } : {}), solicitud: true },
    creado_en: ahora,
    actualizado_en: ahora,
  };
}
