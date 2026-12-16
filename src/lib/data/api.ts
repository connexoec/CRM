import type {
  CalendarEvent,
  CalPlan,
  CalPlanItem,
  CalPlanItemPatch,
  CalPlanPatch,
  EnvioPlan,
  EnvioVideo,
  CalendarEventAccess,
  Campaign,
  CampaignPatch,
  Candidate,
  CandidateCheck,
  CandidateEvent,
  CandidatePatch,
  CanalPauta,
  ChannelBudget,
  ChecklistItem,
  ChecklistItemPatch,
  Cliente,
  ClientePatch,
  CrmConfig,
  CrmConfigPatch,
  Flags,
  IngestSource,
  IngestSourcePatch,
  Lead,
  LeadEvent,
  LeadPatch,
  ConceptoPago,
  NewCliente,
  NewIngestSource,
  NewLead,
  OutboxItem,
  Pago,
  Sede,
  SyncRun,
  TipoInteraccion,
  Vendedor,
  VendedorPatch,
  Venta,
  MarketingMetric,
  Modulo,
  ModulePermission,
  NewCampaign,
  NewCandidate,
  NewChecklistItem,
  NewEvent,
  NewCalPlan,
  NewCalPlanItem,
  NewMetric,
  NewPost,
  NewSocialIdea,
  NewTask,
  NewUtmLink,
  NewWorkSchedule,
  NuevaSolicitud,
  SocialIdea,
  SocialIdeaPatch,
  Onboarding,
  EstadoActividad,
  OrigenEntrada,
  PrivacyAcceptance,
  WorkActivity,
  WorkSchedule,
  WorkSession,
  Profile,
  Rol,
  SocialPost,
  NewSysApp,
  NewSysErrorReport,
  SysApp,
  SysAppPatch,
  SysError,
  SysErrorPatch,
  PostPatch,
  Task,
  TaskArea,
  TaskComment,
  TaskPatch,
  UtmLink,
  UtmLinkPatch,
  WikiDoc,
  NewUserNote,
  NewUserTask,
  UserNote,
  UserNotePatch,
  UserTask,
  Notificacion,
  UserTaskComment,
  UserTaskPatch,
  ContenidoInforme,
  InformeEscrito,
  NuevoPedido,
  PedidoProgramado,
  SeoBloque,
  NewSeoBloque,
  SeoBloquePatch,
  SeoDisponibilidad,
  SeoEnvio,
} from '@/types/domain';
import type { NuevoUsuario } from '@/lib/usuarios';

/** Lo que devuelve crear una cuenta o restablecer una clave: la clave temporal se muestra una sola vez y no se guarda en ningún sitio. */
export interface ClaveEmitida {
  id: string;
  email: string;
  nombre: string;
  clave_temporal: string;
}

/**
 * Contrato único de acceso a datos. La interfaz no sabe si detrás hay Supabase o el
 * modo demo (datos en el navegador): los hooks y las pantallas solo hablan con `Repo`.
 *
 * En Supabase la seguridad real la imponen las políticas RLS; en demo se emulan con la
 * misma lógica de `lib/permissions.ts`, para que lo que se ve aquí se comporte igual.
 */
export interface Repo {
  readonly mode: 'demo' | 'supabase';

  // ── Sesión ────────────────────────────────────────────────────────────────
  getSession(): Promise<Profile | null>;
  onAuthChange(cb: () => void): () => void;
  signIn(email: string, password: string): Promise<{ error?: string }>;
  signOut(): Promise<void>;
  /** ¿Esta cuenta entró con una clave temporal y debe elegir la suya antes de seguir? */
  debeCambiarClave(): Promise<boolean>;
  /** Cambia la contraseña de la sesión actual y quita la marca de «clave temporal». */
  cambiarMiClave(nueva: string): Promise<void>;

  /** Solo demo: perfiles disponibles para «entrar como». */
  demoUsers?(): Promise<Profile[]>;
  signInAs?(userId: string): Promise<void>;
  resetDemo?(): Promise<void>;

  // ── Equipo y permisos ─────────────────────────────────────────────────────
  listProfiles(): Promise<Profile[]>;
  listPermissions(): Promise<ModulePermission[]>;
  setPermission(userId: string, modulo: Modulo, patch: Partial<Flags>): Promise<void>;
  setProfileRole(userId: string, rol: Rol): Promise<void>;
  /**
   * Solo Dirección General: fija las áreas adicionales de una persona (además de su área principal; hasta 3, sin repetir ni contar la
   * principal). Sumar un área añade lo que ella da sin quitar nada; quitar una (o cambiar el principal) reinicia los permisos de la persona
   * a lo que dan sus áreas. Migración 0024: sin ella la base lo rechaza.
   */
  setProfileAreas(userId: string, areas: Rol[]): Promise<void>;
  setProfileActive(userId: string, activo: boolean): Promise<void>;
  /** Solo CEO. Crea la cuenta con una clave temporal que se devuelve UNA vez (la persona debe cambiarla al entrar). */
  crearUsuario(input: NuevoUsuario): Promise<ClaveEmitida>;
  /** Solo CEO. Emite una clave temporal nueva para otra persona (que no sea Dirección General). */
  restablecerClave(userId: string): Promise<ClaveEmitida>;

  // ── Tareas / Diseño ───────────────────────────────────────────────────────
  listTasks(area?: TaskArea): Promise<Task[]>;
  createTask(input: NewTask): Promise<Task>;
  updateTask(id: string, patch: TaskPatch): Promise<Task>;
  deleteTask(id: string): Promise<void>;
  listComments(taskId: string): Promise<TaskComment[]>;
  /**
   * `menciones` son las personas nombradas con «@Nombre» en el texto. La base conserva solo las que están activas, ven el
   * requerimiento y aparecen escritas en el comentario, y les avisa (migración 0009).
   */
  addComment(taskId: string, contenido: string, menciones?: string[]): Promise<TaskComment>;
  /** Las personas a las que se puede mencionar en este requerimiento: las activas que lo ven (sin contar a quien llama). Devuelve ids. */
  listMencionables(taskId: string): Promise<string[]>;

  // ── Audiovisual (migración 0025) ──────────────────────────────────────────
  // Los videos son tareas con `area = 'AUDIOVISUAL'`: usan listTasks/createTask/updateTask y los comentarios de siempre.
  /** ¿Está aplicada la 0025? Si no, el área explica qué falta. */
  audiovisualDisponible(): Promise<boolean>;
  /**
   * Con el video aprobado y su material final: lo deja en una publicación «Programado» (una que ya existe o una nueva) y avisa a
   * Redes. Es la única vía por la que Audiovisual escribe en Redes. Ver lib/audiovisual.ts.
   */
  enviarARedes(taskId: string, envio: EnvioVideo): Promise<{ post_id: string; nuevo: boolean }>;

  // ── Redes sociales ────────────────────────────────────────────────────────
  listPosts(): Promise<SocialPost[]>;
  createPost(input: NewPost): Promise<SocialPost>;
  updatePost(id: string, patch: PostPatch): Promise<SocialPost>;
  deletePost(id: string): Promise<void>;
  /** Crea la tarea en Diseño y la enlaza con la publicación (atómico). */
  requestDesign(postId: string, input: NewTask): Promise<{ task: Task; post: SocialPost }>;

  // ── Redes: banco de ideas (migración 0010) ────────────────────────────────
  /** ¿Está aplicada la migración 0010 (tabla `social_ideas`)? Si no, la pestaña de ideas explica qué falta. */
  ideasDisponible(): Promise<boolean>;
  /** ¿Está aplicada la migración 0017 (varias redes por publicación)? */
  redesMultiples(): Promise<boolean>;
  listIdeas(): Promise<SocialIdea[]>;
  createIdea(input: NewSocialIdea): Promise<SocialIdea>;
  /** «Usada» exige enlazar la publicación (`post_id`); una idea usada ya no se edita (ver lib/ideas.ts). */
  updateIdea(id: string, patch: SocialIdeaPatch): Promise<SocialIdea>;
  deleteIdea(id: string): Promise<void>;

  // ── Solicitar a Sistemas (migración 0010) ─────────────────────────────────
  /** ¿Está aplicada la migración 0010 (RPC `sistemas_solicitar`)? */
  solicitudesDisponibles(): Promise<boolean>;
  /** Crea una tarea de Sistemas a nombre de quien llama, aunque no tenga permiso en ese módulo. Ver lib/solicitudes.ts. */
  solicitarSistemas(input: NuevaSolicitud): Promise<Task>;

  // ── SEO: plan de trabajo (migraciones 0022 y 0023) ────────────────────────
  // El área también usa listTasks/… con area = 'SEO' (su tablero). Los bloques guardan los textos actuales y los propuestos.
  /** Falso si la migración 0022 no está aplicada. */
  seoDisponible(): Promise<boolean>;
  listSeoBloques(): Promise<SeoBloque[]>;
  createSeoBloque(input: NewSeoBloque): Promise<SeoBloque>;
  updateSeoBloque(id: string, patch: SeoBloquePatch): Promise<SeoBloque>;
  deleteSeoBloque(id: string): Promise<void>;
  /** Horarios de quienes están a cargo de Sistemas y cuántas tareas les vencen cada día, entre dos fechas (`YYYY-MM-DD`). */
  seoDisponibilidad(desde: string, hasta: string): Promise<SeoDisponibilidad>;
  /** Crea la tarea de Sistemas con el antes y el después; el bloque queda congelado hasta que se cierre. */
  enviarSeoBloque(id: string, envio: SeoEnvio): Promise<Task>;
  /** Solo si Sistemas no ha empezado ni hay comentarios: borra la tarea y el bloque vuelve a borrador. */
  retirarSeoBloque(id: string): Promise<void>;
  /** Lo nuevo pasa a ser el texto actual. */
  publicarSeoBloque(id: string): Promise<SeoBloque>;

  // ── Calendario ────────────────────────────────────────────────────────────
  listEvents(): Promise<CalendarEvent[]>;
  listEventAccess(): Promise<CalendarEventAccess[]>;
  createEvent(input: NewEvent): Promise<CalendarEvent>;
  updateEvent(id: string, input: NewEvent): Promise<CalendarEvent>;
  deleteEvent(id: string): Promise<void>;

  // ── Calendarios en preparación (migración 0011; «Mi espacio → Preparación», solo Dirección General) ───────
  /** ¿Está aplicada la migración 0011 (tablas `cal_planes` y `cal_plan_items`)? Si no, la pestaña explica qué falta. Ver lib/planes.ts. */
  planesDisponible(): Promise<boolean>;
  /** ¿Está aplicada la 0013 (las actividades de Diseño y Sistemas llegan como tareas)? Sin ella, todo llega como evento. */
  planesCreanTareas(): Promise<boolean>;
  /** ¿Está la 0020 (las actividades de Redes llegan como publicaciones)? Sin ella, todo llega como evento. */
  planesCreanPublicaciones(): Promise<boolean>;
  listPlanes(): Promise<CalPlan[]>;
  /** Todas las actividades de todos los calendarios (son pocas). */
  listPlanItems(): Promise<CalPlanItem[]>;
  /** Nace «en espera». El área y el mes no se cambian después. */
  createPlan(input: NewCalPlan): Promise<CalPlan>;
  /** Solo nombre, descripción y color, y solo si está en espera. */
  updatePlan(id: string, patch: CalPlanPatch): Promise<CalPlan>;
  /** Un calendario enviado no se borra: primero se retira. */
  deletePlan(id: string): Promise<void>;
  /** Solo en un calendario en espera. */
  createPlanItem(input: NewCalPlanItem): Promise<CalPlanItem>;
  updatePlanItem(id: string, patch: CalPlanItemPatch): Promise<CalPlanItem>;
  deletePlanItem(id: string): Promise<void>;
  /** Carga las actividades en el Calendario del área (solo lectura) y avisa a sus personas. Exige al menos una actividad. */
  enviarPlan(id: string): Promise<EnvioPlan>;
  /** Lo deja listo para salir solo en esa fecha (futura). Si ya estaba programado, cambia la fecha. */
  programarPlan(id: string, cuando: string): Promise<CalPlan>;
  /** Cancela la programación: vuelve a «en espera». */
  quitarProgramacionPlan(id: string): Promise<CalPlan>;
  /** Saca del Calendario lo que se envió (y retira los avisos): vuelve a «en espera». Devuelve cuántos eventos quitó. */
  retirarPlan(id: string): Promise<number>;

  // ── Marketing (Fase 2) ────────────────────────────────────────────────────
  listCampaigns(): Promise<Campaign[]>;
  createCampaign(input: NewCampaign): Promise<Campaign>;
  /** Los cambios de `estado` pasan por la máquina de aprobación (ver lib/marketing.ts). */
  updateCampaign(id: string, patch: CampaignPatch): Promise<Campaign>;
  /** Solo campañas en borrador o rechazadas: el gasto registrado no se borra. */
  deleteCampaign(id: string): Promise<void>;
  listMetrics(): Promise<MarketingMetric[]>;
  /** Alta o corrección del resultado de un día (único por campaña y fecha). */
  saveMetric(input: NewMetric): Promise<MarketingMetric>;
  deleteMetric(id: string): Promise<void>;
  listBudgets(): Promise<ChannelBudget[]>;
  /** Solo Dirección General. */
  setBudget(canal: CanalPauta, periodo: string, monto: number): Promise<ChannelBudget>;
  listUtmLinks(): Promise<UtmLink[]>;
  createUtmLink(input: NewUtmLink): Promise<UtmLink>;
  updateUtmLink(id: string, patch: UtmLinkPatch): Promise<UtmLink>;
  deleteUtmLink(id: string): Promise<void>;

  // ── RR.HH. (Fase 3) ───────────────────────────────────────────────────────
  listCandidates(): Promise<Candidate[]>;
  createCandidate(input: NewCandidate): Promise<Candidate>;
  /**
   * Edita datos o mueve al candidato (etapa, descarte, baja, reapertura). Las reglas del pipeline
   * (una etapa a la vez, checklist cumplido, RUC, motivo de salida) las impone la base.
   */
  updateCandidate(id: string, patch: CandidatePatch): Promise<Candidate>;
  deleteCandidate(id: string): Promise<void>;
  listChecklistItems(): Promise<ChecklistItem[]>;
  createChecklistItem(input: NewChecklistItem): Promise<ChecklistItem>;
  updateChecklistItem(id: string, patch: ChecklistItemPatch): Promise<ChecklistItem>;
  deleteChecklistItem(id: string): Promise<void>;
  listCandidateChecks(): Promise<CandidateCheck[]>;
  /** Marca o desmarca un elemento de la etapa actual del candidato. */
  setCandidateCheck(candidateId: string, itemId: string, hecho: boolean): Promise<void>;
  listCandidateEvents(): Promise<CandidateEvent[]>;
  addCandidateNote(candidateId: string, contenido: string): Promise<CandidateEvent>;

  // ── CRM de ventas (Fase 4) ────────────────────────────────────────────────
  // Vendedores, ventas y pagos son un ESPEJO de Connexo Sellers: no se crean ni se editan desde aquí
  // (solo lo que es del Hub: pausa, nota, enlace con RR.HH.). Los clientes, los leads y las reglas sí son del Hub.
  listSedes(): Promise<Sede[]>;
  listVendedores(): Promise<Vendedor[]>;
  updateVendedor(id: string, patch: VendedorPatch): Promise<Vendedor>;
  listCrmClientes(): Promise<Cliente[]>;
  createCliente(input: NewCliente): Promise<Cliente>;
  /** Lo que viene de Sellers (nombre, teléfono, correo) no se edita aquí. */
  updateCliente(id: string, patch: ClientePatch): Promise<Cliente>;
  /** No se borra un cliente con ventas. */
  deleteCliente(id: string): Promise<void>;
  listCrmVentas(): Promise<Venta[]>;
  listCrmPagos(): Promise<Pago[]>;
  listLeads(): Promise<Lead[]>;
  createLead(input: NewLead): Promise<Lead>;
  /** Etapa, estado, pérdida y venta pasan por las reglas del pipeline (ver lib/crm.ts); las impone la base. */
  updateLead(id: string, patch: LeadPatch): Promise<Lead>;
  /** Solo leads abiertos o perdidos: un lead ganado es el rastro de una venta. */
  deleteLead(id: string): Promise<void>;
  listLeadEvents(): Promise<LeadEvent[]>;
  addLeadEvent(leadId: string, tipo: TipoInteraccion, contenido: string): Promise<LeadEvent>;
  /** Reparte un lead sin vendedor según las reglas vigentes; devuelve el vendedor elegido. */
  autoassignLead(id: string): Promise<string>;
  /** Reparte todos los leads sin vendedor; devuelve cuántos se asignaron. */
  autoassignPending(): Promise<number>;
  getCrmConfig(): Promise<CrmConfig>;
  /** Solo Dirección General. */
  saveCrmConfig(patch: CrmConfigPatch): Promise<CrmConfig>;
  listSyncRuns(): Promise<SyncRun[]>;
  /** Lee Connexo Sellers ahora (en Supabase llama a la Edge Function `sellers-sync`). */
  runSync(): Promise<SyncRun>;
  /** Solo Dirección General. */
  listIngestSources(): Promise<IngestSource[]>;
  /** Devuelve el token completo UNA sola vez; en la base solo queda su huella. */
  createIngestSource(input: NewIngestSource): Promise<{ source: IngestSource; token: string }>;
  rotateIngestToken(id: string): Promise<string>;
  updateIngestSource(id: string, patch: IngestSourcePatch): Promise<IngestSource>;
  deleteIngestSource(id: string): Promise<void>;
  /** Solo demo: hace llegar un prospecto de ejemplo, como si lo hubiera enviado una fuente. */
  simulateIncomingLead?(): Promise<Lead>;
  listOutbox(): Promise<OutboxItem[]>;
  /** Pide a Sellers que cree un pago (solo con el puente en «Lectura y avisos»; solo Dirección General). */
  enqueuePayout(vendedorId: string, periodo: string, concepto: ConceptoPago, monto: number): Promise<OutboxItem>;
  cancelOutbox(id: string): Promise<void>;

  // ── Sistemas ──────────────────────────────────────────────────────────────
  // Las tareas de Sistemas usan listTasks/createTask/… con area = 'SISTEMAS'.
  listSysApps(): Promise<SysApp[]>;
  createSysApp(input: NewSysApp): Promise<SysApp>;
  updateSysApp(id: string, patch: SysAppPatch): Promise<SysApp>;
  /** Borra la aplicación y su historial de errores; para conservarlo, archívala. */
  deleteSysApp(id: string): Promise<void>;
  /** Genera (o reemplaza) el token con el que la aplicación reporta errores. Se devuelve UNA sola vez. */
  rotateSysAppToken(id: string): Promise<string>;
  listSysErrors(): Promise<SysError[]>;
  /** Registro manual de un error (las aplicaciones reportan solas con su token). */
  reportSysError(input: NewSysErrorReport): Promise<SysError>;
  updateSysError(id: string, patch: SysErrorPatch): Promise<SysError>;
  deleteSysError(id: string): Promise<void>;
  /**
   * Avisa cada vez que cambia algo de Sistemas (error nuevo o repetido, estado de una aplicación). El
   * callback no trae datos: quien escucha vuelve a leer y compara. Devuelve cómo dejar de escuchar.
   */
  subscribeSistemas(cb: () => void): () => void;
  /** Solo demo: hace llegar un error de ejemplo, como si lo hubiera reportado una aplicación. */
  simulateSysError?(): Promise<SysError>;

  // ── Privacidad, horarios y jornadas ───────────────────────────────────────
  // Cada persona (menos Dirección General) acepta el aviso de privacidad, arma su horario del mes y marca su jornada.
  // Una persona solo ve lo suyo; Dirección General ve todo. Las reglas las impone la base (migración 0007).
  /** Qué falta por hacer a quien acaba de entrar (aviso, horario). Si la migración no está aplicada, `disponible` es falso. */
  getOnboarding(): Promise<Onboarding>;
  /** Registra que la persona aceptó esa versión del aviso. */
  aceptarPrivacidad(version: string): Promise<void>;
  /** Solo Dirección General ve las de todos; el resto, las suyas. */
  listAceptaciones(): Promise<PrivacyAcceptance[]>;
  /** Horarios de la persona (Dirección General: los de todos). */
  listHorarios(): Promise<WorkSchedule[]>;
  /**
   * Arma el horario de un mes o lo cambia. Si ya existía, gasta el único cambio del mes; con el cambio gastado, la
   * base lo rechaza. Solo el mes en curso o el siguiente.
   */
  guardarHorario(input: NewWorkSchedule): Promise<WorkSchedule>;
  /** Solo Dirección General: devuelve a esa persona el cambio de ese mes. */
  concederCambioHorario(userId: string, periodo: string, area?: Rol): Promise<WorkSchedule>;
  /** Jornadas cuyo día local cae entre las dos fechas (`YYYY-MM-DD`, inclusive). Una persona ve las suyas; Dirección General, todas. */
  listSesiones(desde: string, hasta: string): Promise<WorkSession[]>;
  /** Tramos de actividad que se solapan con [desde, hasta] (instantes ISO). */
  listActividad(desde: string, hasta: string): Promise<WorkActivity[]>;
  /**
   * Abre la jornada de quien llama. `AUTO` es el primer ingreso del día (no reabre lo que la propia persona cerró);
   * `MANUAL` es el botón «Abrir jornada». Devuelve `null` si no había nada que abrir.
   */
  abrirJornada(zona: string, origen: OrigenEntrada, area?: Rol): Promise<WorkSession | null>;
  /** Pasa de un área a otra sin cerrar el día: cierra la jornada abierta (salida `AREA`) y abre otra en el área elegida. */
  cambiarAreaJornada(area: Rol): Promise<WorkSession>;
  /** Cierra la jornada abierta. Devuelve `null` si ya estaba cerrada. */
  cerrarJornada(nota?: string): Promise<WorkSession | null>;
  /** «Sigo aquí»: se manda cada minuto con la jornada abierta. Dice qué hacer si el servidor cerró una jornada vencida. */
  latido(estado: EstadoActividad): Promise<'OK' | 'SIN_JORNADA' | 'CERRADA_DIA' | 'CERRADA_SIN_SENAL'>;
  /** Avisa cuando cambia una jornada o un horario (entradas, salidas, horarios nuevos). Sin datos: quien escucha vuelve a leer. */
  subscribeJornadas(cb: () => void): () => void;
  /** Solo demo: borra el aviso aceptado y el horario de la persona actual para ver el primer ingreso otra vez. */
  demoPrimerIngreso?(): Promise<void>;

  // ── Mi espacio: tareas de cada persona y notas privadas (migración 0008) ──
  // Una tarea PERSONAL solo la ve su dueña o dueño (ni Dirección General). Una ASIGNADA la crea solo Dirección General y
  // la ven quien la asignó, quien la recibió y la Dirección. Las notas son privadas. Reglas en `lib/miEspacio.ts`.
  /** ¿Está aplicada la migración? Si no, las pantallas avisan y no se muestra nada en el Inicio ni en el menú. */
  miEspacioDisponible(): Promise<boolean>;
  /** Las tareas que esta persona puede ver: las suyas y, para Dirección General, las asignadas a otras personas. */
  listMisTareas(): Promise<UserTask[]>;
  /** Sin `asignado_a` es una tarea personal. Asignar a otra persona solo lo hace Dirección General. */
  createMiTarea(input: NewUserTask): Promise<UserTask>;
  /** Quien solo recibió la tarea únicamente puede cambiar su estado. */
  updateMiTarea(id: string, patch: UserTaskPatch): Promise<UserTask>;
  deleteMiTarea(id: string): Promise<void>;
  /** La primera vez que quien la recibió abre la tarea: la deja de ver como «nueva». Idempotente. */
  verMiTarea(id: string): Promise<void>;
  listMiTareaComentarios(taskId: string): Promise<UserTaskComment[]>;
  addMiTareaComentario(taskId: string, contenido: string): Promise<UserTaskComment>;

  // ── Pedidos de Dirección: órdenes e informes (migración 0016) ──
  // Solo Dirección General pide. Un informe lo escribe quien lo recibe y Dirección lo aprueba o lo devuelve. Reglas en `lib/pedidos.ts`.
  /** ¿Está aplicada la 0016? Sin ella no hay pedidos y la pantalla lo explica. */
  pedidosDisponibles(): Promise<boolean>;
  /** Envía ya (una tarea por persona) o, con `repetir`, deja el pedido programado (y manda el primero si es para hoy). */
  enviarPedido(pedido: NuevoPedido): Promise<void>;
  /** Elimina todas las tareas de un mismo envío, con lo que se haya escrito. */
  eliminarPedido(loteId: string): Promise<void>;
  listPedidosProgramados(): Promise<PedidoProgramado[]>;
  cambiarPedidoProgramado(id: string, activo: boolean): Promise<void>;
  eliminarPedidoProgramado(id: string): Promise<void>;
  /** Lo escrito que esta persona puede ver: lo suyo y, para Dirección, lo que ya le enviaron. */
  listInformes(): Promise<InformeEscrito[]>;
  guardarInforme(taskId: string, contenido: ContenidoInforme, enviar: boolean): Promise<InformeEscrito>;
  revisarInforme(taskId: string, aprobar: boolean, nota: string | null): Promise<void>;
  listMisNotas(): Promise<UserNote[]>;
  createMiNota(input: NewUserNote): Promise<UserNote>;
  updateMiNota(id: string, patch: UserNotePatch): Promise<UserNote>;
  deleteMiNota(id: string): Promise<void>;

  // ── Notificaciones: la campana (migración 0009) ────────────────────────────
  // Cada persona ve y marca solo lo suyo. Los avisos nacen de triggers de la base (una tarea asignada, un comentario, una
  // mención…), nunca del cliente. Qué avisa a quién: cabecera de la migración y `lib/notificaciones.ts`.
  /** ¿Está aplicada la migración? Si no, no hay campana y nadie queda bloqueado. */
  notificacionesDisponible(): Promise<boolean>;
  /** Mis avisos, lo más reciente primero (hasta 100). */
  listNotificaciones(): Promise<Notificacion[]>;
  /** Marca esos avisos como leídos (o, con `false`, como sin leer). La hora de lectura la pone el servidor. */
  marcarNotificaciones(ids: string[], leida: boolean): Promise<void>;
  marcarTodasLeidas(): Promise<void>;
  /** Marca como leídos todos mis avisos de una tarea (al abrirla por otro camino). Idempotente. */
  marcarNotificacionesDeEntidad(entidadId: string): Promise<void>;
  eliminarNotificacion(id: string): Promise<void>;
  /** Avisa cuando llega o cambia un aviso mío (Realtime en producción). Sin datos: quien escucha vuelve a leer y compara. */
  subscribeNotificaciones(cb: () => void): () => void;

  // ── Wiki ──────────────────────────────────────────────────────────────────
  listWiki(area: string): Promise<WikiDoc[]>;
  saveWiki(id: string, patch: { titulo?: string; contenido_markdown: string }): Promise<WikiDoc>;
}

/** Error que las pantallas muestran tal cual en un aviso. */
export class HubError extends Error {}
