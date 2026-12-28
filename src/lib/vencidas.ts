import { horasSinContacto, seguimientoVencido } from '@/lib/crm';
import { toDateInput } from '@/lib/format';
import { diasSinResultados, porCampana } from '@/lib/marketing';
import { accionVencida } from '@/lib/rrhh';
import { tareaVencida } from '@/lib/sistemas';
import type { Campaign, Candidate, Lead, MarketingMetric, SocialPost, Task, TaskEstado, TaskPatch } from '@/types/domain';

/**
 * Qué está vencido en cada área: lo que alimenta los espacios «Tareas vencidas» de los tableros.
 * Todo va de lo más atrasado a lo más reciente.
 */

const masViejo = (a: string, b: string) => Date.parse(a) - Date.parse(b);

/**
 * Dirección General ya la sacó de «Tareas vencidas». Vale para la fecha límite que tenía entonces:
 * si se le pone otra y vuelve a vencer, regresa.
 */
export const liberadaDeVencidas = (t: Pick<Task, 'fecha_limite' | 'metadata_json'>): boolean =>
  !!t.fecha_limite && Date.parse(t.metadata_json.vencida_liberada ?? '') === Date.parse(t.fecha_limite);

/** Tareas de un tablero (Diseño, Audiovisual, Sistemas, SEO): pasó su fecha límite, no está aprobada y Dirección no la ha sacado. */
export const tareasVencidas = (tareas: readonly Task[], ahora: Date = new Date()): Task[] =>
  tareas
    .filter((t) => tareaVencida(t, ahora) && !liberadaDeVencidas(t))
    .sort((a, b) => masViejo(a.fecha_limite ?? '', b.fecha_limite ?? ''));

/**
 * Lo que se guarda cuando alguien mueve o cambia de estado una tarea. Si es Dirección General y la fecha ya pasó,
 * la tarjeta queda donde la puso en vez de volver a «Tareas vencidas» (su fecha se sigue viendo en rojo).
 */
export function alMoverDireccion(t: Pick<Task, 'fecha_limite' | 'metadata_json'>, patch: TaskPatch, esDireccion: boolean, ahora: Date = new Date()): TaskPatch {
  if (!esDireccion || !t.fecha_limite || !(Date.parse(t.fecha_limite) < ahora.getTime())) return patch;
  return { ...patch, metadata_json: { ...(patch.metadata_json ?? t.metadata_json), vencida_liberada: t.fecha_limite } };
}

/** Para quien no es Dirección: por qué la tarjeta que acaba de mover sigue en «Tareas vencidas». `null` si no hace falta decirlo. */
export function avisoSigueVencida(t: Task, destino: TaskEstado, esDireccion: boolean, ahora: Date = new Date()): string | null {
  if (esDireccion || destino === 'APROBADO' || !tareaVencida(t, ahora) || liberadaDeVencidas(t)) return null;
  return 'Sigue en «Tareas vencidas» hasta que Dirección General la mueva o le cambie la fecha.';
}

/** Redes: ya pasó su fecha y hora y no está marcada como publicada. */
export const publicacionesVencidas = (posts: readonly SocialPost[], ahora: Date = new Date()): SocialPost[] =>
  posts.filter((p) => p.estado !== 'PUBLICADO' && Date.parse(p.fecha_publicacion) < ahora.getTime()).sort((a, b) => masViejo(a.fecha_publicacion, b.fecha_publicacion));

/** RR. HH.: la próxima acción de un postulante tenía fecha y ya pasó. */
export const accionesVencidas = (candidatos: readonly Candidate[], ahora: Date = new Date()): Candidate[] =>
  candidatos.filter((c) => accionVencida(c, ahora)).sort((a, b) => masViejo(a.proxima_accion_en ?? '', b.proxima_accion_en ?? ''));

export interface ProspectoPendiente {
  lead: Lead;
  motivo: string;
  /** Desde cuándo está atrasado. */
  desde: string;
}

/** Ventas: falta el primer contacto (pasado el plazo) o un seguimiento con fecha que ya pasó. */
export function prospectosVencidos(leads: readonly Lead[], slaHoras: number, ahora: Date = new Date()): ProspectoPendiente[] {
  const filas: ProspectoPendiente[] = [];
  for (const lead of leads) {
    const horas = horasSinContacto(lead, ahora);
    if (horas != null && horas > slaHoras) {
      filas.push({ lead, motivo: 'Falta el primer contacto', desde: new Date(Date.parse(lead.creado_en) + slaHoras * 3_600_000).toISOString() });
    } else if (seguimientoVencido(lead, ahora)) {
      filas.push({ lead, motivo: lead.proxima_accion || 'Seguimiento pendiente', desde: lead.proxima_accion_en as string });
    }
  }
  return filas.sort((a, b) => masViejo(a.desde, b.desde));
}

export interface PendienteDeCampana {
  id: string;
  campana: Campaign;
  motivo: string;
  /** Desde qué día está atrasado (`YYYY-MM-DD`). */
  desde: string;
}

/** Marketing: campañas que ya terminaron sin cerrarse, aprobadas sin activar y resultados sin cargar. */
export function pendientesDeCampanas(campanas: readonly Campaign[], metricas: readonly MarketingMetric[], hoy: Date = new Date()): PendienteDeCampana[] {
  const hoyIso = toDateInput(hoy);
  const porC = porCampana([...metricas]);
  const filas: PendienteDeCampana[] = [];
  for (const c of campanas) {
    if (c.estado !== 'APROBADA' && c.estado !== 'ACTIVA' && c.estado !== 'PAUSADA') continue;
    if (c.fecha_fin < hoyIso) filas.push({ id: `fin-${c.id}`, campana: c, motivo: 'Terminó y sigue sin finalizar', desde: c.fecha_fin });
    else if (c.estado === 'APROBADA' && c.fecha_inicio < hoyIso) filas.push({ id: `inicio-${c.id}`, campana: c, motivo: 'Debía empezar y falta activarla', desde: c.fecha_inicio });
    const faltan = diasSinResultados(c, porC.get(c.id) ?? [], hoy);
    if (faltan.length > 0) {
      filas.push({ id: `datos-${c.id}`, campana: c, motivo: faltan.length === 1 ? 'Falta cargar los resultados de un día' : `Faltan los resultados de ${faltan.length} días`, desde: faltan[0] });
    }
  }
  return filas.sort((a, b) => a.desde.localeCompare(b.desde));
}
