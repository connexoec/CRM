/**
 * Calendarios en preparación («Mi espacio → Preparación», solo Dirección General). Lógica pura: las mismas reglas que
 * `supabase/migrations/0011_hub_calendarios_preparacion.sql` (triggers `trg_cal_planes_guard` y `trg_cal_plan_items_guard`
 * y las funciones `plan_enviar`, `plan_programar`, `plan_quitar_programacion`, `plan_retirar`, `plan_enviar_vencidos`), para
 * pintar la pantalla y emular la base en modo demo. Si cambias una regla, cámbiala en los tres sitios (SQL, aquí y `demoRepo.ts`).
 *
 * Un calendario es del mes (`periodo`) de UN área (`area`), ambos fijos desde la creación. Estados:
 *   EN_ESPERA ─programar→ PROGRAMADO ─(llega la fecha)→ ENVIADO        EN_ESPERA ─enviar→ ENVIADO
 *   PROGRAMADO ─quitar programación→ EN_ESPERA                          ENVIADO ─retirar→ EN_ESPERA
 * Solo EN_ESPERA se edita. Uno ENVIADO no se borra (primero se retira). Enviar exige al menos una actividad.
 *
 * Al enviar, cada actividad se vuelve una de dos cosas (migración 0013):
 *  - **Tarea** (solo en áreas con tablero: Diseño y Sistemas, y salvo que se marque «solo fecha»): un requerimiento en «Pendiente»
 *    del tablero del área, que quien trabaja mueve de columna (la fecha solo la cambia el CEO). La fecha límite es cuando termina la actividad. El Calendario ya
 *    pinta las tareas con fecha límite, así que no se crea además un evento.
 *  - **Fecha**: un evento del Calendario general, con visibilidad AREA, capa del área y una fila de acceso con el rol del área en
 *    solo lectura.
 *  - **Publicación** (solo en Redes, y salvo que se marque «solo fecha»; migración 0020): una fila de `social_posts` en «Idea», con el
 *    título, el copy (el detalle), las redes, el formato y el pilar de la actividad; `fecha_publicacion` es el inicio. Tampoco crea un
 *    evento: el Calendario ya pinta las publicaciones por su fecha.
 * Retirar quita los eventos, las tareas que nadie ha empezado («Pendiente» y sin comentarios) y las publicaciones que siguen como
 * nacieron (en «Idea», sin diseño pedido ni enlazado); las demás se quedan y, al volver a enviar, no se duplican. El mes (`periodo`) es
 * solo la ventana de edición de la pantalla: la base no limita fechas.
 */
import { sanearDetalles } from '@/lib/camposActividad';
import { AREAS_PLAN, COLORES_PLAN } from '@/types/domain';
import type {
  AreaPlan,
  CalendarEvent,
  CalendarEventAccess,
  CalPlan,
  CalPlanItem,
  CalPlanItemPatch,
  CalPlanPatch,
  DatosVideo,
  EstadoPlan,
  NewCalPlan,
  NewCalPlanItem,
  Profile,
  RedSocial,
  SocialPost,
  Task,
  TaskArea,
  TaskMeta,
  TipoEvento,
} from '@/types/domain';

export const PLAN_NOMBRE_MAX = 80;
export const PLAN_DESCRIPCION_MAX = 500;
export const ACTIVIDAD_TITULO_MAX = 160;
export const ACTIVIDAD_DESCRIPCION_MAX = 2000;
/** Una actividad puede durar hasta 31 días (un tramo largo, no un evento permanente). */
export const ACTIVIDAD_DURACION_MAX_MS = 31 * 86_400_000;
export const ACTIVIDADES_POR_PLAN_MAX = 300;
export const PROGRAMAR_MAX_DIAS = 400;
/** Tope de las opciones del área en bytes de JSON. La base (0012) admite algo más porque jsonb se escribe con espacios. */
export const DETALLES_MAX_BYTES = 12_000;

const DIA = 86_400_000;

export const AREA_PLAN_LABEL: Record<AreaPlan, string> = {
  DISENO: 'Diseño',
  AUDIOVISUAL: 'Audiovisual',
  REDES: 'Redes',
  MARKETING: 'Marketing',
  RRHH: 'RR. HH.',
  VENTAS: 'Ventas',
  SISTEMAS: 'Sistemas',
  SEO: 'SEO',
};

export const ESTADO_PLAN_LABEL: Record<EstadoPlan | 'ATRASADO', string> = {
  EN_ESPERA: 'En espera',
  PROGRAMADO: 'Programado',
  ATRASADO: 'Envío atrasado',
  ENVIADO: 'Enviado',
};

/** La capa del Calendario donde caen los eventos de cada área: los códigos coinciden con los del área. */
export const TIPO_EVENTO_DE_AREA: Record<AreaPlan, TipoEvento> = {
  DISENO: 'DISENO',
  AUDIOVISUAL: 'AUDIOVISUAL',
  REDES: 'REDES',
  MARKETING: 'MARKETING',
  RRHH: 'RRHH',
  VENTAS: 'VENTAS',
  SISTEMAS: 'SISTEMAS',
  SEO: 'SEO',
};

/** Texto opcional: en blanco = nulo (como los triggers de Postgres). */
const limpio = (v: string | null | undefined) => (v?.trim() ? v.trim() : null);

export const textoActividades = (n: number) => `${n} ${n === 1 ? 'actividad' : 'actividades'}`;
export const textoTareas = (n: number) => `${n} ${n === 1 ? 'tarea' : 'tareas'}`;
export const textoFechas = (n: number) => `${n} ${n === 1 ? 'fecha' : 'fechas'}`;

/** «3 tareas y 2 fechas», «1 tarea», «2 fechas». Con las dos en cero, cadena vacía. */
export const textoTareasYFechas = (tareas: number, fechas: number): string =>
  [tareas > 0 ? textoTareas(tareas) : '', fechas > 0 ? textoFechas(fechas) : ''].filter(Boolean).join(' y ');

// ── ¿Tarea o solo fecha? (0013) ─────────────────────────────────────────────

/** Las áreas con tablero de tareas: sus actividades pueden llegar como tarea. */
export const TABLERO_DE_AREA: Partial<Record<AreaPlan, TaskArea>> = { DISENO: 'DISENO', AUDIOVISUAL: 'AUDIOVISUAL', SISTEMAS: 'SISTEMAS', SEO: 'SEO' };

export const areaConTablero = (area: AreaPlan): boolean => !!TABLERO_DE_AREA[area];

/** ¿Esta actividad llega como tarea? Solo en áreas con tablero, y salvo que se haya marcado «solo fecha». */
export const esTareaDeActividad = (area: AreaPlan, a: Pick<CalPlanItem, 'es_tarea'>): boolean => areaConTablero(area) && a.es_tarea !== false;

// ── ¿Publicación o solo fecha? (0020) ───────────────────────────────────────

/** Las áreas cuyas actividades pueden llegar como publicación: Redes. */
export const areaCreaPublicaciones = (area: AreaPlan): boolean => area === 'REDES';

/** ¿Esta actividad llega como publicación de Redes? Solo en Redes, y salvo que se haya marcado «solo fecha». */
export const esPublicacionDeActividad = (area: AreaPlan, a: Pick<CalPlanItem, 'es_tarea'>): boolean => areaCreaPublicaciones(area) && a.es_tarea !== false;

/** ¿Llega como algo propio del área (una tarea o una publicación) en vez de como un evento del Calendario? */
export const llegaComoElemento = (area: AreaPlan, a: Pick<CalPlanItem, 'es_tarea'>): boolean => esTareaDeActividad(area, a) || esPublicacionDeActividad(area, a);

/** Lo que crea el envío en el área: tareas en el tablero, videos (el tablero de Audiovisual) o publicaciones en Redes. */
export type Elemento = 'tarea' | 'video' | 'publicacion';
export const elementoDeArea = (area: AreaPlan): Elemento => (areaCreaPublicaciones(area) ? 'publicacion' : area === 'AUDIOVISUAL' ? 'video' : 'tarea');

export const textoPublicaciones = (n: number) => `${n} ${n === 1 ? 'publicación' : 'publicaciones'}`;
export const textoVideos = (n: number) => `${n} ${n === 1 ? 'video' : 'videos'}`;
/** «3 tareas», «2 videos», «1 publicación»… según lo que cree el área. */
export const textoElementos = (n: number, e: Elemento) => (e === 'publicacion' ? textoPublicaciones(n) : e === 'video' ? textoVideos(n) : textoTareas(n));
/** «3 publicaciones y 2 fechas». Con las dos en cero, cadena vacía. */
export const textoElementosYFechas = (n: number, fechas: number, e: Elemento): string =>
  [n > 0 ? textoElementos(n, e) : '', fechas > 0 ? textoFechas(fechas) : ''].filter(Boolean).join(' y ');

// ── El mes del calendario ───────────────────────────────────────────────────

export const RE_PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/;

/** `YYYY-MM` del día `d` (hora local). */
export function periodoDe(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Primer día del mes (hora local, medianoche). */
export function inicioDelPeriodo(periodo: string): Date {
  const [y, m] = periodo.split('-').map(Number);
  return new Date(y, (m || 1) - 1, 1);
}

/** El mes `n` meses después (o antes, si es negativo). */
export function sumarPeriodos(periodo: string, n: number): string {
  const i = inicioDelPeriodo(periodo);
  return periodoDe(new Date(i.getFullYear(), i.getMonth() + n, 1));
}

/** ¿La fecha cae dentro del mes del calendario? Solo lo usa la pantalla (la base no lo exige). */
export const dentroDelMes = (periodo: string, iso: string | Date): boolean => periodoDe(new Date(iso)) === periodo;

// ── Validación (espejo de los CHECK y del guard) ────────────────────────────

export function validarPlan(i: { nombre?: string; descripcion?: string | null; area?: string; periodo?: string; color?: number }): string | null {
  const n = (i.nombre ?? '').trim();
  if (!n) return 'Ponle un nombre al calendario.';
  if (n.length > PLAN_NOMBRE_MAX) return `El nombre admite hasta ${PLAN_NOMBRE_MAX} caracteres.`;
  if ((i.descripcion ?? '').trim().length > PLAN_DESCRIPCION_MAX) return `La descripción admite hasta ${PLAN_DESCRIPCION_MAX} caracteres.`;
  if (!i.area || !(AREAS_PLAN as readonly string[]).includes(i.area)) return 'Elige el área que recibirá el calendario.';
  if (!i.periodo || !RE_PERIODO.test(i.periodo)) return 'Elige el mes del calendario.';
  if (i.color !== undefined && (!Number.isInteger(i.color) || i.color < 0 || i.color >= COLORES_PLAN)) return 'El color no es válido.';
  return null;
}

export function validarActividad(i: { titulo?: string; descripcion?: string | null; fecha_inicio?: string; fecha_fin?: string; detalles?: unknown }): string | null {
  if (i.detalles !== undefined) {
    if (!i.detalles || typeof i.detalles !== 'object' || Array.isArray(i.detalles)) return 'Las opciones de la actividad no son válidas.';
    if (new TextEncoder().encode(JSON.stringify(i.detalles)).length > DETALLES_MAX_BYTES) return 'Las opciones de la actividad son demasiado largas: quita algún enlace o acorta textos.';
  }
  const t = (i.titulo ?? '').trim();
  if (!t) return 'Escribe qué actividad es.';
  if (t.length > ACTIVIDAD_TITULO_MAX) return `El título admite hasta ${ACTIVIDAD_TITULO_MAX} caracteres.`;
  if ((i.descripcion ?? '').trim().length > ACTIVIDAD_DESCRIPCION_MAX) return `El detalle admite hasta ${ACTIVIDAD_DESCRIPCION_MAX} caracteres.`;
  const ini = i.fecha_inicio ? Date.parse(i.fecha_inicio) : NaN;
  const fin = i.fecha_fin ? Date.parse(i.fecha_fin) : NaN;
  if (Number.isNaN(ini)) return 'Elige cuándo empieza.';
  if (Number.isNaN(fin)) return 'Elige cuándo termina.';
  if (fin <= ini) return 'El fin debe ser posterior al inicio.';
  if (fin - ini > ACTIVIDAD_DURACION_MAX_MS) return 'Una actividad dura hasta 31 días. Divídela en varias.';
  return null;
}

export type Cambio<T> = { ok: true; valor: T } | { ok: false; error: string };

// ── Calendario: crear y editar (espejo de `trg_cal_planes_guard`) ───────────

/** Toda persona entra «en espera» y sin envío, venga lo que venga del cliente. */
export function crearPlan(input: NewCalPlan, autor: string, id: string, ahora: string): CalPlan {
  return {
    id,
    nombre: input.nombre.trim(),
    descripcion: limpio(input.descripcion),
    area: input.area,
    periodo: input.periodo,
    color: input.color,
    estado: 'EN_ESPERA',
    programado_para: null,
    enviado_en: null,
    enviado_por: null,
    error_envio: null,
    creado_por: autor,
    creado_en: ahora,
    actualizado_en: ahora,
  };
}

export const MENSAJE_SOLO_EN_ESPERA = 'Solo se edita un calendario que está en espera (quita la programación o retíralo primero).';
export const MENSAJE_ACTIVIDADES_SOLO_EN_ESPERA = 'Solo se editan las actividades de un calendario en espera (quita la programación o retíralo primero).';
export const MENSAJE_PLAN_ENVIADO_NO_SE_BORRA = 'Un calendario enviado no se borra: primero retíralo del Calendario.';

/** Solo un calendario en espera se edita (él y sus actividades). */
export const puedeEditarPlan = (p: Pick<CalPlan, 'estado'>): boolean => p.estado === 'EN_ESPERA';
/** Uno enviado no se borra: primero se retira del Calendario. */
export const puedeBorrarPlan = (p: Pick<CalPlan, 'estado'>): boolean => p.estado !== 'ENVIADO';

/** Lo único que una persona cambia de un calendario: nombre, descripción y color. */
export function aplicarCambioPlan(previo: CalPlan, patch: CalPlanPatch, ahora: string): Cambio<CalPlan> {
  if (!puedeEditarPlan(previo)) return { ok: false, error: MENSAJE_SOLO_EN_ESPERA };
  const siguiente: CalPlan = {
    ...previo,
    nombre: patch.nombre !== undefined ? patch.nombre.trim() : previo.nombre,
    descripcion: patch.descripcion !== undefined ? limpio(patch.descripcion) : previo.descripcion,
    color: patch.color !== undefined ? patch.color : previo.color,
    actualizado_en: ahora,
  };
  const err = validarPlan(siguiente);
  return err ? { ok: false, error: err } : { ok: true, valor: siguiente };
}

// ── Actividades (espejo de `trg_cal_plan_items_guard`) ──────────────────────

export function crearActividad(input: NewCalPlanItem, id: string, ahora: string): CalPlanItem {
  return {
    id,
    plan_id: input.plan_id,
    titulo: input.titulo.trim(),
    descripcion: limpio(input.descripcion),
    fecha_inicio: input.fecha_inicio,
    fecha_fin: input.fecha_fin,
    creado_en: ahora,
    detalles: input.detalles ?? {},
    es_tarea: input.es_tarea ?? true,
  };
}

export function aplicarCambioActividad(previa: CalPlanItem, patch: CalPlanItemPatch): Cambio<CalPlanItem> {
  const siguiente: CalPlanItem = {
    ...previa,
    titulo: patch.titulo !== undefined ? patch.titulo.trim() : previa.titulo,
    descripcion: patch.descripcion !== undefined ? limpio(patch.descripcion) : previa.descripcion,
    fecha_inicio: patch.fecha_inicio ?? previa.fecha_inicio,
    fecha_fin: patch.fecha_fin ?? previa.fecha_fin,
    detalles: patch.detalles ?? previa.detalles ?? {},
    es_tarea: patch.es_tarea ?? previa.es_tarea ?? true,
  };
  const err = validarActividad(siguiente);
  return err ? { ok: false, error: err } : { ok: true, valor: siguiente };
}

// ── Enviar, programar, quitar la programación y retirar ─────────────────────

/** ¿Hay algo que impida enviar o programar? (espejo de las comprobaciones de `cal__enviar` y `plan_programar`). */
export function motivoNoEnviable(plan: Pick<CalPlan, 'estado'>, actividades: number): string | null {
  if (plan.estado === 'ENVIADO') return 'Ese calendario ya se envió.';
  if (actividades === 0) return 'El calendario no tiene actividades: agrega al menos una antes de enviarlo.';
  return null;
}

/** La fecha de envío debe ser futura y no pasar de 400 días (espejo de `plan_programar`). */
export function validarProgramacion(cuando: string | Date | null | undefined, ahora: Date): string | null {
  const t = cuando ? new Date(cuando).getTime() : NaN;
  if (Number.isNaN(t)) return 'Elige la fecha y la hora del envío.';
  if (t <= ahora.getTime()) return 'La fecha de envío debe ser futura (para enviar ya, usa «Enviar ahora»).';
  if (t > ahora.getTime() + PROGRAMAR_MAX_DIAS * DIA) return `La fecha de envío es demasiado lejana (máximo ${PROGRAMAR_MAX_DIAS} días).`;
  return null;
}

export function programarPlan(plan: CalPlan, cuando: string, actividades: number, ahora: Date, ahoraIso: string): Cambio<CalPlan> {
  const imp = motivoNoEnviable(plan, actividades);
  if (imp) return { ok: false, error: imp.replace('enviarlo', 'programarlo') };
  const err = validarProgramacion(cuando, ahora);
  if (err) return { ok: false, error: err };
  return { ok: true, valor: { ...plan, estado: 'PROGRAMADO', programado_para: new Date(cuando).toISOString(), error_envio: null, actualizado_en: ahoraIso } };
}

export function quitarProgramacion(plan: CalPlan, ahoraIso: string): Cambio<CalPlan> {
  if (plan.estado !== 'PROGRAMADO') return { ok: false, error: 'Ese calendario no está programado.' };
  return { ok: true, valor: { ...plan, estado: 'EN_ESPERA', programado_para: null, actualizado_en: ahoraIso } };
}

export function marcarEnviado(plan: CalPlan, actor: string, ahoraIso: string): CalPlan {
  return { ...plan, estado: 'ENVIADO', enviado_en: ahoraIso, enviado_por: actor, error_envio: null, actualizado_en: ahoraIso };
}

export function marcarRetirado(plan: CalPlan, ahoraIso: string): Cambio<CalPlan> {
  if (plan.estado !== 'ENVIADO') return { ok: false, error: 'Ese calendario no se ha enviado.' };
  return { ok: true, valor: { ...plan, estado: 'EN_ESPERA', programado_para: null, enviado_en: null, enviado_por: null, error_envio: null, actualizado_en: ahoraIso } };
}

/** Espejo del cuerpo de `plan_enviar_vencidos` cuando un envío falla: vuelve a «en espera» con el motivo. */
export function marcarFalloEnvio(plan: CalPlan, motivo: string, ahoraIso: string): CalPlan {
  return { ...plan, estado: 'EN_ESPERA', programado_para: null, error_envio: motivo.slice(0, 300), actualizado_en: ahoraIso };
}

/** Los calendarios programados cuya fecha ya llegó, del más antiguo al más reciente (lo que toma el cron). */
export const vencidos = (planes: CalPlan[], ahora: Date): CalPlan[] =>
  planes
    .filter((p) => p.estado === 'PROGRAMADO' && !!p.programado_para && Date.parse(p.programado_para) <= ahora.getTime())
    .sort((a, b) => Date.parse(a.programado_para!) - Date.parse(b.programado_para!));

const enOrden = (actividades: CalPlanItem[], planId: string) =>
  actividades.filter((a) => a.plan_id === planId).sort((a, b) => Date.parse(a.fecha_inicio) - Date.parse(b.fecha_inicio) || a.creado_en.localeCompare(b.creado_en));

/**
 * Espejo del `insert` de eventos de `cal__enviar`: un evento por actividad que NO es tarea (visibilidad AREA, capa del área, creado
 * por quien envía) y una fila de acceso con el rol del área en solo lectura. Salen en orden de fecha.
 */
export function eventosDelPlan(
  plan: CalPlan,
  actividades: CalPlanItem[],
  actor: string,
  ahoraIso: string,
  id: () => string,
): { eventos: CalendarEvent[]; acceso: CalendarEventAccess[] } {
  const eventos: CalendarEvent[] = [];
  const acceso: CalendarEventAccess[] = [];
  for (const a of enOrden(actividades, plan.id)) {
    if (llegaComoElemento(plan.area, a)) continue;
    const evId = id();
    eventos.push({
      id: evId,
      titulo: a.titulo,
      descripcion: a.descripcion,
      tipo_evento: TIPO_EVENTO_DE_AREA[plan.area],
      fecha_inicio: a.fecha_inicio,
      fecha_fin: a.fecha_fin,
      creado_por: actor,
      visibilidad: 'AREA',
      creado_en: ahoraIso,
      plan_id: plan.id,
      detalles: a.detalles ?? {},
    });
    acceso.push({ id: id(), event_id: evId, user_id: null, rol_permitido: plan.area, nivel_acceso: 'LECTURA' });
  }
  return { eventos, acceso };
}

/**
 * Espejo del `insert` de tareas de `cal__enviar`: una tarea «Pendiente» por actividad marcada como tarea, con las opciones de la
 * actividad. Quien envía figura como creador; el responsable solo se asigna si su cuenta sigue activa. Una actividad cuya tarea de un
 * envío anterior sigue en el tablero no se duplica (cuenta como «conservada»).
 */
export function tareasDelPlan(
  plan: CalPlan,
  actividades: CalPlanItem[],
  actor: string,
  ahoraIso: string,
  id: () => string,
  contexto: { perfiles: Profile[]; tareas: Pick<Task, 'plan_item_id'>[] },
): { tareas: Task[]; conservadas: number } {
  const area = TABLERO_DE_AREA[plan.area];
  const tareas: Task[] = [];
  let conservadas = 0;
  if (!area) return { tareas, conservadas };
  const yaEnTablero = new Set(contexto.tareas.map((t) => t.plan_item_id).filter(Boolean));
  const activas = new Set(contexto.perfiles.filter((p) => p.activo).map((p) => p.id));
  for (const a of enOrden(actividades, plan.id)) {
    if (!esTareaDeActividad(plan.area, a)) continue;
    if (yaEnTablero.has(a.id)) {
      conservadas += 1;
      continue;
    }
    const d = sanearDetalles(plan.area, a.detalles);
    const meta: TaskMeta = {};
    if (area === 'DISENO') {
      if (d.formato) meta.formato = d.formato;
      if (d.enlaces) meta.entregables = d.enlaces;
    } else if (area === 'AUDIOVISUAL') {
      // Los enlaces que pone Dirección son apoyo, no el material final: van a «recursos».
      const video: DatosVideo = { fase: 'GUION' };
      if (d.tipo_video) video.tipo = d.tipo_video;
      if (d.voz) video.voz = d.voz;
      if (d.duracion) video.duracion = d.duracion;
      const redesVideo = Array.isArray(d.red_social) ? d.red_social : d.red_social ? [d.red_social] : [];
      if (redesVideo.length) video.redes = redesVideo;
      if (d.grabacion_en) video.grabacion_en = d.grabacion_en;
      if (d.persona) video.persona = d.persona;
      if (d.enlaces) video.recursos = d.enlaces.map((e) => ({ titulo: e.titulo, url: e.url, tipo: 'REFERENCIA' as const }));
      if (d.formato) meta.formato = d.formato;
      meta.video = video;
    } else if (area === 'SISTEMAS') {
      meta.categoria = d.categoria ?? 'MANTENIMIENTO';
      if (d.activo_id) meta.activo_id = d.activo_id;
    }
    tareas.push({
      id: id(),
      area,
      titulo: a.titulo,
      descripcion: a.descripcion,
      estado: 'PENDIENTE',
      prioridad: d.prioridad ?? 'MEDIA',
      creado_por: actor,
      asignado_a: d.responsable_id && activas.has(d.responsable_id) ? d.responsable_id : null,
      fecha_inicio: a.fecha_inicio,
      fecha_limite: a.fecha_fin,
      etiquetas: d.etiquetas ?? [],
      metadata_json: meta,
      creado_en: ahoraIso,
      actualizado_en: ahoraIso,
      plan_id: plan.id,
      plan_item_id: a.id,
    });
  }
  return { tareas, conservadas };
}

/**
 * Espejo del `insert` de publicaciones de `cal__enviar` (0020): una publicación en «Idea» por actividad de Redes marcada como
 * publicación. Redes, formato y pilar salen de las opciones de la actividad (sin redes válidas, Instagram); el copy es el detalle; la
 * fecha de publicación es el inicio. El responsable es el de la actividad si su cuenta sigue activa y, si no, quien envía. Una actividad
 * cuya publicación de un envío anterior sigue viva no se duplica (cuenta como «conservada»).
 */
export function publicacionesDelPlan(
  plan: CalPlan,
  actividades: CalPlanItem[],
  actor: string,
  ahoraIso: string,
  id: () => string,
  contexto: { perfiles: Profile[]; posts: Pick<SocialPost, 'plan_item_id'>[] },
): { publicaciones: SocialPost[]; conservadas: number } {
  const publicaciones: SocialPost[] = [];
  let conservadas = 0;
  if (!areaCreaPublicaciones(plan.area)) return { publicaciones, conservadas };
  const yaCreadas = new Set(contexto.posts.map((p) => p.plan_item_id).filter(Boolean));
  const activas = new Set(contexto.perfiles.filter((p) => p.activo).map((p) => p.id));
  for (const a of enOrden(actividades, plan.id)) {
    if (!esPublicacionDeActividad(plan.area, a)) continue;
    if (yaCreadas.has(a.id)) {
      conservadas += 1;
      continue;
    }
    const d = sanearDetalles(plan.area, a.detalles);
    const marcadas = Array.isArray(d.red_social) ? d.red_social : d.red_social ? [d.red_social] : [];
    const redes: RedSocial[] = marcadas.length ? marcadas : ['INSTAGRAM'];
    publicaciones.push({
      id: id(),
      task_id_relacionada: null,
      red_social: redes[0],
      redes,
      titulo: a.titulo,
      formato: d.formato ?? null,
      pilar_contenido: d.pilar ?? null,
      copy: a.descripcion ?? '',
      fecha_publicacion: a.fecha_inicio,
      estado: 'IDEA',
      responsable_id: d.responsable_id && activas.has(d.responsable_id) ? d.responsable_id : actor,
      creado_en: ahoraIso,
      plan_id: plan.id,
      plan_item_id: a.id,
    });
  }
  return { publicaciones, conservadas };
}

/**
 * Espejo del `delete` de publicaciones de `plan_retirar`: las de ese calendario que siguen como nacieron — en «Idea», sin diseño
 * pedido (`task_id_relacionada`) y sin que ninguna tarea de Diseño la haya enlazado (`metadata_json.social_post_id`).
 */
export function postsQueSeRetiran(planId: string, posts: SocialPost[], tareas: Pick<Task, 'metadata_json'>[]): string[] {
  const enlazadas = new Set(tareas.map((t) => t.metadata_json?.social_post_id).filter(Boolean));
  return posts.filter((p) => p.plan_id === planId && p.estado === 'IDEA' && !p.task_id_relacionada && !enlazadas.has(p.id)).map((p) => p.id);
}

/** Un video «Pendiente» que ya se movió de guion, tiene guion escrito o material final no está «sin empezar». */
const videoEmpezado = (t: Pick<Task, 'area' | 'metadata_json'>): boolean =>
  t.area === 'AUDIOVISUAL' &&
  ((t.metadata_json.video?.fase ?? 'GUION') !== 'GUION' || !!t.metadata_json.video?.guion?.trim() || (t.metadata_json.entregables?.length ?? 0) > 0);

/** Espejo del `delete` de tareas de `plan_retirar`: las de ese calendario que nadie ha empezado («Pendiente» y sin comentarios). */
export function tareasQueSeRetiran(planId: string, tareas: Task[], comentarios: { task_id: string }[]): string[] {
  const conComentarios = new Set(comentarios.map((c) => c.task_id));
  return tareas.filter((t) => t.plan_id === planId && t.estado === 'PENDIENTE' && !conComentarios.has(t.id) && !videoEmpezado(t)).map((t) => t.id);
}

// ── Lo que se ve ────────────────────────────────────────────────────────────

/** El estado que se muestra: un programado cuya fecha ya pasó figura «atrasado» (nadie lo envió: p. ej. el cron no está activo). */
export const estadoVisible = (p: Pick<CalPlan, 'estado' | 'programado_para'>, ahora: Date): EstadoPlan | 'ATRASADO' =>
  p.estado === 'PROGRAMADO' && !!p.programado_para && Date.parse(p.programado_para) <= ahora.getTime() ? 'ATRASADO' : p.estado;

/** Por área (en el orden de siempre), luego el mes más reciente primero y, a igual mes, el más antiguo primero. */
export function ordenarPlanes(planes: CalPlan[]): CalPlan[] {
  return [...planes].sort(
    (a, b) =>
      AREAS_PLAN.indexOf(a.area) - AREAS_PLAN.indexOf(b.area) || b.periodo.localeCompare(a.periodo) || a.creado_en.localeCompare(b.creado_en),
  );
}

export interface GrupoArea {
  area: AreaPlan;
  planes: CalPlan[];
}

/** Los calendarios agrupados por área; las áreas sin calendarios no salen. */
export function agruparPorArea(planes: CalPlan[]): GrupoArea[] {
  const orden = ordenarPlanes(planes);
  return AREAS_PLAN.map((area) => ({ area, planes: orden.filter((p) => p.area === area) })).filter((g) => g.planes.length > 0);
}

/** El primer color de capa que no usa otro calendario de la misma área (si están todos, se recicla). */
export function colorLibre(planes: Pick<CalPlan, 'area' | 'color'>[], area: AreaPlan): number {
  const usados = new Set(planes.filter((p) => p.area === area).map((p) => p.color));
  for (let c = 0; c < COLORES_PLAN; c++) if (!usados.has(c)) return c;
  return planes.filter((p) => p.area === area).length % COLORES_PLAN;
}

export interface ResumenPlan {
  total: number;
  primera: string | null;
  ultima: string | null;
  /** Días distintos con al menos una actividad. */
  dias: number;
}

export function resumenPlan(actividades: Pick<CalPlanItem, 'fecha_inicio'>[]): ResumenPlan {
  if (actividades.length === 0) return { total: 0, primera: null, ultima: null, dias: 0 };
  const orden = actividades.map((a) => a.fecha_inicio).sort((a, b) => Date.parse(a) - Date.parse(b));
  const dias = new Set(orden.map((iso) => new Date(iso).toDateString()));
  return { total: actividades.length, primera: orden[0], ultima: orden[orden.length - 1], dias: dias.size };
}

/** Las actividades de un calendario, por fecha. */
export const actividadesDe = (actividades: CalPlanItem[], planId: string): CalPlanItem[] =>
  actividades.filter((a) => a.plan_id === planId).sort((a, b) => Date.parse(a.fecha_inicio) - Date.parse(b.fecha_inicio) || a.creado_en.localeCompare(b.creado_en));
