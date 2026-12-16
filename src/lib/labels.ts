import type {
  CampanaEstado,
  EstadoMiTarea,
  CategoriaSistemas,
  Criticidad,
  Entorno,
  EstadoActividad,
  EstadoActivo,
  EstadoError,
  OrigenEntrada,
  OrigenSalida,
  NivelError,
  TipoActivo,
  CandidatoEstado,
  CanalPauta,
  ConceptoPago,
  EstadoLead,
  EstadoOutbox,
  EstadoPago,
  EtapaLead,
  EtapaVendedor,
  FormatoMaterial,
  FrecuenciaPlan,
  ModoDistribucion,
  ModoPuente,
  MotivoPerdida,
  MotivoSalida,
  OrigenCandidato,
  OrigenLead,
  PerfilCliente,
  PlanCrm,
  RolSellers,
  TipoEventoLead,
  TipoItem,
  TipoOutbox,
  Modulo,
  ObjetivoCampana,
  PostEstado,
  Prioridad,
  RedSocial,
  Rol,
  TaskEstado,
  TipoEvento,
  Visibilidad,
  EtapaVideo,
  TipoVideo,
  VozVideo,
  TipoRecurso,
} from '@/types/domain';

/** Etiquetas visibles. Los códigos (claves) son los que viajan a la base de datos. */

export const ROL_LABEL: Record<Rol, string> = {
  CEO: 'Dirección General',
  SISTEMAS: 'Sistemas',
  DISENO: 'Diseño Gráfico',
  AUDIOVISUAL: 'Audiovisual',
  REDES: 'Redes Sociales',
  MARKETING: 'Marketing y Campañas',
  RRHH: 'RR. HH. y Capacitación',
  VENTAS: 'Ventas y Cuentas',
  SEO: 'SEO y textos web',
};

export const ROL_CORTO: Record<Rol, string> = {
  CEO: 'CEO',
  SISTEMAS: 'Sistemas',
  DISENO: 'Diseño',
  AUDIOVISUAL: 'Audiovisual',
  REDES: 'Redes',
  MARKETING: 'Marketing',
  RRHH: 'RR. HH.',
  VENTAS: 'Ventas',
  SEO: 'SEO',
};

/** Cómo se nombra un área en los mensajes de horarios (los mismos textos que `jornada__area_label` en la base de datos). */
export const AREA_HORARIO_LABEL: Record<Rol, string> = {
  CEO: 'Dirección General',
  SISTEMAS: 'Sistemas',
  DISENO: 'Diseño Gráfico',
  AUDIOVISUAL: 'Audiovisual',
  REDES: 'Redes Sociales',
  MARKETING: 'Marketing',
  RRHH: 'RR. HH.',
  VENTAS: 'Ventas',
  SEO: 'SEO',
};

export const MODULO_LABEL: Record<Modulo, string> = {
  DISENO: 'Diseño Gráfico',
  AUDIOVISUAL: 'Audiovisual',
  REDES_SOCIALES: 'Redes Sociales',
  CALENDARIO: 'Calendario',
  MARKETING: 'Marketing',
  RRHH: 'RR. HH.',
  VENTAS: 'CRM de ventas',
  SISTEMAS: 'Sistemas',
  SEO: 'SEO',
};

export const ESTADO_TAREA_LABEL: Record<TaskEstado, string> = {
  PENDIENTE: 'Pendiente',
  EN_DISENO: 'En diseño',
  EN_REVISION: 'En revisión',
  AJUSTES: 'Ajustes',
  APROBADO: 'Aprobado / Entregado',
};

export const PRIORIDAD_LABEL: Record<Prioridad, string> = {
  BAJA: 'Baja',
  MEDIA: 'Media',
  ALTA: 'Alta',
  URGENTE: 'Urgente',
};

/** Orden de urgencia (mayor = más urgente) para ordenar listas. */
export const PRIORIDAD_PESO: Record<Prioridad, number> = { BAJA: 0, MEDIA: 1, ALTA: 2, URGENTE: 3 };

export const RED_LABEL: Record<RedSocial, string> = {
  INSTAGRAM: 'Instagram',
  TIKTOK: 'TikTok',
  FACEBOOK: 'Facebook',
  LINKEDIN: 'LinkedIn',
  WHATSAPP: 'WhatsApp',
};

export const ESTADO_POST_LABEL: Record<PostEstado, string> = {
  IDEA: 'Idea',
  GUION: 'Guion',
  ESPERANDO_DISENO: 'Esperando diseño',
  PROGRAMADO: 'Programado',
  PUBLICADO: 'Publicado',
};

export const TIPO_EVENTO_LABEL: Record<TipoEvento, string> = {
  DISENO: 'Diseño',
  AUDIOVISUAL: 'Audiovisual',
  REDES: 'Redes',
  CAMPANA: 'Campañas',
  CAPACITACION: 'Capacitación',
  SISTEMAS: 'Sistemas',
  MARKETING: 'Marketing',
  RRHH: 'RR. HH.',
  VENTAS: 'Ventas',
  SEO: 'SEO',
  GENERAL: 'General',
};

export const VISIBILIDAD_LABEL: Record<Visibilidad, string> = {
  GLOBAL: 'Toda la empresa',
  AREA: 'Por área',
  PRIVADO: 'Privado',
};

// ── Audiovisual ─────────────────────────────────────────────────────────────

export const ETAPA_VIDEO_LABEL: Record<EtapaVideo, string> = {
  IDEA: 'Idea',
  GUION: 'Guion',
  GRABACION: 'Grabación',
  EDICION: 'Edición',
  REVISION: 'En revisión',
  AJUSTES: 'Ajustes',
  APROBADO: 'Aprobado',
  EN_REDES: 'En Redes',
};

/** El estado de la tarea dicho en palabras de video (para avisos, informes y listas generales). */
export const ESTADO_TAREA_VIDEO_LABEL: Record<TaskEstado, string> = {
  PENDIENTE: 'En preparación',
  EN_DISENO: 'En edición',
  EN_REVISION: 'En revisión',
  AJUSTES: 'Ajustes',
  APROBADO: 'Aprobado',
};

export const TIPO_VIDEO_LABEL: Record<TipoVideo, string> = {
  REEL: 'Reel',
  VIDEO: 'Video',
  TESTIMONIO: 'Testimonio',
  HISTORIA: 'Historia',
  OTRO: 'Otro',
};

export const VOZ_VIDEO_LABEL: Record<VozVideo, string> = {
  SIN_VOZ: 'Sin voz',
  VOZ_EN_OFF: 'Voz en off',
  EN_CAMARA: 'Habla en cámara',
  MIXTA: 'En cámara y voz en off',
};

export const TIPO_RECURSO_LABEL: Record<TipoRecurso, string> = {
  BRUTO: 'Grabación en bruto',
  MUSICA: 'Música o audio',
  REFERENCIA: 'Referencia',
  PORTADA: 'Portada',
  OTRO: 'Otro',
};

/** Medidas habituales de salida de un video. */
export const FORMATOS_VIDEO: string[] = ['9:16 · 1080×1920', '4:5 · 1080×1350', '1:1 · 1080×1080', '16:9 · 1920×1080'];

// ── Marketing ───────────────────────────────────────────────────────────────

export const CANAL_LABEL: Record<CanalPauta, string> = {
  META_ADS: 'Meta Ads',
  TIKTOK_ADS: 'TikTok Ads',
  GOOGLE_ADS: 'Google Ads',
};

export const OBJETIVO_LABEL: Record<ObjetivoCampana, string> = {
  VENDEDORES: 'Captar vendedores',
  PROSPECTOS: 'Captar prospectos',
};

export const OBJETIVO_CORTO: Record<ObjetivoCampana, string> = {
  VENDEDORES: 'Vendedores',
  PROSPECTOS: 'Prospectos',
};

/** Nombres de las etapas del embudo según el objetivo (la última cambia de sentido). */
export const ETAPAS_EMBUDO: Record<ObjetivoCampana, { leads: string; conversiones: string }> = {
  VENDEDORES: { leads: 'Postulantes', conversiones: 'Vendedores activados' },
  PROSPECTOS: { leads: 'Prospectos', conversiones: 'Clientes' },
};

export const ESTADO_CAMPANA_LABEL: Record<CampanaEstado, string> = {
  BORRADOR: 'Borrador',
  PENDIENTE_APROBACION: 'Por aprobar',
  APROBADA: 'Aprobada',
  RECHAZADA: 'Rechazada',
  ACTIVA: 'Activa',
  PAUSADA: 'Pausada',
  FINALIZADA: 'Finalizada',
};

/** Formatos habituales y su dimensión de salida, para precargar el requerimiento a Diseño. */
export const FORMATOS_PIEZA: { formato: string; dimension: string }[] = [
  { formato: 'Post', dimension: '1080×1350' },
  { formato: 'Carrusel', dimension: '1080×1350' },
  { formato: 'Reel / Video', dimension: 'Reel 9:16 · 1080×1920' },
  { formato: 'Story', dimension: '1080×1920' },
  { formato: 'Difusión WhatsApp', dimension: '1080×1080' },
  { formato: 'Portada', dimension: '1640×624' },
];

/** Pilares de contenido sugeridos (Redes). */
export const PILARES = ['Producto', 'Educación', 'Prueba social', 'Comunidad', 'Causa'];

// ── RR.HH. ──────────────────────────────────────────────────────────────────

export const ETAPA_LABEL: Record<EtapaVendedor, string> = {
  POSTULANTE: 'Postulante',
  VALIDACION_DOCS: 'Documentación y RUC',
  CAPACITACION: 'Capacitación inicial',
  PRACTICA: 'Etapa práctica',
  PRIMERA_VENTA: 'Primera venta',
  ACTIVO: 'Vendedor activo',
};

/** Para columnas y chips donde no cabe el nombre completo. */
export const ETAPA_CORTA: Record<EtapaVendedor, string> = {
  POSTULANTE: 'Postulante',
  VALIDACION_DOCS: 'Documentos',
  CAPACITACION: 'Capacitación',
  PRACTICA: 'Práctica',
  PRIMERA_VENTA: 'Primera venta',
  ACTIVO: 'Activo',
};

export const ETAPA_AYUDA: Record<EtapaVendedor, string> = {
  POSTULANTE: 'Dejó sus datos. RR.HH. lo contacta y confirma su interés.',
  VALIDACION_DOCS: 'Entrega su documentación y se valida su RUC.',
  CAPACITACION: 'Completa la formación inicial sobre el producto y la forma de vender.',
  PRACTICA: 'Practica acompañado por su líder de equipo.',
  PRIMERA_VENTA: 'Concretó su primera venta; falta cerrar el onboarding.',
  ACTIVO: 'Ya vende por su cuenta.',
};

export const ESTADO_CANDIDATO_LABEL: Record<CandidatoEstado, string> = {
  EN_CURSO: 'En proceso',
  DESCARTADO: 'Descartado',
  BAJA: 'Baja',
};

export const ORIGEN_LABEL: Record<OrigenCandidato, string> = {
  CAMPANA: 'Campaña de pauta',
  REFERIDO: 'Referido',
  REDES: 'Redes sociales',
  EVENTO: 'Evento',
  OTRO: 'Otro',
};

export const MOTIVO_SALIDA_LABEL: Record<MotivoSalida, string> = {
  NO_RESPONDE: 'No responde',
  DOCUMENTOS: 'Documentación o RUC no válidos',
  NO_INTERESADO: 'Ya no le interesa',
  PERFIL: 'No cumple el perfil',
  TIEMPO: 'No tiene tiempo',
  BAJA_ACTIVIDAD: 'Sin actividad de ventas',
  OTRO_TRABAJO: 'Encontró otro trabajo',
  INCUMPLIMIENTO: 'Incumplió las normas',
  SOLICITO_SALIR: 'Pidió salir',
  OTRO: 'Otro motivo',
};

/** Motivos que se ofrecen según la salida: antes de activarse se descarta; después, baja. */
export const MOTIVOS_DESCARTE: MotivoSalida[] = ['NO_RESPONDE', 'DOCUMENTOS', 'NO_INTERESADO', 'PERFIL', 'TIEMPO', 'OTRO'];
export const MOTIVOS_BAJA: MotivoSalida[] = ['BAJA_ACTIVIDAD', 'OTRO_TRABAJO', 'INCUMPLIMIENTO', 'SOLICITO_SALIR', 'OTRO'];

export const TIPO_ITEM_LABEL: Record<TipoItem, string> = {
  VERIFICACION: 'Verificación',
  MATERIAL: 'Material de formación',
};

export const FORMATO_MATERIAL_LABEL: Record<FormatoMaterial, string> = {
  VIDEO: 'Video',
  DOCUMENTO: 'Documento',
  PRESENTACION: 'Presentación',
  ENLACE: 'Enlace',
};

// ── CRM de ventas (Fase 4) ──────────────────────────────────────────────────

export const PLAN_LABEL: Record<PlanCrm, string> = { PRO: 'PRO', ULTRA: 'ULTRA', CONNECTA: 'CONNECTA' };

export const FRECUENCIA_LABEL: Record<FrecuenciaPlan, string> = {
  ANUAL: 'Anual',
  MENSUAL: 'Mensual',
  PRUEBA: 'Prueba 7 días',
};

export const ROL_SELLERS_LABEL: Record<RolSellers, string> = {
  DISTRIBUTOR: 'Distribuidor',
  SELLER: 'Vendedor',
};

export const PERFIL_CLIENTE_LABEL: Record<PerfilCliente, string> = {
  ESTANDAR: 'Estándar',
  BARBERIA: 'Barbería',
  GASTRONOMIA: 'Gastronomía',
  PETCARE: 'Petcare / Veterinaria',
  SALUD: 'Salud / Médico',
  ECOMMERCE: 'E-commerce',
  ARTISTA: 'Artista / Músico',
  INMOBILIARIA: 'Inmobiliaria',
  SUBLIMADOS: 'Sublimados / Textil',
  GIMNASIO: 'Gimnasio',
  HOTEL: 'Hotel',
  LIBRERIA: 'Librería',
  FOTOGRAFIA: 'Fotografía',
};

export const ETAPA_LEAD_LABEL: Record<EtapaLead, string> = {
  NUEVO: 'Nuevo',
  CONTACTADO: 'Contactado',
  CALIFICADO: 'Calificado',
  PRUEBA: 'En prueba',
  CIERRE: 'Cierre',
};

export const ETAPA_LEAD_AYUDA: Record<EtapaLead, string> = {
  NUEVO: 'Llegó y espera el primer contacto.',
  CONTACTADO: 'Ya hablaron con la persona; falta saber si le sirve.',
  CALIFICADO: 'Tiene interés real y encaja con un plan.',
  PRUEBA: 'Está probando CONNECTA (7 días gratis).',
  CIERRE: 'Negociando el plan. Se gana cuando el vendedor registra la venta en Sellers.',
};

export const ESTADO_LEAD_LABEL: Record<EstadoLead, string> = {
  EN_CURSO: 'En curso',
  GANADO: 'Ganado',
  PERDIDO: 'Perdido',
};

export const MOTIVO_PERDIDA_LABEL: Record<MotivoPerdida, string> = {
  PRECIO: 'Le pareció caro',
  SIN_RESPUESTA: 'Dejó de responder',
  NO_INTERESADO: 'No le interesa',
  COMPETENCIA: 'Eligió a la competencia',
  NO_ES_EL_MOMENTO: 'No es el momento',
  DATOS_INVALIDOS: 'Datos inválidos o falsos',
  DUPLICADO: 'Duplicado',
  FUERA_DE_COBERTURA: 'Fuera de cobertura',
  OTRO: 'Otro motivo',
};

export const ORIGEN_LEAD_LABEL: Record<OrigenLead, string> = {
  WEBHOOK: 'Webhook',
  FORMULARIO: 'Formulario',
  REFERIDO: 'Referido',
  REDES: 'Redes sociales',
  EVENTO: 'Evento',
  MANUAL: 'Manual',
};

export const MODO_DISTRIBUCION_LABEL: Record<ModoDistribucion, string> = {
  MANUAL: 'Manual',
  ROTATIVO: 'Rotativo',
  EQUILIBRADO: 'Equilibrado',
  RENDIMIENTO: 'Por rendimiento',
};

export const MODO_DISTRIBUCION_AYUDA: Record<ModoDistribucion, string> = {
  MANUAL: 'Los leads esperan «Sin asignar» hasta que alguien los reparta.',
  ROTATIVO: 'Uno a cada vendedor, por turnos: quien lleva más tiempo sin recibir lead, recibe el siguiente.',
  EQUILIBRADO: 'Va al vendedor con menos leads abiertos en este momento.',
  RENDIMIENTO: 'Va al que mejor cierra (últimos 90 días) entre los que tienen cupo libre.',
};

export const MODO_PUENTE_LABEL: Record<ModoPuente, string> = {
  SOLO_LECTURA: 'Solo lectura',
  BIDIRECCIONAL: 'Lectura y avisos',
};

export const ESTADO_PAGO_LABEL: Record<EstadoPago, string> = {
  PENDIENTE: 'Esperando factura',
  FACTURADA: 'Facturada',
  PAGADA: 'Pagada',
};

export const CONCEPTO_PAGO_LABEL: Record<ConceptoPago, string> = {
  COMISIONES: 'Comisiones',
  BONO: 'Bono por meta',
  COMISIONES_BONO: 'Comisiones y bono',
};

export const TIPO_EVENTO_LEAD_LABEL: Record<TipoEventoLead, string> = {
  CREADO: 'Lead creado',
  ETAPA: 'Cambio de etapa',
  ASIGNACION: 'Asignación',
  NOTA: 'Nota',
  LLAMADA: 'Llamada',
  WHATSAPP: 'WhatsApp',
  CORREO: 'Correo',
  VENTA: 'Venta',
  DUPLICADO: 'Volvió a escribir',
};

export const TIPO_OUTBOX_LABEL: Record<TipoOutbox, string> = {
  NOTIFICAR_VENDEDOR: 'Avisar al vendedor de un lead',
  CREAR_PAGO: 'Crear pago pendiente',
};

export const ESTADO_OUTBOX_LABEL: Record<EstadoOutbox, string> = {
  PENDIENTE: 'En cola',
  ENVIADO: 'Enviado',
  ERROR: 'Con error',
  CANCELADO: 'Cancelado',
};

// ── Mi espacio ──────────────────────────────────────────────────────────────

export const ESTADO_MI_TAREA_LABEL: Record<EstadoMiTarea, string> = {
  PENDIENTE: 'Por hacer',
  EN_CURSO: 'En curso',
  HECHA: 'Hecha',
};

// ── Sistemas ────────────────────────────────────────────────────────────────

/**
 * Las tareas de Sistemas usan los mismos 5 códigos de estado que Diseño (una sola columna `tasks.estado`),
 * pero con el vocabulario de su flujo: por hacer → en curso → en pruebas → (bloqueada) → hecha.
 */
export const ESTADO_TAREA_SISTEMAS_LABEL: Record<TaskEstado, string> = {
  PENDIENTE: 'Por hacer',
  EN_DISENO: 'En curso',
  EN_REVISION: 'En pruebas',
  AJUSTES: 'Bloqueada',
  APROBADO: 'Hecha',
};

/** Las tareas de SEO con su propio vocabulario (mismos estados de `tasks`). */
export const ESTADO_TAREA_SEO_LABEL: Record<TaskEstado, string> = {
  PENDIENTE: 'Por hacer',
  EN_DISENO: 'En curso',
  EN_REVISION: 'En revisión',
  AJUSTES: 'Ajustes',
  APROBADO: 'Hecha',
};

export const CATEGORIA_SISTEMAS_LABEL: Record<CategoriaSistemas, string> = {
  DESARROLLO: 'Desarrollo',
  MANTENIMIENTO: 'Mantenimiento',
  SOPORTE: 'Soporte',
  SEGURIDAD: 'Seguridad',
  INFRAESTRUCTURA: 'Infraestructura',
};

export const TIPO_ACTIVO_LABEL: Record<TipoActivo, string> = {
  APLICACION: 'Aplicación',
  SERVICIO: 'Servicio o infraestructura',
  INTEGRACION: 'Integración o API',
  DOMINIO: 'Dominio o certificado',
  LICENCIA: 'Licencia de software',
};

export const TIPO_ACTIVO_CORTO: Record<TipoActivo, string> = {
  APLICACION: 'Aplicación',
  SERVICIO: 'Servicio',
  INTEGRACION: 'Integración',
  DOMINIO: 'Dominio',
  LICENCIA: 'Licencia',
};

/** Qué es lo que vence en cada tipo de activo (para el Calendario y las alertas). */
export const VENCIMIENTO_LABEL: Record<TipoActivo, string> = {
  APLICACION: 'Vencimiento',
  SERVICIO: 'Renovación del plan',
  INTEGRACION: 'Renovación o rotación de clave',
  DOMINIO: 'Renovación de dominio o certificado',
  LICENCIA: 'Renovación de licencia',
};

export const ESTADO_ACTIVO_LABEL: Record<EstadoActivo, string> = {
  OPERATIVO: 'Operativo',
  DEGRADADO: 'Degradado',
  CAIDO: 'Caído',
  MANTENIMIENTO: 'En mantenimiento',
};

export const CRITICIDAD_LABEL: Record<Criticidad, string> = {
  BAJA: 'Baja',
  MEDIA: 'Media',
  ALTA: 'Alta',
  CRITICA: 'Crítica',
};

export const ENTORNO_LABEL: Record<Entorno, string> = {
  PRODUCCION: 'Producción',
  STAGING: 'Pruebas (staging)',
  DESARROLLO: 'Desarrollo',
};

export const NIVEL_ERROR_LABEL: Record<NivelError, string> = {
  AVISO: 'Aviso',
  ERROR: 'Error',
  CRITICO: 'Crítico',
};

export const ESTADO_ERROR_LABEL: Record<EstadoError, string> = {
  NUEVO: 'Nuevo',
  RECONOCIDO: 'En atención',
  RESUELTO: 'Resuelto',
  IGNORADO: 'Ignorado',
};

export const ESTADO_ACTIVIDAD_LABEL: Record<EstadoActividad, string> = {
  ACTIVO: 'Activo',
  INACTIVO: 'Inactivo',
};

export const ORIGEN_ENTRADA_LABEL: Record<OrigenEntrada, string> = {
  AUTO: 'Al entrar al Hub',
  MANUAL: 'La abrió a mano',
  AREA: 'Pasó de otra de sus áreas',
};

export const ORIGEN_SALIDA_LABEL: Record<OrigenSalida, string> = {
  MANUAL: 'La cerró a mano',
  DIA: 'Se cerró al cambiar de día',
  SIN_SENAL: 'Se cerró sola: se perdió la señal',
  AREA: 'Pasó a trabajar en otra de sus áreas',
};
