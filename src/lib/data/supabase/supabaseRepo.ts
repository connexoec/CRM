import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { areaDeHorario, areasSinHorario } from '@/lib/jornada';
import { normalizeFlags, soportaAreasExtra } from '@/lib/permissions';
import { validarCliente, validarLead } from '@/lib/crm';
import { HubError, type ClaveEmitida, type Repo } from '@/lib/data/api';
import { diaEc } from '@/lib/informes';
import { filasDelPedido } from '@/lib/pedidos';
import type {
  CalendarEvent,
  CalendarEventAccess,
  CalPlan,
  CalPlanItem,
  EnvioPlan,
  Campaign,
  Candidate,
  CandidateCheck,
  CandidateEvent,
  ChannelBudget,
  ChecklistItem,
  Cliente,
  CrmConfig,
  IngestSource,
  Lead,
  LeadEvent,
  MarketingMetric,
  ModulePermission,
  NewEvent,
  Notificacion,
  OutboxItem,
  Pago,
  PrivacyAcceptance,
  Profile,
  Sede,
  SeoBloque,
  SeoDisponibilidad,
  SocialIdea,
  SocialPost,
  SyncRun,
  SysApp,
  SysError,
  Task,
  TaskComment,
  UserNote,
  UserTask,
  UserTaskComment,
  InformeEscrito,
  PedidoProgramado,
  UtmLink,
  Vendedor,
  Venta,
  WikiDoc,
  WorkActivity,
  WorkSchedule,
  WorkSession,
} from '@/types/domain';
import { normalizarBloque } from '@/lib/seo';

/**
 * Backend real: Supabase (Postgres + Auth + RLS). Toda la autorización vive en la base
 * (ver supabase/migrations); aquí solo se traducen errores a mensajes legibles.
 */

function sb(): SupabaseClient {
  if (!supabase) throw new HubError('Supabase no está configurado.');
  return supabase;
}

/** Mensajes claros para las restricciones de la base que el usuario puede provocar. */
const RESTRICCIONES: [RegExp, string][] = [
  [/marketing_campaigns_utm_campaign_key/, 'Ya existe una campaña con ese código UTM. Cámbialo para que la atribución no se mezcle.'],
  [/uq_utm_links_llave/, 'Ya existe un enlace idéntico (mismo destino y mismos parámetros).'],
  [/chk_clics_impresiones/, 'Los clics no pueden superar a las impresiones.'],
  [/chk_campana_fechas/, 'La fecha de fin no puede ser anterior a la de inicio.'],
  [/uq_metrica_dia/, 'Ya hay un resultado registrado para esa campaña en esa fecha.'],
  [/chk_cand_contacto/, 'Indica al menos un medio de contacto: teléfono o correo.'],
  [/hr_candidates_telefono_check/, 'El teléfono no es válido (7 a 20 caracteres: dígitos, +, espacios, guiones o paréntesis).'],
  [/hr_candidates_email_check/, 'El correo no es válido.'],
  [/hr_candidates_ruc_check/, 'El RUC no es válido: revisa los 13 dígitos (provincia, tercer dígito, dígito verificador y terminación 001).'],
  [/hr_candidates_utm_campaign_check/, 'El código de campaña solo admite minúsculas, números, guion y guion bajo.'],
  [/hr_checklist_items_url_check/, 'El enlace debe empezar por http:// o https://.'],
  [/hr_checklist_items_duracion_min_check/, 'La duración debe estar entre 1 y 600 minutos.'],
  [/chk_item_formato/, 'Los materiales llevan formato; las verificaciones no.'],
  [/sys_apps_url_check/, 'La dirección debe empezar por http:// o https://.'],
  [/sys_apps_nombre_check/, 'El nombre de la aplicación es obligatorio (máximo 120 caracteres).'],
  [/uq_sys_apps_nombre/, 'Ya existe una aplicación con ese nombre y ese entorno.'],
  [/crm_clientes_clave_key/, 'Ya existe un cliente con ese teléfono, correo o nombre.'],
  [/crm_leads_venta_id_key/, 'Esa venta ya está enlazada a otro lead.'],
  [/chk_lead_contacto/, 'Registra al menos un teléfono o un correo para poder contactarlo.'],
  [/crm_leads_telefono_check|crm_clientes_telefono_check/, 'El teléfono no es válido (7 a 20 caracteres: dígitos, +, espacios, guiones o paréntesis).'],
  [/crm_leads_email_check|crm_clientes_email_check/, 'El correo no es válido.'],
  [/crm_leads_utm_campaign_check|crm_ingesta_fuentes_utm_campaign_check/, 'El código de campaña solo admite minúsculas, números, guion y guion bajo.'],
  [/chk_lead_cierre/, 'El estado del lead no es coherente: perdido pide motivo, ganado pide la venta de Sellers.'],
  [/chk_evento_lead_nota/, 'Escribe de qué trató antes de guardar.'],
  [/crm_config_capacidad_max_check/, 'El cupo debe estar entre 0 (sin tope) y 500 leads.'],
  [/crm_config_sla_contacto_horas_check/, 'El plazo de primer contacto debe estar entre 1 y 168 horas.'],
  [/crm_config_dedupe_dias_check/, 'Los días de duplicados deben estar entre 1 y 365.'],
  [/crm_vendedores_nota_check/, 'La nota es demasiado larga (máximo 1000 caracteres).'],
  [/uq_work_schedules_mes/, 'Ya existe un horario tuyo para ese mes. Recarga la página para verlo.'],
  [/uq_work_sessions_abierta/, 'Ya tienes una jornada abierta.'],
  [/privacy_acceptances_version_check/, 'La versión del aviso no es válida.'],
  [/user_tasks_titulo_check/, 'El título es demasiado largo (máximo 200 caracteres).'],
  [/user_tasks_descripcion_check/, 'El detalle es demasiado largo (máximo 4000 caracteres).'],
  [/user_task_comments_contenido_check/, 'El comentario debe tener entre 1 y 2000 caracteres.'],
  [/user_tasks_informe_check/, 'Un informe necesita fecha de entrega y el periodo que cubre.'],
  [/user_task_informes_(hecho|pendiente|necesito)_check/, 'El texto es demasiado largo.'],
  [/pedidos_titulo_check/, 'El título es demasiado largo (máximo 200 caracteres).'],
  [/pedidos_descripcion_check/, 'El detalle es demasiado largo (máximo 4000 caracteres).'],
  [/pedidos_destinatarios_check/, 'Elige entre 1 y 50 personas.'],
  [/user_notes_titulo_check/, 'El título de la nota es demasiado largo (máximo 200 caracteres).'],
  [/user_notes_contenido_check/, 'La nota es demasiado larga (máximo 20.000 caracteres).'],
  [/cal_planes_nombre_check/, 'El nombre del calendario debe tener entre 1 y 80 caracteres.'],
  [/cal_planes_descripcion_check/, 'La descripción del calendario es demasiado larga (máximo 500 caracteres).'],
  [/cal_plan_items_titulo_check/, 'El título de la actividad debe tener entre 1 y 160 caracteres.'],
  [/cal_plan_items_descripcion_check/, 'El detalle de la actividad es demasiado largo (máximo 2000 caracteres).'],
  [/chk_plan_item_fechas/, 'El fin debe ser posterior al inicio, y una actividad dura hasta 31 días.'],
  [/seo_bloques_pagina_check/, 'La ruta de la página debe empezar con «/» y usar solo minúsculas, números y guiones.'],
  [/seo_bloques_nombre_check/, 'El título debe tener entre 1 y 120 caracteres.'],
  [/seo_bloques_campos_check/, 'Algún texto no es válido: hasta 150 textos de 2000 caracteres.'],
  [/seo_bloques_detalles_check/, 'Revisa las palabras clave y los enlaces: hay algo que no es válido.'],
  [/seo_bloques_pasos_check/, 'Hasta 80 pasos de 200 caracteres.'],
  [/seo_bloques_comentario_check/, 'La explicación es muy larga (máximo 20 000 caracteres).'],
];

/** La migración 0007 (jornadas) todavía no se aplicó: la tabla o la función no existen para PostgREST. */
const esFaltaMigracion = (e: { code?: string; message: string }) =>
  e.code === 'PGRST205' || e.code === 'PGRST202' || e.code === '42P01' || e.code === '42883' || /could not find the (table|function)/i.test(e.message);

/** Las funciones que devuelven una fila entregan un objeto con todo en `null` cuando el resultado es `null`. */
const filaONull = <T extends { id?: string | null }>(data: T | null): T | null => (data && data.id ? data : null);

/** Columnas de una fuente de ingesta: NUNCA se pide la huella del token. */
const COLUMNAS_FUENTE = 'id,nombre,tipo,utm_campaign,utm_source,token_prefijo,activa,total_recibidos,ultimo_uso,creado_en';

function fail(error: PostgrestError | { message: string; code?: string }): never {
  const m = error.message.toLowerCase();
  if (m.includes('row-level security') || m.includes('permission denied')) {
    throw new HubError('No tienes permiso para hacer esto.');
  }
  // `update(...).select().single()` devuelve 0 filas (PGRST116) cuando RLS oculta o bloquea la fila.
  if ('code' in error && error.code === 'PGRST116') {
    throw new HubError('No tienes permiso para hacer esto, o el elemento ya no existe.');
  }
  for (const [re, msg] of RESTRICCIONES) if (re.test(error.message)) throw new HubError(msg);
  // Los RAISE EXCEPTION de los triggers ya vienen en español y listos para mostrarse.
  throw new HubError(error.message);
}

async function must<T>(q: PromiseLike<{ data: T | null; error: PostgrestError | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) fail(error);
  return data as T;
}

async function uidOrThrow(): Promise<string> {
  const { data } = await sb().auth.getUser();
  if (!data.user) throw new HubError('Tu sesión expiró. Vuelve a entrar.');
  return data.user.id;
}

/**
 * Traduce el error de una Edge Function a un `HubError` legible. `functions.invoke` solo dice «non-2xx»:
 * el motivo real viene en el cuerpo de la respuesta (`{ error }`), que aquí se lee.
 */
async function errorDeFuncion(error: { message: string; context?: unknown }, nombre: string, generico: string): Promise<HubError> {
  const ctx = error.context as Response | undefined;
  let mensaje = '';
  try {
    if (ctx && typeof ctx.json === 'function') {
      if (ctx.status === 404) return new HubError(`Falta publicar la función «${nombre}» en Supabase.`);
      const cuerpo = (await ctx.json()) as { error?: unknown } | null;
      if (cuerpo?.error) mensaje = String(cuerpo.error);
    }
  } catch {
    /* sin cuerpo legible: se usa el mensaje genérico */
  }
  if (mensaje) return new HubError(mensaje);
  if (/failed to send|fetch/i.test(error.message)) return new HubError('No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.');
  return new HubError(generico);
}

/** Llama a `admin-usuarios` (solo responde a un CEO activo; la llave de administración vive en el servidor). */
async function adminUsuarios(body: Record<string, unknown>): Promise<ClaveEmitida> {
  const { data, error } = await sb().functions.invoke('admin-usuarios', { body });
  if (error) throw await errorDeFuncion(error, 'admin-usuarios', 'No se pudo completar la acción. Intenta de nuevo.');
  const r = data as Partial<ClaveEmitida> | null;
  if (!r?.id || !r.clave_temporal) throw new HubError('El servidor no devolvió la clave temporal. Revisa la lista del equipo antes de repetir.');
  return { id: r.id, email: r.email ?? '', nombre: r.nombre ?? '', clave_temporal: r.clave_temporal };
}

/** PostgREST devuelve como máximo 1000 filas por consulta: se pide en páginas (las ventas pueden ser miles). */
async function fetchAll<T>(tabla: string, columnas: string, orden: string): Promise<T[]> {
  const pagina = 1000;
  const out: T[] = [];
  for (let desde = 0; ; desde += pagina) {
    const filas = await must<T[]>(
      sb()
        .from(tabla)
        .select(columnas)
        .order(orden, { ascending: false })
        .order('id', { ascending: true })
        .range(desde, desde + pagina - 1) as unknown as PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
    );
    out.push(...filas);
    if (filas.length < pagina) break;
  }
  return out;
}

/** Como `fetchAll`, pero con filtros (las jornadas crecen cada día: se piden por rango y en páginas). */
async function fetchRango<T>(tabla: string, orden: string, filtros: (q: any) => any): Promise<T[]> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const pagina = 1000;
  const out: T[] = [];
  for (let desde = 0; ; desde += pagina) {
    const filas = await must<T[]>(
      filtros(sb().from(tabla).select('*'))
        .order(orden, { ascending: true })
        .order('id', { ascending: true })
        .range(desde, desde + pagina - 1) as PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
    );
    out.push(...filas);
    if (filas.length < pagina) break;
  }
  return out;
}

async function replaceAccess(eventId: string, input: NewEvent) {
  const client = sb();
  const del = await client.from('calendar_event_access').delete().eq('event_id', eventId);
  if (del.error) fail(del.error);
  if (input.visibilidad === 'GLOBAL' || !input.acceso?.length) return;
  const rows = input.acceso.map((t) => ({
    event_id: eventId,
    user_id: 'user_id' in t ? t.user_id : null,
    rol_permitido: 'rol_permitido' in t ? t.rol_permitido : null,
    nivel_acceso: t.nivel_acceso,
  }));
  const ins = await client.from('calendar_event_access').insert(rows);
  if (ins.error) fail(ins.error);
}

export const supabaseRepo: Repo = {
  mode: 'supabase',

  // ── Sesión ────────────────────────────────────────────────────────────────
  async getSession() {
    const client = sb();
    const { data } = await client.auth.getSession();
    const user = data.session?.user;
    if (!user) return null;
    const { data: profile, error } = await client.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (error) fail(error);
    return (profile as Profile | null) ?? null;
  },
  onAuthChange(cb) {
    const { data } = sb().auth.onAuthStateChange(() => cb());
    return () => data.subscription.unsubscribe();
  },
  async signIn(email, password) {
    const { error } = await sb().auth.signInWithPassword({ email, password });
    return error ? { error: error.message } : {};
  },
  async signOut() {
    await sb().auth.signOut();
  },
  async debeCambiarClave() {
    const { data } = await sb().auth.getSession();
    // Marca puesta por `admin-usuarios` al crear la cuenta o restablecer la clave. Es una guía de uso, no una barrera:
    // quien la quite a mano solo se salta su propio aviso.
    return data.session?.user.user_metadata?.cambiar_clave === true;
  },
  async cambiarMiClave(nueva) {
    const { error } = await sb().auth.updateUser({ password: nueva, data: { cambiar_clave: false } });
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes('different from the old')) throw new HubError('La contraseña nueva debe ser distinta de la actual.');
      if (m.includes('weak') || m.includes('at least')) throw new HubError('La contraseña es muy débil. Usa más caracteres y mezcla letras y números.');
      throw new HubError(error.message);
    }
  },

  // ── Equipo y permisos ─────────────────────────────────────────────────────
  async listProfiles() {
    return must<Profile[]>(sb().from('profiles').select('*').order('nombre'));
  },
  async listPermissions() {
    return must<ModulePermission[]>(sb().from('module_permissions').select('*'));
  },
  async setPermission(userId, modulo, patch) {
    const client = sb();
    const cur = await client
      .from('module_permissions')
      .select('*')
      .eq('user_id', userId)
      .eq('modulo', modulo)
      .maybeSingle();
    if (cur.error) fail(cur.error);
    const base = {
      puede_ver: false,
      puede_crear: false,
      puede_editar: false,
      puede_eliminar: false,
      ...(cur.data ?? {}),
    };
    const row = { user_id: userId, modulo, ...normalizeFlags(base, patch) };
    const { error } = await client.from('module_permissions').upsert(row, { onConflict: 'user_id,modulo' });
    if (error) fail(error);
  },
  async setProfileRole(userId, rol) {
    const { error } = await sb().from('profiles').update({ rol_principal: rol }).eq('id', userId);
    if (error) fail(error);
  },
  async setProfileAreas(userId, areas) {
    // Las reglas (hasta 3, sin repetir ni la principal, sin áreas para Dirección, solo Dirección escribe) las impone la base;
    // al sumar o quitar un área el trigger `trg_profiles_permisos` ajusta los permisos de la persona.
    const { error } = await sb().from('profiles').update({ roles_extra: areas }).eq('id', userId);
    if (error) {
      // PGRST204 / 42703: la columna `roles_extra` no existe todavía (falta aplicar la migración 0024).
      if (error.code === 'PGRST204' || error.code === '42703') throw new HubError('Falta activar las áreas adicionales en la base de datos (migración 0024).');
      fail(error);
    }
  },
  async setProfileActive(userId, activo) {
    const { error } = await sb().from('profiles').update({ activo }).eq('id', userId);
    if (error) fail(error);
  },
  async crearUsuario(input) {
    return adminUsuarios({ accion: 'crear', email: input.email.trim(), nombre: input.nombre, rol: input.rol, activo: input.activo });
  },
  async restablecerClave(userId) {
    return adminUsuarios({ accion: 'restablecer', user_id: userId });
  },

  // ── Tareas ────────────────────────────────────────────────────────────────
  async listTasks(area) {
    let q = sb().from('tasks').select('*').order('creado_en', { ascending: false });
    if (area) q = q.eq('area', area);
    return must<Task[]>(q);
  },
  async createTask(input) {
    const creado_por = await uidOrThrow();
    return must<Task>(
      sb()
        .from('tasks')
        .insert({
          area: input.area,
          titulo: input.titulo.trim(),
          descripcion: input.descripcion ?? null,
          estado: input.estado ?? 'PENDIENTE',
          prioridad: input.prioridad ?? 'MEDIA',
          asignado_a: input.asignado_a ?? null,
          fecha_inicio: input.fecha_inicio ?? null,
          fecha_limite: input.fecha_limite ?? null,
          etiquetas: input.etiquetas ?? [],
          metadata_json: input.metadata_json ?? {},
          creado_por,
        })
        .select()
        .single(),
    );
  },
  async updateTask(id, patch) {
    return must<Task>(sb().from('tasks').update(patch).eq('id', id).select().single());
  },
  async deleteTask(id) {
    const { error } = await sb().from('tasks').delete().eq('id', id);
    if (error) fail(error);
  },
  async listComments(taskId) {
    return must<TaskComment[]>(
      sb().from('task_comments').select('*').eq('task_id', taskId).order('creado_en', { ascending: true }),
    );
  },
  async addComment(taskId, contenido, menciones) {
    const user_id = await uidOrThrow();
    // `menciones` solo viaja si hay alguna: sin la migración 0009 la columna no existe y no habría quién las eligiera.
    // La base se queda únicamente con las válidas (activas, que ven la tarea y están escritas en el texto).
    const fila: Record<string, unknown> = { task_id: taskId, user_id, contenido: contenido.trim() };
    if (menciones?.length) fila.menciones = menciones;
    return must<TaskComment>(sb().from('task_comments').insert(fila).select().single());
  },
  async listMencionables(taskId) {
    const { data, error } = await sb().rpc('task_mencionables', { p_task: taskId });
    if (error) {
      if (esFaltaMigracion(error)) return []; // sin la 0009 no hay menciones
      fail(error);
    }
    return (data ?? []) as string[];
  },

  // ── Audiovisual (migración 0025) ──────────────────────────────────────────
  async audiovisualDisponible() {
    const { data, error } = await sb().rpc('audiovisual_disponible');
    if (error) {
      if (esFaltaMigracion(error)) return false;
      fail(error);
    }
    return data === true;
  },
  async enviarARedes(taskId, envio) {
    return must<{ post_id: string; nuevo: boolean }>(sb().rpc('audiovisual_enviar_a_redes', { p_task: taskId, p_envio: envio }));
  },

  // ── Redes sociales ────────────────────────────────────────────────────────
  async listPosts() {
    return must<SocialPost[]>(sb().from('social_posts').select('*').order('fecha_publicacion', { ascending: true }));
  },
  async createPost(input) {
    const responsable_id = input.responsable_id ?? (await uidOrThrow());
    return must<SocialPost>(
      sb()
        .from('social_posts')
        .insert({
          red_social: input.red_social,
          ...(input.redes ? { redes: input.redes } : {}),
          titulo: input.titulo.trim(),
          formato: input.formato ?? null,
          pilar_contenido: input.pilar_contenido ?? null,
          copy: input.copy,
          fecha_publicacion: input.fecha_publicacion,
          estado: input.estado ?? 'IDEA',
          responsable_id,
        })
        .select()
        .single(),
    );
  },
  async updatePost(id, patch) {
    return must<SocialPost>(sb().from('social_posts').update(patch).eq('id', id).select().single());
  },
  async deletePost(id) {
    const { error } = await sb().from('social_posts').delete().eq('id', id);
    if (error) fail(error);
  },
  async requestDesign(postId, input) {
    const client = sb();
    const task = await must<Task>(
      client.rpc('solicitar_diseno_desde_post', {
        p_post_id: postId,
        p_titulo: input.titulo.trim(),
        p_descripcion: input.descripcion ?? null,
        p_prioridad: input.prioridad ?? 'MEDIA',
        p_fecha_limite: input.fecha_limite ?? null,
        p_formato: input.metadata_json?.formato ?? null,
        p_asignado_a: input.asignado_a ?? null,
      }),
    );
    const post = await must<SocialPost>(client.from('social_posts').select('*').eq('id', postId).single());
    return { task, post };
  },

  // ── Redes: banco de ideas (migración 0010) ────────────────────────────────
  // La tabla la gobierna `trg_social_ideas_guard` (nace ABIERTA, «usada» exige publicación y es historial). Aquí solo se envían datos.
  async redesMultiples() {
    const { error } = await sb().from('social_posts').select('redes').limit(1);
    if (!error) return true;
    if (error.code === '42703' || error.code === 'PGRST204') return false; // la columna aún no existe
    fail(error);
  },
  async ideasDisponible() {
    const { error } = await sb().from('social_ideas').select('id', { head: true, count: 'exact' }).limit(1);
    if (!error) return true;
    if (esFaltaMigracion(error)) return false;
    fail(error);
  },
  async listIdeas() {
    const { data, error } = await sb().from('social_ideas').select('*').order('creado_en', { ascending: false });
    if (error) {
      if (esFaltaMigracion(error)) return [];
      fail(error);
    }
    return (data ?? []) as SocialIdea[];
  },
  async createIdea(input) {
    const creado_por = await uidOrThrow();
    return must<SocialIdea>(
      sb()
        .from('social_ideas')
        .insert({
          titulo: input.titulo.trim(),
          nota: input.nota?.trim() || null,
          red_social: input.red_social ?? null,
          formato: input.formato?.trim() || null,
          creado_por,
        })
        .select()
        .single(),
    );
  },
  async updateIdea(id, patch) {
    return must<SocialIdea>(sb().from('social_ideas').update(patch).eq('id', id).select().single());
  },
  async deleteIdea(id) {
    const { error } = await sb().from('social_ideas').delete().eq('id', id);
    if (error) fail(error);
  },

  // ── Solicitar a Sistemas (migración 0010) ─────────────────────────────────
  // Una solicitud es una tarea de Sistemas creada por el RPC `sistemas_solicitar` (SECURITY DEFINER): quien pide no necesita permiso
  // en el módulo, pero solo puede VER su solicitud y comentarla (política `tasks_select_solicitante`).
  async solicitudesDisponibles() {
    const { data, error } = await sb().rpc('sistemas_solicitudes_disponible');
    if (error) {
      if (esFaltaMigracion(error)) return false;
      fail(error);
    }
    return data === true;
  },
  async solicitarSistemas(input) {
    return must<Task>(
      sb().rpc('sistemas_solicitar', {
        p_titulo: input.titulo.trim(),
        p_descripcion: input.descripcion?.trim() || null,
        p_prioridad: input.prioridad ?? 'MEDIA',
        p_categoria: input.categoria ?? null,
        p_fecha_limite: input.fecha_limite ?? null,
      }),
    );
  },

  // ── SEO: plan de trabajo (migraciones 0022 y 0023) ──────────────────────────────────
  async seoDisponible() {
    const { data, error } = await sb().rpc('seo_disponible');
    if (error) {
      if (esFaltaMigracion(error)) return false;
      fail(error);
    }
    return data === true;
  },
  async listSeoBloques() {
    const filas = await must<SeoBloque[]>(sb().from('seo_bloques').select('*').order('pagina').order('orden').order('creado_en'));
    return filas.map(normalizarBloque);
  },
  async createSeoBloque(input) {
    const creado_por = await uidOrThrow();
    return normalizarBloque(await must<SeoBloque>(sb().from('seo_bloques').insert({ ...input, creado_por }).select().single()));
  },
  async updateSeoBloque(id, patch) {
    return normalizarBloque(await must<SeoBloque>(sb().from('seo_bloques').update(patch).eq('id', id).select().single()));
  },
  async deleteSeoBloque(id) {
    const { data, error } = await sb().from('seo_bloques').delete().eq('id', id).select('id');
    if (error) fail(error);
    if (!data?.length) throw new HubError('No tienes permiso para hacer esto, o el elemento ya no existe.');
  },
  async seoDisponibilidad(desde, hasta) {
    return must<SeoDisponibilidad>(sb().rpc('seo_disponibilidad', { p_desde: desde, p_hasta: hasta }));
  },
  async enviarSeoBloque(id, envio) {
    return must<Task>(
      sb().rpc('seo_enviar', {
        p_bloque: id,
        p_responsable: envio.responsable_id,
        p_fecha_limite: envio.fecha_limite,
        p_prioridad: envio.prioridad,
        p_nota: envio.nota,
      }),
    );
  },
  async retirarSeoBloque(id) {
    const { error } = await sb().rpc('seo_retirar', { p_bloque: id });
    if (error) fail(error);
  },
  async publicarSeoBloque(id) {
    return normalizarBloque(await must<SeoBloque>(sb().rpc('seo_publicar', { p_bloque: id })));
  },

  // ── Calendario ────────────────────────────────────────────────────────────
  async listEvents() {
    return must<CalendarEvent[]>(sb().from('calendar_events').select('*').order('fecha_inicio'));
  },
  async listEventAccess() {
    return must<CalendarEventAccess[]>(sb().from('calendar_event_access').select('*'));
  },
  async createEvent(input) {
    const creado_por = await uidOrThrow();
    const ev = await must<CalendarEvent>(
      sb()
        .from('calendar_events')
        .insert({
          titulo: input.titulo.trim(),
          descripcion: input.descripcion ?? null,
          tipo_evento: input.tipo_evento,
          fecha_inicio: input.fecha_inicio,
          fecha_fin: input.fecha_fin,
          visibilidad: input.visibilidad,
          creado_por,
        })
        .select()
        .single(),
    );
    await replaceAccess(ev.id, input);
    return ev;
  },
  async updateEvent(id, input) {
    const ev = await must<CalendarEvent>(
      sb()
        .from('calendar_events')
        .update({
          titulo: input.titulo.trim(),
          descripcion: input.descripcion ?? null,
          tipo_evento: input.tipo_evento,
          fecha_inicio: input.fecha_inicio,
          fecha_fin: input.fecha_fin,
          visibilidad: input.visibilidad,
        })
        .eq('id', id)
        .select()
        .single(),
    );
    await replaceAccess(id, input);
    return ev;
  },
  async deleteEvent(id) {
    const { error } = await sb().from('calendar_events').delete().eq('id', id);
    if (error) fail(error);
  },

  // ── Calendarios en preparación (migración 0011) ───────────────────────────
  // Las reglas (solo en espera se edita, enviar exige actividades, retirar…) las imponen `trg_cal_planes_guard`,
  // `trg_cal_plan_items_guard` y las funciones `plan_*`: aquí solo se envían datos y se traducen los errores.
  async planesDisponible() {
    const { error } = await sb().from('cal_planes').select('id', { head: true, count: 'exact' }).limit(1);
    if (!error) return true;
    if (esFaltaMigracion(error)) return false;
    fail(error);
  },
  async planesCreanTareas() {
    // Sin `head`: así llega el código del error (42703 = la columna aún no existe, falta la 0013).
    const { error } = await sb().from('cal_plan_items').select('es_tarea').limit(1);
    if (!error) return true;
    if (error.code === '42703' || esFaltaMigracion(error)) return false;
    fail(error);
  },
  async planesCreanPublicaciones() {
    // 42703 = la columna aún no existe (falta la 0020).
    const { error } = await sb().from('social_posts').select('plan_item_id').limit(1);
    if (!error) return true;
    if (error.code === '42703' || esFaltaMigracion(error)) return false;
    fail(error);
  },
  async listPlanes() {
    const { data, error } = await sb().from('cal_planes').select('*').order('periodo', { ascending: false }).order('creado_en', { ascending: true });
    if (error) {
      if (esFaltaMigracion(error)) return [];
      fail(error);
    }
    return (data ?? []) as CalPlan[];
  },
  async listPlanItems() {
    const { data, error } = await sb().from('cal_plan_items').select('*').order('fecha_inicio', { ascending: true });
    if (error) {
      if (esFaltaMigracion(error)) return [];
      fail(error);
    }
    return (data ?? []) as CalPlanItem[];
  },
  async createPlan(input) {
    const creado_por = await uidOrThrow();
    return must<CalPlan>(
      sb()
        .from('cal_planes')
        .insert({
          nombre: input.nombre.trim(),
          descripcion: input.descripcion?.trim() || null,
          area: input.area,
          periodo: input.periodo,
          color: input.color,
          creado_por,
        })
        .select()
        .single(),
    );
  },
  async updatePlan(id, patch) {
    return must<CalPlan>(sb().from('cal_planes').update(patch).eq('id', id).select().single());
  },
  async deletePlan(id) {
    const { error } = await sb().from('cal_planes').delete().eq('id', id);
    if (error) fail(error);
  },
  async createPlanItem(input) {
    return must<CalPlanItem>(
      sb()
        .from('cal_plan_items')
        .insert({
          plan_id: input.plan_id,
          titulo: input.titulo.trim(),
          descripcion: input.descripcion?.trim() || null,
          fecha_inicio: input.fecha_inicio,
          fecha_fin: input.fecha_fin,
          // Sin opciones no se manda la columna: así una actividad simple se guarda aunque falte la 0012.
          ...(input.detalles && Object.keys(input.detalles).length ? { detalles: input.detalles } : {}),
          // «Tarea» es el valor por defecto de la columna: solo se manda «solo fecha» (así tampoco falla sin la 0013).
          ...(input.es_tarea === false ? { es_tarea: false } : {}),
        })
        .select()
        .single(),
    );
  },
  async updatePlanItem(id, patch) {
    return must<CalPlanItem>(sb().from('cal_plan_items').update(patch).eq('id', id).select().single());
  },
  async deletePlanItem(id) {
    const { error } = await sb().from('cal_plan_items').delete().eq('id', id);
    if (error) fail(error);
  },
  async enviarPlan(id) {
    const { data, error } = await sb().rpc('plan_enviar', { p_plan: id });
    if (error) fail(error);
    const r = (data ?? {}) as Partial<EnvioPlan>;
    return {
      eventos: Number(r.eventos ?? 0),
      avisados: Number(r.avisados ?? 0),
      tareas: Number(r.tareas ?? 0),
      publicaciones: Number(r.publicaciones ?? 0),
      conservadas: Number(r.conservadas ?? 0),
    };
  },
  async programarPlan(id, cuando) {
    const { data, error } = await sb().rpc('plan_programar', { p_plan: id, p_cuando: cuando });
    if (error) fail(error);
    return data as CalPlan;
  },
  async quitarProgramacionPlan(id) {
    const { data, error } = await sb().rpc('plan_quitar_programacion', { p_plan: id });
    if (error) fail(error);
    return data as CalPlan;
  },
  async retirarPlan(id) {
    const { data, error } = await sb().rpc('plan_retirar', { p_plan: id });
    if (error) fail(error);
    return Number(data ?? 0);
  },

  // ── Marketing (Fase 2) ────────────────────────────────────────────────────
  async listCampaigns() {
    return must<Campaign[]>(sb().from('marketing_campaigns').select('*').order('creado_en', { ascending: false }));
  },
  async createCampaign(input) {
    const creado_por = await uidOrThrow();
    return must<Campaign>(
      sb()
        .from('marketing_campaigns')
        .insert({
          nombre: input.nombre.trim(),
          descripcion: input.descripcion?.trim() || null,
          canal: input.canal,
          objetivo: input.objetivo,
          presupuesto: input.presupuesto,
          fecha_inicio: input.fecha_inicio,
          fecha_fin: input.fecha_fin,
          utm_campaign: input.utm_campaign,
          creado_por,
        })
        .select()
        .single(),
    );
  },
  async updateCampaign(id, patch) {
    // El trigger trg_campaigns_guard valida la transición de estado y fija quién decide.
    return must<Campaign>(sb().from('marketing_campaigns').update(patch).eq('id', id).select().single());
  },
  async deleteCampaign(id) {
    const { error } = await sb().from('marketing_campaigns').delete().eq('id', id);
    if (error) fail(error);
  },
  async listMetrics() {
    // Una fila por campaña y día: pasa de 1000 en pocos meses y, en orden ascendente, se perderían justo las recientes.
    return fetchRango<MarketingMetric>('marketing_metrics', 'fecha', (q) => q);
  },
  async saveMetric(input) {
    const client = sb();
    // No se usa upsert: reenviaría creado_por y el trigger lo rechaza (el autor no se reasigna).
    const cur = await client
      .from('marketing_metrics')
      .select('id')
      .eq('campaign_id', input.campaign_id)
      .eq('fecha', input.fecha)
      .maybeSingle();
    if (cur.error) fail(cur.error);
    if (cur.data) {
      const { campaign_id: _c, fecha: _f, ...valores } = input;
      void _c;
      void _f;
      return must<MarketingMetric>(client.from('marketing_metrics').update(valores).eq('id', cur.data.id).select().single());
    }
    const creado_por = await uidOrThrow();
    return must<MarketingMetric>(client.from('marketing_metrics').insert({ ...input, creado_por }).select().single());
  },
  async deleteMetric(id) {
    const { error } = await sb().from('marketing_metrics').delete().eq('id', id);
    if (error) fail(error);
  },
  async listBudgets() {
    return must<ChannelBudget[]>(sb().from('marketing_budgets').select('*'));
  },
  async setBudget(canal, periodo, monto) {
    const actualizado_por = await uidOrThrow();
    return must<ChannelBudget>(
      sb()
        .from('marketing_budgets')
        .upsert({ canal, periodo, monto, actualizado_por }, { onConflict: 'canal,periodo' })
        .select()
        .single(),
    );
  },
  async listUtmLinks() {
    return must<UtmLink[]>(sb().from('marketing_utm_links').select('*').order('creado_en', { ascending: false }));
  },
  async createUtmLink(input) {
    const creado_por = await uidOrThrow();
    return must<UtmLink>(
      sb()
        .from('marketing_utm_links')
        .insert({
          campaign_id: input.campaign_id,
          nombre: input.nombre.trim(),
          url_destino: input.url_destino.trim(),
          utm_source: input.utm_source,
          utm_medium: input.utm_medium,
          utm_campaign: input.utm_campaign,
          utm_content: input.utm_content || null,
          utm_term: input.utm_term || null,
          creado_por,
        })
        .select()
        .single(),
    );
  },
  async updateUtmLink(id, patch) {
    return must<UtmLink>(sb().from('marketing_utm_links').update(patch).eq('id', id).select().single());
  },
  async deleteUtmLink(id) {
    const { error } = await sb().from('marketing_utm_links').delete().eq('id', id);
    if (error) fail(error);
  },

  // ── RR.HH. (Fase 3) ───────────────────────────────────────────────────────
  // El pipeline lo gobiernan los triggers de la 0003: una etapa a la vez, checklist cumplido, RUC,
  // motivo de salida y bitácora. Aquí solo se envían los datos y se traducen los errores.
  async listCandidates() {
    return must<Candidate[]>(sb().from('hr_candidates').select('*').order('creado_en', { ascending: false }));
  },
  async createCandidate(input) {
    const creado_por = await uidOrThrow();
    return must<Candidate>(
      sb()
        .from('hr_candidates')
        .insert({
          nombre: input.nombre.trim(),
          telefono: input.telefono?.trim() || null,
          email: input.email?.trim() || null,
          ciudad: input.ciudad?.trim() || null,
          ruc: input.ruc?.trim() || null,
          origen: input.origen,
          utm_campaign: input.origen === 'CAMPANA' ? input.utm_campaign?.trim() || null : null,
          lider: input.lider?.trim() || null,
          responsable_id: input.responsable_id ?? null,
          creado_por,
        })
        .select()
        .single(),
    );
  },
  async updateCandidate(id, patch) {
    return must<Candidate>(sb().from('hr_candidates').update(patch).eq('id', id).select().single());
  },
  async deleteCandidate(id) {
    const { error } = await sb().from('hr_candidates').delete().eq('id', id);
    if (error) fail(error);
  },
  async listChecklistItems() {
    return must<ChecklistItem[]>(
      sb().from('hr_checklist_items').select('*').order('etapa').order('orden', { ascending: true }),
    );
  },
  async createChecklistItem(input) {
    const creado_por = await uidOrThrow();
    return must<ChecklistItem>(
      sb()
        .from('hr_checklist_items')
        .insert({
          ...input,
          titulo: input.titulo.trim(),
          descripcion: input.descripcion?.trim() || null,
          url: input.url?.trim() || null,
          formato: input.tipo === 'MATERIAL' ? input.formato : null,
          creado_por,
        })
        .select()
        .single(),
    );
  },
  async updateChecklistItem(id, patch) {
    return must<ChecklistItem>(sb().from('hr_checklist_items').update(patch).eq('id', id).select().single());
  },
  async deleteChecklistItem(id) {
    const { error } = await sb().from('hr_checklist_items').delete().eq('id', id);
    if (error) fail(error);
  },
  async listCandidateChecks() {
    return must<CandidateCheck[]>(sb().from('hr_candidate_checks').select('*'));
  },
  async setCandidateCheck(candidateId, itemId, hecho) {
    const client = sb();
    if (hecho) {
      // hecho_por / hecho_en los fija el trigger. Si ya estaba marcado (otra persona, otra pestaña) da igual.
      const { error } = await client.from('hr_candidate_checks').insert({ candidate_id: candidateId, item_id: itemId });
      if (error && error.code !== '23505') fail(error);
      return;
    }
    const { error } = await client.from('hr_candidate_checks').delete().eq('candidate_id', candidateId).eq('item_id', itemId);
    if (error) fail(error);
  },
  async listCandidateEvents() {
    return must<CandidateEvent[]>(
      sb().from('hr_candidate_events').select('*').order('creado_en', { ascending: true }),
    );
  },
  async addCandidateNote(candidateId, contenido) {
    const por = await uidOrThrow();
    const texto = contenido.trim();
    if (!texto) throw new HubError('Escribe la nota antes de guardarla.');
    return must<CandidateEvent>(
      sb()
        .from('hr_candidate_events')
        .insert({ candidate_id: candidateId, tipo: 'NOTA', contenido: texto, por })
        .select()
        .single(),
    );
  },

  // ── CRM de ventas (Fase 4) ────────────────────────────────────────────────
  async listSedes() {
    return must<Sede[]>(sb().from('crm_sedes').select('*').order('nombre'));
  },
  async listVendedores() {
    return must<Vendedor[]>(sb().from('crm_vendedores').select('*').order('nombre'));
  },
  async updateVendedor(id, patch) {
    const cambios: Record<string, unknown> = {};
    if (patch.pausado !== undefined) cambios.pausado = patch.pausado;
    if ('nota' in patch) cambios.nota = patch.nota ?? null;
    if ('candidate_id' in patch) cambios.candidate_id = patch.candidate_id ?? null;
    return must<Vendedor>(sb().from('crm_vendedores').update(cambios).eq('id', id).select().single());
  },

  async listCrmClientes() {
    return fetchAll<Cliente>('crm_clientes', '*', 'creado_en');
  },
  async createCliente(input) {
    const err = validarCliente(input);
    if (err) throw new HubError(err);
    const por = await uidOrThrow();
    return must<Cliente>(
      sb()
        .from('crm_clientes')
        .insert({
          nombre: input.nombre,
          empresa: input.empresa ?? null,
          telefono: input.telefono ?? null,
          email: input.email ?? null,
          perfil: input.perfil ?? null,
          sede_id: input.sede_id ?? null,
          vendedor_id: input.vendedor_id ?? null,
          notas: input.notas ?? null,
          creado_por: por,
        })
        .select()
        .single(),
    );
  },
  async updateCliente(id, patch) {
    const cambios: Record<string, unknown> = {};
    for (const k of ['nombre', 'empresa', 'telefono', 'email', 'perfil', 'sede_id', 'vendedor_id', 'notas'] as const) {
      if (k in patch) cambios[k] = patch[k] ?? null;
    }
    return must<Cliente>(sb().from('crm_clientes').update(cambios).eq('id', id).select().single());
  },
  async deleteCliente(id) {
    const { error } = await sb().from('crm_clientes').delete().eq('id', id);
    if (error) fail(error);
  },
  async listCrmVentas() {
    return fetchAll<Venta>('crm_ventas', '*', 'creado_en');
  },
  async listCrmPagos() {
    return fetchAll<Pago>('crm_pagos', '*', 'creado_en');
  },

  async listLeads() {
    return fetchAll<Lead>('crm_leads', '*', 'creado_en');
  },
  async createLead(input) {
    const err = validarLead(input);
    if (err) throw new HubError(err);
    const por = await uidOrThrow();
    return must<Lead>(
      sb()
        .from('crm_leads')
        .insert({
          nombre: input.nombre,
          empresa: input.empresa ?? null,
          telefono: input.telefono ?? null,
          email: input.email ?? null,
          ciudad: input.ciudad ?? null,
          perfil: input.perfil ?? null,
          plan_interes: input.plan_interes ?? null,
          origen: input.origen,
          utm_source: input.utm_source ?? null,
          utm_medium: input.utm_medium ?? null,
          utm_campaign: input.utm_campaign ?? null,
          mensaje: input.mensaje ?? null,
          notas: input.notas ?? null,
          sede_id: input.sede_id ?? null,
          vendedor_id: input.vendedor_id ?? null,
          creado_por: por,
        })
        .select()
        .single(),
    );
  },
  async updateLead(id, patch) {
    return must<Lead>(sb().from('crm_leads').update(patch).eq('id', id).select().single());
  },
  async deleteLead(id) {
    const { error } = await sb().from('crm_leads').delete().eq('id', id);
    if (error) fail(error);
  },
  async listLeadEvents() {
    return fetchAll<LeadEvent>('crm_lead_events', '*', 'creado_en');
  },
  async addLeadEvent(leadId, tipo, contenido) {
    const por = await uidOrThrow();
    const texto = contenido.trim();
    if (!texto) throw new HubError('Escribe de qué trató antes de guardar.');
    return must<LeadEvent>(sb().from('crm_lead_events').insert({ lead_id: leadId, tipo, contenido: texto, por }).select().single());
  },
  async autoassignLead(id) {
    const { data, error } = await sb().rpc('crm_autoasignar_lead', { p_id: id });
    if (error) fail(error);
    return data as string;
  },
  async autoassignPending() {
    const { data, error } = await sb().rpc('crm_autoasignar_pendientes');
    if (error) fail(error);
    return (data as number) ?? 0;
  },

  async getCrmConfig() {
    const c = await must<CrmConfig & { id?: boolean; actualizado_por?: string | null }>(sb().from('crm_config').select('*').single());
    return {
      modo_distribucion: c.modo_distribucion,
      capacidad_max: c.capacidad_max,
      solo_misma_sede: c.solo_misma_sede,
      sla_contacto_horas: c.sla_contacto_horas,
      dedupe_dias: c.dedupe_dias,
      modo_puente: c.modo_puente,
      actualizado_en: c.actualizado_en,
    };
  },
  async saveCrmConfig(patch) {
    const c = await must<CrmConfig>(sb().from('crm_config').update(patch).eq('id', true).select().single());
    return {
      modo_distribucion: c.modo_distribucion,
      capacidad_max: c.capacidad_max,
      solo_misma_sede: c.solo_misma_sede,
      sla_contacto_horas: c.sla_contacto_horas,
      dedupe_dias: c.dedupe_dias,
      modo_puente: c.modo_puente,
      actualizado_en: c.actualizado_en,
    };
  },

  async listSyncRuns() {
    return must<SyncRun[]>(sb().from('crm_sync_runs').select('*').order('iniciado_en', { ascending: false }).limit(60));
  },
  async runSync() {
    // La lectura de Sellers la hace una Edge Function (la llave de Sellers nunca llega al navegador).
    const { data, error } = await sb().functions.invoke('sellers-sync', { body: { origen: 'MANUAL' } });
    if (error) throw await errorDeFuncion(error, 'sellers-sync', 'No se pudo sincronizar con Connexo Sellers. Revisa el historial del puente.');
    const run = (data as { run?: SyncRun } | null)?.run;
    if (!run) throw new HubError('La sincronización no devolvió resultado.');
    return run;
  },

  async listIngestSources() {
    return must<IngestSource[]>(sb().from('crm_ingesta_fuentes').select(COLUMNAS_FUENTE).order('creado_en', { ascending: false }));
  },
  async createIngestSource(input) {
    const { data, error } = await sb().rpc('crm_crear_fuente', {
      p_nombre: input.nombre,
      p_tipo: input.tipo,
      p_utm_campaign: input.utm_campaign ?? null,
      p_utm_source: input.utm_source ?? null,
    });
    if (error) fail(error);
    const r = data as { id: string; token: string };
    const source = await must<IngestSource>(sb().from('crm_ingesta_fuentes').select(COLUMNAS_FUENTE).eq('id', r.id).single());
    return { source, token: r.token };
  },
  async rotateIngestToken(id) {
    const { data, error } = await sb().rpc('crm_rotar_token_fuente', { p_id: id });
    if (error) fail(error);
    return (data as { token: string }).token;
  },
  async updateIngestSource(id, patch) {
    return must<IngestSource>(sb().from('crm_ingesta_fuentes').update(patch).eq('id', id).select(COLUMNAS_FUENTE).single());
  },
  async deleteIngestSource(id) {
    const { error } = await sb().from('crm_ingesta_fuentes').delete().eq('id', id);
    if (error) fail(error);
  },

  async listOutbox() {
    return must<OutboxItem[]>(sb().from('crm_outbox').select('*').order('creado_en', { ascending: false }).limit(200));
  },
  async enqueuePayout(vendedorId, periodo, concepto, monto) {
    const { data, error } = await sb().rpc('crm_encolar_pago', { p_vendedor: vendedorId, p_periodo: periodo, p_concepto: concepto, p_monto: monto });
    if (error) fail(error);
    return must<OutboxItem>(sb().from('crm_outbox').select('*').eq('id', data as string).single());
  },
  async cancelOutbox(id) {
    const { error } = await sb().rpc('crm_outbox_cancelar', { p_id: id });
    if (error) fail(error);
  },

  // ── Sistemas ──────────────────────────────────────────────────────────────
  async listSysApps() {
    return must<SysApp[]>(sb().from('sys_apps').select('*').order('nombre'));
  },
  async createSysApp(input) {
    const creado_por = await uidOrThrow();
    return must<SysApp>(
      sb()
        .from('sys_apps')
        .insert({
          nombre: input.nombre.trim(),
          tipo: input.tipo,
          descripcion: input.descripcion ?? null,
          url: input.url ?? null,
          entorno: input.entorno ?? 'PRODUCCION',
          criticidad: input.criticidad ?? 'MEDIA',
          estado: input.estado ?? 'OPERATIVO',
          estado_nota: input.estado_nota ?? null,
          proveedor: input.proveedor ?? null,
          stack: input.stack ?? null,
          version: input.version ?? null,
          responsable_id: input.responsable_id || null,
          vence_en: input.vence_en || null,
          nota: input.nota ?? null,
          creado_por,
        })
        .select()
        .single(),
    );
  },
  async updateSysApp(id, patch) {
    return must<SysApp>(sb().from('sys_apps').update(patch).eq('id', id).select().single());
  },
  async deleteSysApp(id) {
    const { error } = await sb().from('sys_apps').delete().eq('id', id);
    if (error) fail(error);
  },
  async rotateSysAppToken(id) {
    const { data, error } = await sb().rpc('sys_rotar_token', { p_app: id });
    if (error) fail(error);
    return data as string;
  },
  async listSysErrors() {
    return must<SysError[]>(sb().from('sys_errors').select('*').order('ultima_vez', { ascending: false }));
  },
  async reportSysError(input) {
    const { data, error } = await sb().rpc('sys_reportar_manual', {
      p_app: input.app_id,
      p_nivel: input.nivel,
      p_mensaje: input.mensaje,
      p_detalle: input.detalle ?? null,
      p_origen: input.origen ?? null,
      p_version: input.version ?? null,
    });
    if (error) fail(error);
    return data as SysError;
  },
  async updateSysError(id, patch) {
    return must<SysError>(sb().from('sys_errors').update(patch).eq('id', id).select().single());
  },
  async deleteSysError(id) {
    const { error } = await sb().from('sys_errors').delete().eq('id', id);
    if (error) fail(error);
  },
  subscribeSistemas(cb) {
    const client = sb();
    // Nombre único: con React StrictMode el efecto se monta dos veces y un canal ya suscrito no admite más `on`.
    const canal = client
      .channel(`sistemas-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sys_errors' }, () => cb())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sys_apps' }, () => cb())
      .subscribe();
    return () => {
      void client.removeChannel(canal);
    };
  },

  // ── Privacidad, horarios y jornadas (migración 0007) ──────────────────────
  async getOnboarding() {
    const client = sb();
    const uid = await uidOrThrow();
    const acept = await client.from('privacy_acceptances').select('version').eq('user_id', uid);
    // Sin la migración no se bloquea a nadie: la app sigue como antes hasta que se aplique.
    if (acept.error) {
      if (esFaltaMigracion(acept.error)) return { disponible: false, versionesAceptadas: [], tieneHorario: true };
      fail(acept.error);
    }
    // Sus horarios (pocos) y su perfil: con la migración 0024 hace falta un horario por cada área que lleva.
    const hor = await client.from('work_schedules').select('*').eq('user_id', uid);
    if (hor.error) {
      if (esFaltaMigracion(hor.error)) return { disponible: false, versionesAceptadas: [], tieneHorario: true };
      fail(hor.error);
    }
    const perfil = await client.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (perfil.error) fail(perfil.error);
    const horarios = (hor.data ?? []) as WorkSchedule[];
    const yo = perfil.data as Profile | null;
    return {
      disponible: true,
      versionesAceptadas: (acept.data ?? []).map((a) => String((a as { version: string }).version)),
      tieneHorario: horarios.length > 0,
      // Sin la 0024 no hay `roles_extra`: solo cuenta el área principal, y para ella basta con tener algún horario.
      areasSinHorario: yo && soportaAreasExtra(yo) ? areasSinHorario(horarios, yo) : undefined,
    };
  },
  async aceptarPrivacidad(version) {
    const { error } = await sb().rpc('privacidad_aceptar', { p_version: version });
    if (error) fail(error);
  },
  async listAceptaciones() {
    return must<PrivacyAcceptance[]>(sb().from('privacy_acceptances').select('*').order('aceptada_en', { ascending: false }));
  },
  async listHorarios() {
    // Pocos por persona y mes: los últimos 14 meses bastan para la herencia y el historial.
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() - 14, 1);
    const desde = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
    return fetchRango<WorkSchedule>('work_schedules', 'periodo', (q) => q.gte('periodo', desde));
  },
  async guardarHorario(input) {
    const client = sb();
    const user_id = await uidOrThrow();
    // Un horario por persona, mes y área. Con la 0024 puede haber varios en el mes (uno por área): se elige el de esta área.
    const yo = await must<Profile>(client.from('profiles').select('*').eq('id', user_id).single());
    const area = input.area ?? yo.rol_principal;
    const delMes = await must<WorkSchedule[]>(client.from('work_schedules').select('*').eq('user_id', user_id).eq('periodo', input.periodo));
    const previo = delMes.find((h) => areaDeHorario(h, yo.rol_principal) === area) ?? null;
    if (previo) {
      // Las reglas (un solo cambio, mes que ya pasó, validez) las impone el trigger de la base.
      return must<WorkSchedule>(
        client
          .from('work_schedules')
          .update({ zona_horaria: input.zona_horaria, patron: input.patron, excepciones: input.excepciones })
          .eq('id', previo.id)
          .select()
          .single(),
      );
    }
    // El área principal no se envía: la pone la base (así también sirve sin la migración 0024). Las adicionales, sí.
    return must<WorkSchedule>(
      client
        .from('work_schedules')
        .insert({
          user_id,
          periodo: input.periodo,
          zona_horaria: input.zona_horaria,
          patron: input.patron,
          excepciones: input.excepciones,
          desde: input.desde,
          ...(area !== yo.rol_principal ? { area } : {}),
        })
        .select()
        .single(),
    );
  },
  async concederCambioHorario(userId, periodo, area) {
    const { data, error } = await sb().rpc('horario_conceder_cambio', { p_user: userId, p_periodo: periodo, ...(area ? { p_area: area } : {}) });
    if (error) fail(error);
    return data as WorkSchedule;
  },
  async listSesiones(desde, hasta) {
    return fetchRango<WorkSession>('work_sessions', 'entrada', (q) => q.gte('dia', desde).lte('dia', hasta));
  },
  async listActividad(desde, hasta) {
    // Un tramo cuenta si se solapa con el rango.
    return fetchRango<WorkActivity>('work_activity', 'desde', (q) => q.gte('hasta', desde).lte('desde', hasta));
  },
  async abrirJornada(zona, origen, area) {
    // El área solo se envía si la persona la elige (así sigue sirviendo sin la migración 0024).
    const { data, error } = await sb().rpc('jornada_abrir', { p_zona: zona, p_origen: origen, ...(area ? { p_area: area } : {}) });
    if (error) fail(error);
    return filaONull(data as WorkSession | null);
  },
  async cambiarAreaJornada(area) {
    const { data, error } = await sb().rpc('jornada_cambiar_area', { p_area: area });
    if (error) fail(error);
    return data as WorkSession;
  },
  async cerrarJornada(nota) {
    const { data, error } = await sb().rpc('jornada_cerrar', { p_nota: nota ?? null });
    if (error) fail(error);
    return filaONull(data as WorkSession | null);
  },
  async latido(estado) {
    const { data, error } = await sb().rpc('jornada_latido', { p_estado: estado });
    if (error) fail(error);
    return data as 'OK' | 'SIN_JORNADA' | 'CERRADA_DIA' | 'CERRADA_SIN_SENAL';
  },
  subscribeJornadas(cb) {
    const client = sb();
    const canal = client
      .channel(`jornadas-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'work_sessions' }, () => cb())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'work_schedules' }, () => cb())
      .subscribe();
    return () => {
      void client.removeChannel(canal);
    };
  },

  // ── Mi espacio (migración 0008) ───────────────────────────────────────────
  async miEspacioDisponible() {
    const { error } = await sb().from('user_notes').select('id', { head: true, count: 'exact' }).limit(1);
    if (!error) return true;
    if (esFaltaMigracion(error)) return false;
    fail(error);
  },
  async listMisTareas() {
    const { data, error } = await sb().from('user_tasks').select('*').order('creado_en', { ascending: false });
    if (error) {
      if (esFaltaMigracion(error)) return [];
      fail(error);
    }
    return (data ?? []) as UserTask[];
  },
  async createMiTarea(input) {
    const yo = await uidOrThrow();
    return must<UserTask>(
      sb()
        .from('user_tasks')
        .insert({
          titulo: input.titulo,
          descripcion: input.descripcion ?? null,
          estado: input.estado ?? 'PENDIENTE',
          prioridad: input.prioridad ?? 'MEDIA',
          fecha_limite: input.fecha_limite || null,
          creado_por: yo,
          asignado_a: input.asignado_a ?? yo,
        })
        .select()
        .single(),
    );
  },
  async updateMiTarea(id, patch) {
    const cambios: Record<string, unknown> = { ...patch };
    if ('fecha_limite' in patch) cambios.fecha_limite = patch.fecha_limite || null;
    return must<UserTask>(sb().from('user_tasks').update(cambios).eq('id', id).select().single());
  },
  async deleteMiTarea(id) {
    const { error } = await sb().from('user_tasks').delete().eq('id', id);
    if (error) fail(error);
  },
  async verMiTarea(id) {
    // El servidor pone la fecha y una vez vista queda vista; `is null` evita escrituras de más y `asignado_a` asegura que
    // solo quien la recibió la marque (si la abre quien la asignó, no cuenta como vista).
    const yo = await uidOrThrow();
    const { error } = await sb().from('user_tasks').update({ visto_en: new Date().toISOString() }).eq('id', id).eq('asignado_a', yo).is('visto_en', null);
    if (error) fail(error);
  },
  async listMiTareaComentarios(taskId) {
    return must<UserTaskComment[]>(sb().from('user_task_comments').select('*').eq('task_id', taskId).order('creado_en', { ascending: true }));
  },
  async addMiTareaComentario(taskId, contenido) {
    const user_id = await uidOrThrow();
    return must<UserTaskComment>(sb().from('user_task_comments').insert({ task_id: taskId, user_id, contenido: contenido.trim() }).select().single());
  },

  // ── Pedidos de Dirección (migración 0016) ──────────────────────────────────
  async pedidosDisponibles() {
    // Sin `head`: una respuesta HEAD no trae cuerpo y no diría que la tabla falta.
    const { error } = await sb().from('pedidos_programados').select('id').limit(1);
    if (!error) return true;
    if (esFaltaMigracion(error)) return false;
    fail(error);
  },
  async enviarPedido(pedido) {
    const yo = await uidOrThrow();
    const r = pedido.repetir;
    if (!r) {
      const { error } = await sb().from('user_tasks').insert(filasDelPedido(pedido, yo, crypto.randomUUID()));
      if (error) fail(error);
      return;
    }
    const prog = await must<{ id: string }>(
      sb()
        .from('pedidos_programados')
        .insert({
          tipo: pedido.tipo,
          titulo: pedido.titulo.trim(),
          descripcion: pedido.descripcion?.trim() || null,
          prioridad: pedido.prioridad,
          destinatarios: pedido.destinatarios,
          frecuencia: r.frecuencia,
          cada_dias: r.frecuencia === 'CADA_N_DIAS' ? r.cada_dias : null,
          plazo_dias: r.plazo_dias,
          proximo: r.primer_envio,
          creado_por: yo,
        })
        .select('id')
        .single(),
    );
    // Si el primero es para hoy, sale ya. Si esta llamada fallara, lo recoge la tarea programada de la base.
    if (r.primer_envio <= diaEc(Date.now())) {
      const { error } = await sb().rpc('pedido_enviar_programado', { p_id: prog.id });
      if (error) fail(error);
    }
  },
  async eliminarPedido(loteId) {
    const { error } = await sb().from('user_tasks').delete().eq('lote_id', loteId);
    if (error) fail(error);
  },
  async listPedidosProgramados() {
    const { data, error } = await sb().from('pedidos_programados').select('*').order('creado_en', { ascending: false });
    if (error) {
      if (esFaltaMigracion(error)) return [];
      fail(error);
    }
    return (data ?? []) as PedidoProgramado[];
  },
  async cambiarPedidoProgramado(id, activo) {
    await must(sb().from('pedidos_programados').update({ activo }).eq('id', id).select('id').single());
  },
  async eliminarPedidoProgramado(id) {
    const { error } = await sb().from('pedidos_programados').delete().eq('id', id);
    if (error) fail(error);
  },
  async listInformes() {
    const { data, error } = await sb().from('user_task_informes').select('*').order('actualizado_en', { ascending: false });
    if (error) {
      if (esFaltaMigracion(error)) return [];
      fail(error);
    }
    return (data ?? []) as InformeEscrito[];
  },
  async guardarInforme(taskId, contenido, enviar) {
    return must<InformeEscrito>(
      sb().rpc('informe_guardar', {
        p_task: taskId,
        p_hecho: contenido.hecho,
        p_pendiente: contenido.pendiente,
        p_necesito: contenido.necesito,
        p_enlaces: contenido.enlaces,
        p_enviar: enviar,
      }),
    );
  },
  async revisarInforme(taskId, aprobar, nota) {
    const { error } = await sb().rpc('informe_revisar', { p_task: taskId, p_aprobar: aprobar, p_nota: nota });
    if (error) fail(error);
  },
  async listMisNotas() {
    const { data, error } = await sb().from('user_notes').select('*').order('actualizado_en', { ascending: false });
    if (error) {
      if (esFaltaMigracion(error)) return [];
      fail(error);
    }
    return (data ?? []) as UserNote[];
  },
  async createMiNota(input) {
    const user_id = await uidOrThrow();
    return must<UserNote>(
      sb()
        .from('user_notes')
        .insert({ user_id, titulo: input.titulo ?? '', contenido: input.contenido ?? '', fijada: input.fijada ?? false })
        .select()
        .single(),
    );
  },
  async updateMiNota(id, patch) {
    return must<UserNote>(sb().from('user_notes').update(patch).eq('id', id).select().single());
  },
  async deleteMiNota(id) {
    const { error } = await sb().from('user_notes').delete().eq('id', id);
    if (error) fail(error);
  },

  // ── Notificaciones (migración 0009) ───────────────────────────────────────
  async notificacionesDisponible() {
    const { error } = await sb().from('hub_notifications').select('id', { head: true, count: 'exact' }).limit(1);
    if (!error) return true;
    if (esFaltaMigracion(error)) return false;
    fail(error);
  },
  async listNotificaciones() {
    const { data, error } = await sb().from('hub_notifications').select('*').order('creado_en', { ascending: false }).limit(100);
    if (error) {
      if (esFaltaMigracion(error)) return [];
      fail(error);
    }
    return (data ?? []) as Notificacion[];
  },
  async marcarNotificaciones(ids, leida) {
    if (ids.length === 0) return;
    // La política RLS limita esto a mis avisos; la hora de lectura la pone el servidor (si ya estaba leído, la conserva).
    const { error } = await sb()
      .from('hub_notifications')
      .update({ leido_en: leida ? new Date().toISOString() : null })
      .in('id', ids);
    if (error) fail(error);
  },
  async marcarTodasLeidas() {
    const yo = await uidOrThrow();
    const { error } = await sb().from('hub_notifications').update({ leido_en: new Date().toISOString() }).eq('user_id', yo).is('leido_en', null);
    if (error) fail(error);
  },
  async marcarNotificacionesDeEntidad(entidadId) {
    const yo = await uidOrThrow();
    const { error } = await sb()
      .from('hub_notifications')
      .update({ leido_en: new Date().toISOString() })
      .eq('user_id', yo)
      .eq('entidad_id', entidadId)
      .is('leido_en', null);
    if (error && !esFaltaMigracion(error)) fail(error);
  },
  async eliminarNotificacion(id) {
    const { error } = await sb().from('hub_notifications').delete().eq('id', id);
    if (error) fail(error);
  },
  subscribeNotificaciones(cb) {
    const client = sb();
    // Realtime respeta el RLS (`hub_notifications_select`): cada persona recibe solo los cambios de sus propios avisos.
    // Nombre único: con React StrictMode el efecto se monta dos veces y un canal ya suscrito no admite más `on`.
    const canal = client
      .channel(`notificaciones-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'hub_notifications' }, () => cb())
      .subscribe();
    return () => {
      void client.removeChannel(canal);
    };
  },

  // ── Wiki ──────────────────────────────────────────────────────────────────
  async listWiki(area) {
    return must<WikiDoc[]>(sb().from('wiki_docs').select('*').eq('area', area).order('titulo'));
  },
  async saveWiki(id, patch) {
    const actualizado_por = await uidOrThrow();
    return must<WikiDoc>(
      sb()
        .from('wiki_docs')
        .update({ ...patch, actualizado_por })
        .eq('id', id)
        .select()
        .single(),
    );
  },
};
