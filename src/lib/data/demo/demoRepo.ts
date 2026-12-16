import { MENSAJE_APROBACION_DE_DIRECCION, MENSAJE_FECHA_DE_DIRECCION, cambiaAprobacion, cambiaFechas, canDo, canEditEvent, canSeeEvent, isCeo, normalizeFlags, permisosAlSumarAreas, permisosDeRoles, puedeCambiarFechas, rolesDe, validarAreasExtra } from '@/lib/permissions';
import { claveTemporalDemo, limpiarNombre, validarNuevoUsuario } from '@/lib/usuarios';
import {
  aceptaMetricas,
  ES_BORRADOR_O_RECHAZADA,
  esDecision,
  llaveUtm,
  puedeCambiarPresupuesto,
  transicionesPermitidas,
  validarCampana,
  validarMetrica,
  validarUtm,
} from '@/lib/marketing';
import {
  evaluarCambioEtapa,
  hechosDe,
  normalizarAccion,
  RE_CODIGO_UTM,
  validarAccion,
  validarCandidato,
  validarItem,
  validarSalida,
} from '@/lib/rrhh';
import { aplicarCambioIdea, nuevaIdea, ordenarIdeas, validarIdea } from '@/lib/ideas';
import { redesDe } from '@/lib/redes';
import {
  ACTIVIDADES_POR_PLAN_MAX,
  aplicarCambioActividad,
  aplicarCambioPlan,
  crearActividad,
  crearPlan,
  eventosDelPlan,
  postsQueSeRetiran,
  publicacionesDelPlan,
  tareasDelPlan,
  tareasQueSeRetiran,
  marcarEnviado,
  marcarFalloEnvio,
  marcarRetirado,
  MENSAJE_ACTIVIDADES_SOLO_EN_ESPERA,
  MENSAJE_PLAN_ENVIADO_NO_SE_BORRA,
  motivoNoEnviable,
  programarPlan as calcularProgramacion,
  puedeBorrarPlan,
  puedeEditarPlan,
  quitarProgramacion,
  validarActividad,
  validarPlan,
  vencidos,
} from '@/lib/planes';
import { esMiSolicitud, SOLICITUDES_MAX_24H, superaLimite, tareaDeSolicitud, validarSolicitud } from '@/lib/solicitudes';
import { aplicarCambioLead, claveCliente, crearLead, elegirVendedor, validarCliente, type ContextoLead, type EventoNuevo } from '@/lib/crm';
import { aplicarSync, type EstadoCrm } from '@/lib/crmSync';
import { avanzarSellers, leerSellers } from './sellersFuente';
import { aplicarCambioActivo, aplicarCambioError, registrarOcurrencia, validarActivo, validarReporte } from '@/lib/sistemas';
import { HubError, type Repo } from '@/lib/data/api';
import { buildSeed, DEMO_VERSION, type DemoDB } from './seed';
import { ensureSistemas, PLANTILLAS_ERROR } from './seedSistemas';
import { avanzarDemo, ensureJornadas } from './seedJornadas';
import { ensureMiEspacio } from './seedMiEspacio';
import { ensureNotificaciones } from './seedNotificaciones';
import { ensureMejorasRol } from './seedMejorasRol';
import { ensurePlanes } from './seedPlanes';
import { ensurePedidos } from './seedPedidos';
import { ensureSeo } from './seedSeo';
import { ensureAreas } from './seedAreas';
import { ensureAudiovisual } from './seedAudiovisual';
import { enviadoARedes, prepararEnvio, sinEnvio } from '@/lib/audiovisual';
import {
  camposPublicados,
  cargaDe,
  DETALLES_VACIOS,
  descripcionDeEnvio,
  esDeSistemas,
  puedeRetirar,
  sanearCampos,
  sanearDetalles,
  tareaAbierta,
  tieneContenido,
  tituloDeEnvio,
  validarBloque,
  validarEnvio,
} from '@/lib/seo';
import { diaEc } from '@/lib/informes';
import { cambiarActivo, enviarProgramado, filasDelPedido, guardarContenido, puedeVerInforme, revisarContenido, validarPedido } from '@/lib/pedidos';
import { aplicarCambioTarea, COMENTARIO_MAX, crearTarea, marcarVista, NOTA_MAX, NOTA_TITULO_MAX, puedeComentar, puedeEliminarTarea, puedeVerTarea } from '@/lib/miEspacio';
import {
  aplicarAvisos,
  avisosDeComentarioMiTarea,
  avisosDeComentarioTarea,
  avisosDeMiTarea,
  avisosDePlan,
  avisosDeCampana,
  avisosDeFechaTarea,
  avisosDeTarea,
  avisosDeMaterial,
  avisosDeRetirada,
  avisosSinEntidad,
  mencionablesDeArea,
  retirarAvisos,
  sanearMenciones,
  sinPedidosDeAprobacion,
  type NuevoAviso,
} from '@/lib/notificaciones';
import { accionDeLatido, areaDeHorario, areasSinHorario, choquesEntre, CIERRE_SIN_SENAL_MS, deLaPersonaEnArea, fechaLocal, horarioDelMes, periodoActualEn, sumarMeses, textoChoque, validarHorario, zonaValida } from '@/lib/jornada';
import { CONCEPTOS_PAGO, MODOS_DISTRIBUCION, MODOS_PUENTE, MODULOS } from '@/types/domain';
import type {
  Accion,
  CalendarEvent,
  CalPlan,
  Campaign,
  Candidate,
  CandidateEvent,
  ChannelBudget,
  ChecklistItem,
  Cliente,
  ConceptoPago,
  EnvioPlan,
  IngestSource,
  Lead,
  LeadEvent,
  MarketingMetric,
  ModoAsignacion,
  Flags,
  Modulo,
  NewEvent,
  NewLead,
  NewPost,
  NewTask,
  OutboxItem,
  Profile,
  SocialPost,
  SyncRun,
  SysApp,
  SysError,
  Task,
  TaskArea,
  UtmLink,
  UserTask,
  WorkSession,
} from '@/types/domain';

/**
 * Backend de demostración: toda la base vive en localStorage. Emula las políticas RLS
 * con las mismas funciones que usa la interfaz, de modo que cambiar de usuario muestra
 * exactamente qué vería y qué podría hacer cada rol.
 */

const DB_KEY = 'connexo-hub:demo:db';
const SESSION_KEY = 'connexo-hub:demo:session';
const listeners = new Set<() => void>();

let cache: DemoDB | null = null;

function load(): DemoDB {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoDB;
      if (parsed.version === DEMO_VERSION) {
        cache = parsed;
        // Una base guardada antes de existir Sistemas recibe esa área sin reiniciar el resto de la demo.
        const nuevo = [ensureSistemas(cache), ensureJornadas(cache), ensureMiEspacio(cache), ensureNotificaciones(cache), ensureMejorasRol(cache), ensurePlanes(cache), ensurePedidos(cache), ensureSeo(cache), ensureAreas(cache), ensureAudiovisual(cache)];
        if (nuevo.some(Boolean)) persist();
        return cache;
      }
    }
  } catch {
    /* datos corruptos: se re-siembra */
  }
  cache = buildSeed();
  persist();
  return cache;
}

function persist() {
  if (cache) localStorage.setItem(DB_KEY, JSON.stringify(cache));
}

function emit() {
  listeners.forEach((l) => l());
}

/** Quienes escuchan los cambios de Sistemas (el equivalente demo de Supabase Realtime). */
const sysListeners = new Set<() => void>();
function emitSistemas() {
  sysListeners.forEach((l) => l());
}

/** Quienes escuchan entradas, salidas y horarios nuevos (Realtime de las jornadas). */
const jornadaListeners = new Set<() => void>();
function emitJornadas() {
  jornadaListeners.forEach((l) => l());
}
/** Quienes escuchan la campana (el equivalente demo de Supabase Realtime sobre `hub_notifications`). */
const notifListeners = new Set<() => void>();
function emitNotificaciones() {
  notifListeners.forEach((l) => l());
}
// Si otra pestaña escribe en la demo (p. ej. «simular error»), esta relee la base y avisa igual que Realtime.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== DB_KEY) return;
    cache = null;
    emitSistemas();
    emitJornadas();
    emitNotificaciones();
  });
}

const uid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();
/** Cuándo se terminó una tarea de tablero. Las guardadas antes de existir el campo usan su último cambio (como el relleno de la 0015). */
const cierreDe = (t: Task): string | null => (t.completada_en !== undefined ? t.completada_en : t.estado === 'APROBADO' ? t.actualizado_en : null);
/** Texto opcional: vacío = nulo (como la normalización de los triggers de Postgres). */
const limpio = (v: string | null | undefined) => (v?.trim() ? v.trim() : null);

/** Espejo de `uq_sys_apps_nombre`: no puede haber dos aplicaciones con el mismo nombre en el mismo entorno. */
const nombreRepetido = (apps: SysApp[], nombre: string, entorno: SysApp['entorno'], exceptoId?: string) =>
  apps.some((a) => a.id !== exceptoId && a.entorno === entorno && a.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());

function currentProfile(): Profile | null {
  const id = localStorage.getItem(SESSION_KEY);
  if (!id) return null;
  const p = load().profiles.find((x) => x.id === id);
  return p && p.activo ? p : null;
}

function me(): Profile {
  const p = currentProfile();
  if (!p) throw new HubError('Tu sesión expiró. Vuelve a entrar.');
  return p;
}

/** Equivalente a una política RLS: exige permiso de módulo o lanza. */
function guard(modulo: Modulo, accion: Accion, mensaje?: string): Profile {
  const p = me();
  if (!canDo(p, load().permissions, modulo, accion)) {
    throw new HubError(mensaje ?? 'No tienes permiso para hacer esto.');
  }
  return p;
}

function moduloDeArea(area: TaskArea): Modulo {
  return area; // los códigos de área y de módulo coinciden
}

/** Espejo de las políticas `tasks_select` + `tasks_select_solicitante` (0010): ve el área, o es una solicitud que pidió esa persona. */
function veTarea(p: Profile, db: DemoDB, t: Task): boolean {
  if (canDo(p, db.permissions, moduloDeArea(t.area), 'ver') || esMiSolicitud(t, p.id)) return true;
  // Política `tasks_select_seo` (0022): quien ve SEO sigue lo que ese área le envió a Sistemas.
  return t.area === 'SISTEMAS' && !!t.metadata_json.seo_bloque_id && canDo(p, db.permissions, 'SEO', 'ver');
}

/** Errores de SEO con los textos de la base. */
function bloqueSeo(db: DemoDB, id: string) {
  const b = db.seoBloques.find((x) => x.id === id);
  if (!b) throw new HubError('Ese trabajo ya no existe.');
  return b;
}
const tareaDelBloque = (db: DemoDB, taskId: string | null) => (taskId ? (db.tasks.find((t) => t.id === taskId) ?? null) : null);

/**
 * Lo que en Postgres hacen los triggers de la migración 0009: crea los avisos (`notif__crear`) y, si una tarea cambió
 * de manos, retira los de quien ya no la ve. Las reglas de quién recibe qué están en `lib/notificaciones.ts`.
 */
function notificar(db: DemoDB, nuevos: NuevoAviso[], retirar?: { entidad: string; salvo: string[] } | null) {
  const antes = db.notificaciones;
  if (retirar) db.notificaciones = retirarAvisos(db.notificaciones, retirar.entidad, retirar.salvo);
  db.notificaciones = aplicarAvisos(db.notificaciones, nuevos, db.profiles, new Date(), uid);
  if (db.notificaciones !== antes) emitNotificaciones();
}

/** Espejo de la 0018: lo que ya no espera decisión deja de pedirla (solo los avisos sin abrir). */
function retirarPedidos(db: DemoDB, entidadId: string) {
  const antes = db.notificaciones.length;
  db.notificaciones = sinPedidosDeAprobacion(db.notificaciones, entidadId);
  if (db.notificaciones.length !== antes) emitNotificaciones();
}

// ── Audiovisual (migración 0025): apoyos ────────────────────────────────────

/** Espejo de `trg_tasks_video_guard`: la marca de «enviado» la pone el servidor, y con ella la publicación queda fija. */
function metaDeVideo(previa: Task | null, meta: Task['metadata_json']): Task['metadata_json'] {
  const limpia = sinEnvio(meta);
  const envio = previa ? enviadoARedes(previa) : null;
  if (!envio) return limpia;
  return { ...limpia, social_post_id: previa!.metadata_json.social_post_id, enviado_redes: envio };
}

/** Espejo de `trg_tasks_video_reabierto`: un video enviado perdió la aprobación; la publicación espera y Redes se entera. */
function retirarDeRedes(db: DemoDB, previa: Task, actor: string) {
  const envio = enviadoARedes(previa);
  const post = envio && db.posts.find((x) => x.id === envio.post_id);
  if (!post) return;
  const antes = db.notificaciones.length;
  db.notificaciones = db.notificaciones.filter((n) => !(n.entidad_id === post.id && !n.leido_en));
  if (db.notificaciones.length !== antes) emitNotificaciones();
  if (post.estado === 'PUBLICADO') return;
  if (post.estado === 'PROGRAMADO') post.estado = 'ESPERANDO_DISENO';
  notificar(db, avisosDeRetirada(post, actor, db.profiles, db.permissions));
}

// ── Calendarios en preparación (migración 0011): apoyos ─────────────────────

/**
 * Lo que en Postgres hace `cal__enviar`: las actividades marcadas como tarea van al tablero del área (en Redes, como publicaciones en
 * «Idea») y las demás son eventos (visibles solo para el área, en solo lectura); un único aviso por persona y el calendario pasa a
 * ENVIADO. No guarda ni emite: quien llama
 * persiste. Las reglas están en `lib/planes.ts`.
 */
function enviarPlanDemo(db: DemoDB, plan: CalPlan, actor: string): EnvioPlan {
  const actividades = (db.planItems ?? []).filter((i) => i.plan_id === plan.id);
  const imp = motivoNoEnviable(plan, actividades.length);
  if (imp) throw new HubError(imp);
  const ahora = nowIso();
  const { eventos, acceso } = eventosDelPlan(plan, actividades, actor, ahora, uid);
  const delTablero = tareasDelPlan(plan, actividades, actor, ahora, uid, { perfiles: db.profiles, tareas: db.tasks });
  const deRedes = publicacionesDelPlan(plan, actividades, actor, ahora, uid, { perfiles: db.profiles, posts: db.posts });
  const { tareas } = delTablero;
  const { publicaciones } = deRedes;
  db.events.push(...eventos);
  db.access.push(...acceso);
  db.tasks.unshift(...tareas); // sin avisar una por una: el aviso del lote las resume
  db.posts.unshift(...publicaciones);
  const avisos = avisosDePlan(
    plan,
    eventos.length + tareas.length + publicaciones.length,
    actor,
    db.profiles,
    { tareas, permisos: db.permissions },
    { publicaciones, permisos: db.permissions },
  );
  notificar(db, avisos);
  Object.assign(plan, marcarEnviado(plan, actor, ahora));
  return {
    eventos: eventos.length,
    avisados: avisos.length,
    tareas: tareas.length,
    publicaciones: publicaciones.length,
    conservadas: delTablero.conservadas + deRedes.conservadas,
  };
}

/**
 * El «cron» de la demo (en Postgres: `plan_enviar_vencidos`, cada 5 minutos): envía los calendarios programados cuya hora ya llegó.
 * Si uno falla, vuelve a «en espera» con el motivo y los demás siguen. Se llama al leer calendarios, eventos y avisos.
 */
/** Borra una tarea de «Mi espacio» con lo que cuelga de ella (ON DELETE CASCADE y trigger de limpieza de avisos). */
function borrarMiTarea(db: DemoDB, id: string) {
  db.miTareas = db.miTareas.filter((x) => x.id !== id);
  db.miTareasComentarios = db.miTareasComentarios.filter((c) => c.task_id !== id);
  db.informes = db.informes.filter((i) => i.task_id !== id);
  db.notificaciones = avisosSinEntidad(db.notificaciones, id);
}

/** Las tareas de un pedido, con su aviso a cada persona. */
function crearDelPedido(db: DemoDB, filas: ReturnType<typeof filasDelPedido>) {
  for (const f of filas) {
    const iso = nowIso();
    const t = { ...f, id: uid(), visto_en: null, completada_en: null, creado_en: iso, actualizado_en: iso };
    db.miTareas.unshift(t);
    notificar(db, avisosDeMiTarea(null, t, f.creado_por).crear);
  }
}

/** Cambia el estado desde una función del servidor (enviar o revisar un informe), como hacen `informe_guardar` e `informe_revisar`. */
function moverEstado(db: DemoDB, t: UserTask, estado: UserTask['estado'], actor: string) {
  if (t.estado === estado) return;
  const previa = { ...t };
  t.estado = estado;
  t.completada_en = estado === 'HECHA' ? nowIso() : null;
  t.visto_en ??= actor === t.asignado_a ? nowIso() : null;
  t.actualizado_en = nowIso();
  notificar(db, avisosDeMiTarea(previa, t, actor).crear);
}

/** El «cron» de la demo para los pedidos que se repiten: corre al leer tareas o pedidos. */
function procesarPedidos(db: DemoDB) {
  const hoy = diaEc(Date.now());
  let cambio = false;
  for (let i = 0; i < db.pedidos.length; i++) {
    const prog = db.pedidos[i];
    if (!prog.activo || prog.proximo > hoy) continue;
    const r = enviarProgramado(prog, db.profiles, hoy, uid());
    db.pedidos[i] = r.programado;
    crearDelPedido(db, r.filas);
    cambio = true;
  }
  if (cambio) persist();
}

function procesarPlanesVencidos(db: DemoDB) {
  const listos = vencidos(db.planes ?? [], new Date());
  if (listos.length === 0) return;
  for (const plan of listos) {
    try {
      enviarPlanDemo(db, plan, plan.creado_por);
    } catch (e) {
      Object.assign(plan, marcarFalloEnvio(plan, e instanceof Error ? e.message : 'No se pudo enviar.', nowIso()));
    }
  }
  persist();
}

/** Todo lo de «Preparación» es de Dirección General (en Postgres: las políticas con `is_ceo()`). */
function soloCeo(mensaje = 'Solo Dirección General arma y envía calendarios.'): Profile {
  const p = me();
  if (!isCeo(p)) throw new HubError(mensaje);
  return p;
}

function planDe(db: DemoDB, id: string): CalPlan {
  const plan = db.planes?.find((x) => x.id === id);
  if (!plan) throw new HubError('Ese calendario ya no existe.');
  return plan;
}

/**
 * Trigger de coherencia (en Postgres: `trg_tasks_sync_social_post`):
 * al aprobar la pieza, la publicación enlazada pasa de «Esperando diseño» a «Programado»;
 * si la pieza vuelve a Ajustes/Revisión, la publicación regresa a «Esperando diseño».
 */
function syncPostWithTask(db: DemoDB, task: Task) {
  const post = db.posts.find((p) => p.task_id_relacionada === task.id);
  if (!post) return;
  if (task.estado === 'APROBADO' && post.estado === 'ESPERANDO_DISENO') post.estado = 'PROGRAMADO';
  else if (task.estado !== 'APROBADO' && post.estado === 'PROGRAMADO') post.estado = 'ESPERANDO_DISENO';
}

function writeAccess(db: DemoDB, eventId: string, input: NewEvent) {
  db.access = db.access.filter((a) => a.event_id !== eventId);
  if (input.visibilidad === 'GLOBAL') return;
  for (const t of input.acceso ?? []) {
    db.access.push({
      id: uid(),
      event_id: eventId,
      user_id: 'user_id' in t ? t.user_id : null,
      rol_permitido: 'rol_permitido' in t ? t.rol_permitido : null,
      nivel_acceso: t.nivel_acceso,
    });
  }
}

/**
 * Registra una ocurrencia de error (lo que en Postgres hace `sys__registrar`, que llaman `sys_reportar_error` y
 * `sys_reportar_manual`): crea el error o suma una ocurrencia, reabre si estaba resuelto y marca la aplicación.
 */
function registrar(input: Parameters<typeof registrarOcurrencia>[1]): SysError {
  const db = load();
  const app = db.sysApps.find((a) => a.id === input.app_id);
  if (!app || app.archivada) throw new HubError('Esa aplicación no existe o está archivada.');
  const ahora = new Date();
  const r = registrarOcurrencia(db.sysErrors, input, ahora, uid);
  if (r.creado) db.sysErrors.push(r.error);
  else Object.assign(db.sysErrors.find((e) => e.id === r.error.id)!, r.error);
  app.ultimo_reporte = ahora.toISOString();
  persist();
  emitSistemas();
  return { ...r.error };
}

// ── CRM de ventas: apoyos ───────────────────────────────────────────────────

function ctxLead(db: DemoDB, modo?: ModoAsignacion): ContextoLead {
  return { vendedores: db.vendedores, candidatos: db.candidates, ventas: db.ventas, leads: db.leads, ahora: new Date(), modo };
}

/** La bitácora de un lead la escribe el sistema (en Postgres, el trigger `trg_crm_leads_log`). */
function volcarEventos(db: DemoDB, leadId: string, eventos: EventoNuevo[], por: string | null, en: string) {
  for (const e of eventos) db.leadEvents.push({ id: uid(), lead_id: leadId, por, creado_en: en, ...e });
}

/** Con el puente en «Lectura y avisos», asignar un lead deja en la cola el aviso al vendedor (una vez por lead y vendedor). */
function avisarAsignacion(db: DemoDB, lead: Lead, por: string | null) {
  if (db.crmConfig.modo_puente !== 'BIDIRECCIONAL' || !lead.vendedor_id || lead.estado !== 'EN_CURSO') return;
  const clave = `lead:${lead.id}:${lead.vendedor_id}`;
  if (db.outbox.some((o) => o.clave === clave)) return;
  db.outbox.push({
    id: uid(),
    tipo: 'NOTIFICAR_VENDEDOR',
    clave,
    payload: { lead_id: lead.id, vendedor_id: lead.vendedor_id, nombre: lead.nombre, telefono: lead.telefono, plan_interes: lead.plan_interes, mensaje: lead.mensaje },
    estado: 'PENDIENTE',
    intentos: 0,
    error: null,
    creado_por: por,
    creado_en: nowIso(),
    enviado_en: null,
  });
}

/** Equivalente de `aplicar_permisos_por_defecto`: borra los permisos de la persona y deja los de su rol. */
function aplicarPermisosPorDefecto(db: DemoDB, userId: string, rol: Profile['rol_principal'], extras: Profile['rol_principal'][] = []) {
  db.permissions = db.permissions.filter((x) => x.user_id !== userId);
  // Con áreas adicionales, lo que da cada una se suma (la unión de sus permisos por defecto).
  const union = permisosDeRoles([rol, ...extras]);
  for (const m of MODULOS) {
    const f = union[m];
    if (f && f.puede_ver) db.permissions.push({ id: uid(), user_id: userId, modulo: m, ...f });
  }
}

/** Token de una fuente de ingesta: se muestra una sola vez (en la base solo queda su huella). */
function nuevoToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return 'cnx_' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ── Jornadas: apoyos ────────────────────────────────────────────────────────

let ultimoTick = 0;
let timerSim: ReturnType<typeof setInterval> | null = null;

/** El «servidor» de la demo avanza el día del equipo de ejemplo (ver seedJornadas.ts). Devuelve si abrió o cerró alguna jornada. */
function tickDemo(forzar = false): boolean {
  const ahora = Date.now();
  if (!forzar && ahora - ultimoTick < 8_000) return false;
  ultimoTick = ahora;
  const db = load();
  const cambio = avanzarDemo(db, currentProfile()?.id ?? null, ahora);
  persist();
  return cambio;
}

const ultimaSenalDe = (db: DemoDB, s: WorkSession): number =>
  Math.max(Date.parse(s.entrada), ...db.actividad.filter((a) => a.session_id === s.id).map((a) => Date.parse(a.hasta)));

/** Cierra una jornada en el último momento con señal (lo que hace el servidor con una jornada olvidada). */
function cerrarVencida(db: DemoDB, s: WorkSession, hoy: string) {
  s.salida = new Date(ultimaSenalDe(db, s)).toISOString();
  s.salida_origen = s.dia < hoy ? 'DIA' : 'SIN_SENAL';
}

export const demoRepo: Repo = {
  mode: 'demo',

  // ── Sesión ────────────────────────────────────────────────────────────────
  async getSession() {
    return currentProfile();
  },
  onAuthChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  async signIn(email) {
    const p = load().profiles.find((x) => x.email.toLowerCase() === email.trim().toLowerCase() && x.activo);
    if (!p) return { error: 'Usuario no encontrado.' };
    localStorage.setItem(SESSION_KEY, p.id);
    emit();
    return {};
  },
  async signOut() {
    localStorage.removeItem(SESSION_KEY);
    emit();
  },
  async debeCambiarClave() {
    return false; // la demo no tiene contraseñas
  },
  async cambiarMiClave() {
    throw new HubError('La demo no tiene contraseñas: se entra eligiendo un perfil.');
  },
  async demoUsers() {
    return load().profiles.filter((p) => p.activo);
  },
  async signInAs(userId) {
    localStorage.setItem(SESSION_KEY, userId);
    emit();
  },
  async resetDemo() {
    const session = localStorage.getItem(SESSION_KEY);
    cache = buildSeed();
    persist();
    if (session) localStorage.setItem(SESSION_KEY, session);
    emit();
  },

  // ── Equipo y permisos ─────────────────────────────────────────────────────
  async listProfiles() {
    me();
    return [...load().profiles].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  },
  async listPermissions() {
    const p = me();
    const db = load();
    // RLS: el CEO ve toda la matriz; el resto, solo sus propias filas.
    return isCeo(p) ? db.permissions : db.permissions.filter((x) => x.user_id === p.id);
  },
  async setPermission(userId, modulo, patch) {
    const p = me();
    if (!isCeo(p)) throw new HubError('Solo Dirección General puede cambiar permisos.');
    const db = load();
    let row = db.permissions.find((x) => x.user_id === userId && x.modulo === modulo);
    if (!row) {
      row = { id: uid(), user_id: userId, modulo, puede_ver: false, puede_crear: false, puede_editar: false, puede_eliminar: false };
      db.permissions.push(row);
    }
    Object.assign(row, normalizeFlags(row, patch));
    persist();
  },
  async setProfileRole(userId, rol) {
    if (!isCeo(me())) throw new HubError('Solo Dirección General puede cambiar roles.');
    const db = load();
    const target = db.profiles.find((x) => x.id === userId);
    if (!target) throw new HubError('Usuario no encontrado.');
    const antes = target.rol_principal;
    target.rol_principal = rol;
    // Si ya llevaba el área nueva como adicional, deja de ser adicional (y Dirección General no lleva adicionales).
    target.roles_extra = rol === 'CEO' ? [] : (target.roles_extra ?? []).filter((r) => r !== rol);
    // Su horario de siempre se va con el área principal nueva (solo si en ella todavía no tenía ninguno).
    if (antes !== rol && !db.horarios.some((h) => h.user_id === userId && h.area === rol)) {
      for (const h of db.horarios) if (h.user_id === userId && h.area === antes) h.area = rol;
    }
    // Cambiar de rol reinicia los permisos a los valores por defecto del nuevo rol (más lo de sus áreas adicionales).
    aplicarPermisosPorDefecto(db, userId, rol, target.roles_extra);
    persist();
    emitJornadas();
  },
  async setProfileAreas(userId, areas) {
    if (!isCeo(me())) throw new HubError('Solo Dirección General puede cambiar las áreas de una persona.');
    const db = load();
    const target = db.profiles.find((x) => x.id === userId);
    if (!target) throw new HubError('Usuario no encontrado.');
    const nuevas = areas.filter((r, i, a) => a.indexOf(r) === i);
    const problema = validarAreasExtra(target.rol_principal, nuevas);
    if (problema) throw new HubError(problema);
    const antes = target.roles_extra ?? [];
    const sumadas = nuevas.filter((r) => !antes.includes(r));
    const quitadas = antes.filter((r) => !nuevas.includes(r));
    if (sumadas.length === 0 && quitadas.length === 0) return;
    target.roles_extra = nuevas;
    if (quitadas.length === 0) {
      // Solo se suman áreas: se añade lo que dan sin bajar nada de lo que la persona ya tiene.
      const actuales: Partial<Record<Modulo, Flags>> = {};
      for (const x of db.permissions) if (x.user_id === userId) actuales[x.modulo] = { puede_ver: x.puede_ver, puede_crear: x.puede_crear, puede_editar: x.puede_editar, puede_eliminar: x.puede_eliminar };
      const unidas = permisosAlSumarAreas(actuales, sumadas);
      db.permissions = db.permissions.filter((x) => x.user_id !== userId);
      for (const m of MODULOS) {
        const f = unidas[m];
        if (f && f.puede_ver) db.permissions.push({ id: uid(), user_id: userId, modulo: m, ...f });
      }
    } else {
      // Al quitar un área se parte de cero con lo que dan las que quedan.
      aplicarPermisosPorDefecto(db, userId, target.rol_principal, nuevas);
    }
    persist();
    emitJornadas();
  },
  async setProfileActive(userId, activo) {
    const p = me();
    if (!isCeo(p)) throw new HubError('Solo Dirección General puede activar o desactivar usuarios.');
    if (userId === p.id && !activo) throw new HubError('No puedes desactivar tu propia cuenta.');
    const target = load().profiles.find((x) => x.id === userId);
    if (target) target.activo = activo;
    persist();
  },
  async crearUsuario(input) {
    if (!isCeo(me())) throw new HubError('Solo Dirección General puede crear usuarios o restablecer claves.');
    const problema = validarNuevoUsuario(input);
    if (problema) throw new HubError(problema);
    const db = load();
    const email = input.email.trim().toLowerCase();
    if (db.profiles.some((x) => x.email.toLowerCase() === email)) throw new HubError('Ya existe una cuenta con ese correo.');
    const nombre = limpiarNombre(input.nombre);
    const id = uid();
    db.profiles.push({ id, nombre, email, rol_principal: input.rol, roles_extra: [], activo: input.activo, creado_en: nowIso() });
    aplicarPermisosPorDefecto(db, id, input.rol);
    persist();
    // En la demo no hay contraseñas reales: se «entra como» desde la pantalla de acceso. La clave se muestra para ver el flujo.
    return { id, email, nombre, clave_temporal: claveTemporalDemo() };
  },
  async restablecerClave(userId) {
    const p = me();
    if (!isCeo(p)) throw new HubError('Solo Dirección General puede crear usuarios o restablecer claves.');
    if (userId === p.id) throw new HubError('Tu propia clave se cambia desde «Cambiar clave» en el menú.');
    const target = load().profiles.find((x) => x.id === userId);
    if (!target) throw new HubError('Esa persona ya no existe.');
    if (target.rol_principal === 'CEO') throw new HubError('La clave de otra persona de Dirección General no se restablece desde aquí.');
    return { id: target.id, email: target.email, nombre: target.nombre, clave_temporal: claveTemporalDemo() };
  },

  // ── Tareas ────────────────────────────────────────────────────────────────
  async listTasks(area) {
    const p = me();
    const db = load();
    return db.tasks.filter((t) => (!area || t.area === area) && veTarea(p, db, t)).map((t) => ({ ...t, completada_en: cierreDe(t) }));
  },
  async createTask(input) {
    const p = guard(moduloDeArea(input.area), 'crear');
    const t: Task = {
      id: uid(),
      area: input.area,
      titulo: input.titulo.trim(),
      descripcion: input.descripcion ?? null,
      estado: input.estado ?? 'PENDIENTE',
      prioridad: input.prioridad ?? 'MEDIA',
      creado_por: p.id,
      asignado_a: input.asignado_a ?? null,
      fecha_inicio: input.fecha_inicio ?? null,
      fecha_limite: input.fecha_limite ?? null,
      etiquetas: input.etiquetas ?? [],
      metadata_json: input.metadata_json ?? {},
      creado_en: nowIso(),
      actualizado_en: nowIso(),
      completada_en: input.estado === 'APROBADO' ? nowIso() : null,
      fecha_de_direccion: isCeo(p) && !!(input.fecha_inicio || input.fecha_limite),
    };
    if (!isCeo(p) && cambiaAprobacion(null, t)) throw new HubError(MENSAJE_APROBACION_DE_DIRECCION);
    if (t.area === 'AUDIOVISUAL') t.metadata_json = metaDeVideo(null, t.metadata_json);
    const db = load();
    db.tasks.unshift(t);
    notificar(db, avisosDeTarea(null, t, p.id, db.profiles, db.permissions));
    persist();
    return { ...t };
  },
  async updateTask(id, patch) {
    const db = load();
    const t = db.tasks.find((x) => x.id === id);
    if (!t) throw new HubError('La tarea ya no existe.');
    const p = guard(moduloDeArea(t.area), 'editar', 'No tienes permiso para editar este tablero.');
    const mueveFechas = cambiaFechas(t, patch);
    if (mueveFechas && !puedeCambiarFechas(p, t, db.profiles)) throw new HubError(MENSAJE_FECHA_DE_DIRECCION);
    if (!isCeo(p) && cambiaAprobacion(t, { area: patch.area ?? t.area, estado: patch.estado ?? t.estado })) {
      throw new HubError(MENSAJE_APROBACION_DE_DIRECCION);
    }
    const previa = { ...t };
    Object.assign(t, patch, { actualizado_en: nowIso() });
    // Espejo de `trg_tasks_completada` (0015): se fija al pasar a APROBADO, se borra al salir y si no, no se toca.
    t.completada_en = t.estado === previa.estado ? cierreDe(previa) : t.estado === 'APROBADO' ? t.actualizado_en : null;
    if (mueveFechas && isCeo(p)) t.fecha_de_direccion = !!(t.fecha_inicio || t.fecha_limite);
    if (t.area === 'AUDIOVISUAL') {
      t.metadata_json = metaDeVideo(previa, t.metadata_json);
      if (previa.estado === 'APROBADO' && t.estado !== 'APROBADO') {
        t.metadata_json = sinEnvio(t.metadata_json);
        retirarDeRedes(db, previa, p.id);
      }
    }
    syncPostWithTask(db, t);
    if (previa.estado === 'EN_REVISION' && t.estado !== 'EN_REVISION') retirarPedidos(db, t.id);
    notificar(db, [...avisosDeTarea(previa, t, p.id, db.profiles, db.permissions), ...avisosDeFechaTarea(previa, t, p.id, db.profiles, db.permissions)]);
    persist();
    return { ...t };
  },
  async deleteTask(id) {
    const db = load();
    const t = db.tasks.find((x) => x.id === id);
    if (!t) return;
    guard(moduloDeArea(t.area), 'eliminar', 'No tienes permiso para eliminar requerimientos.');
    db.tasks = db.tasks.filter((x) => x.id !== id);
    db.comments = db.comments.filter((c) => c.task_id !== id);
    db.notificaciones = avisosSinEntidad(db.notificaciones, id); // trigger de limpieza
    for (const e of db.sysErrors) if (e.task_id === id) e.task_id = null; // ON DELETE SET NULL
    for (const post of db.posts) {
      if (post.task_id_relacionada === id) {
        post.task_id_relacionada = null; // ON DELETE SET NULL
        if (post.estado === 'ESPERANDO_DISENO') post.estado = 'GUION';
      }
    }
    persist();
  },
  async listComments(taskId) {
    const db = load();
    const t = db.tasks.find((x) => x.id === taskId);
    if (!t) return [];
    if (!veTarea(me(), db, t)) throw new HubError('No tienes permiso para hacer esto.');
    return db.comments.filter((c) => c.task_id === taskId).sort((a, b) => a.creado_en.localeCompare(b.creado_en));
  },
  async addComment(taskId, contenido, menciones) {
    const db = load();
    const t = db.tasks.find((x) => x.id === taskId);
    if (!t) throw new HubError('La tarea ya no existe.');
    const p = me();
    if (!veTarea(p, db, t)) throw new HubError('No tienes permiso para hacer esto.');
    const texto = contenido.trim();
    // Como el trigger `trg_task_comments_menciones`: solo quedan las menciones válidas.
    const validas = sanearMenciones(texto, menciones ?? [], p.id, t.area, db.profiles, db.permissions);
    const c = { id: uid(), task_id: taskId, user_id: p.id, contenido: texto, creado_en: nowIso(), menciones: validas };
    db.comments.push(c);
    notificar(db, avisosDeComentarioTarea(t, p.id, texto, validas, db.profiles, db.permissions));
    persist();
    return { ...c };
  },
  async listMencionables(taskId) {
    const db = load();
    const t = db.tasks.find((x) => x.id === taskId);
    if (!t) return [];
    const p = me();
    // Como `task_mencionables`: solo responde a quien ve el ÁREA (quien únicamente pidió la tarea no puede mencionar a nadie).
    if (!canDo(p, db.permissions, moduloDeArea(t.area), 'ver')) return [];
    return mencionablesDeArea(t.area, p.id, db.profiles, db.permissions).map((x) => x.id);
  },

  // ── Audiovisual ───────────────────────────────────────────────────────────
  async audiovisualDisponible() {
    return true;
  },
  async enviarARedes(taskId, envio) {
    const p = guard('AUDIOVISUAL', 'editar', 'No tienes permiso para enviar videos a Redes.');
    const db = load();
    const t = db.tasks.find((x) => x.id === taskId);
    if (!t) throw new HubError('Ese video ya no existe.');
    let res: ReturnType<typeof prepararEnvio>;
    try {
      res = prepararEnvio(t, envio, { posts: db.posts, perfiles: db.profiles, actor: p.id, ahora: nowIso(), id: uid });
    } catch (e) {
      throw new HubError((e as Error).message);
    }
    if (res.nuevo) db.posts.unshift(res.post);
    else db.posts = db.posts.map((x) => (x.id === res.post.id ? res.post : x));
    t.metadata_json = res.meta;
    t.actualizado_en = nowIso();
    notificar(db, avisosDeMaterial(res.post, p.id, db.profiles, db.permissions));
    persist();
    return { post_id: res.post.id, nuevo: res.nuevo };
  },

  // ── Redes sociales ────────────────────────────────────────────────────────
  async listPosts() {
    guard('REDES_SOCIALES', 'ver');
    return load().posts.map((p) => ({ ...p }));
  },
  async createPost(input: NewPost) {
    const p = guard('REDES_SOCIALES', 'crear');
    const post: SocialPost = {
      id: uid(),
      task_id_relacionada: null,
      red_social: redesDe(input)[0],
      redes: redesDe(input),
      titulo: input.titulo.trim(),
      formato: input.formato ?? null,
      pilar_contenido: input.pilar_contenido ?? null,
      copy: input.copy,
      fecha_publicacion: input.fecha_publicacion,
      estado: input.estado ?? 'IDEA',
      responsable_id: input.responsable_id ?? p.id,
      creado_en: nowIso(),
    };
    load().posts.unshift(post);
    persist();
    return { ...post };
  },
  async updatePost(id, patch) {
    guard('REDES_SOCIALES', 'editar');
    const post = load().posts.find((x) => x.id === id);
    if (!post) throw new HubError('La publicación ya no existe.');
    const antes = post.red_social;
    Object.assign(post, patch);
    // Como el trigger de la 0017: `red_social` es siempre la primera de `redes`.
    if (patch.redes?.length) post.red_social = patch.redes[0];
    else if (post.red_social !== antes) post.redes = [post.red_social];
    persist();
    return { ...post };
  },
  async deletePost(id) {
    guard('REDES_SOCIALES', 'eliminar', 'No tienes permiso para eliminar publicaciones.');
    const db = load();
    db.posts = db.posts.filter((x) => x.id !== id);
    db.notificaciones = avisosSinEntidad(db.notificaciones, id); // trigger de limpieza (0025)
    for (const idea of db.ideas ?? []) if (idea.post_id === id) idea.post_id = null; // ON DELETE SET NULL (la idea sigue «usada»)
    persist();
  },
  async requestDesign(postId, input: NewTask) {
    guard('REDES_SOCIALES', 'editar');
    const db = load();
    const post = db.posts.find((x) => x.id === postId);
    if (!post) throw new HubError('La publicación ya no existe.');
    if (post.task_id_relacionada) throw new HubError('Esta publicación ya tiene una solicitud en Diseño.');
    const task = await demoRepo.createTask({
      ...input,
      area: 'DISENO',
      metadata_json: { ...input.metadata_json, social_post_id: post.id },
    });
    post.task_id_relacionada = task.id;
    post.estado = 'ESPERANDO_DISENO';
    persist();
    return { task, post: { ...post } };
  },

  // ── Redes: banco de ideas (migración 0010) ────────────────────────────────
  async redesMultiples() {
    return true;
  },
  async ideasDisponible() {
    return true;
  },
  async listIdeas() {
    guard('REDES_SOCIALES', 'ver');
    return ordenarIdeas(load().ideas ?? []).map((i) => ({ ...i }));
  },
  async createIdea(input) {
    const p = guard('REDES_SOCIALES', 'crear');
    const err = validarIdea(input);
    if (err) throw new HubError(err);
    const db = load();
    const idea = nuevaIdea(input, p.id, uid(), nowIso());
    (db.ideas ??= []).unshift(idea);
    persist();
    return { ...idea };
  },
  async updateIdea(id, patch) {
    guard('REDES_SOCIALES', 'editar');
    const db = load();
    const idea = db.ideas?.find((x) => x.id === id);
    if (!idea) throw new HubError('La idea ya no existe.');
    if (patch.estado === 'USADA' && patch.post_id && !db.posts.some((x) => x.id === patch.post_id)) throw new HubError('La publicación ya no existe.');
    const r = aplicarCambioIdea(idea, patch, nowIso());
    if (!r.ok) throw new HubError(r.error);
    Object.assign(idea, r.idea);
    persist();
    return { ...idea };
  },
  async deleteIdea(id) {
    guard('REDES_SOCIALES', 'eliminar', 'No tienes permiso para eliminar ideas.');
    const db = load();
    db.ideas = (db.ideas ?? []).filter((x) => x.id !== id);
    persist();
  },

  // ── Solicitar a Sistemas (migración 0010) ─────────────────────────────────
  async solicitudesDisponibles() {
    return true;
  },
  async solicitarSistemas(input) {
    const p = me();
    const err = validarSolicitud(input);
    if (err) throw new HubError(err);
    const db = load();
    if (superaLimite(db.tasks, p.id, isCeo(p))) {
      throw new HubError(`Ya hiciste ${SOLICITUDES_MAX_24H} solicitudes en las últimas 24 horas. Espera a que Sistemas las atienda o agrégalas a una existente.`);
    }
    const t = tareaDeSolicitud(input, p.id, uid(), nowIso());
    db.tasks.unshift(t);
    notificar(db, avisosDeTarea(null, t, p.id, db.profiles, db.permissions)); // trigger trg_tasks_notif: REQ_NUEVO a quienes editan Sistemas
    persist();
    emitSistemas();
    return { ...t };
  },

  // ── SEO: plan de trabajo (espejo de la 0022 y la 0023) ───────────────────────────────
  async seoDisponible() {
    return true;
  },
  async listSeoBloques() {
    guard('SEO', 'ver');
    return structuredClone(load().seoBloques).sort((a, b) => a.pagina.localeCompare(b.pagina) || a.orden - b.orden);
  },
  async createSeoBloque(input) {
    const p = guard('SEO', 'crear');
    const campos = sanearCampos(input.campos);
    const detalles = sanearDetalles(input.detalles);
    const err = validarBloque({ ...input, campos, detalles });
    if (err) throw new HubError(err);
    const db = load();
    const iso = nowIso();
    const b = {
      ...input,
      nombre: input.nombre.trim(),
      campos,
      detalles,
      origen: 'PLAN' as const,
      id: uid(),
      task_id: null,
      publicado_en: null,
      publicado_por: null,
      creado_por: p.id,
      creado_en: iso,
      actualizado_por: p.id,
      actualizado_en: iso,
    };
    db.seoBloques.push(b);
    persist();
    return structuredClone(b);
  },
  async updateSeoBloque(id, patch) {
    const p = guard('SEO', 'editar');
    const db = load();
    const b = bloqueSeo(db, id);
    const contenido = (['pagina', 'nombre', 'tipo', 'campos', 'comentario', 'detalles'] as const).some(
      (k) => patch[k] !== undefined && JSON.stringify(patch[k]) !== JSON.stringify(b[k]),
    );
    if (contenido && tareaAbierta(tareaDelBloque(db, b.task_id))) {
      throw new HubError('Este trabajo ya está enviado a Sistemas. Retíralo o espera a que lo apliquen para cambiarlo.');
    }
    const next = { ...b, ...patch };
    const err = validarBloque(next);
    if (err) throw new HubError(err);
    Object.assign(b, next, { nombre: next.nombre.trim(), actualizado_por: p.id, actualizado_en: nowIso() });
    persist();
    return structuredClone(b);
  },
  async deleteSeoBloque(id) {
    guard('SEO', 'eliminar');
    const db = load();
    const b = bloqueSeo(db, id);
    if (tareaAbierta(tareaDelBloque(db, b.task_id))) throw new HubError('Este trabajo está enviado a Sistemas: retíralo antes de eliminarlo.');
    db.seoBloques = db.seoBloques.filter((x) => x.id !== id);
    persist();
  },
  async seoDisponibilidad(desde, hasta) {
    guard('SEO', 'ver');
    const db = load();
    const personas = db.profiles.filter((p) => esDeSistemas(p, db.permissions)).sort((a, b) => a.nombre.localeCompare(b.nombre));
    const ids = new Set(personas.map((p) => p.id));
    const cargas: { user_id: string; fecha: string; n: number }[] = [];
    for (const t of db.tasks) {
      if (t.area !== 'SISTEMAS' || t.estado === 'APROBADO' || !t.asignado_a || !ids.has(t.asignado_a) || !t.fecha_limite) continue;
      const fecha = diaEc(t.fecha_limite);
      if (fecha < desde || fecha > hasta) continue;
      const previa = cargaDe({ personas: [], cargas }, t.asignado_a, fecha);
      if (previa) cargas.find((c) => c.user_id === t.asignado_a && c.fecha === fecha)!.n += 1;
      else cargas.push({ user_id: t.asignado_a, fecha, n: 1 });
    }
    return {
      personas: personas.map((p) => ({
        id: p.id,
        nombre: p.nombre,
        horarios: structuredClone(db.horarios.filter((h) => h.user_id === p.id && h.periodo <= hasta.slice(0, 7))),
      })),
      cargas,
    };
  },
  async enviarSeoBloque(id, envio) {
    const p = guard('SEO', 'editar', 'No tienes permiso para enviar cambios de SEO.');
    const db = load();
    const b = bloqueSeo(db, id);
    const aCargo = db.profiles.filter((x) => esDeSistemas(x, db.permissions)).map((x) => x.id);
    const err = validarEnvio(b, tareaDelBloque(db, b.task_id), envio, aCargo);
    if (err) throw new HubError(err);
    const iso = nowIso();
    const t: Task = {
      id: uid(),
      area: 'SISTEMAS',
      titulo: tituloDeEnvio(b),
      descripcion: descripcionDeEnvio(b, envio.nota),
      estado: 'PENDIENTE',
      prioridad: envio.prioridad,
      creado_por: p.id,
      asignado_a: envio.responsable_id,
      fecha_inicio: null,
      fecha_limite: envio.fecha_limite,
      etiquetas: ['seo'],
      metadata_json: { categoria: 'DESARROLLO', solicitud: true, seo_bloque_id: b.id },
      creado_en: iso,
      actualizado_en: iso,
      completada_en: null,
      fecha_de_direccion: isCeo(p),
    };
    db.tasks.unshift(t);
    b.task_id = t.id;
    b.actualizado_por = p.id;
    b.actualizado_en = iso;
    notificar(db, avisosDeTarea(null, t, p.id, db.profiles, db.permissions));
    persist();
    emitSistemas();
    return { ...t };
  },
  async retirarSeoBloque(id) {
    guard('SEO', 'editar', 'No tienes permiso para retirar envíos de SEO.');
    const db = load();
    const b = bloqueSeo(db, id);
    const t = tareaDelBloque(db, b.task_id);
    const err = puedeRetirar(t, t ? db.comments.filter((c) => c.task_id === t.id).length : 0);
    if (err || !t) throw new HubError(err ?? 'Este trabajo no está enviado.');
    db.tasks = db.tasks.filter((x) => x.id !== t.id);
    db.notificaciones = avisosSinEntidad(db.notificaciones, t.id);
    b.task_id = null;
    persist();
    emitSistemas();
  },
  async publicarSeoBloque(id) {
    const p = guard('SEO', 'editar', 'No tienes permiso para publicar cambios de SEO.');
    const db = load();
    const b = bloqueSeo(db, id);
    if (tareaAbierta(tareaDelBloque(db, b.task_id))) throw new HubError('La tarea de Sistemas sigue abierta: márcalo como hecho cuando la aprueben.');
    if (!b.task_id && !tieneContenido(b)) throw new HubError('No hay nada que marcar como hecho.');
    const iso = nowIso();
    Object.assign(b, {
      // Un trabajo del plan queda como historial; una sección de la web pasa a mostrar los textos nuevos.
      ...(b.origen === 'WEB' ? { campos: camposPublicados(b.campos), comentario: '', detalles: { ...DETALLES_VACIOS }, pasos: [] } : {}),
      task_id: null,
      publicado_en: iso,
      publicado_por: p.id,
      actualizado_por: p.id,
      actualizado_en: iso,
    });
    persist();
    return structuredClone(b);
  },

  // ── Calendario ────────────────────────────────────────────────────────────
  async listEvents() {
    const p = me();
    const db = load();
    procesarPlanesVencidos(db);
    return db.events.filter((e) => canSeeEvent(p, e, db.access)).map((e) => ({ ...e }));
  },
  async listEventAccess() {
    const p = me();
    const db = load();
    const visibles = new Set(db.events.filter((e) => canSeeEvent(p, e, db.access)).map((e) => e.id));
    return db.access.filter((a) => visibles.has(a.event_id)).map((a) => ({ ...a }));
  },
  async createEvent(input) {
    const p = guard('CALENDARIO', 'crear');
    const db = load();
    const ev: CalendarEvent = {
      id: uid(),
      titulo: input.titulo.trim(),
      descripcion: input.descripcion ?? null,
      tipo_evento: input.tipo_evento,
      fecha_inicio: input.fecha_inicio,
      fecha_fin: input.fecha_fin,
      creado_por: p.id,
      visibilidad: input.visibilidad,
      creado_en: nowIso(),
    };
    db.events.push(ev);
    writeAccess(db, ev.id, input);
    persist();
    return { ...ev };
  },
  async updateEvent(id, input) {
    const p = me();
    const db = load();
    const ev = db.events.find((x) => x.id === id);
    if (!ev) throw new HubError('El evento ya no existe.');
    if (!canEditEvent(p, ev, db.access)) throw new HubError('No puedes editar este evento.');
    Object.assign(ev, {
      titulo: input.titulo.trim(),
      descripcion: input.descripcion ?? null,
      tipo_evento: input.tipo_evento,
      fecha_inicio: input.fecha_inicio,
      fecha_fin: input.fecha_fin,
      visibilidad: input.visibilidad,
    });
    writeAccess(db, ev.id, input);
    persist();
    return { ...ev };
  },
  async deleteEvent(id) {
    const p = me();
    const db = load();
    const ev = db.events.find((x) => x.id === id);
    if (!ev) return;
    if (!isCeo(p) && ev.creado_por !== p.id) throw new HubError('Solo el creador o Dirección General pueden eliminarlo.');
    db.events = db.events.filter((x) => x.id !== id);
    db.access = db.access.filter((a) => a.event_id !== id);
    persist();
  },

  // ── Calendarios en preparación (migración 0011) ───────────────────────────
  async planesDisponible() {
    return true;
  },
  async planesCreanTareas() {
    return true;
  },
  async planesCreanPublicaciones() {
    return true;
  },
  async listPlanes() {
    const p = me();
    const db = load();
    procesarPlanesVencidos(db);
    if (!isCeo(p)) return []; // RLS: solo Dirección General los ve
    return (db.planes ?? []).map((x) => ({ ...x }));
  },
  async listPlanItems() {
    const p = me();
    if (!isCeo(p)) return [];
    return (load().planItems ?? []).map((x) => ({ ...x }));
  },
  async createPlan(input) {
    const p = soloCeo();
    const db = load();
    const err = validarPlan(input);
    if (err) throw new HubError(err);
    const plan = crearPlan(input, p.id, uid(), nowIso());
    (db.planes ??= []).push(plan);
    persist();
    return { ...plan };
  },
  async updatePlan(id, patch) {
    soloCeo();
    const db = load();
    const plan = planDe(db, id);
    const r = aplicarCambioPlan(plan, patch, nowIso());
    if (!r.ok) throw new HubError(r.error);
    Object.assign(plan, r.valor);
    persist();
    return { ...plan };
  },
  async deletePlan(id) {
    soloCeo();
    const db = load();
    const plan = db.planes?.find((x) => x.id === id);
    if (!plan) return;
    if (!puedeBorrarPlan(plan)) throw new HubError(MENSAJE_PLAN_ENVIADO_NO_SE_BORRA);
    db.planes = (db.planes ?? []).filter((x) => x.id !== id);
    db.planItems = (db.planItems ?? []).filter((i) => i.plan_id !== id); // ON DELETE CASCADE
    for (const t of db.tasks) if (t.plan_id === id) Object.assign(t, { plan_id: null, plan_item_id: null }); // ON DELETE SET NULL
    for (const p of db.posts) if (p.plan_id === id) Object.assign(p, { plan_id: null, plan_item_id: null }); // ON DELETE SET NULL
    db.notificaciones = avisosSinEntidad(db.notificaciones, id); // trigger trg_cal_planes_notif_del
    persist();
  },
  async createPlanItem(input) {
    soloCeo();
    const db = load();
    const plan = planDe(db, input.plan_id);
    if (!puedeEditarPlan(plan)) throw new HubError(MENSAJE_ACTIVIDADES_SOLO_EN_ESPERA);
    const err = validarActividad(input);
    if (err) throw new HubError(err);
    if ((db.planItems ?? []).filter((i) => i.plan_id === plan.id).length >= ACTIVIDADES_POR_PLAN_MAX) {
      throw new HubError(`Un calendario admite hasta ${ACTIVIDADES_POR_PLAN_MAX} actividades.`);
    }
    const item = crearActividad(input, uid(), nowIso());
    (db.planItems ??= []).push(item);
    persist();
    return { ...item };
  },
  async updatePlanItem(id, patch) {
    soloCeo();
    const db = load();
    const item = db.planItems?.find((x) => x.id === id);
    if (!item) throw new HubError('Esa actividad ya no existe.');
    if (!puedeEditarPlan(planDe(db, item.plan_id))) throw new HubError(MENSAJE_ACTIVIDADES_SOLO_EN_ESPERA);
    const r = aplicarCambioActividad(item, patch);
    if (!r.ok) throw new HubError(r.error);
    Object.assign(item, r.valor);
    persist();
    return { ...item };
  },
  async deletePlanItem(id) {
    soloCeo();
    const db = load();
    const item = db.planItems?.find((x) => x.id === id);
    if (!item) return;
    if (!puedeEditarPlan(planDe(db, item.plan_id))) throw new HubError(MENSAJE_ACTIVIDADES_SOLO_EN_ESPERA);
    db.planItems = (db.planItems ?? []).filter((x) => x.id !== id);
    for (const t of db.tasks) if (t.plan_item_id === id) t.plan_item_id = null; // ON DELETE SET NULL
    for (const p of db.posts) if (p.plan_item_id === id) p.plan_item_id = null; // ON DELETE SET NULL
    persist();
  },
  async enviarPlan(id) {
    const p = soloCeo('Solo Dirección General envía calendarios.');
    const db = load();
    const r = enviarPlanDemo(db, planDe(db, id), p.id);
    persist();
    return r;
  },
  async programarPlan(id, cuando) {
    soloCeo('Solo Dirección General programa envíos.');
    const db = load();
    const plan = planDe(db, id);
    const n = (db.planItems ?? []).filter((i) => i.plan_id === id).length;
    const r = calcularProgramacion(plan, cuando, n, new Date(), nowIso());
    if (!r.ok) throw new HubError(r.error);
    Object.assign(plan, r.valor);
    persist();
    return { ...plan };
  },
  async quitarProgramacionPlan(id) {
    soloCeo('Solo Dirección General cambia envíos.');
    const db = load();
    const plan = planDe(db, id);
    const r = quitarProgramacion(plan, nowIso());
    if (!r.ok) throw new HubError(r.error);
    Object.assign(plan, r.valor);
    persist();
    return { ...plan };
  },
  async retirarPlan(id) {
    soloCeo('Solo Dirección General retira calendarios.');
    const db = load();
    const plan = planDe(db, id);
    const r = marcarRetirado(plan, nowIso());
    if (!r.ok) throw new HubError(r.error);
    const ids = new Set(db.events.filter((e) => e.plan_id === id).map((e) => e.id));
    db.events = db.events.filter((e) => !ids.has(e.id));
    db.access = db.access.filter((a) => !ids.has(a.event_id));
    // Las tareas que nadie ha empezado se van con el calendario; las que ya están en marcha se quedan en el tablero.
    const sinEmpezar = new Set(tareasQueSeRetiran(id, db.tasks, db.comments));
    db.tasks = db.tasks.filter((t) => !sinEmpezar.has(t.id));
    for (const t of sinEmpezar) db.notificaciones = avisosSinEntidad(db.notificaciones, t);
    for (const e of db.sysErrors) if (e.task_id && sinEmpezar.has(e.task_id)) e.task_id = null; // ON DELETE SET NULL
    // Las publicaciones que siguen como nacieron (en «Idea», sin diseño) se van; las que Redes ya trabajó se quedan.
    const sinTrabajar = new Set(postsQueSeRetiran(id, db.posts, db.tasks));
    db.posts = db.posts.filter((p) => !sinTrabajar.has(p.id));
    for (const i of db.ideas ?? []) if (i.post_id && sinTrabajar.has(i.post_id)) i.post_id = null; // ON DELETE SET NULL
    db.notificaciones = avisosSinEntidad(db.notificaciones, id);
    Object.assign(plan, r.valor);
    persist();
    emitNotificaciones();
    return ids.size + sinEmpezar.size + sinTrabajar.size;
  },

  // ── Marketing (Fase 2) ────────────────────────────────────────────────────
  async listCampaigns() {
    guard('MARKETING', 'ver');
    return load().campaigns.map((c) => ({ ...c }));
  },
  async createCampaign(input) {
    const p = guard('MARKETING', 'crear');
    const db = load();
    const err = validarCampana(input);
    if (err) throw new HubError(err);
    if (db.campaigns.some((c) => c.utm_campaign === input.utm_campaign)) {
      throw new HubError('Ya existe una campaña con ese código UTM. Cámbialo para que la atribución no se mezcle.');
    }
    const c: Campaign = {
      id: uid(),
      nombre: input.nombre.trim(),
      descripcion: input.descripcion?.trim() || null,
      canal: input.canal,
      objetivo: input.objetivo,
      estado: 'BORRADOR', // toda campaña nace en borrador, la cree quien la cree
      presupuesto: input.presupuesto,
      fecha_inicio: input.fecha_inicio,
      fecha_fin: input.fecha_fin,
      utm_campaign: input.utm_campaign,
      creado_por: p.id,
      decidido_por: null,
      decidido_en: null,
      nota_decision: null,
      creado_en: nowIso(),
      actualizado_en: nowIso(),
    };
    db.campaigns.unshift(c);
    persist();
    return { ...c };
  },
  async updateCampaign(id, patch) {
    const p = guard('MARKETING', 'editar');
    const db = load();
    const c = db.campaigns.find((x) => x.id === id);
    if (!c) throw new HubError('La campaña ya no existe.');
    const ceo = isCeo(p);

    // Mismas reglas que el trigger trg_campaigns_guard de Postgres.
    if (c.estado === 'FINALIZADA') throw new HubError('Una campaña finalizada no se puede modificar.');
    const next = { ...c, ...patch };
    const estructural = patch.canal !== undefined || patch.objetivo !== undefined || patch.utm_campaign !== undefined;
    const cambiaEstructura =
      (patch.canal !== undefined && patch.canal !== c.canal) ||
      (patch.objetivo !== undefined && patch.objetivo !== c.objetivo) ||
      (patch.utm_campaign !== undefined && patch.utm_campaign !== c.utm_campaign);
    if (estructural && cambiaEstructura && !ES_BORRADOR_O_RECHAZADA(c.estado)) {
      throw new HubError('El canal, el objetivo y el código UTM solo se pueden cambiar en borrador o rechazada.');
    }
    if (patch.presupuesto !== undefined && patch.presupuesto !== c.presupuesto && !puedeCambiarPresupuesto(c.estado, ceo)) {
      throw new HubError('El presupuesto de una campaña ya enviada solo lo cambia Dirección General. Devuélvela a borrador para modificarlo.');
    }
    const err = validarCampana(next);
    if (err) throw new HubError(err);
    if (patch.utm_campaign && db.campaigns.some((x) => x.id !== id && x.utm_campaign === patch.utm_campaign)) {
      throw new HubError('Ya existe una campaña con ese código UTM.');
    }

    if (patch.estado && patch.estado !== c.estado) {
      const permitidas = transicionesPermitidas(c.estado, { esCeo: ceo, puedeEditar: true });
      if (!permitidas.includes(patch.estado)) {
        throw new HubError(
          esDecision(patch.estado)
            ? 'Solo Dirección General puede aprobar o rechazar presupuestos.'
            : 'Ese cambio de estado no está permitido desde el estado actual.',
        );
      }
      if (patch.estado === 'RECHAZADA' && !patch.nota_decision?.trim()) {
        throw new HubError('Explica el motivo del rechazo para que Marketing pueda corregirlo.');
      }
      if (esDecision(patch.estado)) {
        c.decidido_por = p.id;
        c.decidido_en = nowIso();
        c.nota_decision = patch.nota_decision?.trim() || null;
      } else if (patch.estado === 'PENDIENTE_APROBACION') {
        c.decidido_por = null;
        c.decidido_en = null;
        c.nota_decision = null;
      }
    }

    const estadoPrevio = c.estado;
    const { estado, nota_decision: _nota, ...resto } = patch;
    void _nota;
    Object.assign(c, resto);
    if (estado) c.estado = estado;
    c.actualizado_en = nowIso();
    if (estadoPrevio === 'PENDIENTE_APROBACION' && c.estado !== 'PENDIENTE_APROBACION') retirarPedidos(db, c.id);
    notificar(db, avisosDeCampana({ estado: estadoPrevio }, c, p.id, db.profiles));
    persist();
    return { ...c };
  },
  async deleteCampaign(id) {
    guard('MARKETING', 'eliminar', 'No tienes permiso para eliminar campañas.');
    const db = load();
    const c = db.campaigns.find((x) => x.id === id);
    if (!c) return;
    if (!ES_BORRADOR_O_RECHAZADA(c.estado)) {
      throw new HubError('Solo se pueden eliminar campañas en borrador o rechazadas: el gasto registrado no se borra.');
    }
    db.campaigns = db.campaigns.filter((x) => x.id !== id);
    for (const u of db.utm) if (u.campaign_id === id) u.campaign_id = null; // ON DELETE SET NULL
    db.notificaciones = avisosSinEntidad(db.notificaciones, id); // trigger de limpieza
    persist();
  },
  async listMetrics() {
    guard('MARKETING', 'ver');
    return load().metrics.map((m) => ({ ...m }));
  },
  async saveMetric(input) {
    const db = load();
    const existente = db.metrics.find((m) => m.campaign_id === input.campaign_id && m.fecha === input.fecha);
    const p = guard('MARKETING', existente ? 'editar' : 'crear');
    const c = db.campaigns.find((x) => x.id === input.campaign_id);
    if (!c) throw new HubError('La campaña ya no existe.');
    if (!aceptaMetricas(c.estado)) {
      throw new HubError('Solo se registran resultados en campañas activas, pausadas o finalizadas (primero debe aprobarse y lanzarse).');
    }
    const err = validarMetrica(input);
    if (err) throw new HubError(err);
    if (existente) {
      Object.assign(existente, input);
      persist();
      return { ...existente };
    }
    const m: MarketingMetric = { id: uid(), ...input, creado_por: p.id, creado_en: nowIso() };
    db.metrics.push(m);
    persist();
    return { ...m };
  },
  async deleteMetric(id) {
    guard('MARKETING', 'eliminar', 'No tienes permiso para eliminar registros de resultados.');
    const db = load();
    db.metrics = db.metrics.filter((m) => m.id !== id);
    persist();
  },
  async listBudgets() {
    guard('MARKETING', 'ver');
    return load().budgets.map((b) => ({ ...b }));
  },
  async setBudget(canal, periodo, monto) {
    const p = me();
    if (!isCeo(p)) throw new HubError('Solo Dirección General asigna los presupuestos por canal.');
    if (!/^\d{4}-\d{2}-01$/.test(periodo)) throw new HubError('El periodo debe ser el primer día del mes.');
    if (!Number.isFinite(monto) || monto < 0) throw new HubError('El presupuesto no puede ser negativo.');
    const db = load();
    let b = db.budgets.find((x) => x.canal === canal && x.periodo === periodo);
    if (b) {
      b.monto = monto;
      b.actualizado_por = p.id;
      b.actualizado_en = nowIso();
    } else {
      b = { id: uid(), canal, periodo, monto, actualizado_por: p.id, actualizado_en: nowIso() } satisfies ChannelBudget;
      db.budgets.push(b);
    }
    persist();
    return { ...b };
  },
  async listUtmLinks() {
    guard('MARKETING', 'ver');
    return load().utm.map((u) => ({ ...u }));
  },
  async createUtmLink(input) {
    const p = guard('MARKETING', 'crear');
    const db = load();
    const err = validarUtm(input);
    if (err) throw new HubError(err);
    if (input.campaign_id) {
      const c = db.campaigns.find((x) => x.id === input.campaign_id);
      if (!c) throw new HubError('La campaña ya no existe.');
      if (c.utm_campaign !== input.utm_campaign) {
        throw new HubError('El código de campaña del enlace debe coincidir con el de la campaña elegida.');
      }
    }
    if (db.utm.some((u) => llaveUtm(u) === llaveUtm(input))) {
      throw new HubError('Ya existe un enlace idéntico (mismo destino y mismos parámetros).');
    }
    const u: UtmLink = {
      id: uid(),
      ...input,
      nombre: input.nombre.trim(),
      utm_content: input.utm_content || null,
      utm_term: input.utm_term || null,
      clics: 0,
      leads: 0,
      conversiones: 0,
      creado_por: p.id,
      creado_en: nowIso(),
    };
    db.utm.unshift(u);
    persist();
    return { ...u };
  },
  async updateUtmLink(id, patch) {
    guard('MARKETING', 'editar');
    const u = load().utm.find((x) => x.id === id);
    if (!u) throw new HubError('El enlace ya no existe.');
    for (const k of ['clics', 'leads', 'conversiones'] as const) {
      const v = patch[k];
      if (v !== undefined && (!Number.isInteger(v) || v < 0)) throw new HubError('Los contadores deben ser números enteros, cero o más.');
    }
    Object.assign(u, patch);
    persist();
    return { ...u };
  },
  async deleteUtmLink(id) {
    guard('MARKETING', 'eliminar', 'No tienes permiso para eliminar enlaces.');
    const db = load();
    db.utm = db.utm.filter((u) => u.id !== id);
    persist();
  },

  // ── RR.HH. (Fase 3) ───────────────────────────────────────────────────────
  async listCandidates() {
    guard('RRHH', 'ver');
    return load().candidates.map((c) => ({ ...c }));
  },
  async createCandidate(input) {
    const p = guard('RRHH', 'crear');
    const err = validarCandidato(input) ?? validarAccion(input.proxima_accion);
    if (err) throw new HubError(err);
    const db = load();
    const ahora = nowIso();
    const c: Candidate = {
      id: uid(),
      ...normalizarAccion(input.proxima_accion, input.proxima_accion_en, 'EN_CURSO'),
      nombre: input.nombre.trim(),
      telefono: limpio(input.telefono),
      email: limpio(input.email),
      ciudad: limpio(input.ciudad),
      ruc: limpio(input.ruc),
      origen: input.origen,
      utm_campaign: input.origen === 'CAMPANA' ? limpio(input.utm_campaign) : null,
      lider: limpio(input.lider),
      responsable_id: input.responsable_id ?? null,
      // Todo candidato nace como postulante en curso (trigger trg_candidates_guard).
      etapa: 'POSTULANTE',
      estado: 'EN_CURSO',
      motivo_salida: null,
      detalle_salida: null,
      etapa_desde: ahora,
      activado_en: null,
      salida_en: null,
      creado_por: p.id,
      creado_en: ahora,
      actualizado_en: ahora,
    };
    db.candidates.unshift(c);
    db.candEvents.push({ id: uid(), candidate_id: c.id, tipo: 'ETAPA', etapa: 'POSTULANTE', estado: 'EN_CURSO', motivo: null, contenido: null, por: p.id, creado_en: ahora });
    persist();
    return { ...c };
  },
  async updateCandidate(id, patch) {
    const p = guard('RRHH', 'editar');
    const db = load();
    const c = db.candidates.find((x) => x.id === id);
    if (!c) throw new HubError('El candidato ya no existe.');

    const { etapa, estado, motivo_salida, detalle_salida, ...datos } = patch;
    const reabre = c.estado !== 'EN_CURSO' && estado === 'EN_CURSO';

    // Mismas reglas que el trigger trg_candidates_guard de Postgres.
    if (c.estado !== 'EN_CURSO' && !reabre) {
      throw new HubError('Un candidato descartado o dado de baja no se edita: reábrelo primero.');
    }
    if (reabre && etapa !== undefined && etapa !== c.etapa) {
      throw new HubError('Para reabrir a un candidato no cambies su etapa a la vez.');
    }

    const next: Candidate = {
      ...c,
      ...datos,
      nombre: datos.nombre !== undefined ? datos.nombre.trim() : c.nombre,
      telefono: datos.telefono !== undefined ? limpio(datos.telefono) : c.telefono,
      email: datos.email !== undefined ? limpio(datos.email) : c.email,
      ciudad: datos.ciudad !== undefined ? limpio(datos.ciudad) : c.ciudad,
      ruc: datos.ruc !== undefined ? limpio(datos.ruc) : c.ruc,
      lider: datos.lider !== undefined ? limpio(datos.lider) : c.lider,
      utm_campaign: limpio(datos.utm_campaign !== undefined ? datos.utm_campaign : c.utm_campaign),
    };
    if (next.origen !== 'CAMPANA') next.utm_campaign = null;
    const errDatos = validarCandidato(next) ?? validarAccion(next.proxima_accion);
    if (errDatos) throw new HubError(errDatos);

    const ahora = nowIso();
    const cierra = estado !== undefined && estado !== 'EN_CURSO' && c.estado === 'EN_CURSO';
    const mueve = etapa !== undefined && etapa !== c.etapa;
    let evento: Omit<CandidateEvent, 'id' | 'candidate_id' | 'por' | 'tipo'> | null = null;

    if (reabre) {
      next.estado = 'EN_CURSO';
      next.motivo_salida = null;
      next.detalle_salida = null;
      next.salida_en = null;
      next.etapa_desde = ahora;
      evento = { etapa: next.etapa, estado: 'EN_CURSO', motivo: null, contenido: null, creado_en: ahora };
    } else if (cierra) {
      if (mueve) throw new HubError('No cambies la etapa al registrar la salida.');
      const e = validarSalida(c, estado, motivo_salida, detalle_salida);
      if (e) throw new HubError(e);
      next.estado = estado;
      next.motivo_salida = motivo_salida ?? null;
      next.detalle_salida = limpio(detalle_salida);
      next.salida_en = ahora;
      evento = { etapa: next.etapa, estado, motivo: next.motivo_salida, contenido: next.detalle_salida, creado_en: ahora };
    } else {
      next.motivo_salida = null;
      next.detalle_salida = null;
      next.salida_en = null;
      if (mueve) {
        const cambio = evaluarCambioEtapa({ ...c, ruc: next.ruc }, etapa, db.checklist, hechosDe(c.id, db.checks));
        if (!cambio.ok) throw new HubError(cambio.error ?? 'No se puede mover al candidato de etapa.');
        next.etapa = etapa;
        next.etapa_desde = ahora;
        if (etapa === 'ACTIVO') next.activado_en = c.activado_en ?? ahora;
        evento = { etapa, estado: 'EN_CURSO', motivo: null, contenido: null, creado_en: ahora };
      }
    }

    // Como el trigger trg_candidates_zaccion (corre después del guard): recorta, quita la fecha huérfana y borra la acción de quien salió.
    Object.assign(next, normalizarAccion(next.proxima_accion, next.proxima_accion_en, next.estado));
    next.actualizado_en = ahora;
    Object.assign(c, next);
    if (evento) db.candEvents.push({ id: uid(), candidate_id: c.id, tipo: 'ETAPA', por: p.id, ...evento });
    persist();
    return { ...c };
  },
  async deleteCandidate(id) {
    guard('RRHH', 'eliminar', 'No tienes permiso para eliminar candidatos.');
    const db = load();
    db.candidates = db.candidates.filter((c) => c.id !== id);
    db.checks = db.checks.filter((k) => k.candidate_id !== id); // ON DELETE CASCADE
    db.candEvents = db.candEvents.filter((e) => e.candidate_id !== id);
    persist();
  },
  async listChecklistItems() {
    guard('RRHH', 'ver');
    return load().checklist.map((i) => ({ ...i }));
  },
  async createChecklistItem(input) {
    const p = guard('RRHH', 'crear');
    const err = validarItem(input);
    if (err) throw new HubError(err);
    const it: ChecklistItem = {
      id: uid(),
      ...input,
      titulo: input.titulo.trim(),
      descripcion: limpio(input.descripcion),
      url: limpio(input.url),
      formato: input.tipo === 'MATERIAL' ? input.formato : null,
      creado_por: p.id,
      creado_en: nowIso(),
    };
    load().checklist.push(it);
    persist();
    return { ...it };
  },
  async updateChecklistItem(id, patch) {
    guard('RRHH', 'editar');
    const it = load().checklist.find((x) => x.id === id);
    if (!it) throw new HubError('El elemento ya no existe.');
    const next = { ...it, ...patch };
    const err = validarItem(next);
    if (err) throw new HubError(err);
    Object.assign(it, patch, {
      titulo: next.titulo.trim(),
      descripcion: limpio(next.descripcion),
      url: limpio(next.url),
      formato: it.tipo === 'MATERIAL' ? next.formato : null,
    });
    persist();
    return { ...it };
  },
  async deleteChecklistItem(id) {
    guard('RRHH', 'eliminar', 'No tienes permiso para eliminar elementos.');
    const db = load();
    db.checklist = db.checklist.filter((i) => i.id !== id);
    db.checks = db.checks.filter((k) => k.item_id !== id); // ON DELETE CASCADE
    persist();
  },
  async listCandidateChecks() {
    guard('RRHH', 'ver');
    return load().checks.map((k) => ({ ...k }));
  },
  async setCandidateCheck(candidateId, itemId, hecho) {
    const p = guard('RRHH', 'editar');
    const db = load();
    const c = db.candidates.find((x) => x.id === candidateId);
    const it = db.checklist.find((x) => x.id === itemId);
    if (!c || !it) throw new HubError('El candidato o el elemento ya no existe.');
    // Mismas reglas que trg_checks_guard.
    if (c.estado !== 'EN_CURSO') throw new HubError('El candidato ya salió del proceso: su checklist no se modifica. Reábrelo primero.');
    if (it.etapa !== c.etapa) throw new HubError('Solo se marcan los elementos de la etapa en la que está el candidato.');
    const i = db.checks.findIndex((k) => k.candidate_id === candidateId && k.item_id === itemId);
    if (hecho) {
      if (!it.activo) throw new HubError('Ese elemento está desactivado.');
      if (i < 0) db.checks.push({ candidate_id: candidateId, item_id: itemId, hecho_por: p.id, hecho_en: nowIso() });
    } else if (i >= 0) {
      db.checks.splice(i, 1);
    }
    persist();
  },
  async listCandidateEvents() {
    guard('RRHH', 'ver');
    return load().candEvents.map((e) => ({ ...e }));
  },
  async addCandidateNote(candidateId, contenido) {
    const p = guard('RRHH', 'editar');
    const db = load();
    if (!db.candidates.some((c) => c.id === candidateId)) throw new HubError('El candidato ya no existe.');
    const texto = contenido.trim();
    if (!texto) throw new HubError('Escribe la nota antes de guardarla.');
    if (texto.length > 2000) throw new HubError('La nota es demasiado larga (máximo 2000 caracteres).');
    const e: CandidateEvent = { id: uid(), candidate_id: candidateId, tipo: 'NOTA', etapa: null, estado: null, motivo: null, contenido: texto, por: p.id, creado_en: nowIso() };
    db.candEvents.push(e);
    persist();
    return { ...e };
  },

  // ── CRM de ventas (Fase 4) ────────────────────────────────────────────────
  async listSedes() {
    guard('VENTAS', 'ver');
    return load().crmSedes.map((s) => ({ ...s }));
  },
  async listVendedores() {
    guard('VENTAS', 'ver');
    return load().vendedores.map((v) => ({ ...v }));
  },
  async updateVendedor(id, patch) {
    guard('VENTAS', 'editar');
    const db = load();
    const v = db.vendedores.find((x) => x.id === id);
    if (!v) throw new HubError('Ese vendedor ya no existe en el CRM.');
    if (patch.pausado !== undefined) v.pausado = patch.pausado;
    if ('nota' in patch) {
      const nota = limpio(patch.nota);
      if (nota && nota.length > 1000) throw new HubError('La nota es demasiado larga (máximo 1000 caracteres).');
      v.nota = nota;
    }
    if ('candidate_id' in patch) {
      const c = patch.candidate_id ?? null;
      if (c && !db.candidates.some((x) => x.id === c)) throw new HubError('Ese postulante de RR.HH. ya no existe.');
      v.candidate_id = c;
    }
    persist();
    return { ...v };
  },

  async listCrmClientes() {
    guard('VENTAS', 'ver');
    return load().clientes.map((c) => ({ ...c }));
  },
  async createCliente(input) {
    const p = guard('VENTAS', 'crear');
    const err = validarCliente(input);
    if (err) throw new HubError(err);
    const db = load();
    const telefono = limpio(input.telefono);
    const email = limpio(input.email)?.toLowerCase() ?? null;
    const vendedor_id = input.vendedor_id ?? null;
    const clave = claveCliente({ telefono, email, nombre: input.nombre, vendedor_id });
    if (db.clientes.some((c) => c.clave === clave)) throw new HubError('Ya existe un cliente con ese teléfono, correo o nombre.');
    const ahora = nowIso();
    const c: Cliente = {
      id: uid(),
      clave,
      nombre: input.nombre.trim(),
      empresa: limpio(input.empresa),
      telefono,
      email,
      perfil: input.perfil ?? null,
      sede_id: input.sede_id ?? null,
      vendedor_id,
      origen: 'MANUAL',
      notas: limpio(input.notas),
      creado_por: p.id,
      creado_en: ahora,
      actualizado_en: ahora,
    };
    db.clientes.unshift(c);
    persist();
    return { ...c };
  },
  async updateCliente(id, patch) {
    guard('VENTAS', 'editar');
    const db = load();
    const c = db.clientes.find((x) => x.id === id);
    if (!c) throw new HubError('El cliente ya no existe.');
    const next: Cliente = {
      ...c,
      nombre: patch.nombre !== undefined ? patch.nombre.trim() : c.nombre,
      empresa: patch.empresa !== undefined ? limpio(patch.empresa) : c.empresa,
      telefono: patch.telefono !== undefined ? limpio(patch.telefono) : c.telefono,
      email: patch.email !== undefined ? (limpio(patch.email)?.toLowerCase() ?? null) : c.email,
      perfil: patch.perfil !== undefined ? patch.perfil : c.perfil,
      sede_id: patch.sede_id !== undefined ? patch.sede_id : c.sede_id,
      vendedor_id: patch.vendedor_id !== undefined ? patch.vendedor_id : c.vendedor_id,
      notas: patch.notas !== undefined ? limpio(patch.notas) : c.notas,
    };
    const err = validarCliente(next);
    if (err) throw new HubError(err);
    if (c.origen === 'SELLERS' && (next.nombre !== c.nombre || next.telefono !== c.telefono || next.email !== c.email)) {
      throw new HubError('El nombre, teléfono y correo de este cliente vienen de Connexo Sellers: corrígelos allí.');
    }
    if (c.origen !== 'SELLERS') {
      next.clave = claveCliente({ telefono: next.telefono, email: next.email, nombre: next.nombre, vendedor_id: next.vendedor_id });
      if (db.clientes.some((x) => x.id !== c.id && x.clave === next.clave)) throw new HubError('Ya existe un cliente con ese teléfono, correo o nombre.');
    }
    next.actualizado_en = nowIso();
    Object.assign(c, next);
    persist();
    return { ...c };
  },
  async deleteCliente(id) {
    guard('VENTAS', 'eliminar');
    const db = load();
    if (db.ventas.some((v) => v.cliente_id === id)) throw new HubError('No se borra un cliente con ventas registradas en Connexo Sellers.');
    db.clientes = db.clientes.filter((c) => c.id !== id);
    for (const l of db.leads) if (l.cliente_id === id) l.cliente_id = null;
    persist();
  },
  async listCrmVentas() {
    guard('VENTAS', 'ver');
    return load().ventas.map((v) => ({ ...v }));
  },
  async listCrmPagos() {
    guard('VENTAS', 'ver');
    return load().pagos.map((x) => ({ ...x }));
  },

  async listLeads() {
    guard('VENTAS', 'ver');
    return load().leads.map((l) => ({ ...l }));
  },
  async createLead(input) {
    const p = guard('VENTAS', 'crear');
    if (input.origen === 'WEBHOOK' || input.origen === 'FORMULARIO') {
      throw new HubError('Los leads de webhook y formulario llegan solo por la ingesta; aquí elige otro origen.');
    }
    const db = load();
    const res = crearLead(input, uid(), p.id, ctxLead(db));
    if (res.error !== undefined) throw new HubError(res.error);
    db.leads.unshift(res.lead);
    volcarEventos(db, res.lead.id, res.eventos, p.id, res.lead.creado_en);
    avisarAsignacion(db, res.lead, p.id);
    persist();
    return { ...res.lead };
  },
  async updateLead(id, patch) {
    const p = guard('VENTAS', 'editar');
    const db = load();
    const actual = db.leads.find((l) => l.id === id);
    if (!actual) throw new HubError('El lead ya no existe.');
    const res = aplicarCambioLead(actual, patch, ctxLead(db));
    if (res.error !== undefined) throw new HubError(res.error);
    const cambioVendedor = res.lead.vendedor_id !== actual.vendedor_id;
    Object.assign(actual, res.lead);
    volcarEventos(db, actual.id, res.eventos, p.id, actual.actualizado_en);
    if (cambioVendedor) avisarAsignacion(db, actual, p.id);
    persist();
    return { ...actual };
  },
  async deleteLead(id) {
    guard('VENTAS', 'eliminar');
    const db = load();
    const l = db.leads.find((x) => x.id === id);
    if (!l) return;
    if (l.estado === 'GANADO') throw new HubError('Un lead ganado no se borra: es el rastro de una venta de Connexo Sellers.');
    db.leads = db.leads.filter((x) => x.id !== id);
    db.leadEvents = db.leadEvents.filter((e) => e.lead_id !== id);
    persist();
  },
  async listLeadEvents() {
    guard('VENTAS', 'ver');
    return load().leadEvents.map((e) => ({ ...e }));
  },
  async addLeadEvent(leadId, tipo, contenido) {
    const p = guard('VENTAS', 'editar');
    const db = load();
    const lead = db.leads.find((l) => l.id === leadId);
    if (!lead) throw new HubError('El lead ya no existe.');
    const texto = contenido.trim();
    if (!texto) throw new HubError('Escribe de qué trató antes de guardar.');
    if (texto.length > 2000) throw new HubError('El texto es demasiado largo (máximo 2000 caracteres).');
    const ahora = nowIso();
    const e: LeadEvent = { id: uid(), lead_id: leadId, tipo, etapa: null, estado: null, motivo: null, vendedor_id: null, contenido: texto, por: p.id, creado_en: ahora };
    db.leadEvents.push(e);
    // Una llamada, un WhatsApp o un correo cuentan como primer contacto (trigger trg_crm_eventos_contacto).
    if (tipo !== 'NOTA' && lead.estado === 'EN_CURSO' && !lead.primer_contacto_en) lead.primer_contacto_en = ahora;
    persist();
    return { ...e };
  },
  async autoassignLead(id) {
    const p = guard('VENTAS', 'editar', 'No tienes permiso para repartir leads.');
    const db = load();
    const lead = db.leads.find((l) => l.id === id);
    if (!lead) throw new HubError('El lead no existe.');
    if (lead.estado !== 'EN_CURSO') throw new HubError('Solo se reparten leads en curso.');
    if (lead.vendedor_id) throw new HubError('El lead ya tiene vendedor.');
    if (db.crmConfig.modo_distribucion === 'MANUAL') throw new HubError('La distribución está en modo manual: cambia el modo en «Reglas» o asigna a mano.');
    const vend = elegirVendedor({ config: db.crmConfig, vendedores: db.vendedores, candidatos: db.candidates, leads: db.leads, sede: lead.sede_id });
    if (!vend) throw new HubError('No hay vendedores disponibles: certificados, sin pausa y con cupo.');
    const res = aplicarCambioLead(lead, { vendedor_id: vend.id }, ctxLead(db, 'AUTO'));
    if (res.error !== undefined) throw new HubError(res.error);
    Object.assign(lead, res.lead);
    volcarEventos(db, lead.id, res.eventos, p.id, lead.actualizado_en);
    avisarAsignacion(db, lead, p.id);
    persist();
    return vend.id;
  },
  async autoassignPending() {
    const p = guard('VENTAS', 'editar', 'No tienes permiso para repartir leads.');
    const db = load();
    if (db.crmConfig.modo_distribucion === 'MANUAL') throw new HubError('La distribución está en modo manual: cambia el modo en «Reglas» o asigna a mano.');
    const pendientes = db.leads.filter((l) => l.estado === 'EN_CURSO' && !l.vendedor_id).sort((a, b) => a.creado_en.localeCompare(b.creado_en));
    let n = 0;
    for (const lead of pendientes) {
      const vend = elegirVendedor({ config: db.crmConfig, vendedores: db.vendedores, candidatos: db.candidates, leads: db.leads, sede: lead.sede_id });
      if (!vend) break; // sin cupo para nadie: el resto sigue esperando
      const res = aplicarCambioLead(lead, { vendedor_id: vend.id }, ctxLead(db, 'AUTO'));
      if (res.error !== undefined) continue;
      Object.assign(lead, res.lead);
      volcarEventos(db, lead.id, res.eventos, p.id, lead.actualizado_en);
      avisarAsignacion(db, lead, p.id);
      n++;
    }
    persist();
    return n;
  },

  async getCrmConfig() {
    guard('VENTAS', 'ver');
    return { ...load().crmConfig };
  },
  async saveCrmConfig(patch) {
    if (!isCeo(me())) throw new HubError('Solo Dirección General cambia las reglas del CRM.');
    const db = load();
    const next = { ...db.crmConfig, ...patch };
    if (!MODOS_DISTRIBUCION.includes(next.modo_distribucion)) throw new HubError('El modo de distribución no es válido.');
    if (!MODOS_PUENTE.includes(next.modo_puente)) throw new HubError('El modo del puente no es válido.');
    const entre = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
    if (!entre(next.capacidad_max, 0, 500)) throw new HubError('El cupo debe estar entre 0 (sin tope) y 500 leads.');
    if (!entre(next.sla_contacto_horas, 1, 168)) throw new HubError('El plazo de primer contacto debe estar entre 1 y 168 horas.');
    if (!entre(next.dedupe_dias, 1, 365)) throw new HubError('Los días de duplicados deben estar entre 1 y 365.');
    db.crmConfig = { ...next, actualizado_en: nowIso() };
    persist();
    return { ...db.crmConfig };
  },

  async listSyncRuns() {
    guard('VENTAS', 'ver');
    return load().syncRuns.map((r) => ({ ...r }));
  },
  async runSync() {
    const p = guard('VENTAS', 'editar', 'No tienes permiso para sincronizar con Connexo Sellers.');
    const db = load();
    const t0 = Date.now();
    const ahora = new Date();
    // En la demo, «Sellers» recibe ventas nuevas entre una lectura y la siguiente.
    avanzarSellers(db.sellersSim, ahora);
    const snap = leerSellers(db.sellersSim, ahora);
    const estado: EstadoCrm = {
      sedes: db.crmSedes,
      vendedores: db.vendedores,
      clientes: db.clientes,
      ventas: db.ventas,
      pagos: db.pagos,
      leads: db.leads,
      leadEvents: db.leadEvents,
      candidates: db.candidates,
    };
    const resumen = aplicarSync(estado, snap, ahora, uid);
    db.crmSedes = estado.sedes;
    db.pagos = estado.pagos;

    // Avisos hacia Sellers (solo con el puente en «Lectura y avisos»): la Edge Function los entrega y los marca.
    if (db.crmConfig.modo_puente === 'BIDIRECCIONAL') {
      for (const o of db.outbox.filter((x) => x.estado === 'PENDIENTE')) {
        o.estado = 'ENVIADO';
        o.intentos += 1;
        o.enviado_en = ahora.toISOString();
        if (o.tipo === 'CREAR_PAGO') {
          const pl = o.payload as { vendedor_id: string; periodo: string; concepto: ConceptoPago; monto: number };
          db.sellersSim.pagos.push({
            id: `sp-hub-${o.id.slice(0, 8)}`,
            seller_id: pl.vendedor_id,
            period: pl.periodo,
            concept: pl.concepto,
            amount: pl.monto,
            status: 'PENDIENTE',
            invoice_number: null,
            paid_at: null,
            notes: 'Creado desde el Hub de Connexo.',
            created_at: ahora.toISOString(),
          });
        }
      }
    }

    const run: SyncRun = {
      id: uid(),
      origen: 'DEMO',
      estado: resumen.omitidas > 0 ? 'PARCIAL' : 'OK',
      iniciado_en: new Date(t0).toISOString(),
      terminado_en: new Date().toISOString(),
      duracion_ms: Math.max(1, Date.now() - t0) + 380,
      resumen,
      error: resumen.omitidas > 0 ? `Se omitieron ${resumen.omitidas} ventas de vendedores que todavía no aparecen en Connexo Sellers.` : null,
      por: p.id,
    };
    db.syncRuns.unshift(run);
    db.syncRuns = db.syncRuns.slice(0, 60);
    persist();
    return { ...run };
  },

  async listIngestSources() {
    if (!isCeo(me())) return []; // RLS: las fuentes son solo del CEO
    return load().fuentes.map((f) => ({ ...f }));
  },
  async createIngestSource(input) {
    if (!isCeo(me())) throw new HubError('Solo Dirección General administra las fuentes de ingesta.');
    const nombre = input.nombre.trim();
    if (!nombre) throw new HubError('Ponle un nombre a la fuente.');
    const utm = limpio(input.utm_campaign);
    if (utm && !RE_CODIGO_UTM.test(utm)) throw new HubError('El código de campaña solo lleva minúsculas, números, guion y guion bajo.');
    const token = nuevoToken();
    const f: IngestSource = {
      id: uid(),
      nombre,
      tipo: input.tipo,
      utm_campaign: utm,
      utm_source: limpio(input.utm_source),
      token_prefijo: token.slice(0, 10),
      activa: true,
      total_recibidos: 0,
      ultimo_uso: null,
      creado_en: nowIso(),
    };
    load().fuentes.unshift(f);
    persist();
    return { source: { ...f }, token };
  },
  async rotateIngestToken(id) {
    if (!isCeo(me())) throw new HubError('Solo Dirección General administra las fuentes de ingesta.');
    const f = load().fuentes.find((x) => x.id === id);
    if (!f) throw new HubError('La fuente no existe.');
    const token = nuevoToken();
    f.token_prefijo = token.slice(0, 10);
    persist();
    return token;
  },
  async updateIngestSource(id, patch) {
    if (!isCeo(me())) throw new HubError('Solo Dirección General administra las fuentes de ingesta.');
    const f = load().fuentes.find((x) => x.id === id);
    if (!f) throw new HubError('La fuente no existe.');
    if (patch.nombre !== undefined) {
      if (!patch.nombre.trim()) throw new HubError('Ponle un nombre a la fuente.');
      f.nombre = patch.nombre.trim();
    }
    if (patch.utm_campaign !== undefined) {
      const utm = limpio(patch.utm_campaign);
      if (utm && !RE_CODIGO_UTM.test(utm)) throw new HubError('El código de campaña solo lleva minúsculas, números, guion y guion bajo.');
      f.utm_campaign = utm;
    }
    if (patch.utm_source !== undefined) f.utm_source = limpio(patch.utm_source);
    if (patch.activa !== undefined) f.activa = patch.activa;
    persist();
    return { ...f };
  },
  async deleteIngestSource(id) {
    if (!isCeo(me())) throw new HubError('Solo Dirección General administra las fuentes de ingesta.');
    const db = load();
    db.fuentes = db.fuentes.filter((f) => f.id !== id);
    persist();
  },
  async simulateIncomingLead() {
    const p = guard('VENTAS', 'crear');
    const db = load();
    const fuentes = db.fuentes.filter((f) => f.activa);
    if (!fuentes.length) throw new HubError('No hay fuentes de ingesta activas: crea una en «Puente → Ingesta».');
    const f = fuentes[Math.floor(Math.random() * fuentes.length)];
    const ahora = nowIso();
    f.total_recibidos += 1;
    f.ultimo_uso = ahora;

    // Una de cada seis veces el prospecto ya estaba en el CRM: así se ve cómo se evitan los duplicados.
    const abiertos = db.leads.filter((l) => l.estado === 'EN_CURSO' && l.telefono);
    if (abiertos.length && Math.random() < 0.17) {
      const dup = abiertos[Math.floor(Math.random() * abiertos.length)];
      db.leadEvents.push({ id: uid(), lead_id: dup.id, tipo: 'DUPLICADO', etapa: null, estado: null, motivo: null, vendedor_id: null, contenido: '«Hola, ¿todavía tienen disponible el plan? Me interesa.»', por: null, creado_en: ahora });
      persist();
      return { ...dup };
    }

    const nombres = ['Gabriela Torres', 'Café Nube Azul', 'Hostal La Cumbre', 'Marco Pinto', 'Barbería Estilo 593', 'Clínica Vet Patitas', 'Lorena Bastidas', 'Fotografía Instante', 'Boutique La Perla', 'Fernando Castro'];
    const nombre = nombres[Math.floor(Math.random() * nombres.length)];
    const tel = `098${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`;
    const input: NewLead = {
      nombre,
      telefono: tel,
      email: Math.random() < 0.4 ? `${nombre.toLowerCase().replace(/[^a-z]+/g, '.')}@gmail.com` : null,
      origen: f.tipo,
      utm_campaign: f.utm_campaign,
      utm_source: f.utm_source,
      utm_medium: f.tipo === 'WEBHOOK' ? 'cpc' : 'web',
      mensaje: 'Quiero saber más de Connexo para mi negocio.',
      plan_interes: Math.random() < 0.5 ? 'PRO' : 'ULTRA',
    };
    const auto = db.crmConfig.modo_distribucion !== 'MANUAL';
    const vend = auto ? elegirVendedor({ config: db.crmConfig, vendedores: db.vendedores, candidatos: db.candidates, leads: db.leads, sede: null }) : null;
    const res = crearLead({ ...input, vendedor_id: vend?.id ?? null }, uid(), null, ctxLead(db, vend ? 'AUTO' : undefined));
    if (res.error !== undefined) throw new HubError(res.error);
    res.lead.fuente = f.nombre;
    db.leads.unshift(res.lead);
    volcarEventos(db, res.lead.id, res.eventos, null, res.lead.creado_en);
    avisarAsignacion(db, res.lead, p.id);
    persist();
    return { ...res.lead };
  },

  async listOutbox() {
    guard('VENTAS', 'ver');
    return load().outbox.map((o) => ({ ...o }));
  },
  async enqueuePayout(vendedorId, periodo, concepto, monto) {
    const p = me();
    if (!isCeo(p)) throw new HubError('Solo Dirección General crea pagos en Connexo Sellers.');
    const db = load();
    if (db.crmConfig.modo_puente !== 'BIDIRECCIONAL') {
      throw new HubError('El puente está en «Solo lectura»: actívalo en «Lectura y avisos» para crear pagos en Sellers.');
    }
    if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(periodo)) throw new HubError('El periodo debe ser AAAA-MM.');
    if (!CONCEPTOS_PAGO.includes(concepto)) throw new HubError('El concepto del pago no es válido.');
    if (!(monto > 0)) throw new HubError('El monto del pago debe ser mayor que cero.');
    if (!db.vendedores.some((v) => v.id === vendedorId && v.en_sellers)) throw new HubError('Ese vendedor no está en Connexo Sellers.');
    if (db.pagos.some((x) => x.vendedor_id === vendedorId && x.periodo === periodo && x.concepto === concepto)) {
      throw new HubError('Sellers ya tiene un pago de ese concepto para ese vendedor y periodo.');
    }
    const clave = `pago:${vendedorId}:${periodo}:${concepto}`;
    const payload = { vendedor_id: vendedorId, periodo, concepto, monto: Math.round(monto * 100) / 100 };
    const previo = db.outbox.find((o) => o.clave === clave);
    if (previo) {
      if (previo.estado !== 'ERROR' && previo.estado !== 'CANCELADO') throw new HubError('Ese pago ya está en la cola de envío.');
      Object.assign(previo, { payload, estado: 'PENDIENTE', intentos: 0, error: null, creado_por: p.id, creado_en: nowIso(), enviado_en: null });
      persist();
      return { ...previo };
    }
    const o: OutboxItem = { id: uid(), tipo: 'CREAR_PAGO', clave, payload, estado: 'PENDIENTE', intentos: 0, error: null, creado_por: p.id, creado_en: nowIso(), enviado_en: null };
    db.outbox.unshift(o);
    persist();
    return { ...o };
  },
  async cancelOutbox(id) {
    if (!isCeo(me())) throw new HubError('Solo Dirección General cancela envíos.');
    const o = load().outbox.find((x) => x.id === id);
    if (!o || !['PENDIENTE', 'ERROR'].includes(o.estado)) throw new HubError('Ese envío ya salió o no existe.');
    o.estado = 'CANCELADO';
    persist();
  },

  // ── Sistemas ──────────────────────────────────────────────────────────────
  async listSysApps() {
    guard('SISTEMAS', 'ver');
    return load().sysApps.map((a) => ({ ...a }));
  },
  async createSysApp(input) {
    const p = guard('SISTEMAS', 'crear');
    const err = validarActivo(input);
    if (err) throw new HubError(err);
    if (nombreRepetido(load().sysApps, input.nombre, input.entorno ?? 'PRODUCCION')) throw new HubError('Ya existe una aplicación con ese nombre en ese entorno.');
    const ahora = nowIso();
    const estado = input.estado ?? 'OPERATIVO';
    const app: SysApp = {
      id: uid(),
      nombre: input.nombre.trim(),
      tipo: input.tipo,
      descripcion: limpio(input.descripcion),
      url: limpio(input.url),
      entorno: input.entorno ?? 'PRODUCCION',
      criticidad: input.criticidad ?? 'MEDIA',
      estado,
      estado_desde: ahora,
      estado_nota: estado === 'OPERATIVO' ? null : limpio(input.estado_nota),
      proveedor: limpio(input.proveedor),
      stack: limpio(input.stack),
      version: limpio(input.version),
      responsable_id: input.responsable_id || null,
      vence_en: input.vence_en || null,
      nota: limpio(input.nota),
      token_prefijo: null,
      ultimo_reporte: null,
      archivada: false,
      creado_por: p.id,
      creado_en: ahora,
      actualizado_en: ahora,
    };
    load().sysApps.push(app);
    persist();
    emitSistemas();
    return { ...app };
  },
  async updateSysApp(id, patch) {
    guard('SISTEMAS', 'editar');
    const a = load().sysApps.find((x) => x.id === id);
    if (!a) throw new HubError('La aplicación ya no existe.');
    const err = validarActivo({ ...a, ...patch });
    if (err) throw new HubError(err);
    if (nombreRepetido(load().sysApps, patch.nombre ?? a.nombre, patch.entorno ?? a.entorno, a.id)) throw new HubError('Ya existe una aplicación con ese nombre en ese entorno.');
    Object.assign(a, aplicarCambioActivo(a, patch, new Date()));
    persist();
    emitSistemas();
    return { ...a };
  },
  async deleteSysApp(id) {
    guard('SISTEMAS', 'eliminar', 'No tienes permiso para eliminar aplicaciones.');
    const db = load();
    db.sysApps = db.sysApps.filter((a) => a.id !== id);
    db.sysErrors = db.sysErrors.filter((e) => e.app_id !== id); // ON DELETE CASCADE
    persist();
    emitSistemas();
  },
  async rotateSysAppToken(id) {
    guard('SISTEMAS', 'editar');
    const a = load().sysApps.find((x) => x.id === id);
    if (!a) throw new HubError('La aplicación ya no existe.');
    // Igual que en la base: el token completo solo existe en esta respuesta; después queda su prefijo.
    const bytes = crypto.getRandomValues(new Uint8Array(20));
    const token = `cxs_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
    a.token_prefijo = token.slice(0, 8);
    a.actualizado_en = nowIso();
    persist();
    emitSistemas();
    return token;
  },
  async listSysErrors() {
    guard('SISTEMAS', 'ver');
    return load()
      .sysErrors.map((e) => ({ ...e }))
      .sort((a, b) => b.ultima_vez.localeCompare(a.ultima_vez));
  },
  async reportSysError(input) {
    guard('SISTEMAS', 'crear');
    const err = validarReporte(input);
    if (err) throw new HubError(err);
    return registrar(input);
  },
  async updateSysError(id, patch) {
    const p = guard('SISTEMAS', 'editar');
    const e = load().sysErrors.find((x) => x.id === id);
    if (!e) throw new HubError('El error ya no existe.');
    const r = aplicarCambioError(e, patch, p.id, new Date());
    if (r.error !== undefined) throw new HubError(r.error);
    Object.assign(e, r.valor);
    persist();
    emitSistemas();
    return { ...e };
  },
  async deleteSysError(id) {
    guard('SISTEMAS', 'eliminar', 'No tienes permiso para eliminar errores.');
    const db = load();
    db.sysErrors = db.sysErrors.filter((e) => e.id !== id);
    persist();
    emitSistemas();
  },
  subscribeSistemas(cb) {
    sysListeners.add(cb);
    return () => sysListeners.delete(cb);
  },
  async simulateSysError() {
    guard('SISTEMAS', 'ver');
    const db = load();
    const posibles = PLANTILLAS_ERROR.filter((t) => db.sysApps.some((a) => a.nombre === t.app && !a.archivada));
    if (!posibles.length) throw new HubError('No hay aplicaciones donde simular un error.');
    const t = posibles[Math.floor(Math.random() * posibles.length)];
    const app = db.sysApps.find((a) => a.nombre === t.app)!;
    return registrar({
      app_id: app.id,
      nivel: t.nivel,
      mensaje: t.mensaje.replace('{n}', String(1 + Math.floor(Math.random() * 998))),
      origen: t.origen,
      detalle: t.detalle,
      version: t.version,
      contexto: { simulado: true },
    });
  },

  // ── Privacidad, horarios y jornadas ───────────────────────────────────────
  // Espejo de supabase/migrations/0007_hub_jornadas.sql: mismas reglas, mismos mensajes.
  async getOnboarding() {
    const p = me();
    const db = load();
    return {
      disponible: true,
      versionesAceptadas: db.aceptaciones.filter((a) => a.user_id === p.id).map((a) => a.version),
      tieneHorario: db.horarios.some((h) => h.user_id === p.id),
      areasSinHorario: areasSinHorario(db.horarios, p),
    };
  },
  async aceptarPrivacidad(version) {
    const p = me();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(version)) throw new HubError('La versión del aviso no es válida.');
    const db = load();
    if (!db.aceptaciones.some((a) => a.user_id === p.id && a.version === version)) {
      db.aceptaciones.push({ id: uid(), user_id: p.id, version, aceptada_en: nowIso() });
      persist();
    }
  },
  async listAceptaciones() {
    const p = me();
    return load().aceptaciones.filter((a) => isCeo(p) || a.user_id === p.id).map((a) => ({ ...a }));
  },
  async listHorarios() {
    const p = me();
    return load().horarios.filter((h) => isCeo(p) || h.user_id === p.id).map((h) => ({ ...h }));
  },
  async guardarHorario(input) {
    const p = me();
    const db = load();
    // Cada persona arma un horario por cada área que lleva; sin decir cuál, es el de su área principal.
    const area = input.area ?? p.rol_principal;
    if (!rolesDe(p).includes(area)) throw new HubError('Esa no es una de tus áreas.');
    const propio = db.horarios.find((h) => h.user_id === p.id && h.periodo === input.periodo && areaDeHorario(h, p.rol_principal) === area);
    const err = validarHorario({ ...input, desde: propio?.desde ?? input.desde }, input.periodo);
    if (err) throw new HubError(err);
    // Una misma hora no puede estar en dos áreas: se compara con el horario (propio o heredado) de las demás.
    const otros = rolesDe(p)
      .filter((r) => r !== area)
      .flatMap((r) => {
        const e = horarioDelMes(deLaPersonaEnArea(db.horarios, p, r), input.periodo);
        return e ? [{ area: r, horario: e }] : [];
      });
    const cruce = choquesEntre({ zona_horaria: input.zona_horaria, patron: input.patron, excepciones: input.excepciones, desde: propio?.desde ?? input.desde }, input.periodo, otros)[0];
    if (cruce) throw new HubError(textoChoque(cruce));
    const actual = periodoActualEn(Date.now(), input.zona_horaria);
    const ahora = nowIso();
    if (!propio) {
      if (input.periodo < actual || input.periodo > sumarMeses(actual, 1)) throw new HubError('Solo puedes armar el horario de este mes o el del siguiente.');
      const h = { id: uid(), user_id: p.id, ...input, area, cambios: 0, creado_en: ahora, actualizado_en: ahora };
      db.horarios.push(h);
      persist();
      emitJornadas();
      return { ...h };
    }
    if (input.periodo < actual) throw new HubError('Los horarios de los meses que ya pasaron no se editan.');
    if (propio.cambios >= 1) throw new HubError('Este horario ya usó su único cambio del mes. Si necesitas otro, pídeselo a Dirección General.');
    // «desde» no se toca al editar.
    Object.assign(propio, { zona_horaria: input.zona_horaria, patron: input.patron, excepciones: input.excepciones, cambios: propio.cambios + 1, actualizado_en: ahora });
    persist();
    emitJornadas();
    return { ...propio };
  },
  async concederCambioHorario(userId, periodo, area) {
    if (!isCeo(me())) throw new HubError('Solo Dirección General puede conceder un cambio de horario.');
    const db = load();
    const dueno = db.profiles.find((x) => x.id === userId);
    // Sin decir el área, se devuelve el cambio de todos los horarios de esa persona en el mes.
    const hs = db.horarios.filter((x) => x.user_id === userId && x.periodo === periodo && (!area || areaDeHorario(x, dueno?.rol_principal ?? 'SISTEMAS') === area));
    if (hs.length === 0) throw new HubError('Esa persona no tiene horario propio en ese mes.');
    for (const h of hs) {
      h.cambios = 0;
      h.actualizado_en = nowIso();
    }
    persist();
    emitJornadas();
    return { ...hs[0] };
  },
  async listSesiones(desde, hasta) {
    const p = me();
    if (isCeo(p)) tickDemo();
    return load()
      .sesiones.filter((s) => (isCeo(p) || s.user_id === p.id) && s.dia >= desde && s.dia <= hasta)
      .sort((a, b) => a.entrada.localeCompare(b.entrada))
      .map((s) => ({ ...s }));
  },
  async listActividad(desde, hasta) {
    const p = me();
    if (isCeo(p)) tickDemo();
    return load()
      .actividad.filter((a) => (isCeo(p) || a.user_id === p.id) && a.hasta >= desde && a.desde <= hasta)
      .sort((a, b) => a.desde.localeCompare(b.desde))
      .map((a) => ({ ...a }));
  },
  async abrirJornada(zona, origen, area) {
    const p = me();
    if (!zonaValida(zona)) throw new HubError('Zona horaria no válida.');
    const db = load();
    const areaJornada = area ?? p.rol_principal;
    if (!rolesDe(p).includes(areaJornada)) throw new HubError('Esa no es una de tus áreas.');
    const ahora = Date.now();
    const hoy = fechaLocal(ahora, zona);
    const abierta = db.sesiones.find((s) => s.user_id === p.id && !s.salida);
    if (abierta) {
      if (abierta.dia < hoy || ultimaSenalDe(db, abierta) < ahora - CIERRE_SIN_SENAL_MS) {
        cerrarVencida(db, abierta, hoy);
      } else {
        return { ...abierta };
      }
    }
    // Primer ingreso del día: no reabre lo que la propia persona cerró.
    if (origen === 'AUTO' && db.sesiones.some((s) => s.user_id === p.id && s.dia === hoy && s.salida_origen === 'MANUAL')) {
      persist();
      return null;
    }
    const iso = new Date(ahora).toISOString();
    const s: WorkSession = { id: uid(), user_id: p.id, area: areaJornada, dia: hoy, zona_horaria: zona, entrada: iso, entrada_origen: origen, salida: null, salida_origen: null, nota_cierre: null };
    db.sesiones.push(s);
    db.actividad.push({ id: uid(), session_id: s.id, user_id: p.id, estado: 'ACTIVO', desde: iso, hasta: iso });
    persist();
    emitJornadas();
    return { ...s };
  },
  async cambiarAreaJornada(area) {
    const p = me();
    const db = load();
    if (!rolesDe(p).includes(area)) throw new HubError('Esa no es una de tus áreas.');
    const s = db.sesiones.find((x) => x.user_id === p.id && !x.salida);
    if (!s) throw new HubError('No tienes una jornada abierta: ábrela eligiendo el área.');
    if ((s.area ?? p.rol_principal) === area) return { ...s };
    const ahora = Date.now();
    const iso = new Date(ahora).toISOString();
    const hoy = fechaLocal(ahora, s.zona_horaria);
    const ultimo = db.actividad.filter((a) => a.session_id === s.id).sort((a, b) => b.desde.localeCompare(a.desde))[0];
    let dia = s.dia;
    if (s.dia < hoy || ultimaSenalDe(db, s) < ahora - CIERRE_SIN_SENAL_MS) {
      // La que estaba abierta ya estaba vencida: se cierra donde se perdió la señal y la nueva abre hoy.
      cerrarVencida(db, s, hoy);
      dia = hoy;
    } else {
      if (ultimo && ultimo.hasta < iso) ultimo.hasta = iso;
      s.salida = iso;
      s.salida_origen = 'AREA';
    }
    const nueva: WorkSession = { id: uid(), user_id: p.id, area, dia, zona_horaria: s.zona_horaria, entrada: iso, entrada_origen: 'AREA', salida: null, salida_origen: null, nota_cierre: null };
    db.sesiones.push(nueva);
    db.actividad.push({ id: uid(), session_id: nueva.id, user_id: p.id, estado: 'ACTIVO', desde: iso, hasta: iso });
    persist();
    emitJornadas();
    return { ...nueva };
  },
  async cerrarJornada(nota) {
    const p = me();
    const db = load();
    const s = db.sesiones.find((x) => x.user_id === p.id && !x.salida);
    if (!s) return null;
    const iso = nowIso();
    const ultimo = db.actividad.filter((a) => a.session_id === s.id).sort((a, b) => b.desde.localeCompare(a.desde))[0];
    if (ultimo && ultimo.hasta < iso) ultimo.hasta = iso;
    s.salida = iso;
    s.salida_origen = 'MANUAL';
    s.nota_cierre = limpio(nota)?.slice(0, 300) ?? null;
    persist();
    emitJornadas();
    return { ...s };
  },
  async latido(estado) {
    const p = me();
    const db = load();
    const ahora = Date.now();
    const s = db.sesiones.find((x) => x.user_id === p.id && !x.salida);
    if (!s) return 'SIN_JORNADA';
    const ultimo = db.actividad.filter((a) => a.session_id === s.id).sort((a, b) => b.desde.localeCompare(a.desde))[0] ?? null;
    const senal = ultimo ? Date.parse(ultimo.hasta) : Date.parse(s.entrada);
    if (s.dia < fechaLocal(ahora, s.zona_horaria)) {
      s.salida = new Date(senal).toISOString();
      s.salida_origen = 'DIA';
      persist();
      emitJornadas();
      return 'CERRADA_DIA';
    }
    if (senal < ahora - CIERRE_SIN_SENAL_MS) {
      s.salida = new Date(senal).toISOString();
      s.salida_origen = 'SIN_SENAL';
      persist();
      emitJornadas();
      return 'CERRADA_SIN_SENAL';
    }
    const iso = new Date(ahora).toISOString();
    const nuevo = () => db.actividad.push({ id: uid(), session_id: s.id, user_id: p.id, estado, desde: iso, hasta: iso });
    switch (accionDeLatido(ultimo, estado, ahora)) {
      case 'NUEVO':
        nuevo();
        break;
      case 'NUEVO_CERRANDO':
        ultimo!.hasta = iso;
        nuevo();
        break;
      case 'EXTENDER':
        ultimo!.hasta = iso;
        break;
      case 'OMITIR':
        return 'OK';
    }
    persist();
    return 'OK';
  },
  subscribeJornadas(cb) {
    jornadaListeners.add(cb);
    // Mientras alguien escucha, el equipo de ejemplo «trabaja»: entra, sale y cambia de activo a inactivo con el reloj real.
    if (!timerSim) {
      timerSim = setInterval(() => {
        if (tickDemo(true)) emitJornadas();
      }, 20_000);
    }
    return () => {
      jornadaListeners.delete(cb);
      if (jornadaListeners.size === 0 && timerSim) {
        clearInterval(timerSim);
        timerSim = null;
      }
    };
  },
  async demoPrimerIngreso() {
    const p = me();
    const db = load();
    const mias = new Set(db.sesiones.filter((s) => s.user_id === p.id).map((s) => s.id));
    db.aceptaciones = db.aceptaciones.filter((a) => a.user_id !== p.id);
    db.horarios = db.horarios.filter((h) => h.user_id !== p.id);
    db.sesiones = db.sesiones.filter((s) => s.user_id !== p.id);
    db.actividad = db.actividad.filter((a) => !mias.has(a.session_id));
    persist();
    emitJornadas();
  },

  // ── Mi espacio ────────────────────────────────────────────────────────────
  // Mismas reglas que la migración 0008 (políticas RLS + trigger), a través de lib/miEspacio.ts.
  async miEspacioDisponible() {
    me();
    return true;
  },
  async listMisTareas() {
    const p = me();
    const db = load();
    procesarPedidos(db);
    return db.miTareas.filter((t) => puedeVerTarea(t, p)).map((t) => ({ ...t }));
  },
  async createMiTarea(input) {
    const p = me();
    const db = load();
    const r = crearTarea(input, p, db.profiles, uid(), new Date());
    if ('error' in r) throw new HubError(r.error);
    db.miTareas.unshift(r.valor);
    notificar(db, avisosDeMiTarea(null, r.valor, p.id).crear);
    persist();
    return { ...r.valor };
  },
  async updateMiTarea(id, patch) {
    const p = me();
    const db = load();
    const t = db.miTareas.find((x) => x.id === id);
    if (!t || !puedeVerTarea(t, p)) throw new HubError('No tienes permiso para hacer esto, o la tarea ya no existe.');
    const r = aplicarCambioTarea(t, patch, p, db.profiles, new Date());
    if ('error' in r) throw new HubError(r.error);
    const previa = { ...t };
    Object.assign(t, r.valor);
    const av = avisosDeMiTarea(previa, t, p.id);
    notificar(db, av.crear, av.retirarSalvo ? { entidad: t.id, salvo: av.retirarSalvo } : null);
    persist();
    return { ...t };
  },
  async deleteMiTarea(id) {
    const p = me();
    const db = load();
    const t = db.miTareas.find((x) => x.id === id);
    if (!t || !puedeVerTarea(t, p)) return;
    if (!puedeEliminarTarea(t, p)) throw new HubError('No tienes permiso para eliminar esta tarea.');
    borrarMiTarea(db, id);
    persist();
  },
  async verMiTarea(id) {
    const p = me();
    const t = load().miTareas.find((x) => x.id === id);
    // Solo quien la recibió la marca como vista (en Supabase lo cubre `asignado_a = auth.uid()`).
    if (!t || t.asignado_a !== p.id || t.visto_en) return;
    Object.assign(t, marcarVista(t, new Date()));
    persist();
  },
  async listMiTareaComentarios(taskId) {
    const p = me();
    const db = load();
    const t = db.miTareas.find((x) => x.id === taskId);
    if (!t || !puedeVerTarea(t, p)) return [];
    return db.miTareasComentarios.filter((c) => c.task_id === taskId).sort((a, b) => a.creado_en.localeCompare(b.creado_en));
  },
  async addMiTareaComentario(taskId, contenido) {
    const p = me();
    const db = load();
    const t = db.miTareas.find((x) => x.id === taskId);
    if (!t || !puedeComentar(t, p)) throw new HubError('No tienes permiso para comentar esta tarea.');
    const texto = contenido.trim();
    if (!texto || texto.length > COMENTARIO_MAX) throw new HubError('El comentario debe tener entre 1 y 2000 caracteres.');
    const c = { id: uid(), task_id: taskId, user_id: p.id, contenido: texto, creado_en: nowIso() };
    db.miTareasComentarios.push(c);
    notificar(db, avisosDeComentarioMiTarea(t, p.id, texto));
    persist();
    return { ...c };
  },

  // ── Pedidos de Dirección ──────────────────────────────────────────────────
  // Mismas reglas que la migración 0016, a través de lib/pedidos.ts.
  async pedidosDisponibles() {
    me();
    return true;
  },
  async enviarPedido(pedido) {
    const p = me();
    if (!isCeo(p)) throw new HubError('Solo Dirección General pide informes y envía pedidos.');
    const db = load();
    const hoy = diaEc(Date.now());
    const error = validarPedido(pedido, hoy);
    if (error) throw new HubError(error);
    const r = pedido.repetir;
    if (!r) {
      if (pedido.destinatarios.some((id) => !db.profiles.some((x) => x.id === id && x.activo))) throw new HubError('Esa persona no tiene la cuenta activa.');
      crearDelPedido(db, filasDelPedido(pedido, p.id, uid()));
    } else {
      db.pedidos.unshift({
        id: uid(),
        tipo: pedido.tipo,
        titulo: pedido.titulo.trim(),
        descripcion: pedido.descripcion?.trim() || null,
        prioridad: pedido.prioridad,
        destinatarios: [...pedido.destinatarios],
        frecuencia: r.frecuencia,
        cada_dias: r.frecuencia === 'CADA_N_DIAS' ? r.cada_dias : null,
        plazo_dias: r.plazo_dias,
        inicio: r.primer_envio,
        proximo: r.primer_envio,
        activo: true,
        ultimo_envio: null,
        error_envio: null,
        creado_por: p.id,
        creado_en: nowIso(),
        actualizado_en: nowIso(),
      });
      procesarPedidos(db);
    }
    persist();
  },
  async eliminarPedido(loteId) {
    const p = me();
    const db = load();
    for (const t of db.miTareas.filter((x) => x.lote_id === loteId)) {
      if (puedeVerTarea(t, p) && puedeEliminarTarea(t, p)) borrarMiTarea(db, t.id);
    }
    persist();
  },
  async listPedidosProgramados() {
    const p = me();
    const db = load();
    procesarPedidos(db);
    return isCeo(p) ? db.pedidos.map((x) => ({ ...x })) : []; // RLS: solo Dirección General
  },
  async cambiarPedidoProgramado(id, activo) {
    const p = me();
    const db = load();
    const i = db.pedidos.findIndex((x) => x.id === id);
    if (!isCeo(p) || i < 0) throw new HubError('No tienes permiso para hacer esto, o el elemento ya no existe.');
    db.pedidos[i] = { ...cambiarActivo(db.pedidos[i], activo, diaEc(Date.now())), actualizado_en: nowIso() };
    persist();
  },
  async eliminarPedidoProgramado(id) {
    const p = me();
    if (!isCeo(p)) throw new HubError('No tienes permiso para hacer esto.');
    const db = load();
    db.pedidos = db.pedidos.filter((x) => x.id !== id);
    persist();
  },
  async listInformes() {
    const p = me();
    const db = load();
    return db.informes
      .filter((i) => {
        const t = db.miTareas.find((x) => x.id === i.task_id);
        return !!t && puedeVerInforme(t, i, p);
      })
      .map((i) => ({ ...i, enlaces: [...i.enlaces] }));
  },
  async guardarInforme(taskId, contenido, enviar) {
    const p = me();
    const db = load();
    const t = db.miTareas.find((x) => x.id === taskId);
    if (!t) throw new HubError('Ese informe no está pedido a tu nombre.');
    const i = db.informes.findIndex((x) => x.task_id === taskId);
    const r = guardarContenido(t, db.informes[i] ?? null, contenido, enviar, p, new Date());
    if ('error' in r) throw new HubError(r.error);
    if (i < 0) db.informes.push(r.informe);
    else db.informes[i] = r.informe;
    moverEstado(db, t, r.estado, p.id);
    persist();
    return { ...r.informe };
  },
  async revisarInforme(taskId, aprobar, nota) {
    const p = me();
    const db = load();
    const t = db.miTareas.find((x) => x.id === taskId);
    if (!t) throw new HubError('Ese informe ya no existe.');
    const i = db.informes.findIndex((x) => x.task_id === taskId);
    const r = revisarContenido(t, db.informes[i] ?? null, aprobar, nota, p, new Date());
    if ('error' in r) throw new HubError(r.error);
    db.informes[i] = r.informe;
    moverEstado(db, t, r.estado, p.id);
    db.miTareasComentarios.push({ id: uid(), task_id: taskId, user_id: p.id, contenido: r.comentario, creado_en: nowIso() });
    notificar(db, avisosDeComentarioMiTarea(t, p.id, r.comentario));
    persist();
  },
  async listMisNotas() {
    const p = me();
    return load()
      .misNotas.filter((n) => n.user_id === p.id)
      .map((n) => ({ ...n }));
  },
  async createMiNota(input) {
    const p = me();
    const titulo = (input.titulo ?? '').trim();
    const contenido = input.contenido ?? '';
    if (titulo.length > NOTA_TITULO_MAX) throw new HubError('El título de la nota es demasiado largo (máximo 200 caracteres).');
    if (contenido.length > NOTA_MAX) throw new HubError('La nota es demasiado larga (máximo 20.000 caracteres).');
    const ahora = nowIso();
    const n = { id: uid(), user_id: p.id, titulo, contenido, fijada: input.fijada ?? false, creado_en: ahora, actualizado_en: ahora };
    load().misNotas.unshift(n);
    persist();
    return { ...n };
  },
  async updateMiNota(id, patch) {
    const p = me();
    const n = load().misNotas.find((x) => x.id === id && x.user_id === p.id);
    if (!n) throw new HubError('No tienes permiso para hacer esto, o la nota ya no existe.');
    const titulo = patch.titulo !== undefined ? patch.titulo.trim() : n.titulo;
    const contenido = patch.contenido ?? n.contenido;
    if (titulo.length > NOTA_TITULO_MAX) throw new HubError('El título de la nota es demasiado largo (máximo 200 caracteres).');
    if (contenido.length > NOTA_MAX) throw new HubError('La nota es demasiado larga (máximo 20.000 caracteres).');
    Object.assign(n, { titulo, contenido, fijada: patch.fijada ?? n.fijada, actualizado_en: nowIso() });
    persist();
    return { ...n };
  },
  async deleteMiNota(id) {
    const p = me();
    const db = load();
    db.misNotas = db.misNotas.filter((x) => !(x.id === id && x.user_id === p.id));
    persist();
  },

  // ── Notificaciones ────────────────────────────────────────────────────────
  // Mismas reglas que la migración 0009: cada persona ve y marca solo lo suyo; nadie crea avisos a mano.
  async notificacionesDisponible() {
    me();
    return true;
  },
  async listNotificaciones() {
    const p = me();
    const db = load();
    procesarPlanesVencidos(db);
    return db
      .notificaciones.filter((n) => n.user_id === p.id)
      .sort((a, b) => b.creado_en.localeCompare(a.creado_en))
      .slice(0, 100)
      .map((n) => ({ ...n, datos: { ...n.datos } }));
  },
  async marcarNotificaciones(ids, leida) {
    const p = me();
    const ahora = nowIso();
    let cambio = false;
    for (const n of load().notificaciones) {
      if (n.user_id !== p.id || !ids.includes(n.id)) continue;
      const nuevo = leida ? (n.leido_en ?? ahora) : null; // como el trigger: conserva la hora si ya estaba leído
      if (nuevo !== n.leido_en) {
        n.leido_en = nuevo;
        cambio = true;
      }
    }
    if (cambio) {
      persist();
      emitNotificaciones();
    }
  },
  async marcarTodasLeidas() {
    const p = me();
    const ahora = nowIso();
    let cambio = false;
    for (const n of load().notificaciones) {
      if (n.user_id === p.id && !n.leido_en) {
        n.leido_en = ahora;
        cambio = true;
      }
    }
    if (cambio) {
      persist();
      emitNotificaciones();
    }
  },
  async marcarNotificacionesDeEntidad(entidadId) {
    const p = me();
    const ahora = nowIso();
    let cambio = false;
    for (const n of load().notificaciones) {
      if (n.user_id === p.id && n.entidad_id === entidadId && !n.leido_en) {
        n.leido_en = ahora;
        cambio = true;
      }
    }
    if (cambio) {
      persist();
      emitNotificaciones();
    }
  },
  async eliminarNotificacion(id) {
    const p = me();
    const db = load();
    const antes = db.notificaciones.length;
    db.notificaciones = db.notificaciones.filter((n) => !(n.id === id && n.user_id === p.id));
    if (db.notificaciones.length !== antes) {
      persist();
      emitNotificaciones();
    }
  },
  subscribeNotificaciones(cb) {
    notifListeners.add(cb);
    return () => notifListeners.delete(cb);
  },

  // ── Wiki ──────────────────────────────────────────────────────────────────
  async listWiki(area) {
    guard(area as Modulo, 'ver');
    return load()
      .wiki.filter((w) => w.area === area)
      .map((w) => ({ ...w }));
  },
  async saveWiki(id, patch) {
    const db = load();
    const w = db.wiki.find((x) => x.id === id);
    if (!w) throw new HubError('El documento ya no existe.');
    const p = guard(w.area as Modulo, 'editar', 'No tienes permiso para editar la wiki.');
    if (patch.titulo) w.titulo = patch.titulo;
    w.contenido_markdown = patch.contenido_markdown;
    w.actualizado_por = p.id;
    w.actualizado_en = nowIso();
    persist();
    return { ...w };
  },
};
