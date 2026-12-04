import { huellaError } from '@/lib/sistemas';
import { WIKI_SIS_CAIDA, WIKI_SIS_GRAVEDAD, WIKI_SIS_REPORTE } from './seedWikiSistemas';
import type {
  CalendarEvent,
  CalendarEventAccess,
  NivelError,
  Profile,
  SysApp,
  SysError,
  Task,
  TaskComment,
  WikiDoc,
} from '@/types/domain';

/**
 * Datos de ejemplo del área de Sistemas. Las fechas son relativas a hoy para que la demo siempre se vea
 * «viva»: algo vence pronto, hay una tarea vencida, errores recién llegados y otros ya resueltos.
 */

/** Fecha local = hoy + `d` días a las `h:m`. */
function at(d: number, h = 9, m = 0): string {
  const x = new Date();
  x.setDate(x.getDate() + d);
  x.setHours(h, m, 0, 0);
  return x.toISOString();
}
/** Día calendario (`YYYY-MM-DD`) = hoy + `d` días. */
function dia(d: number): string {
  const x = new Date();
  x.setDate(x.getDate() + d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

/** Lo que `ensureSistemas` necesita de la base de la demo (sin importar `DemoDB`, para no crear un ciclo). */
export interface BaseConSistemas {
  profiles: Profile[];
  tasks: Task[];
  comments: TaskComment[];
  events: CalendarEvent[];
  access: CalendarEventAccess[];
  wiki: WikiDoc[];
  sysApps?: SysApp[];
  sysErrors?: SysError[];
}

export interface SeedSistemas {
  sysApps: SysApp[];
  sysErrors: SysError[];
  tasks: Task[];
  comments: TaskComment[];
  events: CalendarEvent[];
  access: CalendarEventAccess[];
  wiki: WikiDoc[];
}

export function buildSistemasSeed(ids: { ceo: string; sis: string }): SeedSistemas {
  const { ceo, sis } = ids;

  const A = (
    n: number,
    a: Pick<SysApp, 'nombre' | 'tipo' | 'criticidad'> &
      Partial<Pick<SysApp, 'descripcion' | 'url' | 'entorno' | 'estado' | 'estado_nota' | 'estado_desde' | 'proveedor' | 'stack' | 'version' | 'vence_en' | 'nota' | 'token_prefijo' | 'ultimo_reporte'>>,
  ): SysApp => ({
    id: `sa-${String(n).padStart(2, '0')}`,
    descripcion: null,
    url: null,
    entorno: 'PRODUCCION',
    estado: 'OPERATIVO',
    estado_desde: ago(24 * 40),
    estado_nota: null,
    proveedor: null,
    stack: null,
    version: null,
    responsable_id: sis,
    vence_en: null,
    nota: null,
    token_prefijo: null,
    ultimo_reporte: null,
    archivada: false,
    creado_por: sis,
    creado_en: ago(24 * 120),
    actualizado_en: ago(24 * 3),
    ...a,
  });

  const sysApps: SysApp[] = [
    A(1, {
      nombre: 'Connexo Hub',
      tipo: 'APLICACION',
      criticidad: 'CRITICA',
      descripcion: 'CRM y hub operativo interno: Diseño, Redes, Marketing, RR. HH., Calendario y Sistemas.',
      url: 'https://hub.connexo.demo',
      proveedor: 'Supabase + hosting estático',
      stack: 'React 19 · Vite · Supabase',
      version: '1.4.0',
      token_prefijo: 'cxs_9f3a',
      ultimo_reporte: ago(1),
    }),
    A(2, {
      nombre: 'Connexo Sellers',
      tipo: 'APLICACION',
      criticidad: 'CRITICA',
      descripcion: 'Donde el equipo de ventas registra planes, comisiones y pagos. Es la fuente de verdad de ventas.',
      url: 'https://sellers.connexo.demo',
      proveedor: 'Supabase + hosting estático',
      stack: 'React · Vite · Supabase',
      version: '2.3.1',
      token_prefijo: 'cxs_c21e',
      ultimo_reporte: ago(0.2),
    }),
    A(3, {
      nombre: 'ConnexoClients',
      tipo: 'APLICACION',
      criticidad: 'ALTA',
      descripcion: 'Perfiles públicos de los clientes y sus 13 plantillas por rubro.',
      url: 'https://clients.connexo.demo',
      estado: 'DEGRADADO',
      estado_desde: ago(5),
      estado_nota: 'Carga lenta en plantillas con galería: se investigan imágenes sin comprimir.',
      proveedor: 'Hosting estático + CDN',
      stack: 'React · Vite',
      version: '3.1.0',
      token_prefijo: 'cxs_70b4',
      ultimo_reporte: ago(0.5),
    }),
    A(4, {
      nombre: 'Koda',
      tipo: 'APLICACION',
      criticidad: 'ALTA',
      descripcion: 'Prospección y mensajería por WhatsApp con búsqueda de negocios en Google.',
      stack: 'Node · Supabase',
      version: '0.9.4',
      token_prefijo: 'cxs_5d18',
      ultimo_reporte: ago(2),
    }),
    A(5, {
      nombre: 'Base de datos (Supabase)',
      tipo: 'SERVICIO',
      criticidad: 'CRITICA',
      descripcion: 'Postgres, autenticación y tiempo real de todas las aplicaciones.',
      proveedor: 'Supabase',
      vence_en: dia(41),
      nota: 'Renovación del plan. Revisar consumo antes de renovar.',
    }),
    A(6, {
      nombre: 'WhatsApp Business API',
      tipo: 'INTEGRACION',
      criticidad: 'ALTA',
      descripcion: 'Envío de mensajes de Koda y avisos a vendedores.',
      proveedor: 'Meta',
      vence_en: dia(12),
      nota: 'Rotación del token de acceso (caduca cada 60 días).',
    }),
    A(7, {
      nombre: 'Google Places API',
      tipo: 'INTEGRACION',
      criticidad: 'MEDIA',
      descripcion: 'Búsqueda de negocios para la prospección de Koda.',
      proveedor: 'Google Cloud',
      nota: 'Cuota diaria limitada: vigilar el consumo.',
    }),
    A(8, {
      nombre: 'Dominio connexo (web y correo)',
      tipo: 'DOMINIO',
      criticidad: 'ALTA',
      descripcion: 'Dominio principal, certificados SSL y correo corporativo.',
      proveedor: 'Registrador de dominios',
      vence_en: dia(9),
      nota: 'Renovación anual. Confirmar quién tiene el acceso al registrador.',
    }),
    A(9, {
      nombre: 'Licencia de herramientas de diseño',
      tipo: 'LICENCIA',
      criticidad: 'BAJA',
      descripcion: 'Suscripción del equipo de Diseño y Redes.',
      vence_en: dia(26),
    }),
    A(10, {
      nombre: 'Webhooks de Discord (alertas)',
      tipo: 'INTEGRACION',
      criticidad: 'MEDIA',
      descripcion: 'Canal donde llegan los avisos críticos fuera del Hub.',
      proveedor: 'Discord',
    }),
  ];

  const E = (
    n: number,
    appN: number,
    e: Pick<SysError, 'nivel' | 'mensaje' | 'origen' | 'ocurrencias' | 'ultima_vez'> &
      Partial<Pick<SysError, 'detalle' | 'estado' | 'primera_vez' | 'regresiones' | 'atendido_por' | 'atendido_en' | 'nota_resolucion' | 'task_id' | 'version' | 'contexto'>>,
  ): SysError => {
    const app_id = `sa-${String(appN).padStart(2, '0')}`;
    return {
      id: `se-${String(n).padStart(2, '0')}`,
      app_id,
      fingerprint: huellaError(app_id, e.mensaje, e.origen),
      detalle: null,
      version: null,
      contexto: {},
      regresiones: 0,
      primera_vez: e.ultima_vez,
      estado: 'NUEVO',
      atendido_por: null,
      atendido_en: null,
      nota_resolucion: null,
      task_id: null,
      creado_en: e.primera_vez ?? e.ultima_vez,
      ...e,
    };
  };

  const sysErrors: SysError[] = [
    E(1, 2, {
      nivel: 'CRITICO',
      mensaje: 'No se pudo registrar la venta: violación de restricción única (sales_client_plan_key)',
      origen: 'POST /rest/v1/sales',
      detalle:
        'error: duplicate key value violates unique constraint "sales_client_plan_key"\n    at insertSale (src/services/sales.ts:88:15)\n    at handleSubmit (src/components/VentaForm.tsx:142:9)',
      version: '2.3.1',
      contexto: { navegador: 'Chrome 131 · Android', ruta: '/ventas/nueva', usuario: 'vendedor anónimo' },
      ocurrencias: 14,
      primera_vez: ago(3),
      ultima_vez: ago(0.2),
      task_id: 'ts-03',
    }),
    E(2, 1, {
      nivel: 'ERROR',
      mensaje: 'La política RLS rechazó la actualización de la tarea',
      origen: 'PATCH /rest/v1/tasks',
      detalle: 'PostgrestError: new row violates row-level security policy for table "tasks"\n    at updateTask (src/lib/data/supabase/supabaseRepo.ts:201:11)',
      version: '1.4.0',
      contexto: { ruta: '/diseno', rol: 'REDES' },
      ocurrencias: 3,
      primera_vez: ago(6),
      ultima_vez: ago(1),
    }),
    E(3, 3, {
      nivel: 'ERROR',
      mensaje: 'Tiempo de espera agotado al cargar la imagen 12 de la plantilla «Barbería»',
      origen: 'GET /storage/plantillas',
      detalle: 'TimeoutError: la solicitud superó los 10000 ms\n    at cargarImagen (src/templates/Galeria.tsx:57:11)',
      version: '3.1.0',
      contexto: { navegador: 'Safari 17 · iPhone', red: '4G' },
      ocurrencias: 57,
      primera_vez: ago(5),
      ultima_vez: ago(0.5),
      estado: 'RECONOCIDO',
      atendido_por: sis,
      atendido_en: ago(4.5),
      task_id: 'ts-02',
    }),
    E(4, 4, {
      nivel: 'ERROR',
      mensaje: 'WhatsApp Cloud API respondió 131056: límite de envío por par alcanzado',
      origen: 'POST /messages',
      detalle: 'WhatsAppError 131056 (Pair rate limit hit)\n    at enviarPlantilla (src/whatsapp/envio.ts:64:13)',
      version: '0.9.4',
      ocurrencias: 9,
      primera_vez: ago(8),
      ultima_vez: ago(2),
    }),
    E(5, 1, {
      nivel: 'AVISO',
      mensaje: 'La sesión expiró al guardar cambios en el calendario',
      origen: 'POST /rest/v1/calendar_events',
      version: '1.4.0',
      ocurrencias: 22,
      primera_vez: ago(30),
      ultima_vez: ago(3),
    }),
    E(6, 2, {
      nivel: 'ERROR',
      mensaje: 'Fallo al calcular la comisión: la tabla de niveles no tiene el rango D3',
      origen: 'calcularComision',
      detalle: 'TypeError: Cannot read properties of undefined (reading \'tasa\')\n    at calcularComision (src/lib/comisiones.ts:41:22)',
      version: '2.3.0',
      ocurrencias: 31,
      primera_vez: ago(24 * 4),
      ultima_vez: ago(52),
      estado: 'RESUELTO',
      atendido_por: sis,
      atendido_en: ago(50),
      nota_resolucion: 'Faltaba el rango D3 en la tabla de niveles. Se agregó y se publicó la versión 2.3.1.',
    }),
    E(7, 3, {
      nivel: 'ERROR',
      mensaje: 'TypeError: no se puede leer la propiedad «galeria» de undefined',
      origen: 'PerfilPublico',
      detalle: 'TypeError: Cannot read properties of undefined (reading \'galeria\')\n    at PerfilPublico (src/pages/PerfilPublico.tsx:96:31)',
      version: '3.1.0',
      contexto: { ruta: '/p/barberia-navaja', navegador: 'Chrome 131 · Windows' },
      ocurrencias: 8,
      regresiones: 1,
      primera_vez: ago(24 * 6),
      ultima_vez: ago(4),
    }),
    E(8, 1, {
      nivel: 'ERROR',
      mensaje: 'Se cortó el sondeo de notificaciones (extensión del navegador)',
      origen: 'GET /realtime/v1',
      ocurrencias: 140,
      primera_vez: ago(24 * 12),
      ultima_vez: ago(9),
      estado: 'IGNORADO',
      atendido_por: sis,
      atendido_en: ago(24 * 11),
      nota_resolucion: 'Lo provoca un bloqueador de anuncios en el navegador de algunos usuarios; la app se recupera sola y no afecta a nadie.',
    }),
    E(9, 4, {
      nivel: 'AVISO',
      mensaje: 'Cuota diaria de Google Places API al 80 %',
      origen: 'places.searchText',
      version: '0.9.4',
      ocurrencias: 4,
      primera_vez: ago(10),
      ultima_vez: ago(7),
    }),
  ];

  const T = (
    n: number,
    t: Pick<Task, 'titulo' | 'estado' | 'prioridad' | 'asignado_a' | 'fecha_limite'> & Partial<Pick<Task, 'descripcion' | 'etiquetas' | 'metadata_json' | 'creado_en' | 'creado_por' | 'fecha_inicio'>>,
  ): Task => ({
    id: `ts-${String(n).padStart(2, '0')}`,
    area: 'SISTEMAS',
    descripcion: null,
    fecha_inicio: null,
    etiquetas: [],
    metadata_json: {},
    creado_por: sis,
    creado_en: ago(24 * 5),
    actualizado_en: ago(6),
    ...t,
  });

  const tasks: Task[] = [
    T(1, {
      titulo: 'Rotar el token de acceso de WhatsApp Business API',
      descripcion: 'El token actual caduca en 12 días. Generar el nuevo en Meta, cargarlo en Koda y en Sellers, probar un envío y revocar el anterior.',
      estado: 'EN_DISENO',
      prioridad: 'ALTA',
      asignado_a: sis,
      fecha_inicio: at(8, 9),
      fecha_limite: at(10, 18),
      etiquetas: ['whatsapp', 'seguridad'],
      metadata_json: { categoria: 'SEGURIDAD', activo_id: 'sa-06' },
    }),
    T(2, {
      titulo: 'Investigar la carga lenta de las plantillas de ConnexoClients',
      descripcion: 'Origen: errores de tiempo de espera al cargar imágenes (57 ocurrencias en 5 h). Revisar tamaño y formato de las galerías y el caché del CDN.',
      estado: 'EN_DISENO',
      prioridad: 'URGENTE',
      asignado_a: sis,
      fecha_limite: at(1, 17),
      etiquetas: ['rendimiento', 'plantillas'],
      metadata_json: { categoria: 'MANTENIMIENTO', activo_id: 'sa-03', error_id: 'se-03' },
      creado_en: ago(5),
    }),
    T(3, {
      titulo: 'Corregir la restricción única al registrar ventas en Sellers',
      descripcion: 'Origen: error crítico «No se pudo registrar la venta» (14 ocurrencias). Algunas ventas repetidas fallan al reintentar; hacer el registro idempotente y devolver un mensaje claro al vendedor.',
      estado: 'PENDIENTE',
      prioridad: 'URGENTE',
      asignado_a: sis,
      fecha_limite: at(0, 18),
      etiquetas: ['ventas', 'bug'],
      metadata_json: { categoria: 'DESARROLLO', activo_id: 'sa-02', error_id: 'se-01' },
      creado_en: ago(2.5),
    }),
    T(4, {
      titulo: 'Renovar el dominio y los certificados',
      descripcion: 'Renovación anual del dominio principal. Confirmar quién tiene el acceso al registrador y dejar activa la renovación automática.',
      estado: 'PENDIENTE',
      prioridad: 'ALTA',
      asignado_a: sis,
      fecha_inicio: at(3, 9),
      fecha_limite: at(8, 18),
      etiquetas: ['dominio', 'ssl'],
      metadata_json: { categoria: 'INFRAESTRUCTURA', activo_id: 'sa-08' },
      creado_por: ceo,
    }),
    T(5, {
      titulo: 'Revisión trimestral de políticas RLS',
      descripcion: 'Revisar las políticas de las tablas nuevas (Marketing, RR. HH., CRM, Sistemas), correr las pruebas de permisos por rol y confirmar que `anon` no ve nada.',
      estado: 'EN_REVISION',
      prioridad: 'MEDIA',
      asignado_a: sis,
      fecha_inicio: at(2, 9),
      fecha_limite: at(6, 17),
      etiquetas: ['rls', 'auditoría'],
      metadata_json: { categoria: 'SEGURIDAD', activo_id: 'sa-05' },
    }),
    T(6, {
      titulo: 'Documentar el respaldo y la restauración de la base de datos',
      descripcion: 'Procedimiento paso a paso y prueba de restauración en un entorno aparte.\n\nBloqueada: falta el acceso al panel de respaldos del proveedor.',
      estado: 'AJUSTES',
      prioridad: 'MEDIA',
      asignado_a: sis,
      fecha_limite: at(14, 18),
      etiquetas: ['respaldos', 'documentación'],
      metadata_json: { categoria: 'INFRAESTRUCTURA', activo_id: 'sa-05' },
    }),
    T(7, {
      titulo: 'Configurar las alertas de Discord para errores críticos',
      estado: 'APROBADO',
      prioridad: 'BAJA',
      asignado_a: sis,
      fecha_limite: at(-3, 18),
      etiquetas: ['alertas'],
      metadata_json: { categoria: 'DESARROLLO', activo_id: 'sa-10' },
      creado_en: ago(24 * 9),
    }),
    T(8, {
      titulo: 'Comprimir las imágenes de las plantillas a WebP',
      descripcion: 'Convertir las galerías de las 13 plantillas, con un tope de 150 KB por imagen, y servirlas desde el CDN.',
      estado: 'PENDIENTE',
      prioridad: 'MEDIA',
      asignado_a: null,
      fecha_limite: at(5, 18),
      etiquetas: ['rendimiento'],
      metadata_json: { categoria: 'DESARROLLO', activo_id: 'sa-03' },
    }),
    T(9, {
      titulo: 'Inventario de licencias y accesos del equipo',
      descripcion: 'Quién tiene acceso a qué (registrador, hosting, base de datos, Meta, Google Cloud) y quién debería dejar de tenerlo.',
      estado: 'PENDIENTE',
      prioridad: 'BAJA',
      asignado_a: null,
      fecha_limite: at(20, 18),
      etiquetas: ['accesos'],
      metadata_json: { categoria: 'SEGURIDAD' },
      creado_por: ceo,
    }),
    T(10, {
      titulo: 'Actualizar las dependencias del Hub con avisos de seguridad',
      estado: 'PENDIENTE',
      prioridad: 'ALTA',
      asignado_a: sis,
      fecha_limite: at(-2, 18),
      etiquetas: ['dependencias'],
      metadata_json: { categoria: 'MANTENIMIENTO', activo_id: 'sa-01' },
      creado_en: ago(24 * 8),
    }),
  ];

  const comments: TaskComment[] = [
    { id: 'tc-s1', task_id: 'ts-02', user_id: sis, contenido: 'Las imágenes de «Barbería» pesan 2,4 MB cada una. Empiezo por convertirlas a WebP y revisar el caché.', creado_en: ago(4) },
    { id: 'tc-s2', task_id: 'ts-02', user_id: ceo, contenido: 'Es la plantilla que más enseñan los vendedores. Prioridad para hoy.', creado_en: ago(3.5) },
    { id: 'tc-s3', task_id: 'ts-06', user_id: sis, contenido: 'Pedí el acceso al proveedor. Hasta que respondan no puedo probar la restauración.', creado_en: ago(24 * 2) },
  ];

  const ev = (
    id: string,
    e: Pick<CalendarEvent, 'titulo' | 'fecha_inicio' | 'fecha_fin' | 'visibilidad'> & Partial<Pick<CalendarEvent, 'descripcion'>>,
  ): CalendarEvent => ({ id, descripcion: null, tipo_evento: 'SISTEMAS', creado_por: sis, creado_en: ago(24 * 4), ...e });

  const events: CalendarEvent[] = [
    ev('e-s1', {
      titulo: 'Despliegue de Sellers 2.4 (ventana de mantenimiento)',
      descripcion: 'Durante la ventana puede haber lentitud al registrar ventas. Avisar a los vendedores con anticipación.',
      fecha_inicio: at(3, 21),
      fecha_fin: at(3, 22, 30),
      visibilidad: 'GLOBAL',
    }),
    ev('e-s2', {
      titulo: 'Revisión de seguridad trimestral',
      descripcion: 'Accesos, claves de integración, políticas RLS y respaldos.',
      fecha_inicio: at(12, 15),
      fecha_fin: at(12, 16, 30),
      visibilidad: 'AREA',
    }),
  ];

  const access: CalendarEventAccess[] = [{ id: 'a-s1', event_id: 'e-s2', user_id: null, rol_permitido: 'SISTEMAS', nivel_acceso: 'EDICION' }];

  const wiki: WikiDoc[] = [
    { id: 'w-s1', area: 'SISTEMAS', titulo: 'Cómo reportar errores desde una aplicación', contenido_markdown: WIKI_SIS_REPORTE, actualizado_por: sis, actualizado_en: ago(24 * 3) },
    { id: 'w-s2', area: 'SISTEMAS', titulo: 'Qué hacer cuando algo se cae', contenido_markdown: WIKI_SIS_CAIDA, actualizado_por: sis, actualizado_en: ago(24 * 6) },
    { id: 'w-s3', area: 'SISTEMAS', titulo: 'Gravedad, estados y avisos', contenido_markdown: WIKI_SIS_GRAVEDAD, actualizado_por: ceo, actualizado_en: ago(24 * 5) },
  ];

  return { sysApps, sysErrors, tasks, comments, events, access, wiki };
}

/**
 * Añade el área de Sistemas a una base de la demo que todavía no la tiene. Se usa al sembrar y también al
 * cargar una base ya guardada en el navegador: así activar Sistemas no obliga a reiniciar la demo ni
 * depende de que otro módulo haya subido `DEMO_VERSION`. Devuelve `true` si cambió algo.
 */
export function ensureSistemas(db: BaseConSistemas): boolean {
  if (db.sysApps) return false;
  const sis = db.profiles.find((p) => p.rol_principal === 'SISTEMAS' && p.activo)?.id ?? db.profiles.find((p) => p.rol_principal === 'CEO')?.id ?? '';
  const ceo = db.profiles.find((p) => p.rol_principal === 'CEO')?.id ?? sis;
  const s = buildSistemasSeed({ ceo, sis });

  const nuevos = <T extends { id: string }>(actual: T[], extra: T[]) => [...actual, ...extra.filter((x) => !actual.some((y) => y.id === x.id))];
  db.sysApps = s.sysApps;
  db.sysErrors = s.sysErrors;
  db.tasks = nuevos(db.tasks, s.tasks);
  db.comments = nuevos(db.comments, s.comments);
  db.events = nuevos(db.events, s.events);
  db.access = nuevos(db.access, s.access);
  db.wiki = nuevos(db.wiki, s.wiki);
  // La ventana de mantenimiento de la base de datos ya existía como evento «General»: ahora es de Sistemas.
  const mant = db.events.find((e) => e.id === 'e-10' && e.tipo_evento === 'GENERAL' && e.creado_por === sis);
  if (mant) mant.tipo_evento = 'SISTEMAS';
  return true;
}

// ── Simulador de errores entrantes (solo demo) ──────────────────────────────

export interface PlantillaError {
  app: string;
  nivel: NivelError;
  /** `{n}` se reemplaza por un número al azar: al agrupar se ignora, así el mismo fallo se repite. */
  mensaje: string;
  origen: string;
  detalle: string;
  version: string;
}

export const PLANTILLAS_ERROR: PlantillaError[] = [
  {
    app: 'Connexo Sellers',
    nivel: 'CRITICO',
    mensaje: 'No se pudo registrar la venta: violación de restricción única (sales_client_plan_key)',
    origen: 'POST /rest/v1/sales',
    detalle: 'error: duplicate key value violates unique constraint "sales_client_plan_key"\n    at insertSale (src/services/sales.ts:88:15)',
    version: '2.3.1',
  },
  {
    app: 'Connexo Sellers',
    nivel: 'ERROR',
    mensaje: 'El pago {n} quedó sin factura asociada al sincronizar',
    origen: 'sincronizarPagos',
    detalle: 'Error: factura no encontrada\n    at sincronizarPagos (src/jobs/pagos.ts:73:11)',
    version: '2.3.1',
  },
  {
    app: 'ConnexoClients',
    nivel: 'ERROR',
    mensaje: 'Tiempo de espera agotado al cargar la imagen {n} de la plantilla «Barbería»',
    origen: 'GET /storage/plantillas',
    detalle: 'TimeoutError: la solicitud superó los 10000 ms\n    at cargarImagen (src/templates/Galeria.tsx:57:11)',
    version: '3.1.0',
  },
  {
    app: 'ConnexoClients',
    nivel: 'AVISO',
    mensaje: 'La plantilla {n} tardó más de 4 s en mostrarse',
    origen: 'PerfilPublico',
    detalle: 'Rendimiento: LCP 4,6 s en conexión 4G.',
    version: '3.1.0',
  },
  {
    app: 'Koda',
    nivel: 'ERROR',
    mensaje: 'WhatsApp Cloud API respondió 131056: límite de envío por par alcanzado',
    origen: 'POST /messages',
    detalle: 'WhatsAppError 131056 (Pair rate limit hit)\n    at enviarPlantilla (src/whatsapp/envio.ts:64:13)',
    version: '0.9.4',
  },
  {
    app: 'Koda',
    nivel: 'CRITICO',
    mensaje: 'Se agotó la cuota diaria de Google Places API',
    origen: 'places.searchText',
    detalle: 'GoogleApiError 429: RESOURCE_EXHAUSTED\n    at buscarNegocios (src/places/busqueda.ts:29:9)',
    version: '0.9.4',
  },
  {
    app: 'Connexo Hub',
    nivel: 'ERROR',
    mensaje: 'Realtime: se perdió la conexión con el canal «tasks»',
    origen: 'wss /realtime/v1',
    detalle: 'RealtimeError: CHANNEL_ERROR\n    at subscribe (node_modules/@supabase/realtime-js)',
    version: '1.4.0',
  },
  {
    app: 'Connexo Hub',
    nivel: 'AVISO',
    mensaje: 'La sesión expiró al guardar cambios en el calendario',
    origen: 'POST /rest/v1/calendar_events',
    detalle: 'AuthError: JWT expired',
    version: '1.4.0',
  },
];
