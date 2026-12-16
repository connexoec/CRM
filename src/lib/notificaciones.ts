import { canDo, conAprobacionDeDireccion, tieneRol } from '@/lib/permissions';
import { fmtDay, fmtMonthYear, parseDia } from '@/lib/format';
import { ESTADO_TAREA_LABEL, ESTADO_TAREA_SEO_LABEL, ESTADO_TAREA_SISTEMAS_LABEL, ESTADO_TAREA_VIDEO_LABEL, MODULO_LABEL } from '@/lib/labels';
import { AREA_PLAN_LABEL, inicioDelPeriodo, TABLERO_DE_AREA, textoActividades, textoElementosYFechas, textoTareasYFechas } from '@/lib/planes';
import type {
  CalPlan,
  Campaign,
  DatosNotificacion,
  EntidadNotificacion,
  ModulePermission,
  Notificacion,
  Profile,
  SocialPost,
  Task,
  TaskArea,
  TaskEstado,
  TipoNotificacion,
  UserTask,
} from '@/types/domain';

/**
 * Lógica pura de las notificaciones (la campana). Las reglas son LAS MISMAS que imponen los triggers de
 * `supabase/migrations/0009_hub_notificaciones.sql` y las que espeja la demo (`demoRepo.ts`). Si cambias una, cámbiala
 * en los tres sitios. La cabecera de la migración tiene la tabla completa de «qué avisa a quién»; el aviso de cambio de fecha
 * está en la 0014.
 *
 * Reglas comunes: nunca se avisa a quien hizo el cambio; solo a cuentas activas; y, en Diseño/Sistemas, solo a quien
 * puede VER esa área (Dirección General siempre).
 */

export const TITULO_AVISO_MAX = 200;
export const FRAGMENTO_MAX = 160;
export const MENCIONES_MAX = 10;
export const DIAS_CONSERVAR_LEIDOS = 60;
/** Un aviso nuevo solo interrumpe (toast / navegador) si nació hace poco: al entrar no se anuncia lo que ya estaba. */
export const VENTANA_AVISO_MS = 10 * 60_000;
/** Los estados de un requerimiento que importan a la otra parte; «pendiente» y «en curso» no interrumpen. */
export const ESTADOS_QUE_AVISAN: readonly TaskEstado[] = ['EN_REVISION', 'AJUSTES', 'APROBADO'];

const DIA = 86_400_000;

/** Igual que `notif__recortar` en SQL: si se pasa, corta y añade «…» dentro del máximo. */
export const recortar = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1)}…` : t);

const plano = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ── Quién genera qué ────────────────────────────────────────────────────────

/** Un aviso por crear (todavía sin id ni fecha). */
export interface NuevoAviso {
  user_id: string;
  tipo: TipoNotificacion;
  entidad_tipo: EntidadNotificacion;
  entidad_id: string;
  actor_id: string | null;
  datos: DatosNotificacion;
}

const aviso = (
  user_id: string,
  tipo: TipoNotificacion,
  entidad_tipo: EntidadNotificacion,
  entidad_id: string,
  actor_id: string | null,
  datos: DatosNotificacion,
): NuevoAviso => ({ user_id, tipo, entidad_tipo, entidad_id, actor_id, datos });

/** Espejo de `notif__ve_area`: ¿esta persona (activa) puede VER el área? Dirección General siempre. */
export const veArea = (p: Profile | null | undefined, permisos: ModulePermission[], area: TaskArea): boolean => !!p && canDo(p, permisos, area, 'ver');

/**
 * Espejo de `notif__ve_tarea_creador`: ¿la persona que creó el requerimiento lo ve? En Sistemas siempre (es su solicitud: la
 * migración 0010 le deja leerla aunque no tenga permiso en el módulo); en las demás áreas, solo si ve el área.
 */
export const veTareaCreador = (p: Profile | null | undefined, permisos: ModulePermission[], area: TaskArea): boolean =>
  veArea(p, permisos, area) || (area === 'SISTEMAS' && !!p && p.activo);

export interface AvisosDeMiTarea {
  crear: NuevoAviso[];
  /** Si no es nulo: se retiran los avisos de esa tarea que pertenezcan a alguien fuera de esta lista (ya no la ve). */
  retirarSalvo: string[] | null;
}

/**
 * Espejo de `trg_user_tasks_notif` («Mi espacio»). `previa` es `null` al crear. `actor` es quien hace el cambio.
 * Las tareas personales no avisan a nadie. El cambio de fecha (`trg_user_tasks_notif_fecha`, 0014) también sale de aquí: en una
 * tarea asignada la fecha solo la puede cambiar Dirección General.
 */
export function avisosDeMiTarea(previa: UserTask | null, nueva: UserTask, actor: string | null): AvisosDeMiTarea {
  const datos: DatosNotificacion = { titulo: recortar(nueva.titulo, TITULO_AVISO_MAX), ...(nueva.tipo === 'INFORME' ? { informe: true } : {}) };
  const nuevo = (user: string, tipo: TipoNotificacion, por: string | null) => aviso(user, tipo, 'MI_TAREA', nueva.id, por, datos);

  if (nueva.creado_por === nueva.asignado_a) {
    // Dejó de ser asignada: los avisos de quien ya no la ve se retiran.
    return { crear: [], retirarSalvo: previa && previa.creado_por !== previa.asignado_a ? [nueva.creado_por] : null };
  }
  if (!previa) return { crear: [nuevo(nueva.asignado_a, 'TAREA_ASIGNADA', nueva.creado_por)], retirarSalvo: null };

  const crear: NuevoAviso[] = [];
  let retirarSalvo: string[] | null = null;
  if (nueva.asignado_a !== previa.asignado_a) {
    retirarSalvo = [nueva.creado_por, nueva.asignado_a];
    crear.push(nuevo(nueva.asignado_a, 'TAREA_ASIGNADA', actor));
  }
  if (nueva.estado === 'HECHA' && previa.estado !== 'HECHA') crear.push(nuevo(nueva.creado_por, 'TAREA_COMPLETADA', actor));
  if (nueva.fecha_limite !== previa.fecha_limite && nueva.asignado_a === previa.asignado_a && nueva.estado !== 'HECHA') {
    crear.push(aviso(nueva.asignado_a, 'FECHA_CAMBIADA', 'MI_TAREA', nueva.id, actor, { ...datos, campo: 'ENTREGA', fecha: nueva.fecha_limite }));
  }
  return { crear, retirarSalvo };
}

/** Espejo de `trg_user_task_comments_notif`: quien creó la tarea y quien la recibió (menos quien comenta). */
export function avisosDeComentarioMiTarea(t: UserTask, autor: string, contenido: string): NuevoAviso[] {
  const datos: DatosNotificacion = { titulo: recortar(t.titulo, TITULO_AVISO_MAX), fragmento: recortar(contenido, FRAGMENTO_MAX) };
  const para = t.asignado_a !== t.creado_por ? [t.creado_por, t.asignado_a] : [t.creado_por];
  return para.map((u) => aviso(u, 'TAREA_COMENTARIO', 'MI_TAREA', t.id, autor, datos));
}

/** Cada cuenta activa de Dirección General, menos quien hizo el cambio. */
const direccion = (perfiles: Profile[], actor: string | null) => perfiles.filter((p) => p.activo && p.rol_principal === 'CEO' && p.id !== actor);

/**
 * Espejo de `trg_tasks_notif` (tableros de área) y de `trg_tasks_notif_aprobar` (0018 y 0025). `previa` es `null` al crear.
 *  · Al crear con responsable: se le avisa. Sin responsable: a quienes pueden editar el área (menos Dirección General).
 *  · Al cambiar de responsable: a la persona nueva.
 *  · Al pasar a revisión, ajustes o aprobado: a quien lo creó y a quien lo tiene.
 *  · Un DISEÑO o un VIDEO que pasa a revisión pide aprobación a cada CEO; ese aviso reemplaza al corriente.
 */
export function avisosDeTarea(previa: Task | null, nueva: Task, actor: string | null, perfiles: Profile[], permisos: ModulePermission[]): NuevoAviso[] {
  const normales = avisosNormalesDeTarea(previa, nueva, actor, perfiles, permisos);
  if (!conAprobacionDeDireccion(nueva.area) || nueva.estado !== 'EN_REVISION' || previa?.estado === 'EN_REVISION') return normales;
  const por = previa ? actor : nueva.creado_por;
  const datos: DatosNotificacion = { titulo: recortar(nueva.titulo, TITULO_AVISO_MAX), area: nueva.area, estado: nueva.estado, aprobar: true };
  const pedidos = direccion(perfiles, por).map((p) => aviso(p.id, 'REQ_ESTADO', 'TAREA', nueva.id, por, datos));
  const reemplazado = (a: NuevoAviso) => a.tipo === 'REQ_ESTADO' && pedidos.some((x) => x.user_id === a.user_id);
  return [...normales.filter((a) => !reemplazado(a)), ...pedidos];
}

/** Espejo de `trg_campaigns_notif_aprobar` (0018): una campaña que pasa a «pendiente de aprobación» avisa a Dirección General. */
export function avisosDeCampana(
  previa: Pick<Campaign, 'estado'>,
  nueva: Pick<Campaign, 'id' | 'nombre' | 'estado'>,
  actor: string | null,
  perfiles: Profile[],
): NuevoAviso[] {
  if (nueva.estado !== 'PENDIENTE_APROBACION' || previa.estado === 'PENDIENTE_APROBACION') return [];
  const datos: DatosNotificacion = { titulo: recortar(nueva.nombre, TITULO_AVISO_MAX), aprobar: true };
  return direccion(perfiles, actor).map((p) => aviso(p.id, 'REQ_ESTADO', 'CAMPANA', nueva.id, actor, datos));
}

/** Al salir de revisión (o de «pendiente de aprobación») se retiran los pedidos de aprobación que nadie abrió. */
export const sinPedidosDeAprobacion = (lista: Notificacion[], entidadId: string): Notificacion[] =>
  lista.filter((n) => !(n.entidad_id === entidadId && !n.leido_en && n.datos.aprobar));

function avisosNormalesDeTarea(previa: Task | null, nueva: Task, actor: string | null, perfiles: Profile[], permisos: ModulePermission[]): NuevoAviso[] {
  const base: DatosNotificacion = { titulo: recortar(nueva.titulo, TITULO_AVISO_MAX), area: nueva.area };
  const ve = (id: string | null) => !!id && veArea(perfiles.find((p) => p.id === id), permisos, nueva.area);
  const nuevo = (user: string, tipo: TipoNotificacion, por: string | null, datos: DatosNotificacion = base) =>
    aviso(user, tipo, 'TAREA', nueva.id, por, datos);
  const out: NuevoAviso[] = [];

  if (!previa) {
    if (nueva.asignado_a) {
      if (ve(nueva.asignado_a)) out.push(nuevo(nueva.asignado_a, 'REQ_ASIGNADO', nueva.creado_por));
      return out;
    }
    for (const p of perfiles) {
      if (!p.activo || p.rol_principal === 'CEO') continue;
      const mp = permisos.find((x) => x.user_id === p.id && x.modulo === nueva.area);
      if (mp?.puede_ver && mp.puede_editar) out.push(nuevo(p.id, 'REQ_NUEVO', nueva.creado_por));
    }
    return out;
  }

  if (nueva.asignado_a && nueva.asignado_a !== previa.asignado_a && ve(nueva.asignado_a)) {
    out.push(nuevo(nueva.asignado_a, 'REQ_ASIGNADO', actor));
  }
  if (nueva.estado !== previa.estado && ESTADOS_QUE_AVISAN.includes(nueva.estado)) {
    const datos: DatosNotificacion = { ...base, estado: nueva.estado };
    if (veTareaCreador(perfiles.find((p) => p.id === nueva.creado_por), permisos, nueva.area)) out.push(nuevo(nueva.creado_por, 'REQ_ESTADO', actor, datos));
    if (nueva.asignado_a !== nueva.creado_por && ve(nueva.asignado_a)) out.push(nuevo(nueva.asignado_a!, 'REQ_ESTADO', actor, datos));
  }
  return out;
}

/**
 * Espejo de `trg_tasks_notif_fecha` (0014): Dirección General cambia, pone o quita la fecha de una tarea sin aprobar. Avisa a quien
 * la tiene y a quien la creó; si no tiene responsable, además a quienes pueden editar el área. Quien la recibe en ese mismo cambio ya
 * tiene su aviso de asignación.
 */
export function avisosDeFechaTarea(previa: Task, nueva: Task, actor: string | null, perfiles: Profile[], permisos: ModulePermission[]): NuevoAviso[] {
  const instante = (v: string | null | undefined) => (v ? new Date(v).getTime() : null);
  const entrega = instante(nueva.fecha_limite) !== instante(previa.fecha_limite);
  if (!entrega && instante(nueva.fecha_inicio) === instante(previa.fecha_inicio)) return [];
  const quien = perfiles.find((p) => p.id === actor);
  if (!quien?.activo || quien.rol_principal !== 'CEO' || nueva.estado === 'APROBADO') return [];

  const datos: DatosNotificacion = {
    titulo: recortar(nueva.titulo, TITULO_AVISO_MAX),
    area: nueva.area,
    campo: entrega ? 'ENTREGA' : 'INICIO',
    fecha: (entrega ? nueva.fecha_limite : nueva.fecha_inicio) ?? null,
  };
  const edita = (p: Profile) =>
    p.rol_principal !== 'CEO' && permisos.some((x) => x.user_id === p.id && x.modulo === nueva.area && x.puede_ver && x.puede_editar);
  return perfiles
    .filter((p) => p.activo && p.id !== actor)
    .filter(
      (p) =>
        (p.id === nueva.asignado_a && veArea(p, permisos, nueva.area)) ||
        (p.id === nueva.creado_por && veTareaCreador(p, permisos, nueva.area)) ||
        (!nueva.asignado_a && edita(p)),
    )
    .filter((p) => !(nueva.asignado_a !== previa.asignado_a && p.id === nueva.asignado_a))
    .map((p) => aviso(p.id, 'FECHA_CAMBIADA', 'TAREA', nueva.id, actor, datos));
}

/**
 * Espejo de `trg_task_comments_menciones`: de las personas que el cliente dice haber mencionado, solo quedan las que
 * están activas, no son quien escribe, pueden ver el área y aparecen escritas como «@Nombre» en el texto (hasta 10).
 */
export function sanearMenciones(contenido: string, ids: string[], autor: string, area: TaskArea, perfiles: Profile[], permisos: ModulePermission[]): string[] {
  const texto = contenido.toLowerCase();
  return perfiles
    .filter((p) => ids.includes(p.id) && p.activo && p.id !== autor && veArea(p, permisos, area) && texto.includes(`@${p.nombre}`.toLowerCase()))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, MENCIONES_MAX)
    .map((p) => p.id);
}

/** Espejo de `trg_task_comments_notif`: la mención va primero; quien creó y quien tiene el requerimiento, si no la recibieron ya. */
export function avisosDeComentarioTarea(
  t: Task,
  autor: string,
  contenido: string,
  menciones: string[],
  perfiles: Profile[],
  permisos: ModulePermission[],
): NuevoAviso[] {
  const datos: DatosNotificacion = { titulo: recortar(t.titulo, TITULO_AVISO_MAX), area: t.area, fragmento: recortar(contenido, FRAGMENTO_MAX) };
  const ve = (id: string | null) => !!id && veArea(perfiles.find((p) => p.id === id), permisos, t.area);
  const out: NuevoAviso[] = menciones.map((m) => aviso(m, 'MENCION', 'TAREA', t.id, autor, datos));
  if (veTareaCreador(perfiles.find((p) => p.id === t.creado_por), permisos, t.area) && !menciones.includes(t.creado_por)) {
    out.push(aviso(t.creado_por, 'REQ_COMENTARIO', 'TAREA', t.id, autor, datos));
  }
  if (t.asignado_a && t.asignado_a !== t.creado_por && ve(t.asignado_a) && !menciones.includes(t.asignado_a)) {
    out.push(aviso(t.asignado_a, 'REQ_COMENTARIO', 'TAREA', t.id, autor, datos));
  }
  return out;
}

/**
 * Espejo de la parte de avisos de `cal__enviar`: al enviar un calendario desde «Preparación» sale UN aviso por persona para todo el
 * lote (las tareas no avisan una por una). Lo recibe cada cuenta ACTIVA cuyo rol principal sea el área y, además, quien quede como
 * responsable de alguna tarea y pueda ver ese tablero, o de alguna publicación de Redes (0020) y pueda ver Redes; nunca quien envía.
 * `cantidad` = eventos + tareas + publicaciones que se cargaron.
 */
export function avisosDePlan(
  plan: Pick<CalPlan, 'id' | 'nombre' | 'area' | 'periodo'>,
  cantidad: number,
  actor: string,
  perfiles: Profile[],
  enTablero?: { tareas: Pick<Task, 'asignado_a' | 'area'>[]; permisos: ModulePermission[] },
  enRedes?: { publicaciones: Pick<SocialPost, 'responsable_id'>[]; permisos: ModulePermission[] },
): NuevoAviso[] {
  if (cantidad === 0) return [];
  const tareas = enTablero?.tareas.length ?? 0;
  const publicaciones = enRedes?.publicaciones.length ?? 0;
  const datos: DatosNotificacion = {
    titulo: recortar(plan.nombre, TITULO_AVISO_MAX),
    rol: plan.area,
    periodo: plan.periodo,
    cantidad,
    ...(tareas > 0 ? { tareas } : {}),
    ...(publicaciones > 0 ? { publicaciones } : {}),
  };
  const responsable = (p: Profile) =>
    !!enTablero?.tareas.some((t) => t.asignado_a === p.id && veArea(p, enTablero.permisos, t.area)) ||
    (!!enRedes && enRedes.publicaciones.some((s) => s.responsable_id === p.id) && canDo(p, enRedes.permisos, 'REDES_SOCIALES', 'ver'));
  return perfiles
    .filter((p) => p.activo && p.id !== actor && (tieneRol(p, plan.area) || responsable(p)))
    .map((p) => aviso(p.id, 'CALENDARIO_CARGADO', 'PLAN', plan.id, actor, datos));
}

// ── Videos que se mandan a Redes (espejo de la 0025) ────────────────────────

/** A quién de Redes le toca: cada cuenta activa que lleve esa área y la vea, y quien tenga la publicación. Nunca quien envía. */
function paraRedes(
  tipo: 'MATERIAL_LISTO' | 'MATERIAL_RETIRADO',
  post: Pick<SocialPost, 'id' | 'titulo' | 'responsable_id'>,
  actor: string,
  perfiles: Profile[],
  permisos: ModulePermission[],
): NuevoAviso[] {
  const datos: DatosNotificacion = { titulo: recortar(post.titulo, TITULO_AVISO_MAX) };
  return perfiles
    .filter(
      (p) => p.activo && p.id !== actor && p.rol_principal !== 'CEO' && (tieneRol(p, 'REDES') || p.id === post.responsable_id) && canDo(p, permisos, 'REDES_SOCIALES', 'ver'),
    )
    .map((p) => aviso(p.id, tipo, 'PUBLICACION', post.id, actor, datos));
}

export const avisosDeMaterial = (
  post: Pick<SocialPost, 'id' | 'titulo' | 'responsable_id'>,
  actor: string,
  perfiles: Profile[],
  permisos: ModulePermission[],
) => paraRedes('MATERIAL_LISTO', post, actor, perfiles, permisos);

/** Un video ya enviado perdió la aprobación: que Redes no lo publique todavía. */
export const avisosDeRetirada = (
  post: Pick<SocialPost, 'id' | 'titulo' | 'responsable_id'>,
  actor: string,
  perfiles: Profile[],
  permisos: ModulePermission[],
) => paraRedes('MATERIAL_RETIRADO', post, actor, perfiles, permisos);

/** Espejo de `task_mencionables`: las personas activas que ven ese requerimiento (sin contar a quien escribe). */
export function mencionablesDeArea(area: TaskArea, yo: string, perfiles: Profile[], permisos: ModulePermission[]): Profile[] {
  return perfiles.filter((p) => p.activo && p.id !== yo && veArea(p, permisos, area));
}

// ── Aplicar a una lista (la demo; en Supabase lo hace `notif__crear`) ───────

/**
 * Espejo de `notif__crear`: añade los avisos (ignora a quien hizo el cambio y a las cuentas inactivas) y, de paso, limpia
 * lo leído hace más de 60 días de cada destinataria o destinatario. Devuelve la lista nueva, lo más reciente primero.
 */
export function aplicarAvisos(lista: Notificacion[], nuevos: NuevoAviso[], perfiles: Profile[], ahora: Date, id: () => string): Notificacion[] {
  const creadas: Notificacion[] = [];
  for (const a of nuevos) {
    if (a.user_id === a.actor_id) continue;
    if (!perfiles.some((p) => p.id === a.user_id && p.activo)) continue;
    creadas.push({ id: id(), ...a, creado_en: ahora.toISOString(), leido_en: null });
  }
  if (creadas.length === 0) return lista;
  const destinos = new Set(creadas.map((c) => c.user_id));
  const limite = ahora.getTime() - DIAS_CONSERVAR_LEIDOS * DIA;
  // Espejo de `notif__fecha` y de `trg_tasks_notif_aprobar`: el aviso de fecha (o el pedido de aprobación) nuevo reemplaza al que esa
  // persona aún no leyó sobre lo mismo.
  const reemplazada = (n: Notificacion) =>
    !n.leido_en &&
    creadas.some(
      (c) =>
        c.user_id === n.user_id &&
        c.entidad_id === n.entidad_id &&
        ((c.tipo === 'FECHA_CAMBIADA' && n.tipo === 'FECHA_CAMBIADA') ||
          (c.tipo === 'MATERIAL_RETIRADO' && n.tipo === 'MATERIAL_LISTO') ||
          (c.tipo === 'MATERIAL_LISTO' && (n.tipo === 'MATERIAL_LISTO' || n.tipo === 'MATERIAL_RETIRADO')) ||
          (!!c.datos.aprobar && n.tipo === 'REQ_ESTADO' && (!!n.datos.aprobar || n.datos.estado === 'EN_REVISION'))),
    );
  const conservar = lista.filter((n) => !reemplazada(n) && !(destinos.has(n.user_id) && n.leido_en && Date.parse(n.leido_en) < limite));
  return [...creadas, ...conservar];
}

/** Quita los avisos de una tarea que pertenecen a alguien fuera de `salvo` (porque ya no la ve). */
export const retirarAvisos = (lista: Notificacion[], entidadId: string, salvo: string[]): Notificacion[] =>
  lista.filter((n) => !(n.entidad_id === entidadId && !salvo.includes(n.user_id)));

/** Espejo de `trg_notif_limpiar_entidad`: borrar la tarea borra sus avisos. */
export const avisosSinEntidad = (lista: Notificacion[], entidadId: string): Notificacion[] => lista.filter((n) => n.entidad_id !== entidadId);

// ── Lo que se ve ────────────────────────────────────────────────────────────

export const contarSinLeer = (lista: Pick<Notificacion, 'leido_en'>[]): number => lista.filter((n) => !n.leido_en).length;

export interface TextoAviso {
  titulo: string;
  detalle: string;
  /** Principio del comentario, si lo hay. */
  extracto?: string;
}

/** Los textos salen aquí (y de `lib/labels.ts`), no de la base: así un cambio de redacción no pide una migración. */
export function textoAviso(n: Notificacion, perfiles: Profile[]): TextoAviso {
  const actor = (n.actor_id && perfiles.find((p) => p.id === n.actor_id)?.nombre) || 'Alguien';
  const d = n.datos;
  const titulo = d.titulo?.trim() || 'Sin título';
  const area = d.area ? MODULO_LABEL[d.area] : '';
  const sistemas = d.area === 'SISTEMAS';
  // En Sistemas y en SEO se habla de tareas; en Audiovisual, de videos; en Diseño, de requerimientos.
  const deTareas = sistemas || d.area === 'SEO';
  const video = d.area === 'AUDIOVISUAL';
  const cosa = video ? 'un video' : deTareas ? 'una tarea' : 'un requerimiento';
  const extracto = d.fragmento?.trim() || undefined;

  switch (n.tipo) {
    case 'TAREA_ASIGNADA':
      return { titulo: `${actor} te ${d.informe ? 'pidió un informe' : 'asignó una tarea'}`, detalle: titulo };
    case 'TAREA_COMPLETADA':
      return { titulo: `${actor} ${d.informe ? 'envió un informe' : 'completó una tarea'}`, detalle: titulo };
    case 'TAREA_COMENTARIO':
      return { titulo: `${actor} comentó una tarea`, detalle: titulo, extracto };
    case 'REQ_NUEVO':
      return { titulo: `${actor} creó ${video ? 'un video nuevo' : deTareas ? 'una tarea nueva' : 'un requerimiento nuevo'} en ${area}`, detalle: titulo };
    case 'REQ_ASIGNADO':
      return { titulo: `${actor} te asignó ${cosa}`, detalle: titulo };
    case 'REQ_ESTADO': {
      if (d.aprobar) {
        const que = n.entidad_tipo === 'CAMPANA' ? 'una campaña' : video ? 'un video' : 'un diseño';
        return { titulo: `${actor} envió ${que} para tu aprobación`, detalle: titulo };
      }
      const etiquetas = video
        ? ESTADO_TAREA_VIDEO_LABEL
        : sistemas
          ? ESTADO_TAREA_SISTEMAS_LABEL
          : d.area === 'SEO'
            ? ESTADO_TAREA_SEO_LABEL
            : ESTADO_TAREA_LABEL;
      return { titulo: `${actor} movió ${cosa} a «${d.estado ? etiquetas[d.estado] : 'otro estado'}»`, detalle: titulo };
    }
    case 'REQ_COMENTARIO':
      return { titulo: `${actor} comentó ${cosa}`, detalle: titulo, extracto };
    case 'MENCION':
      return { titulo: `${actor} te mencionó`, detalle: titulo, extracto };
    case 'CALENDARIO_CARGADO': {
      const mes = d.periodo ? fmtMonthYear(inicioDelPeriodo(d.periodo)) : '';
      const total = d.cantidad ?? 0;
      const cuantas =
        typeof d.cantidad !== 'number'
          ? ''
          : d.publicaciones
            ? textoElementosYFechas(d.publicaciones, total - d.publicaciones, 'publicacion')
            : d.tareas
              ? d.rol === 'AUDIOVISUAL'
                ? textoElementosYFechas(d.tareas, total - d.tareas, 'video')
                : textoTareasYFechas(d.tareas, total - d.tareas)
              : textoActividades(total);
      return {
        titulo: `Se ha cargado un calendario${d.rol ? ` en ${AREA_PLAN_LABEL[d.rol]}` : ''}`,
        detalle: [titulo, mes, cuantas].filter(Boolean).join(' · '),
      };
    }
    case 'FECHA_CAMBIADA': {
      const entrega = d.campo !== 'INICIO';
      const que = entrega ? 'la fecha de entrega' : 'la fecha de inicio';
      if (!d.fecha) return { titulo: `${actor} quitó ${que}`, detalle: titulo };
      // En «Mi espacio» la fecha es un día suelto (YYYY-MM-DD); en los tableros, un instante.
      const dia = fmtDay(d.fecha.length === 10 ? parseDia(d.fecha) : d.fecha);
      // La fecha va primero: la campana corta la línea y es lo que importa.
      return { titulo: `${actor} cambió ${que}`, detalle: `${entrega ? 'Ahora' : 'Empieza'}: ${dia} · ${titulo}` };
    }
    case 'MATERIAL_LISTO':
      return { titulo: `${actor} te envió un video para publicar`, detalle: titulo };
    case 'MATERIAL_RETIRADO':
      return { titulo: `${actor} reabrió un video: no lo publiques todavía`, detalle: titulo };
    default:
      // Un tipo que esta versión de la app todavía no conoce (la base se actualizó antes que la pestaña abierta).
      return { titulo: 'Tienes un aviso nuevo', detalle: titulo };
  }
}

/**
 * A dónde lleva el aviso (los enlaces profundos que ya existen en cada módulo). Una solicitud a Sistemas la abre Sistemas en su
 * tablero; quien la pidió y no tiene permiso en ese módulo la ve en «Mi espacio → Solicitudes».
 */
export function enlaceAviso(n: Pick<Notificacion, 'entidad_tipo' | 'entidad_id' | 'datos'>, opciones: { veSistemas?: boolean; veSeo?: boolean } = {}): string {
  // Un calendario enviado: quien lo recibe no ve el calendario (es de Dirección). Si trajo tareas, va a su tablero; si solo trajo
  // fechas, al Calendario de ese mes.
  if (n.entidad_tipo === 'PLAN') {
    const tablero = n.datos.tareas && n.datos.rol ? TABLERO_DE_AREA[n.datos.rol] : undefined;
    if (n.datos.publicaciones && n.datos.rol === 'REDES') return '/redes';
    if (tablero === 'DISENO') return '/diseno';
    if (tablero === 'AUDIOVISUAL') return '/audiovisual';
    if (tablero === 'SISTEMAS') return '/sistemas?tab=tareas';
    if (tablero === 'SEO') return '/seo?tab=tareas';
    return n.datos.periodo ? `/calendario?mes=${n.datos.periodo}` : '/calendario';
  }
  if (n.entidad_tipo === 'CAMPANA') return `/marketing?tab=campanas&campana=${n.entidad_id}`;
  if (n.entidad_tipo === 'PUBLICACION') return `/redes?publicacion=${n.entidad_id}`;
  if (n.datos.area === 'AUDIOVISUAL') return `/audiovisual?tarea=${n.entidad_id}`;
  if (n.entidad_tipo === 'MI_TAREA') return `/mi-espacio?tarea=${n.entidad_id}`;
  if (n.datos.area === 'SISTEMAS') {
    if (opciones.veSistemas !== false) return `/sistemas?tab=tareas&tarea=${n.entidad_id}`;
    // Quien no ve Sistemas: si es de SEO, el envío salió del plan de SEO (la página de SEO abre su trabajo); si no, es una solicitud.
    return opciones.veSeo ? `/seo?envio=${n.entidad_id}` : `/mi-espacio?tab=solicitudes&solicitud=${n.entidad_id}`;
  }
  if (n.datos.area === 'SEO') return `/seo?tab=tareas&tarea=${n.entidad_id}`;
  return `/diseno?tarea=${n.entidad_id}`;
}

export type GrupoDia = 'HOY' | 'AYER' | 'ANTES';
export const GRUPO_DIA_LABEL: Record<GrupoDia, string> = { HOY: 'Hoy', AYER: 'Ayer', ANTES: 'Antes' };

const inicioDelDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Lo más reciente primero, en tres grupos por día local. Los grupos vacíos no salen. */
export function agruparPorDia(lista: Notificacion[], ahora: Date): { grupo: GrupoDia; avisos: Notificacion[] }[] {
  const hoy = inicioDelDia(ahora);
  const grupos: Record<GrupoDia, Notificacion[]> = { HOY: [], AYER: [], ANTES: [] };
  for (const n of [...lista].sort((a, b) => b.creado_en.localeCompare(a.creado_en))) {
    const t = Date.parse(n.creado_en);
    grupos[t >= hoy ? 'HOY' : t >= hoy - DIA ? 'AYER' : 'ANTES'].push(n);
  }
  return (['HOY', 'AYER', 'ANTES'] as const).filter((g) => grupos[g].length > 0).map((g) => ({ grupo: g, avisos: grupos[g] }));
}

/**
 * Lo que llegó entre dos lecturas y merece interrumpir: sin leer, que no estaba antes y que nació hace poco. La primera
 * lectura (`previas` indefinido) no anuncia nada: lo que ya estaba al entrar solo se ve en la campana.
 */
export function avisosNuevos(previas: Notificacion[] | undefined, siguientes: Notificacion[], ahora: number): Notificacion[] {
  if (!previas) return [];
  const vistos = new Set(previas.map((n) => n.id));
  return siguientes.filter((n) => !n.leido_en && !vistos.has(n.id) && ahora - Date.parse(n.creado_en) <= VENTANA_AVISO_MS);
}

// ── Menciones en el cuadro de comentario ────────────────────────────────────

/** ¿Hay una «@algo» justo antes del cursor? Devuelve dónde empieza la «@» y lo escrito después. */
export function consultaDeMencion(texto: string, cursor: number): { inicio: number; consulta: string } | null {
  const antes = texto.slice(0, cursor);
  const m = /(^|\s)@([^\s@]{0,30})$/.exec(antes);
  if (!m) return null;
  return { inicio: antes.length - m[2].length - 1, consulta: m[2] };
}

/** Quienes encajan con lo escrito: el nombre (o cualquiera de sus palabras) empieza igual, sin importar acentos ni mayúsculas. */
export function filtrarMencionables(lista: Profile[], consulta: string, max = 6): Profile[] {
  const q = plano(consulta.trim());
  return lista
    .filter((p) => q === '' || plano(p.nombre).split(/\s+/).some((palabra) => palabra.startsWith(q)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, max);
}

/** Cambia la «@consulta» por «@Nombre » y devuelve dónde queda el cursor. */
export function insertarMencion(texto: string, inicio: number, cursor: number, nombre: string): { texto: string; cursor: number } {
  const insertado = `@${nombre} `;
  return { texto: texto.slice(0, inicio) + insertado + texto.slice(cursor), cursor: inicio + insertado.length };
}

/** De las personas elegidas, las que siguen nombradas («@Nombre») en el texto final: lo que se manda al guardar. */
export function mencionesDelTexto(texto: string, elegidas: Profile[]): string[] {
  const t = texto.toLowerCase();
  return [...new Set(elegidas.filter((p) => t.includes(`@${p.nombre}`.toLowerCase())).map((p) => p.id))].slice(0, MENCIONES_MAX);
}

export interface TramoTexto {
  texto: string;
  mencion: boolean;
}

/** Parte un comentario en tramos para resaltar las «@Nombre» de quienes fueron mencionados. */
export function partirMenciones(texto: string, nombres: string[]): TramoTexto[] {
  const validos = [...new Set(nombres.filter((n) => n.trim()))].sort((a, b) => b.length - a.length);
  if (validos.length === 0) return [{ texto, mencion: false }];
  const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`@(?:${validos.map(escapar).join('|')})`, 'gi');
  const tramos: TramoTexto[] = [];
  let desde = 0;
  for (const m of texto.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > desde) tramos.push({ texto: texto.slice(desde, i), mencion: false });
    tramos.push({ texto: m[0], mencion: true });
    desde = i + m[0].length;
  }
  if (desde < texto.length) tramos.push({ texto: texto.slice(desde), mencion: false });
  return tramos.length ? tramos : [{ texto, mencion: false }];
}
