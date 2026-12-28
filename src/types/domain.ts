/**
 * Modelo de dominio del Hub (Fase 1). Los nombres de tablas y columnas son los del
 * documento de arquitectura; los VALORES de los enums son códigos estables en
 * mayúsculas sin acentos (la etiqueta en español vive en `labels.ts`).
 */

// ── Roles y módulos ─────────────────────────────────────────────────────────

export const ROLES = ['CEO', 'SISTEMAS', 'DISENO', 'AUDIOVISUAL', 'REDES', 'MARKETING', 'RRHH', 'VENTAS', 'SEO'] as const;
export type Rol = (typeof ROLES)[number];

export const MODULOS = ['DISENO', 'AUDIOVISUAL', 'REDES_SOCIALES', 'CALENDARIO', 'MARKETING', 'RRHH', 'VENTAS', 'SISTEMAS', 'SEO'] as const;
export type Modulo = (typeof MODULOS)[number];

export type Accion = 'ver' | 'crear' | 'editar' | 'eliminar';
export const ACCIONES: Accion[] = ['ver', 'crear', 'editar', 'eliminar'];

export interface Profile {
  id: string;
  nombre: string;
  email: string;
  rol_principal: Rol;
  /**
   * Áreas adicionales (migración 0024): además de su rol principal, la persona lleva estas. Solo las cambia Dirección
   * General. Opcional porque, sin la migración, la base no trae la columna (y todo funciona como antes).
   */
  roles_extra?: Rol[];
  activo: boolean;
  creado_en: string;
}

export interface Flags {
  puede_ver: boolean;
  puede_crear: boolean;
  puede_editar: boolean;
  puede_eliminar: boolean;
}

export interface ModulePermission extends Flags {
  id: string;
  user_id: string;
  modulo: Modulo;
}

// ── Tareas / requerimientos ─────────────────────────────────────────────────

export type TaskArea = 'DISENO' | 'AUDIOVISUAL' | 'REDES_SOCIALES' | 'MARKETING' | 'RRHH' | 'SISTEMAS' | 'SEO';

export const ESTADOS_TAREA = ['PENDIENTE', 'EN_DISENO', 'EN_REVISION', 'AJUSTES', 'APROBADO'] as const;
export type TaskEstado = (typeof ESTADOS_TAREA)[number];

export const PRIORIDADES = ['BAJA', 'MEDIA', 'ALTA', 'URGENTE'] as const;
export type Prioridad = (typeof PRIORIDADES)[number];

export interface Entregable {
  titulo: string;
  url: string;
}

/** Contenido de `tasks.metadata_json` para el área de Diseño. */
/** Un paso de la lista de verificación de un requerimiento de Diseño (`tasks.metadata_json.checklist`). */
export interface ItemChecklist {
  /** Distingue la fila dentro de su lista; no es un id de base de datos. */
  id: string;
  texto: string;
  hecho: boolean;
}

// ── Audiovisual (migración 0025) ────────────────────────────────────────────

/** Antes de editar, un video está «pendiente» en la base; esta es la parte que distingue en qué va. */
export const FASES_PREVIAS = ['IDEA', 'GUION', 'GRABACION'] as const;
export type FasePrevia = (typeof FASES_PREVIAS)[number];

/**
 * Las etapas de un video, como las ve quien produce. No es una columna: sale del estado de la tarea, de la fase previa y de si ya
 * se envió a Redes (`etapaDe` en `lib/audiovisual.ts`).
 */
export const ETAPAS_VIDEO = ['IDEA', 'GUION', 'GRABACION', 'EDICION', 'REVISION', 'AJUSTES', 'APROBADO', 'EN_REDES'] as const;
export type EtapaVideo = (typeof ETAPAS_VIDEO)[number];

export const TIPOS_VIDEO = ['REEL', 'VIDEO', 'TESTIMONIO', 'HISTORIA', 'OTRO'] as const;
export type TipoVideo = (typeof TIPOS_VIDEO)[number];

export const VOCES_VIDEO = ['SIN_VOZ', 'VOZ_EN_OFF', 'EN_CAMARA', 'MIXTA'] as const;
export type VozVideo = (typeof VOCES_VIDEO)[number];

export const TIPOS_RECURSO = ['BRUTO', 'MUSICA', 'REFERENCIA', 'PORTADA', 'OTRO'] as const;
export type TipoRecurso = (typeof TIPOS_RECURSO)[number];

/** Un enlace de apoyo de un video (no es el material final: ese va en `entregables`). */
export interface Recurso {
  titulo: string;
  url: string;
  tipo: TipoRecurso;
}

/** Lo propio de un video (`tasks.metadata_json.video`). Todo es opcional. */
export interface DatosVideo {
  /** Solo cuenta mientras la tarea está en `PENDIENTE`. */
  fase?: FasePrevia;
  tipo?: TipoVideo;
  voz?: VozVideo;
  /** Quién graba la voz. */
  voz_quien?: string;
  voz_lista?: boolean;
  /** Texto libre: «30 s», «1–2 min». */
  duracion?: string;
  /** Dónde se piensa publicar; prellena el envío a Redes. */
  redes?: RedSocial[];
  guion?: string;
  /** Cuándo se graba (instante ISO). */
  grabacion_en?: string | null;
  grabacion_lugar?: string;
  /** Quién da el testimonio y si autorizó el uso de su imagen. */
  persona?: string;
  consentimiento?: boolean;
  recursos?: Recurso[];
}

/** Cuándo, quién y con qué se envió un video a Redes (lo escribe el servidor). */
export interface EnvioARedes {
  en: string;
  por: string;
  post_id: string;
  nota?: string;
  /** Los recursos que Audiovisual mandó junto al material final. */
  recursos?: Recurso[];
}

/** Lo que se elige al pulsar «Enviar a Redes»: una publicación que ya existe (`post_id`) o los datos de una nueva. */
export interface EnvioVideo {
  post_id: string | null;
  titulo?: string;
  copy?: string;
  redes?: RedSocial[];
  fecha_publicacion?: string;
  nota?: string;
  recursos?: Recurso[];
}

export interface TaskMeta {
  /** Dimensiones / formato de salida, p. ej. "1080×1350" o "Reel 9:16". */
  formato?: string;
  /** Diseño: lista de verificación del requerimiento (guía, no bloquea nada). */
  checklist?: ItemChecklist[];
  /** La fecha límite que tenía cuando Dirección General la sacó de «Tareas vencidas» (`lib/vencidas.ts`). */
  vencida_liberada?: string;
  /** Sistemas: la tarea nació de una solicitud de otra persona (migración 0010), no la creó el equipo de Sistemas. */
  solicitud?: boolean;
  /** Enlaces externos de entregables (Figma, Drive, S3). */
  entregables?: Entregable[];
  /** Publicación de Redes que originó el requerimiento (inverso de task_id_relacionada). */
  social_post_id?: string;
  /** Audiovisual: lo propio del video. */
  video?: DatosVideo;
  /** Audiovisual: el video ya se envió a Redes. */
  enviado_redes?: EnvioARedes;
  /** Sistemas: tipo de trabajo. */
  categoria?: CategoriaSistemas;
  /** Sistemas: aplicación o servicio al que se refiere la tarea (`sys_apps.id`). */
  activo_id?: string;
  /** Sistemas: error que originó la tarea (`sys_errors.id`). */
  error_id?: string;
  /** Sistemas: trabajos enviados desde el plan del área SEO (`seo_bloques.id`). */
  seo_bloque_id?: string;
}

export interface Task {
  id: string;
  area: TaskArea;
  titulo: string;
  descripcion: string | null;
  estado: TaskEstado;
  prioridad: Prioridad;
  creado_por: string;
  asignado_a: string | null;
  fecha_inicio: string | null;
  fecha_limite: string | null;
  etiquetas: string[];
  metadata_json: TaskMeta;
  creado_en: string;
  actualizado_en: string;
  /** Cuándo llegó a APROBADO (migración 0015; nulo si no está hecha). La fija el servidor. Sin la migración no viene en la fila. */
  completada_en?: string | null;
  /** Calendario en preparación del que salió la tarea y su actividad (migración 0013). Solo los escribe el servidor. */
  plan_id?: string | null;
  plan_item_id?: string | null;
  /** Un CEO fijó o movió la fecha (la marca el servidor; el equipo ya no la cambia). */
  fecha_de_direccion?: boolean;
}

export interface NewTask {
  area: TaskArea;
  titulo: string;
  descripcion?: string | null;
  estado?: TaskEstado;
  prioridad?: Prioridad;
  asignado_a?: string | null;
  fecha_inicio?: string | null;
  fecha_limite?: string | null;
  etiquetas?: string[];
  metadata_json?: TaskMeta;
}

export type TaskPatch = Partial<Omit<Task, 'id' | 'creado_por' | 'creado_en' | 'actualizado_en' | 'fecha_de_direccion' | 'completada_en'>>;

export interface TaskComment {
  id: string;
  task_id: string;
  user_id: string;
  contenido: string;
  creado_en: string;
  /** Personas nombradas con «@Nombre» (migración 0009). Solo quedan las que pueden ver la tarea y aparecen escritas en el texto. */
  menciones?: string[];
}

// ── Redes sociales ──────────────────────────────────────────────────────────

export const REDES_SOCIALES = ['INSTAGRAM', 'TIKTOK', 'FACEBOOK', 'LINKEDIN', 'WHATSAPP'] as const;
export type RedSocial = (typeof REDES_SOCIALES)[number];

export const ESTADOS_POST = ['IDEA', 'GUION', 'ESPERANDO_DISENO', 'PROGRAMADO', 'PUBLICADO'] as const;
export type PostEstado = (typeof ESTADOS_POST)[number];

export interface SocialPost {
  id: string;
  task_id_relacionada: string | null;
  red_social: RedSocial;
  /** Todas las redes donde sale (migración 0017); `red_social` es la primera. Ver lib/redes.ts. */
  redes?: RedSocial[] | null;
  titulo: string;
  /** Formato de la pieza: Carrusel, Reel, Story, Post, Difusión… */
  formato: string | null;
  pilar_contenido: string | null;
  copy: string;
  fecha_publicacion: string;
  estado: PostEstado;
  responsable_id: string;
  creado_en: string;
  /** 0020: el calendario de Preparación (y la actividad) de donde salió la publicación. Solo los escribe el servidor. */
  plan_id?: string | null;
  plan_item_id?: string | null;
}

export interface NewPost {
  red_social: RedSocial;
  redes?: RedSocial[];
  titulo: string;
  formato?: string | null;
  pilar_contenido?: string | null;
  copy: string;
  fecha_publicacion: string;
  estado?: PostEstado;
  responsable_id?: string;
}

export type PostPatch = Partial<Omit<SocialPost, 'id' | 'creado_en'>>;

// ── Redes: banco de ideas (migración 0010) ──────────────────────────────────

export const ESTADOS_IDEA = ['ABIERTA', 'USADA', 'DESCARTADA'] as const;
export type EstadoIdea = (typeof ESTADOS_IDEA)[number];

/** Una idea suelta de contenido. Se convierte en publicación cuando se decide usarla. */
export interface SocialIdea {
  id: string;
  titulo: string;
  nota: string | null;
  red_social: RedSocial | null;
  formato: string | null;
  estado: EstadoIdea;
  /** La publicación en la que se convirtió (solo si está «usada»; nulo si esa publicación se borró). */
  post_id: string | null;
  creado_por: string;
  creado_en: string;
  actualizado_en: string;
}

export interface NewSocialIdea {
  titulo: string;
  nota?: string | null;
  red_social?: RedSocial | null;
  formato?: string | null;
}

/** El estado «usada» solo se alcanza con una publicación enlazada (ver lib/ideas.ts). */
export type SocialIdeaPatch = Partial<Pick<SocialIdea, 'titulo' | 'nota' | 'red_social' | 'formato' | 'estado' | 'post_id'>>;

/** Lo que una persona pide a Sistemas desde cualquier módulo (migración 0010). */
export interface NuevaSolicitud {
  titulo: string;
  descripcion?: string | null;
  prioridad?: Prioridad;
  categoria?: CategoriaSistemas | null;
  fecha_limite?: string | null;
}

// ── Calendario ──────────────────────────────────────────────────────────────

/** Capas del Calendario. MARKETING, RRHH y VENTAS llegan con la migración 0011 (las usan los calendarios en preparación). */
export const TIPOS_EVENTO = ['DISENO', 'AUDIOVISUAL', 'REDES', 'CAMPANA', 'CAPACITACION', 'SISTEMAS', 'MARKETING', 'RRHH', 'VENTAS', 'SEO', 'GENERAL'] as const;
export type TipoEvento = (typeof TIPOS_EVENTO)[number];

export const VISIBILIDADES = ['GLOBAL', 'AREA', 'PRIVADO'] as const;
export type Visibilidad = (typeof VISIBILIDADES)[number];

export type NivelAcceso = 'LECTURA' | 'EDICION';

export interface CalendarEvent {
  id: string;
  titulo: string;
  descripcion: string | null;
  tipo_evento: TipoEvento;
  fecha_inicio: string;
  fecha_fin: string;
  creado_por: string;
  visibilidad: Visibilidad;
  creado_en: string;
  /** De qué calendario en preparación salió (0011). Solo lo escribe el servidor al enviar; nulo en los eventos hechos a mano. */
  plan_id?: string | null;
  /** Las opciones del área copiadas de la actividad al enviar (0012). Solo las escribe el servidor. */
  detalles?: DetallesActividad;
}

export interface CalendarEventAccess {
  id: string;
  event_id: string;
  user_id: string | null;
  rol_permitido: Rol | null;
  nivel_acceso: NivelAcceso;
}

/** Destinatario al crear un evento restringido. */
export type AccessTarget =
  | { user_id: string; nivel_acceso: NivelAcceso }
  | { rol_permitido: Rol; nivel_acceso: NivelAcceso };

export interface NewEvent {
  titulo: string;
  descripcion?: string | null;
  tipo_evento: TipoEvento;
  fecha_inicio: string;
  fecha_fin: string;
  visibilidad: Visibilidad;
  acceso?: AccessTarget[];
}

// ── Marketing y campañas (Fase 2) ───────────────────────────────────────────

export const CANALES_PAUTA = ['META_ADS', 'TIKTOK_ADS', 'GOOGLE_ADS'] as const;
export type CanalPauta = (typeof CANALES_PAUTA)[number];

/** A quién va dirigida la campaña: captar vendedores o captar prospectos finales (clientes). */
export const OBJETIVOS_CAMPANA = ['VENDEDORES', 'PROSPECTOS'] as const;
export type ObjetivoCampana = (typeof OBJETIVOS_CAMPANA)[number];

/**
 * Ciclo de vida. Marketing propone → Dirección General aprueba el presupuesto → Marketing
 * la lanza. Solo se registra gasto en campañas ACTIVA, PAUSADA o FINALIZADA.
 */
export const ESTADOS_CAMPANA = [
  'BORRADOR',
  'PENDIENTE_APROBACION',
  'APROBADA',
  'RECHAZADA',
  'ACTIVA',
  'PAUSADA',
  'FINALIZADA',
] as const;
export type CampanaEstado = (typeof ESTADOS_CAMPANA)[number];

export interface Campaign {
  id: string;
  nombre: string;
  descripcion: string | null;
  canal: CanalPauta;
  objetivo: ObjetivoCampana;
  estado: CampanaEstado;
  /** Presupuesto total de la campaña, en USD. */
  presupuesto: number;
  /** `YYYY-MM-DD` (día calendario, sin zona horaria). */
  fecha_inicio: string;
  fecha_fin: string;
  /** Código `utm_campaign` único; sale de aquí la atribución de los enlaces. */
  utm_campaign: string;
  creado_por: string;
  /** Quién aprobó o rechazó el presupuesto (lo fija el servidor, no el cliente). */
  decidido_por: string | null;
  decidido_en: string | null;
  nota_decision: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface NewCampaign {
  nombre: string;
  descripcion?: string | null;
  canal: CanalPauta;
  objetivo: ObjetivoCampana;
  presupuesto: number;
  fecha_inicio: string;
  fecha_fin: string;
  utm_campaign: string;
}

/** `estado` y `nota_decision` pasan por la máquina de estados (ver lib/marketing.ts). */
export type CampaignPatch = Partial<
  Pick<Campaign, 'nombre' | 'descripcion' | 'canal' | 'objetivo' | 'presupuesto' | 'fecha_inicio' | 'fecha_fin' | 'utm_campaign' | 'estado' | 'nota_decision'>
>;

/** Resultado de un día de una campaña (se registra a mano hasta que el CRM de la Fase 4 lo alimente). */
export interface MarketingMetric {
  id: string;
  campaign_id: string;
  fecha: string;
  /** USD gastados ese día. */
  gasto: number;
  impresiones: number;
  clics: number;
  /** Postulantes (objetivo vendedores) o prospectos (objetivo prospectos). */
  leads: number;
  /** Vendedores activados o clientes que pagaron. */
  conversiones: number;
  /** USD atribuidos a la campaña ese día (para el ROAS). */
  ingresos: number;
  creado_por: string;
  creado_en: string;
}

export type NewMetric = Omit<MarketingMetric, 'id' | 'creado_por' | 'creado_en'>;

/** Presupuesto mensual asignado a un canal. Solo Dirección General lo fija. */
export interface ChannelBudget {
  id: string;
  canal: CanalPauta;
  /** Primer día del mes: `YYYY-MM-01`. */
  periodo: string;
  monto: number;
  actualizado_por: string;
  actualizado_en: string;
}

export interface UtmLink {
  id: string;
  campaign_id: string | null;
  nombre: string;
  url_destino: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string | null;
  utm_term: string | null;
  /** Contadores de seguimiento; los llena el CRM (Fase 4) o se anotan a mano. */
  clics: number;
  leads: number;
  conversiones: number;
  creado_por: string;
  creado_en: string;
}

export type NewUtmLink = Omit<UtmLink, 'id' | 'creado_por' | 'creado_en' | 'clics' | 'leads' | 'conversiones'>;
export type UtmLinkPatch = Partial<Pick<UtmLink, 'nombre' | 'clics' | 'leads' | 'conversiones'>>;

// ── Wiki ────────────────────────────────────────────────────────────────────

export interface WikiDoc {
  id: string;
  area: string;
  titulo: string;
  contenido_markdown: string;
  actualizado_por: string;
  actualizado_en: string;
}

// ── RR.HH., Onboarding y Capacitación (Fase 3) ──────────────────────────────

/**
 * Pipeline secuencial del vendedor (documento de arquitectura §4, Fase 3):
 * Postulante → Validación de documentación y RUC → Capacitación inicial → Etapa práctica →
 * Primera venta concretada → Vendedor activo.
 */
export const ETAPAS_VENDEDOR = ['POSTULANTE', 'VALIDACION_DOCS', 'CAPACITACION', 'PRACTICA', 'PRIMERA_VENTA', 'ACTIVO'] as const;
export type EtapaVendedor = (typeof ETAPAS_VENDEDOR)[number];

/** `EN_CURSO` avanza por el pipeline; `DESCARTADO` salió antes de activarse; `BAJA` salió ya siendo activo. */
export const ESTADOS_CANDIDATO = ['EN_CURSO', 'DESCARTADO', 'BAJA'] as const;
export type CandidatoEstado = (typeof ESTADOS_CANDIDATO)[number];

export const ORIGENES_CANDIDATO = ['CAMPANA', 'REFERIDO', 'REDES', 'EVENTO', 'OTRO'] as const;
export type OrigenCandidato = (typeof ORIGENES_CANDIDATO)[number];

/** Motivos de salida (códigos estables; el texto está en labels.ts). */
export const MOTIVOS_SALIDA = [
  'NO_RESPONDE',
  'DOCUMENTOS',
  'NO_INTERESADO',
  'PERFIL',
  'TIEMPO',
  'BAJA_ACTIVIDAD',
  'OTRO_TRABAJO',
  'INCUMPLIMIENTO',
  'SOLICITO_SALIR',
  'OTRO',
] as const;
export type MotivoSalida = (typeof MOTIVOS_SALIDA)[number];

export interface Candidate {
  id: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  ciudad: string | null;
  /** 13 dígitos. Si se registra, es válido (formato + dígito verificador); se exige para salir de Validación. */
  ruc: string | null;
  origen: OrigenCandidato;
  /** `utm_campaign` de la campaña que lo trajo (une con Marketing sin depender de su permiso). */
  utm_campaign: string | null;
  /** Líder de equipo que lo acompaña (no necesariamente un usuario del Hub). */
  lider: string | null;
  /** Persona de RR.HH. a cargo. */
  responsable_id: string | null;
  etapa: EtapaVendedor;
  estado: CandidatoEstado;
  motivo_salida: MotivoSalida | null;
  detalle_salida: string | null;
  /** Desde cuándo está en la etapa actual (lo fija el servidor): base de las alertas de estancamiento. */
  etapa_desde: string;
  /** Primera vez que llegó a «Vendedor activo»: base de la retención. */
  activado_en: string | null;
  salida_en: string | null;
  /**
   * Lo próximo que hay que hacer con esta persona («Llamar para pedir el RUC») y cuándo (migración 0010). Mismo sentido que en
   * los prospectos del CRM. Se borra solo al descartar o dar de baja. **Ausente** (no `null`) si la migración aún no está aplicada.
   */
  proxima_accion?: string | null;
  proxima_accion_en?: string | null;
  creado_por: string;
  creado_en: string;
  actualizado_en: string;
}

export interface NewCandidate {
  nombre: string;
  telefono?: string | null;
  email?: string | null;
  ciudad?: string | null;
  ruc?: string | null;
  origen: OrigenCandidato;
  utm_campaign?: string | null;
  lider?: string | null;
  responsable_id?: string | null;
  proxima_accion?: string | null;
  proxima_accion_en?: string | null;
}

/** `etapa`, `estado` y los motivos pasan por las reglas del pipeline (ver lib/rrhh.ts). */
export type CandidatePatch = Partial<
  Pick<
    Candidate,
    | 'nombre'
    | 'telefono'
    | 'email'
    | 'ciudad'
    | 'ruc'
    | 'origen'
    | 'utm_campaign'
    | 'lider'
    | 'responsable_id'
    | 'etapa'
    | 'estado'
    | 'motivo_salida'
    | 'detalle_salida'
    | 'proxima_accion'
    | 'proxima_accion_en'
  >
>;

/** Un elemento de la lista de una etapa: algo que el líder verifica o un material de formación. */
export const TIPOS_ITEM = ['VERIFICACION', 'MATERIAL'] as const;
export type TipoItem = (typeof TIPOS_ITEM)[number];

export const FORMATOS_MATERIAL = ['VIDEO', 'DOCUMENTO', 'PRESENTACION', 'ENLACE'] as const;
export type FormatoMaterial = (typeof FORMATOS_MATERIAL)[number];

export interface ChecklistItem {
  id: string;
  etapa: EtapaVendedor;
  tipo: TipoItem;
  titulo: string;
  descripcion: string | null;
  url: string | null;
  /** Solo en materiales. */
  formato: FormatoMaterial | null;
  duracion_min: number | null;
  /** Si es obligatorio y está activo, hay que completarlo para salir de la etapa. */
  obligatorio: boolean;
  orden: number;
  activo: boolean;
  creado_por: string;
  creado_en: string;
}

export type NewChecklistItem = Omit<ChecklistItem, 'id' | 'creado_por' | 'creado_en'>;
/** La etapa y el tipo no cambian una vez creado el elemento. */
export type ChecklistItemPatch = Partial<Omit<NewChecklistItem, 'etapa' | 'tipo'>>;

export interface CandidateCheck {
  candidate_id: string;
  item_id: string;
  hecho_por: string;
  hecho_en: string;
}

/** Bitácora del candidato: cambios de etapa/estado (los escribe el servidor) y notas del equipo. */
export type TipoEventoCandidato = 'ETAPA' | 'NOTA';

export interface CandidateEvent {
  id: string;
  candidate_id: string;
  tipo: TipoEventoCandidato;
  /** Etapa y estado en los que quedó el candidato (solo en `ETAPA`). */
  etapa: EtapaVendedor | null;
  estado: CandidatoEstado | null;
  motivo: MotivoSalida | null;
  contenido: string | null;
  por: string | null;
  creado_en: string;
}

// ── Sistemas ────────────────────────────────────────────────────────────────
//
// Sistemas es un área más del Hub, a cargo de una o varias personas (quien tenga el permiso del módulo): responde por
// la programación y por todas las aplicaciones, servicios e integraciones de Connexo.
//   · `sys_apps`   el inventario: cada aplicación, servicio, integración, dominio o licencia, con su estado
//                  (manual), responsable y fecha de vencimiento (que se refleja en el Calendario).
//   · `sys_errors` los errores que reportan las aplicaciones, AGRUPADOS por huella: un mismo fallo que se
//                  repite suma ocurrencias, no filas. Llegan en tiempo real y avisan a Sistemas.
//   · Las tareas de Sistemas son `tasks` con `area = 'SISTEMAS'` (mismo tablero y comentarios que las demás áreas).

export const TIPOS_ACTIVO = ['APLICACION', 'SERVICIO', 'INTEGRACION', 'DOMINIO', 'LICENCIA'] as const;
export type TipoActivo = (typeof TIPOS_ACTIVO)[number];

/** Estado operativo que fija el equipo de Sistemas (la salud mostrada además mira los errores recientes). */
export const ESTADOS_ACTIVO = ['OPERATIVO', 'DEGRADADO', 'CAIDO', 'MANTENIMIENTO'] as const;
export type EstadoActivo = (typeof ESTADOS_ACTIVO)[number];

/** Cuánto duele a Connexo que esto falle. */
export const CRITICIDADES = ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'] as const;
export type Criticidad = (typeof CRITICIDADES)[number];

export const ENTORNOS = ['PRODUCCION', 'STAGING', 'DESARROLLO'] as const;
export type Entorno = (typeof ENTORNOS)[number];

export interface SysApp {
  id: string;
  nombre: string;
  tipo: TipoActivo;
  descripcion: string | null;
  /** Dirección pública o de administración (http/https). */
  url: string | null;
  entorno: Entorno;
  criticidad: Criticidad;
  estado: EstadoActivo;
  /** Desde cuándo está en este estado (lo fija el servidor). */
  estado_desde: string;
  /** Por qué está degradado, caído o en mantenimiento. */
  estado_nota: string | null;
  /** Hosting, proveedor o dueño del servicio. */
  proveedor: string | null;
  stack: string | null;
  version: string | null;
  responsable_id: string | null;
  /** `YYYY-MM-DD`: renovación de dominio o licencia, vencimiento de un certificado o de una clave. Va al Calendario. */
  vence_en: string | null;
  nota: string | null;
  /** Primeros caracteres de su token de reporte (el token completo se muestra una sola vez). `null` = nunca generado. */
  token_prefijo: string | null;
  /** Último error reportado por la propia aplicación. */
  ultimo_reporte: string | null;
  /** Archivada: ya no se usa, pero se conserva su historial. */
  archivada: boolean;
  creado_por: string;
  creado_en: string;
  actualizado_en: string;
}

export type NewSysApp = Pick<SysApp, 'nombre' | 'tipo'> &
  Partial<
    Pick<SysApp, 'descripcion' | 'url' | 'entorno' | 'criticidad' | 'estado' | 'estado_nota' | 'proveedor' | 'stack' | 'version' | 'responsable_id' | 'vence_en' | 'nota'>
  >;

export type SysAppPatch = Partial<
  Pick<
    SysApp,
    | 'nombre'
    | 'tipo'
    | 'descripcion'
    | 'url'
    | 'entorno'
    | 'criticidad'
    | 'estado'
    | 'estado_nota'
    | 'proveedor'
    | 'stack'
    | 'version'
    | 'responsable_id'
    | 'vence_en'
    | 'nota'
    | 'archivada'
  >
>;

export const NIVELES_ERROR = ['AVISO', 'ERROR', 'CRITICO'] as const;
export type NivelError = (typeof NIVELES_ERROR)[number];

/** `NUEVO` nadie lo ha visto · `RECONOCIDO` alguien lo está atendiendo · `RESUELTO` · `IGNORADO` (ruido conocido). */
export const ESTADOS_ERROR = ['NUEVO', 'RECONOCIDO', 'RESUELTO', 'IGNORADO'] as const;
export type EstadoError = (typeof ESTADOS_ERROR)[number];

/** Un fallo agrupado: todas las ocurrencias con la misma huella (misma aplicación, mensaje y origen). */
export interface SysError {
  id: string;
  app_id: string;
  /** Identifica el fallo: aplicación + mensaje normalizado (sin números ni ids) + origen. */
  fingerprint: string;
  nivel: NivelError;
  mensaje: string;
  /** Traza o detalle de la última ocurrencia. */
  detalle: string | null;
  /** Dónde ocurrió: ruta, función, pantalla («POST /api/ventas»). */
  origen: string | null;
  version: string | null;
  /** Datos de la última ocurrencia (usuario anónimo, navegador, ruta…). */
  contexto: Record<string, unknown>;
  ocurrencias: number;
  /** Cuántas veces volvió a aparecer después de marcarse resuelto. */
  regresiones: number;
  primera_vez: string;
  ultima_vez: string;
  estado: EstadoError;
  atendido_por: string | null;
  atendido_en: string | null;
  nota_resolucion: string | null;
  /** Tarea de Sistemas creada a partir de este error. */
  task_id: string | null;
  creado_en: string;
}

/** Lo que manda una aplicación (o una persona, a mano) para registrar un error. */
export interface NewSysErrorReport {
  app_id: string;
  nivel: NivelError;
  mensaje: string;
  detalle?: string | null;
  origen?: string | null;
  version?: string | null;
  contexto?: Record<string, unknown>;
}

/** Solo estas columnas las cambia una persona; el resto lo escriben las aplicaciones y los triggers. */
export type SysErrorPatch = Partial<Pick<SysError, 'estado' | 'nota_resolucion' | 'task_id'>>;

export const CATEGORIAS_SISTEMAS = ['DESARROLLO', 'MANTENIMIENTO', 'SOPORTE', 'SEGURIDAD', 'INFRAESTRUCTURA'] as const;
export type CategoriaSistemas = (typeof CATEGORIAS_SISTEMAS)[number];

// ── Fase 4: CRM de ventas y puente con Connexo Sellers ──────────────────────
//
// Connexo Sellers (la app donde el equipo de ventas registra planes, comisiones y pagos) es la FUENTE DE
// VERDAD de vendedores, ventas y pagos: el Hub guarda una copia de espejo que se refresca sola (lectura).
// Los prospectos (leads), su distribución y el seguimiento sí nacen en el Hub.

export const PLANES = ['PRO', 'ULTRA', 'CONNECTA'] as const;
export type PlanCrm = (typeof PLANES)[number];

export const FRECUENCIAS = ['ANUAL', 'MENSUAL', 'PRUEBA'] as const;
export type FrecuenciaPlan = (typeof FRECUENCIAS)[number];

/** Roles de Sellers que venden (el Super Admin no vende ni comisiona y no se copia). */
export const ROLES_SELLERS = ['DISTRIBUTOR', 'SELLER'] as const;
export type RolSellers = (typeof ROLES_SELLERS)[number];

/** Rubro del cliente: mismos códigos que `sales.profile_type` en Sellers (13 plantillas de ConnexoClients). */
export const PERFILES_CLIENTE = [
  'ESTANDAR',
  'BARBERIA',
  'GASTRONOMIA',
  'PETCARE',
  'SALUD',
  'ECOMMERCE',
  'ARTISTA',
  'INMOBILIARIA',
  'SUBLIMADOS',
  'GIMNASIO',
  'HOTEL',
  'LIBRERIA',
  'FOTOGRAFIA',
] as const;
export type PerfilCliente = (typeof PERFILES_CLIENTE)[number];

export interface Sede {
  id: string;
  nombre: string;
  pais: string | null;
}

/** Vendedor o distribuidor de Sellers (copia de `profiles`, sin contraseña ni foto). */
export interface Vendedor {
  id: string;
  nombre: string;
  email: string | null;
  rol: RolSellers;
  /** Rango fijado a mano en Sellers (PRO, ULTRA, D1, D2, D3) o nulo = cálculo automático. */
  tier: string | null;
  /** Aprobó la academia: solo así comisiona y puede recibir leads. */
  certificado: boolean;
  /** Comisiones acumuladas (`wallet_balance`). */
  saldo: number;
  /** Distribuidor al que pertenece. */
  padre_id: string | null;
  sede_id: string | null;
  ruc: string | null;
  terminos_en: string | null;
  creado_ext: string;
  /** Falso cuando ya no aparece en Sellers (se conserva su historial). */
  en_sellers: boolean;
  // Lo siguiente es del Hub: la sincronización no lo pisa.
  /** Fuera de la distribución automática (vacaciones, sanción…). */
  pausado: boolean;
  nota: string | null;
  /** Postulante de RR.HH. que corresponde a esta persona (por correo o RUC, o a mano). */
  candidate_id: string | null;
  sync_en: string;
}

export type VendedorPatch = Partial<Pick<Vendedor, 'pausado' | 'nota' | 'candidate_id'>>;

export type OrigenCliente = 'SELLERS' | 'LEAD' | 'MANUAL';

export interface Cliente {
  id: string;
  /** Llave de deduplicación: teléfono → correo → nombre + vendedor (la calcula el servidor). */
  clave: string;
  nombre: string;
  empresa: string | null;
  telefono: string | null;
  email: string | null;
  perfil: PerfilCliente | null;
  sede_id: string | null;
  vendedor_id: string | null;
  origen: OrigenCliente;
  notas: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
}

export type NewCliente = Pick<Cliente, 'nombre'> &
  Partial<Pick<Cliente, 'empresa' | 'telefono' | 'email' | 'perfil' | 'sede_id' | 'vendedor_id' | 'notas'>>;
export type ClientePatch = Partial<Omit<NewCliente, never>>;

/** Una venta registrada en Sellers (copia de `sales`). */
export interface Venta {
  id: string;
  vendedor_id: string;
  cliente_id: string | null;
  plan: PlanCrm;
  frecuencia: FrecuenciaPlan;
  /** Texto original de Sellers («PRO ANUAL», «CONNECTA 7 DIAS»…). */
  plan_raw: string | null;
  monto: number;
  /** Comisión del vendedor tal como la calculó Sellers. */
  comision: number;
  sede_id: string | null;
  perfil: PerfilCliente | null;
  notas: string | null;
  // Datos del cliente tal como los escribió el vendedor (sirven para reconocer al cliente y al lead).
  cliente_nombre: string | null;
  cliente_telefono: string | null;
  cliente_email: string | null;
  cliente_empresa: string | null;
  creado_en: string;
  /** La venta ya no existe en Sellers (se borró): no cuenta, pero queda el rastro. */
  anulada_en: string | null;
  sync_en: string;
}

export const ESTADOS_PAGO = ['PENDIENTE', 'FACTURADA', 'PAGADA'] as const;
export type EstadoPago = (typeof ESTADOS_PAGO)[number];
export const CONCEPTOS_PAGO = ['COMISIONES', 'BONO', 'COMISIONES_BONO'] as const;
export type ConceptoPago = (typeof CONCEPTOS_PAGO)[number];

/** Pago de Connexo a un vendedor y estado de su factura (copia de `payouts`). */
export interface Pago {
  id: string;
  vendedor_id: string;
  /** `AAAA-MM`. */
  periodo: string;
  concepto: ConceptoPago;
  monto: number;
  estado: EstadoPago;
  factura: string | null;
  pagado_en: string | null;
  notas: string | null;
  creado_en: string;
}

// ── Leads ───────────────────────────────────────────────────────────────────

export const ETAPAS_LEAD = ['NUEVO', 'CONTACTADO', 'CALIFICADO', 'PRUEBA', 'CIERRE'] as const;
export type EtapaLead = (typeof ETAPAS_LEAD)[number];

export const ESTADOS_LEAD = ['EN_CURSO', 'GANADO', 'PERDIDO'] as const;
export type EstadoLead = (typeof ESTADOS_LEAD)[number];

export const MOTIVOS_PERDIDA = [
  'PRECIO',
  'SIN_RESPUESTA',
  'NO_INTERESADO',
  'COMPETENCIA',
  'NO_ES_EL_MOMENTO',
  'DATOS_INVALIDOS',
  'DUPLICADO',
  'FUERA_DE_COBERTURA',
  'OTRO',
] as const;
export type MotivoPerdida = (typeof MOTIVOS_PERDIDA)[number];

export const ORIGENES_LEAD = ['WEBHOOK', 'FORMULARIO', 'REFERIDO', 'REDES', 'EVENTO', 'MANUAL'] as const;
export type OrigenLead = (typeof ORIGENES_LEAD)[number];

export type ModoAsignacion = 'MANUAL' | 'AUTO';

export interface Lead {
  id: string;
  nombre: string;
  empresa: string | null;
  telefono: string | null;
  email: string | null;
  ciudad: string | null;
  perfil: PerfilCliente | null;
  plan_interes: PlanCrm | null;
  origen: OrigenLead;
  /** Nombre de la fuente de ingesta que lo trajo (p. ej. «Meta Lead Ads»). */
  fuente: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  /** Une con `marketing_campaigns.utm_campaign`: así Marketing ve cuánto cierra cada campaña. */
  utm_campaign: string | null;
  mensaje: string | null;
  notas: string | null;
  sede_id: string | null;
  etapa: EtapaLead;
  estado: EstadoLead;
  motivo_perdida: MotivoPerdida | null;
  detalle_perdida: string | null;
  vendedor_id: string | null;
  asignado_en: string | null;
  asignado_modo: ModoAsignacion | null;
  /** Lo fija el servidor al pasar de «Nuevo»: base del tiempo de primera respuesta. */
  primer_contacto_en: string | null;
  proxima_accion: string | null;
  proxima_accion_en: string | null;
  etapa_desde: string;
  cerrado_en: string | null;
  /** La venta de Sellers que lo ganó (obligatoria para estar «Ganado»). */
  venta_id: string | null;
  cliente_id: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface NewLead {
  nombre: string;
  empresa?: string | null;
  telefono?: string | null;
  email?: string | null;
  ciudad?: string | null;
  perfil?: PerfilCliente | null;
  plan_interes?: PlanCrm | null;
  origen: OrigenLead;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  mensaje?: string | null;
  notas?: string | null;
  sede_id?: string | null;
  vendedor_id?: string | null;
}

/** Etapa, estado, pérdida y venta pasan por las reglas del pipeline (ver lib/crm.ts). */
export type LeadPatch = Partial<
  Pick<
    Lead,
    | 'nombre'
    | 'empresa'
    | 'telefono'
    | 'email'
    | 'ciudad'
    | 'perfil'
    | 'plan_interes'
    | 'origen'
    | 'utm_source'
    | 'utm_medium'
    | 'utm_campaign'
    | 'mensaje'
    | 'notas'
    | 'sede_id'
    | 'etapa'
    | 'estado'
    | 'motivo_perdida'
    | 'detalle_perdida'
    | 'vendedor_id'
    | 'proxima_accion'
    | 'proxima_accion_en'
    | 'venta_id'
  >
>;

export const TIPOS_EVENTO_LEAD = ['CREADO', 'ETAPA', 'ASIGNACION', 'NOTA', 'LLAMADA', 'WHATSAPP', 'CORREO', 'VENTA', 'DUPLICADO'] as const;
export type TipoEventoLead = (typeof TIPOS_EVENTO_LEAD)[number];
/** Los que el equipo registra a mano; el resto los escribe el servidor. */
export const TIPOS_INTERACCION = ['NOTA', 'LLAMADA', 'WHATSAPP', 'CORREO'] as const;
export type TipoInteraccion = (typeof TIPOS_INTERACCION)[number];

export interface LeadEvent {
  id: string;
  lead_id: string;
  tipo: TipoEventoLead;
  etapa: EtapaLead | null;
  estado: EstadoLead | null;
  motivo: MotivoPerdida | null;
  vendedor_id: string | null;
  contenido: string | null;
  /** Nulo = lo hizo el sistema (ingesta o sincronización). */
  por: string | null;
  creado_en: string;
}

// ── Configuración, ingesta y puente ─────────────────────────────────────────

export const MODOS_DISTRIBUCION = ['MANUAL', 'ROTATIVO', 'EQUILIBRADO', 'RENDIMIENTO'] as const;
export type ModoDistribucion = (typeof MODOS_DISTRIBUCION)[number];

export const MODOS_PUENTE = ['SOLO_LECTURA', 'BIDIRECCIONAL'] as const;
export type ModoPuente = (typeof MODOS_PUENTE)[number];

export interface CrmConfig {
  modo_distribucion: ModoDistribucion;
  /** Leads abiertos que puede tener a la vez un vendedor (0 = sin tope). */
  capacidad_max: number;
  /** Si el lead trae sede, solo se reparte entre vendedores de esa sede. */
  solo_misma_sede: boolean;
  /** Horas para el primer contacto antes de que el lead se marque como desatendido. */
  sla_contacto_horas: number;
  /** Días en los que un mismo teléfono o correo se considera el mismo lead. */
  dedupe_dias: number;
  modo_puente: ModoPuente;
  actualizado_en: string;
}

export type CrmConfigPatch = Partial<Omit<CrmConfig, 'actualizado_en'>>;

export type TipoFuente = 'WEBHOOK' | 'FORMULARIO';

/** Una fuente que entrega prospectos al CRM (cada una tiene su propio token). */
export interface IngestSource {
  id: string;
  nombre: string;
  tipo: TipoFuente;
  /** Campaña de pauta por defecto cuando el envío no trae `utm_campaign`. */
  utm_campaign: string | null;
  utm_source: string | null;
  /** Primeros caracteres del token, para reconocerlo (el token completo se muestra una sola vez). */
  token_prefijo: string;
  activa: boolean;
  total_recibidos: number;
  ultimo_uso: string | null;
  creado_en: string;
}

export interface NewIngestSource {
  nombre: string;
  tipo: TipoFuente;
  utm_campaign?: string | null;
  utm_source?: string | null;
}

export type IngestSourcePatch = Partial<Pick<IngestSource, 'nombre' | 'utm_campaign' | 'utm_source' | 'activa'>>;

export interface SyncResumen {
  sedes: number;
  vendedores: number;
  vendedores_nuevos: number;
  ventas: number;
  ventas_nuevas: number;
  ventas_actualizadas: number;
  ventas_anuladas: number;
  clientes_nuevos: number;
  pagos: number;
  pagos_nuevos: number;
  leads_ganados: number;
  leads_en_prueba: number;
  omitidas: number;
}

export type EstadoSync = 'OK' | 'PARCIAL' | 'ERROR';

export interface SyncRun {
  id: string;
  origen: 'MANUAL' | 'PROGRAMADA' | 'DEMO';
  estado: EstadoSync;
  iniciado_en: string;
  terminado_en: string;
  duracion_ms: number;
  resumen: SyncResumen;
  error: string | null;
  por: string | null;
}

export type TipoOutbox = 'NOTIFICAR_VENDEDOR' | 'CREAR_PAGO';
export type EstadoOutbox = 'PENDIENTE' | 'ENVIADO' | 'ERROR' | 'CANCELADO';

/** Lo que el Hub le pide a Sellers (avisar de un lead, crear un pago): sale en la siguiente sincronización. */
export interface OutboxItem {
  id: string;
  tipo: TipoOutbox;
  clave: string;
  payload: Record<string, unknown>;
  estado: EstadoOutbox;
  intentos: number;
  error: string | null;
  creado_por: string | null;
  creado_en: string;
  enviado_en: string | null;
}

// ── Jornadas, horarios y privacidad del equipo ──────────────────────────────
//
// Cada persona (menos Dirección General) acepta el aviso de privacidad al primer ingreso, arma su horario del
// mes y marca su jornada: la primera vez que abre el Hub cada día cuenta como entrada, y puede cerrar y volver
// a abrir su jornada. Mientras la jornada está abierta, el Hub anota si la persona está ACTIVA (usando el Hub) o
// INACTIVA (conectada pero sin usarlo). Dirección General lo ve todo en tiempo real.
//   · `privacy_acceptances` quién aceptó qué versión del aviso, y cuándo.
//   · `work_schedules`      el horario de una persona para un mes: patrón semanal + excepciones por fecha, en SU
//                           zona horaria. Se arma una vez y admite un solo cambio por mes.
//   · `work_sessions`       las jornadas (entrada y salida). Solo las escriben las funciones del servidor.
//   · `work_activity`       tramos de actividad dentro de una jornada (ACTIVO / INACTIVO). Los huecos = sin señal.

export interface PrivacyAcceptance {
  id: string;
  user_id: string;
  /** Versión del aviso (`AAAA-MM-DD`, ver lib/privacidad.ts). */
  version: string;
  aceptada_en: string;
}

/** Día de la semana ISO: 1 = lunes … 7 = domingo. */
export type DiaIso = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Lo que se trabaja un día: `inicio` y `fin` son «HH:MM» en la hora LOCAL de la persona y solo cuentan si `trabaja`. */
export interface TramoHorario {
  trabaja: boolean;
  inicio: string;
  fin: string;
}

/** Un día de la semana del patrón. */
export interface PatronDia extends TramoHorario {
  dia: DiaIso;
}

/** Una fecha concreta que se aparta del patrón (un día libre, o otras horas). */
export interface ExcepcionDia extends TramoHorario {
  /** `YYYY-MM-DD`. */
  fecha: string;
}

/** Lo que define un horario (sin identidad): sirve para el editor y para calcular un día. */
export interface HorarioBase {
  zona_horaria: string;
  patron: PatronDia[];
  excepciones: ExcepcionDia[];
  /** Primer día (`YYYY-MM-DD`) en que rige; antes de esa fecha el mes no tiene horario registrado. */
  desde: string;
}

export interface WorkSchedule extends HorarioBase {
  id: string;
  user_id: string;
  /**
   * Área a la que pertenece este horario (migración 0024): una persona arma uno por cada área que lleva y mes.
   * Sin la migración la columna no existe y el horario es el de su área principal (usa `areaDeHorario`).
   */
  area: Rol;
  /** Primer día del mes: `YYYY-MM-01`. */
  periodo: string;
  /** Cambios ya usados este mes (0 o 1). Con 1 queda bloqueado hasta que Dirección General conceda otro. */
  cambios: number;
  creado_en: string;
  actualizado_en: string;
}

export type NewWorkSchedule = Pick<WorkSchedule, 'periodo' | 'zona_horaria' | 'patron' | 'excepciones' | 'desde'> & {
  /** Área del horario; si falta, el de su área principal. */
  area?: Rol;
};

/** `AREA`: la jornada empezó porque la persona pasó de un área a otra (no es un ingreso nuevo). */
export type OrigenEntrada = 'AUTO' | 'MANUAL' | 'AREA';
/**
 * `MANUAL` la cerró la persona · `DIA` se cerró sola al cambiar de día · `SIN_SENAL` se cerró porque se perdió la conexión ·
 * `AREA` se cerró porque la persona pasó a trabajar en otra de sus áreas (el día sigue abierto en la jornada nueva).
 */
export type OrigenSalida = 'MANUAL' | 'DIA' | 'SIN_SENAL' | 'AREA';

export interface WorkSession {
  id: string;
  user_id: string;
  /** En qué área se trabaja en esta jornada (migración 0024). Sin la migración no viene: es la principal. */
  area?: Rol;
  /** Fecha local de la persona al entrar (`YYYY-MM-DD`). */
  dia: string;
  zona_horaria: string;
  entrada: string;
  entrada_origen: OrigenEntrada;
  salida: string | null;
  salida_origen: OrigenSalida | null;
  nota_cierre: string | null;
}

export type EstadoActividad = 'ACTIVO' | 'INACTIVO';

export interface WorkActivity {
  id: string;
  session_id: string;
  user_id: string;
  estado: EstadoActividad;
  desde: string;
  hasta: string;
}

/** Lo que el Hub necesita saber de una persona para decidir qué pantalla mostrarle al entrar. */
export interface Onboarding {
  /** Falso si la migración de jornadas aún no está aplicada: en ese caso no se bloquea a nadie. */
  disponible: boolean;
  versionesAceptadas: string[];
  tieneHorario: boolean;
  /**
   * Áreas de la persona que todavía no tienen horario propio (la principal incluida). Al entrar se le pide armar el
   * de cada una. Vacío si ya los tiene todos o si falta la migración 0024 (entonces solo manda `tieneHorario`).
   */
  areasSinHorario?: Rol[];
}

// ── Mi espacio: tareas de cada persona y notas privadas (migración 0008) ────

export const ESTADOS_MI_TAREA = ['PENDIENTE', 'EN_CURSO', 'HECHA'] as const;
export type EstadoMiTarea = (typeof ESTADOS_MI_TAREA)[number];

/**
 * Una tarea de una persona. PERSONAL (`creado_por === asignado_a`): solo la ve esa persona. ASIGNADA
 * (`creado_por !== asignado_a`): solo la crea Dirección General; la ven quien la asignó, quien la recibió y la Dirección.
 */
export interface UserTask {
  id: string;
  titulo: string;
  descripcion: string | null;
  estado: EstadoMiTarea;
  prioridad: Prioridad;
  /** Día (`YYYY-MM-DD`, sin hora) en que vence. */
  fecha_limite: string | null;
  creado_por: string;
  asignado_a: string;
  /** Primera vez que quien la recibió la abrió. Nulo = «nueva». En las personales nace puesto. */
  visto_en: string | null;
  /** La fija el servidor al pasar a HECHA. */
  completada_en: string | null;
  creado_en: string;
  actualizado_en: string;
  /** Pedidos de Dirección (migración 0016): sin ella estos campos no vienen y todo es una `TAREA`. */
  tipo?: TipoPedido;
  /** Agrupa lo que se envió de una vez a varias personas. Nulo = tarea suelta. */
  lote_id?: string | null;
  /** Solo en informes: el periodo que hay que contar (`YYYY-MM-DD`). */
  cubre_desde?: string | null;
  cubre_hasta?: string | null;
}

/** `TAREA` = una orden. `INFORME` = hay que escribir lo del periodo y enviarlo. */
export type TipoPedido = 'TAREA' | 'INFORME';

/** Lo que escribe quien recibió un informe. Solo lo escribe esa persona; Dirección lo ve desde que se envía. */
export interface InformeEscrito {
  task_id: string;
  hecho: string;
  pendiente: string;
  necesito: string;
  enlaces: string[];
  enviado_en: string | null;
  devuelto_en: string | null;
  aprobado_en: string | null;
  actualizado_en: string;
}

export type ContenidoInforme = Pick<InformeEscrito, 'hecho' | 'pendiente' | 'necesito' | 'enlaces'>;

export const FRECUENCIAS_PEDIDO = ['SEMANAL', 'MENSUAL', 'CADA_N_DIAS'] as const;
export type FrecuenciaPedido = (typeof FRECUENCIAS_PEDIDO)[number];

/** Un pedido que se repite: cada vez que toca, crea las tareas. */
export interface PedidoProgramado {
  id: string;
  tipo: TipoPedido;
  titulo: string;
  descripcion: string | null;
  prioridad: Prioridad;
  destinatarios: string[];
  frecuencia: FrecuenciaPedido;
  cada_dias: number | null;
  /** Días para cumplirlo desde que llega. Nulo = sin fecha (solo órdenes). */
  plazo_dias: number | null;
  inicio: string;
  proximo: string;
  activo: boolean;
  ultimo_envio: string | null;
  error_envio: string | null;
  creado_por: string;
  creado_en: string;
  actualizado_en: string;
}

/** Lo que Dirección rellena al pedir. Con `repetir`, las fechas y el periodo salen de la frecuencia. */
export interface NuevoPedido {
  tipo: TipoPedido;
  titulo: string;
  descripcion: string | null;
  prioridad: Prioridad;
  destinatarios: string[];
  /** Envío único: fecha de entrega (obligatoria en informes) y periodo que cubre el informe. */
  fecha_limite: string | null;
  cubre_desde: string | null;
  cubre_hasta: string | null;
  repetir: { frecuencia: FrecuenciaPedido; cada_dias: number | null; plazo_dias: number | null; primer_envio: string } | null;
}

/** Sin `asignado_a` la tarea es para quien la crea (personal). Asignar a otra persona solo lo hace Dirección General. */
export interface NewUserTask {
  titulo: string;
  descripcion?: string | null;
  estado?: EstadoMiTarea;
  prioridad?: Prioridad;
  fecha_limite?: string | null;
  asignado_a?: string;
}

export type UserTaskPatch = Partial<Pick<UserTask, 'titulo' | 'descripcion' | 'estado' | 'prioridad' | 'fecha_limite' | 'asignado_a'>>;

export interface UserTaskComment {
  id: string;
  task_id: string;
  user_id: string;
  contenido: string;
  creado_en: string;
}

/** Nota privada: solo su dueña o dueño la ve (ni Dirección General). */
export interface UserNote {
  id: string;
  user_id: string;
  titulo: string;
  /** Markdown. */
  contenido: string;
  fijada: boolean;
  creado_en: string;
  actualizado_en: string;
}

export interface NewUserNote {
  titulo?: string;
  contenido?: string;
  fijada?: boolean;
}

export type UserNotePatch = Partial<Pick<UserNote, 'titulo' | 'contenido' | 'fijada'>>;

// ── Notificaciones (migración 0009) ─────────────────────────────────────────

export const TIPOS_NOTIFICACION = [
  'TAREA_ASIGNADA',
  'TAREA_COMPLETADA',
  'TAREA_COMENTARIO',
  'REQ_NUEVO',
  'REQ_ASIGNADO',
  'REQ_ESTADO',
  'REQ_COMENTARIO',
  'MENCION',
  'CALENDARIO_CARGADO',
  'FECHA_CAMBIADA',
  'MATERIAL_LISTO',
  'MATERIAL_RETIRADO',
] as const;
export type TipoNotificacion = (typeof TIPOS_NOTIFICACION)[number];

/**
 * A qué apunta `entidad_id`: una tarea de «Mi espacio» (`user_tasks`), un requerimiento de área (`tasks`), un calendario
 * enviado desde «Preparación» (`cal_planes`, 0011; quien recibe el aviso no ve el calendario, solo sus eventos), una campaña
 * de Marketing que espera aprobación (`marketing_campaigns`, 0018) o una publicación de Redes (`social_posts`, 0025).
 */
export type EntidadNotificacion = 'MI_TAREA' | 'TAREA' | 'PLAN' | 'CAMPANA' | 'PUBLICACION';

/** Lo justo para pintar el aviso. Los textos en español los arma el cliente (`lib/notificaciones.ts`). */
export interface DatosNotificacion {
  titulo?: string;
  area?: TaskArea;
  estado?: TaskEstado;
  /** Principio del comentario. */
  fragmento?: string;
  /** FECHA_CAMBIADA (0014): qué fecha movió Dirección General y cuál quedó (nulo = la quitó). */
  campo?: 'ENTREGA' | 'INICIO';
  fecha?: string | null;
  /** CALENDARIO_CARGADO: el área que recibió el calendario (es un rol), el mes (YYYY-MM) y cuántas actividades se cargaron. */
  rol?: AreaPlan;
  periodo?: string;
  cantidad?: number;
  /** Cuántas de esas actividades llegaron como tarea al tablero (0013). */
  tareas?: number;
  /** Cuántas llegaron como publicación a Redes (0020). */
  publicaciones?: number;
  /** La tarea de «Mi espacio» es un informe que Dirección pidió (0016). */
  informe?: boolean;
  /** Pide la aprobación de Dirección General: un diseño en revisión o una campaña por aprobar (0018). */
  aprobar?: boolean;
}

/** Un aviso para UNA persona. Solo lo ve su destinataria o destinatario; nace de los triggers, no del cliente. */
export interface Notificacion {
  id: string;
  user_id: string;
  tipo: TipoNotificacion;
  entidad_tipo: EntidadNotificacion;
  entidad_id: string;
  /** Quién lo provocó; nulo si esa cuenta ya no existe. */
  actor_id: string | null;
  datos: DatosNotificacion;
  creado_en: string;
  /** Nulo = sin leer. La hora la pone el servidor. */
  leido_en: string | null;
}

// ── Calendarios en preparación (migración 0011; «Mi espacio → Preparación», solo Dirección General) ─────────

/** Las áreas a las que se puede enviar un calendario. Coinciden con el rol que verá los eventos y con la capa del Calendario. */
export const AREAS_PLAN = ['DISENO', 'AUDIOVISUAL', 'REDES', 'MARKETING', 'RRHH', 'VENTAS', 'SISTEMAS', 'SEO'] as const;
export type AreaPlan = (typeof AREAS_PLAN)[number];

export const ESTADOS_PLAN = ['EN_ESPERA', 'PROGRAMADO', 'ENVIADO'] as const;
export type EstadoPlan = (typeof ESTADOS_PLAN)[number];

/** Cuántos colores de capa hay (índices 0 a 5): los usa la pantalla para distinguir calendarios de una misma área. */
export const COLORES_PLAN = 6;

/** Un calendario del mes de un área, armado en privado hasta que se envía. */
export interface CalPlan {
  id: string;
  nombre: string;
  descripcion: string | null;
  /** Fija desde la creación. */
  area: AreaPlan;
  /** Mes que se arma (YYYY-MM), fijo desde la creación. */
  periodo: string;
  color: number;
  estado: EstadoPlan;
  /** Cuándo saldrá solo (PROGRAMADO) o cuándo estaba programado (ENVIADO desde un envío programado). */
  programado_para: string | null;
  enviado_en: string | null;
  enviado_por: string | null;
  /** Por qué falló el último envío programado, si falló. */
  error_envio: string | null;
  creado_por: string;
  creado_en: string;
  actualizado_en: string;
}

/**
 * Las opciones propias del área de una actividad (columna `detalles`, 0012). Qué claves usa cada área, en
 * `lib/camposActividad.ts`. En Diseño y Sistemas, si la actividad es tarea (0013), pasan a la tarea del tablero; en las demás
 * áreas son solo datos de la actividad: no crean publicaciones, campañas ni tareas.
 */
export interface DetallesActividad {
  responsable_id?: string;
  prioridad?: Prioridad;
  formato?: string;
  etiquetas?: string[];
  enlaces?: Entregable[];
  /** Una o varias (las actividades antiguas guardaron un solo texto). */
  red_social?: RedSocial | RedSocial[];
  pilar?: string;
  canal?: CanalPauta;
  objetivo?: ObjetivoCampana;
  presupuesto?: number;
  utm_campaign?: string;
  categoria?: CategoriaSistemas;
  activo_id?: string;
  /** Nombre al momento de guardar, para que se lea aunque cambie o se archive. */
  activo_nombre?: string;
  // Audiovisual (0025): pasan a la tarea del tablero.
  tipo_video?: TipoVideo;
  voz?: VozVideo;
  duracion?: string;
  grabacion_en?: string;
  persona?: string;
}

/** Una actividad del calendario (al enviar se vuelve una tarea del tablero o un evento del Calendario general). */
export interface CalPlanItem {
  id: string;
  plan_id: string;
  titulo: string;
  descripcion: string | null;
  fecha_inicio: string;
  fecha_fin: string;
  creado_en: string;
  detalles?: DetallesActividad;
  /**
   * 0013 y 0020. En un área con tablero (Diseño, Sistemas) llega como tarea y en Redes como publicación, salvo que sea `false`
   * («solo fecha»).
   */
  es_tarea?: boolean;
}

export interface NewCalPlan {
  nombre: string;
  descripcion?: string | null;
  area: AreaPlan;
  periodo: string;
  color: number;
}

export type CalPlanPatch = Partial<Pick<CalPlan, 'nombre' | 'descripcion' | 'color'>>;

export interface NewCalPlanItem {
  plan_id: string;
  titulo: string;
  descripcion?: string | null;
  fecha_inicio: string;
  fecha_fin: string;
  detalles?: DetallesActividad;
  es_tarea?: boolean;
}

export type CalPlanItemPatch = Partial<Pick<CalPlanItem, 'titulo' | 'descripcion' | 'fecha_inicio' | 'fecha_fin' | 'detalles' | 'es_tarea'>>;

/** Lo que devuelve un envío: cuántos eventos, tareas y publicaciones se cargaron y a cuántas personas se avisó. */
export interface EnvioPlan {
  eventos: number;
  avisados: number;
  /** Tareas nuevas en el tablero del área (0013). */
  tareas: number;
  /** Publicaciones nuevas en Redes (0020). */
  publicaciones: number;
  /** Actividades cuya tarea o publicación de un envío anterior sigue viva: no se duplican. */
  conservadas: number;
}

// ── SEO: plan de trabajo (migraciones 0022 y 0023) ──────────────────────────

/** Qué es cada texto de un bloque de la web (decide cómo se dibuja en la vista previa). */
export const SEO_ROLES_CAMPO = [
  'ETIQUETA',
  'TITULO',
  'SUBTITULO',
  'PARRAFO',
  'BOTON',
  'ITEM',
  'TARJETA_TITULO',
  'TARJETA_TEXTO',
  'META_TITULO',
  'META_DESCRIPCION',
  'ENLACE',
  'ALT',
  'URL',
] as const;
export type SeoRol = (typeof SEO_ROLES_CAMPO)[number];

export const SEO_TIPOS_BLOQUE = ['PORTADA', 'TEXTO', 'TARJETAS', 'LISTA', 'BANDA', 'PIE', 'GOOGLE'] as const;
export type SeoTipoBloque = (typeof SEO_TIPOS_BLOQUE)[number];

/** En qué consiste un trabajo de SEO (puede ser varias cosas a la vez). */
export const SEO_TRABAJOS = ['TEXTOS', 'GOOGLE', 'PALABRAS', 'IMAGENES', 'ENLACES', 'TECNICO', 'CONTENIDO', 'OTRO'] as const;
export type SeoTrabajo = (typeof SEO_TRABAJOS)[number];

export interface SeoEnlace {
  titulo: string;
  url: string;
}

export interface SeoDetalles {
  trabajos: SeoTrabajo[];
  /** Palabras clave que se quieren posicionar. */
  palabras: string[];
  /** Documentos, referencias o páginas de apoyo. */
  enlaces: SeoEnlace[];
}

export interface SeoCampo {
  /** Estable dentro del bloque. */
  id: string;
  rol: SeoRol;
  /** En qué parte de la página va («título de la portada»). */
  donde?: string;
  /** Lo que la web muestra hoy. */
  actual: string;
  /** El texto propuesto; `null` si no cambia. */
  nuevo: string | null;
  /** Junta los campos de una misma tarjeta. */
  grupo?: number;
}

export interface SeoBloque {
  id: string;
  /** Ruta de la página en connexoapp.com. */
  pagina: string;
  nombre: string;
  tipo: SeoTipoBloque;
  orden: number;
  campos: SeoCampo[];
  /** La explicación completa del trabajo. */
  comentario: string;
  /** `WEB`: una sección de la web con sus textos de hoy. `PLAN`: un trabajo que anotó el equipo. Lo fija el servidor. */
  origen: 'PLAN' | 'WEB';
  detalles: SeoDetalles;
  /** Lo que se va haciendo; se puede marcar aunque el resto esté bloqueado. */
  pasos: ItemChecklist[];
  /** Tarea de Sistemas con la que se envió (la escribe el servidor). */
  task_id: string | null;
  publicado_en: string | null;
  publicado_por: string | null;
  creado_por: string;
  creado_en: string;
  actualizado_por: string | null;
  actualizado_en: string;
}

export type NewSeoBloque = Pick<SeoBloque, 'pagina' | 'nombre' | 'tipo' | 'orden' | 'campos' | 'comentario' | 'detalles' | 'pasos'>;
export type SeoBloquePatch = Partial<NewSeoBloque>;

/** Alguien a cargo de Sistemas, con el horario que ha armado (el vigente y los siguientes). */
export interface SeoPersona {
  id: string;
  nombre: string;
  horarios: (Pick<WorkSchedule, 'user_id' | 'periodo' | 'zona_horaria' | 'patron' | 'excepciones' | 'desde'> & { area?: Rol })[];
}

/** Cuántas tareas abiertas de Sistemas le vencen a esa persona ese día (hora de Ecuador). */
export interface SeoCarga {
  user_id: string;
  fecha: string;
  n: number;
}

export interface SeoDisponibilidad {
  personas: SeoPersona[];
  cargas: SeoCarga[];
}

export interface SeoEnvio {
  responsable_id: string | null;
  fecha_limite: string;
  prioridad: Prioridad;
  nota: string;
}
