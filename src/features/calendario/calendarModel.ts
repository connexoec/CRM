import { esIdea, videoDe } from '@/lib/audiovisual';
import { addDays, parseDia, startOfDay, startOfWeek } from '@/lib/format';
import { ESTADO_CAMPANA_LABEL, VENCIMIENTO_LABEL } from '@/lib/labels';
import { redesDe, redesEnCorto } from '@/lib/redes';
import type { Campaign, CalendarEvent, Candidate, Lead, SocialPost, SysApp, Task, TipoEvento, Visibilidad } from '@/types/domain';

/**
 * Elemento unificado del calendario. El calendario consolida varios orígenes:
 *  - eventos propios (con su visibilidad),
 *  - fechas de entrega de Diseño (capa «Diseño»),
 *  - entregas y grabaciones de Audiovisual (capa «Audiovisual»),
 *  - publicaciones programadas de Redes (capa «Redes»),
 *  - inicio y cierre de las campañas de pauta de Marketing (capa «Campañas»),
 *  - tareas del área SEO y lo que ese área envió a Sistemas (capa «SEO»),
 *  - tareas y vencimientos de Sistemas, la próxima acción de cada candidato (RR. HH.) y de cada prospecto (Ventas).
 */
export interface CalItem {
  key: string;
  titulo: string;
  inicio: Date;
  fin: Date;
  tipo: TipoEvento;
  /** `plan` = una actividad de un calendario en preparación (solo en «Mi espacio → Preparación»; `refId` es la actividad). */
  /** `envio-seo` = un cambio de la web enviado a Sistemas, visto desde SEO (`refId` es el bloque). */
  /** `video` = la entrega de un video; `grabacion` = su día de grabación (no se arrastra). */
  origen: 'evento' | 'tarea' | 'post' | 'campana' | 'tarea-sistemas' | 'activo' | 'candidato' | 'lead' | 'plan' | 'tarea-seo' | 'envio-seo' | 'video' | 'grabacion';
  refId: string;
  visibilidad?: Visibilidad;
  /** Atenuado: entregado / publicado. */
  hecho?: boolean;
  /** Texto de apoyo (red, estado…). */
  sub?: string;
  /** Clase del borde izquierdo si no debe salir el color de la capa (los calendarios en preparación llevan el suyo). */
  barra?: string;
  /** Se pinta más tenue (un calendario ya enviado). */
  atenuado?: boolean;
  /** Se puede arrastrar a otro día (una tarea de un tablero que esta persona edita). */
  movible?: boolean;
  /** Algo que revisar (en Preparación: choca con el horario). Sale con un icono y este texto al pasar el cursor. */
  aviso?: string;
}

/**
 * Las fechas nuevas de una tarea al arrastrarla del día `desde` al día `hasta`: se corren los mismos días (la hora se conserva), el
 * inicio junto con el límite. `null` si no hay nada que cambiar.
 */
export function moverTarea(t: Pick<Task, 'fecha_inicio' | 'fecha_limite'>, desde: Date, hasta: Date): { fecha_limite: string; fecha_inicio?: string } | null {
  if (!t.fecha_limite) return null;
  // Redondeo: entre dos medianoches puede haber 23 o 25 horas donde se cambia la hora.
  const dias = Math.round((startOfDay(hasta).getTime() - startOfDay(desde).getTime()) / 86_400_000);
  if (dias === 0) return null;
  const correr = (iso: string) => {
    const d = new Date(iso);
    d.setDate(d.getDate() + dias);
    return d.toISOString();
  };
  return { fecha_limite: correr(t.fecha_limite), ...(t.fecha_inicio ? { fecha_inicio: correr(t.fecha_inicio) } : {}) };
}

const MIN = 60_000;

export function buildItems(input: {
  events: CalendarEvent[];
  tasks: Task[];
  posts: SocialPost[];
  /** Campañas de Marketing (solo las ve quien tiene acceso a ese módulo). */
  campanas?: Campaign[];
  /** Tareas del área de Sistemas (capa «Sistemas»): con fecha de inicio se ven como un tramo hasta el límite. */
  tareasSistemas?: Task[];
  /** Inventario de Sistemas: dominios, licencias y claves con fecha de vencimiento. */
  activos?: SysApp[];
  /** Próxima acción de cada candidato en proceso (RR. HH.). */
  candidatos?: Candidate[];
  /** Próxima acción de cada prospecto abierto (Ventas). */
  leads?: Lead[];
  /** Videos de Audiovisual: su entrega y su grabación (las ideas no se agendan). */
  videos?: Task[];
  /** Tareas del área SEO. */
  tareasSeo?: Task[];
  /** Tareas de Sistemas que salieron del plan de SEO, para quien las sigue desde SEO sin ver Sistemas. */
  enviosSeo?: Task[];
  /** Las tareas ya aprobadas salen tachadas (calendario de un área); si no, no salen. */
  incluirHechas?: boolean;
  capas: Set<TipoEvento>;
}): CalItem[] {
  const out: CalItem[] = [];

  for (const e of input.events) {
    out.push({
      key: `e-${e.id}`,
      titulo: e.titulo,
      inicio: new Date(e.fecha_inicio),
      fin: new Date(e.fecha_fin),
      tipo: e.tipo_evento,
      origen: 'evento',
      refId: e.id,
      visibilidad: e.visibilidad,
    });
  }

  const cerrada = (t: Task) => t.estado === 'APROBADO';

  // Entregas de Diseño: las pendientes de cerrar (y las cerradas si se piden).
  for (const t of input.tasks) {
    if (!t.fecha_limite || (cerrada(t) && !input.incluirHechas)) continue;
    const ini = new Date(t.fecha_limite);
    out.push({
      key: `t-${t.id}`,
      titulo: `Entrega · ${t.titulo}`,
      inicio: ini,
      fin: new Date(ini.getTime() + 30 * MIN),
      tipo: 'DISENO',
      origen: 'tarea',
      refId: t.id,
      hecho: cerrada(t),
    });
  }

  for (const t of input.videos ?? []) {
    if (esIdea(t) || (cerrada(t) && !input.incluirHechas)) continue;
    if (t.fecha_limite) {
      const ini = new Date(t.fecha_limite);
      out.push({ key: `v-${t.id}`, titulo: `Entrega · ${t.titulo}`, inicio: ini, fin: new Date(ini.getTime() + 30 * MIN), tipo: 'AUDIOVISUAL', origen: 'video', refId: t.id, hecho: cerrada(t) });
    }
    const grabacion = videoDe(t).grabacion_en;
    if (grabacion) {
      const ini = new Date(grabacion);
      // Pasado el guion y la grabación, ese día ya se cumplió.
      out.push({ key: `vg-${t.id}`, titulo: `Grabación · ${t.titulo}`, inicio: ini, fin: new Date(ini.getTime() + 60 * MIN), tipo: 'AUDIOVISUAL', origen: 'grabacion', refId: t.id, hecho: t.estado !== 'PENDIENTE', sub: videoDe(t).grabacion_lugar });
    }
  }

  for (const p of input.posts) {
    const ini = new Date(p.fecha_publicacion);
    out.push({
      key: `p-${p.id}`,
      titulo: `${redesEnCorto(redesDe(p))} · ${p.titulo}`,
      inicio: ini,
      fin: new Date(ini.getTime() + 30 * MIN),
      tipo: 'REDES',
      origen: 'post',
      refId: p.id,
      hecho: p.estado === 'PUBLICADO',
    });
  }

  // Campañas: dos hitos por campaña (lanza / cierra). Las que nadie envió (borrador, rechazada) no se agendan.
  for (const c of input.campanas ?? []) {
    if (c.estado === 'BORRADOR' || c.estado === 'RECHAZADA') continue;
    const hecho = c.estado === 'FINALIZADA';
    const sub = ESTADO_CAMPANA_LABEL[c.estado];
    const ini = new Date(parseDia(c.fecha_inicio).getTime() + 9 * 60 * MIN);
    const fin = new Date(parseDia(c.fecha_fin).getTime() + 18 * 60 * MIN);
    out.push({ key: `c-${c.id}-ini`, titulo: `Lanza · ${c.nombre}`, inicio: ini, fin: new Date(ini.getTime() + 30 * MIN), tipo: 'CAMPANA', origen: 'campana', refId: c.id, hecho, sub });
    out.push({ key: `c-${c.id}-fin`, titulo: `Cierra · ${c.nombre}`, inicio: fin, fin: new Date(fin.getTime() + 30 * MIN), tipo: 'CAMPANA', origen: 'campana', refId: c.id, hecho, sub });
  }

  // Sistemas: tareas pendientes con fecha límite (tramo si empiezan otro día) y vencimientos del inventario.
  for (const t of input.tareasSistemas ?? []) {
    if (!t.fecha_limite || (cerrada(t) && !input.incluirHechas)) continue;
    const lim = new Date(t.fecha_limite);
    const ini = t.fecha_inicio ? new Date(t.fecha_inicio) : null;
    const tramo = !!ini && startOfDay(ini).getTime() < startOfDay(lim).getTime();
    out.push({
      key: `ts-${t.id}`,
      titulo: `Tarea · ${t.titulo}`,
      inicio: tramo ? ini! : lim,
      fin: tramo ? lim : new Date(lim.getTime() + 30 * MIN),
      tipo: 'SISTEMAS',
      origen: 'tarea-sistemas',
      refId: t.id,
      hecho: cerrada(t),
    });
  }
  // SEO: sus tareas y los cambios de la web que mandó a Sistemas (mismo trato: tramo si empiezan otro día).
  const deSeo: { t: Task; origen: 'tarea-seo' | 'envio-seo' }[] = [
    ...(input.tareasSeo ?? []).map((t) => ({ t, origen: 'tarea-seo' as const })),
    ...(input.enviosSeo ?? []).map((t) => ({ t, origen: 'envio-seo' as const })),
  ];
  for (const { t, origen } of deSeo) {
    if (!t.fecha_limite || (cerrada(t) && !input.incluirHechas)) continue;
    const lim = new Date(t.fecha_limite);
    const ini = t.fecha_inicio ? new Date(t.fecha_inicio) : null;
    const tramo = !!ini && startOfDay(ini).getTime() < startOfDay(lim).getTime();
    out.push({
      key: `seo-${t.id}`,
      titulo: origen === 'envio-seo' ? t.titulo : `Tarea · ${t.titulo}`,
      inicio: tramo ? ini! : lim,
      fin: tramo ? lim : new Date(lim.getTime() + 30 * MIN),
      tipo: 'SEO',
      origen,
      refId: origen === 'envio-seo' ? (t.metadata_json.seo_bloque_id ?? t.id) : t.id,
      hecho: cerrada(t),
    });
  }
  for (const a of input.activos ?? []) {
    if (!a.vence_en || a.archivada) continue;
    const ini = new Date(parseDia(a.vence_en).getTime() + 9 * 60 * MIN);
    out.push({
      key: `a-${a.id}`,
      titulo: `Vence · ${a.nombre}`,
      inicio: ini,
      fin: new Date(ini.getTime() + 30 * MIN),
      tipo: 'SISTEMAS',
      origen: 'activo',
      refId: a.id,
      sub: VENCIMIENTO_LABEL[a.tipo],
    });
  }

  // La acción de RR. HH. es de un día (se guarda a las 23:59): se pinta a las 9:00.
  for (const c of input.candidatos ?? []) {
    if (c.estado !== 'EN_CURSO' || !c.proxima_accion_en) continue;
    const ini = new Date(startOfDay(new Date(c.proxima_accion_en)).getTime() + 9 * 60 * MIN);
    out.push({ key: `h-${c.id}`, titulo: `${c.nombre} · ${c.proxima_accion ?? 'Próxima acción'}`, inicio: ini, fin: new Date(ini.getTime() + 30 * MIN), tipo: 'RRHH', origen: 'candidato', refId: c.id });
  }
  for (const l of input.leads ?? []) {
    if (l.estado !== 'EN_CURSO' || !l.proxima_accion_en) continue;
    const ini = new Date(l.proxima_accion_en);
    out.push({ key: `l-${l.id}`, titulo: `${l.nombre} · ${l.proxima_accion ?? 'Seguimiento'}`, inicio: ini, fin: new Date(ini.getTime() + 30 * MIN), tipo: 'VENTAS', origen: 'lead', refId: l.id });
  }

  return out.filter((i) => input.capas.has(i.tipo)).sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
}

/** ¿El elemento ocupa (aunque sea parcialmente) el día `d`? */
export function occursOn(item: CalItem, d: Date): boolean {
  const start = startOfDay(d).getTime();
  const end = start + 86_400_000;
  return item.inicio.getTime() < end && Math.max(item.fin.getTime(), item.inicio.getTime() + 1) > start;
}

export const itemsOnDay = (items: CalItem[], d: Date) => items.filter((i) => occursOn(i, d));

export function monthGrid(anchor: Date): Date[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = startOfWeek(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function weekDays(anchor: Date): Date[] {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export interface Placed {
  item: CalItem;
  lane: number;
  lanes: number;
}

/** Reparte en carriles los elementos que se solapan en un mismo día (vista semanal). */
export function layoutDay(items: CalItem[]): Placed[] {
  const sorted = [...items].sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const laneEnds: number[] = [];
  const placed: { item: CalItem; lane: number }[] = [];
  for (const item of sorted) {
    const end = Math.max(item.fin.getTime(), item.inicio.getTime() + 30 * MIN);
    let lane = laneEnds.findIndex((e) => e <= item.inicio.getTime());
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(end);
    } else {
      laneEnds[lane] = end;
    }
    placed.push({ item, lane });
  }
  return placed.map((p) => ({ ...p, lanes: Math.max(laneEnds.length, 1) }));
}
