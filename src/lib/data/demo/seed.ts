import { PERMISOS_POR_ROL } from '@/lib/permissions';
import { MODULOS } from '@/types/domain';
import { buildMarketingSeed } from './seedMarketing';
import { buildCrmSeed, type CrmSeed } from './seedCrm';
import { buildRrhhSeed } from './seedRrhh';
import { ensureSistemas } from './seedSistemas';
import { ensureJornadas } from './seedJornadas';
import { ensureMiEspacio } from './seedMiEspacio';
import { ensureNotificaciones } from './seedNotificaciones';
import { ensureMejorasRol } from './seedMejorasRol';
import { ensurePlanes } from './seedPlanes';
import { ensureSeo } from './seedSeo';
import { ensureAreas } from './seedAreas';
import { ensureAudiovisual } from './seedAudiovisual';
import { ensurePedidos } from './seedPedidos';
import { WIKI_RRHH_INDICADORES, WIKI_RRHH_PIPELINE, WIKI_RRHH_RUC } from './seedWikiRrhh';
import { WIKI_MKT_APROBACION, WIKI_MKT_METRICAS, WIKI_MKT_UTM } from './seedWikiMarketing';
import { WIKI_VENTAS_LEADS, WIKI_VENTAS_PUENTE, WIKI_VENTAS_REPARTO } from './seedWikiVentas';
import type {
  CalendarEvent,
  CalendarEventAccess,
  CalPlan,
  CalPlanItem,
  InformeEscrito,
  PedidoProgramado,
  Campaign,
  Candidate,
  CandidateCheck,
  CandidateEvent,
  ChannelBudget,
  ChecklistItem,
  MarketingMetric,
  PrivacyAcceptance,
  WorkActivity,
  WorkSchedule,
  WorkSession,
  ModulePermission,
  Profile,
  SocialIdea,
  SocialPost,
  SysApp,
  SysError,
  Task,
  TaskComment,
  Notificacion,
  UserNote,
  UserTask,
  UserTaskComment,
  UtmLink,
  WikiDoc,
  Rol,
  SeoBloque,
} from '@/types/domain';

/** Estado completo de la base en modo demo. */
export interface DemoDB {
  version: number;
  profiles: Profile[];
  permissions: ModulePermission[];
  tasks: Task[];
  comments: TaskComment[];
  posts: SocialPost[];
  events: CalendarEvent[];
  access: CalendarEventAccess[];
  wiki: WikiDoc[];
  // Fase 2 — Marketing
  campaigns: Campaign[];
  metrics: MarketingMetric[];
  budgets: ChannelBudget[];
  utm: UtmLink[];
  // Fase 3 — RR.HH.
  candidates: Candidate[];
  checklist: ChecklistItem[];
  checks: CandidateCheck[];
  candEvents: CandidateEvent[];
  // Fase 4 — CRM de ventas (espejo de Connexo Sellers + leads). Ver seedCrm.ts.
  crmSedes: CrmSeed['crmSedes'];
  vendedores: CrmSeed['vendedores'];
  clientes: CrmSeed['clientes'];
  ventas: CrmSeed['ventas'];
  pagos: CrmSeed['pagos'];
  leads: CrmSeed['leads'];
  leadEvents: CrmSeed['leadEvents'];
  crmConfig: CrmSeed['crmConfig'];
  fuentes: CrmSeed['fuentes'];
  syncRuns: CrmSeed['syncRuns'];
  outbox: CrmSeed['outbox'];
  /** El «Connexo Sellers» simulado de la demo: crece con cada sincronización. */
  sellersSim: CrmSeed['sellersSim'];
  // Sistemas (las tareas, eventos y guías de Sistemas viven en tasks / events / wiki)
  sysApps: SysApp[];
  sysErrors: SysError[];
  // Privacidad, horarios y jornadas (los agrega `ensureJornadas`; ver seedJornadas.ts)
  aceptaciones: PrivacyAcceptance[];
  horarios: WorkSchedule[];
  sesiones: WorkSession[];
  actividad: WorkActivity[];
  // Mi espacio: tareas de cada persona y notas privadas (los agrega `ensureMiEspacio`; ver seedMiEspacio.ts)
  miTareas: UserTask[];
  miTareasComentarios: UserTaskComment[];
  misNotas: UserNote[];
  // Notificaciones: la campana de cada persona (las agrega `ensureNotificaciones`; ver seedNotificaciones.ts)
  notificaciones: Notificacion[];
  // Mejoras por rol (paso 4; las agrega `ensureMejorasRol`; ver seedMejorasRol.ts): banco de ideas de Redes.
  // (La próxima acción de los candidatos vive en `candidates`; las solicitudes a Sistemas, en `tasks`.)
  ideas: SocialIdea[];
  // Calendarios en preparación (0011; los agrega `ensurePlanes`; ver seedPlanes.ts). Sus eventos enviados viven en `events` con `plan_id`.
  planes: CalPlan[];
  planItems: CalPlanItem[];
  // Pedidos de Dirección (0016; los agrega `ensurePedidos`; ver seedPedidos.ts). Las tareas viven en `miTareas`.
  informes: InformeEscrito[];
  pedidos: PedidoProgramado[];
  // Área SEO (0022; la agrega `ensureSeo`; ver seedSeo.ts): el plan de trabajo y las secciones de la web. Sus tareas y su guía viven en tasks / wiki.
  seoBloques: SeoBloque[];
}

/** Súbelo cuando cambie la forma o el contenido de la semilla: fuerza a re-sembrar la demo. */
export const DEMO_VERSION = 9;

/** Fecha local = hoy + `d` días a las `h:m`. Así la demo siempre se ve «viva». */
function at(d: number, h = 9, m = 0): string {
  const x = new Date();
  x.setDate(x.getDate() + d);
  x.setHours(h, m, 0, 0);
  return x.toISOString();
}

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

const U = {
  ceo: 'u-ceo',
  sis: 'u-sis',
  dis: 'u-dis',
  dis2: 'u-dis2',
  red: 'u-red',
  mkt: 'u-mkt',
  rrhh: 'u-rrhh',
  ven: 'u-ven',
} as const;

function profile(id: string, nombre: string, rol: Rol, slug: string): Profile {
  return { id, nombre, email: `${slug}@connexo.demo`, rol_principal: rol, activo: true, creado_en: ago(24 * 90) };
}

function buildPermissions(profiles: Profile[]): ModulePermission[] {
  const out: ModulePermission[] = [];
  for (const p of profiles) {
    for (const modulo of MODULOS) {
      const f = PERMISOS_POR_ROL[p.rol_principal][modulo];
      if (!f) continue;
      out.push({ id: `perm-${p.id}-${modulo}`, user_id: p.id, modulo, ...f });
    }
  }
  return out;
}

const WIKI_MARCA = `# Identidad de marca Connexo

> «Connexo, la forma inteligente de compartir quién eres.» — **CONECTA · COMPARTE · CRECE**

## Paleta

| Token | HEX | Uso |
|---|---|---|
| Naranja Connexo | \`#ff6600\` | Logo, llamadas a la acción y único acento de interfaz |
| Naranja plantillas | \`#ff6b35\` | Acento de las plantillas de negocio |
| Naranja tarjeta | \`#f3702a\` | Líneas de la tarjeta física |
| Durazno | \`#ffa35d\` | Acento suave sobre fondo oscuro |
| Brasa oscura | \`#962700\` | Bordes cálidos |
| Café profundo | \`#210900\` | Fondo de acento y texto sobre naranja |
| Crema | \`#ffefe5\` | Texto principal sobre oscuro |
| Negro cálido | \`#0b0502\` | Fondo base de piezas y video |

**Acentos por tipo de negocio** (halo de las plantillas): salud \`#2563eb\`, veterinaria \`#0ea5a4\`, artistas \`#a855f7\`. Restaurante, barbería y profesional usan \`#ff6b35\`.

## Tipografía

- **Tomorrow SemiBold Italic** — solo para titulares de impacto, kickers y eslogan.
- **Space Grotesk** — todo lo demás: cuerpo, interfaces, tablas.
- En piezas verticales: titular **≥ 100 px**, texto de apoyo **≥ 34 px**. Nunca por debajo de 32 px.

## Logo

- Isotipo CX + palabra «Connexo» en naranja \`#ff6600\` sobre fondos oscuros.
- En cierres de video, «Connexo,» va como **texto aparte** del logo.
- No recolorear, no deformar, no añadir sombras duras.

## Zona segura (vertical 9:16)

- Titular entre y = 150 y y = 560.
- Nada importante en el último 15 % inferior ni en el 12 % derecho (interfaz de la red).
`;

const WIKI_FORMATOS = `# Formatos de salida

| Pieza | Dimensión | Notas |
|---|---|---|
| Post Instagram / Facebook | 1080×1350 | Retrato 4:5 |
| Carrusel | 1080×1350 | Máx. 10 láminas; la 1.ª manda |
| Reel / TikTok | 1080×1920 | 9:16, 30 fps, subtítulos incrustados |
| Story | 1080×1920 | Respetar zona segura |
| Difusión WhatsApp | 1080×1080 | Peso < 300 KB |
| Portada Facebook | 1640×624 | Texto centrado: se recorta en móvil |
| Banner web | 1920×600 | Exportar también @2x |

## Entrega

1. Exportar en **PNG** (piezas) o **MP4 H.264** (video).
2. Subir a Drive/Figma y pegar el enlace en *Entregables* del requerimiento.
3. Mover la tarjeta a **En revisión** y avisar al solicitante en los comentarios.
`;

const WIKI_CHECKLIST = `# Checklist antes de aprobar

- [x] Logo y colores según la paleta oficial
- [x] Tipografías correctas (Tomorrow solo en titulares)
- [x] Texto legible en móvil (≥ 32 px en vertical)
- [x] Zona segura respetada
- [x] Sin datos reales de clientes: solo cuentas demo
- [x] Enlace del entregable pegado en el requerimiento
`;

export function buildSeed(): DemoDB {
  const profiles: Profile[] = [
    profile(U.ceo, 'Camila Ríos', 'CEO', 'camila'),
    profile(U.sis, 'Mateo Salazar', 'SISTEMAS', 'mateo'),
    profile(U.dis, 'Valeria Cruz', 'DISENO', 'valeria'),
    profile(U.dis2, 'Joel Andrade', 'DISENO', 'joel'),
    profile(U.red, 'Lucía Paredes', 'REDES', 'lucia'),
    profile(U.mkt, 'Diego Vera', 'MARKETING', 'diego'),
    profile(U.rrhh, 'Andrea Mora', 'RRHH', 'andrea'),
    profile(U.ven, 'Renata Ochoa', 'VENTAS', 'renata'),
  ];

  const T = (
    n: number,
    t: Pick<Task, 'titulo' | 'estado' | 'prioridad' | 'creado_por' | 'asignado_a' | 'fecha_limite'> &
      Partial<Pick<Task, 'descripcion' | 'etiquetas' | 'metadata_json' | 'creado_en'>>,
  ): Task => ({
    id: `t-${String(n).padStart(2, '0')}`,
    area: 'DISENO',
    descripcion: null,
    fecha_inicio: null,
    etiquetas: [],
    metadata_json: {},
    creado_en: ago(24 * 6),
    actualizado_en: ago(6),
    ...t,
  });

  const tasks: Task[] = [
    T(1, {
      titulo: 'Carrusel «Seis negocios, un solo enlace»',
      descripcion:
        'Carrusel de 6 láminas, una por plantilla demo (Brasa & Mar, Vitalis, Navaja y Cuero, Huellitas, Los Desvelados, Mateo Villacís). Lámina final con la tarjeta Connexo y CONECTA · COMPARTE · CRECE. Usar las capturas reales de héroe.',
      estado: 'PENDIENTE',
      prioridad: 'ALTA',
      creado_por: U.red,
      asignado_a: null,
      fecha_limite: at(3, 18),
      etiquetas: ['carrusel', 'producto'],
      metadata_json: { formato: '1080×1350', social_post_id: 'p-01' },
      creado_en: ago(20),
    }),
    T(2, {
      titulo: 'Banner programa de Distribuidores',
      descripcion: 'Banner para la sección /red de la web. Mensaje: «Construye tu red y gana con cada venta». Incluir los niveles BASIC, PRO y ULTRA.',
      estado: 'PENDIENTE',
      prioridad: 'URGENTE',
      creado_por: U.ceo,
      asignado_a: U.dis2,
      fecha_limite: at(1, 12),
      etiquetas: ['web', 'distribuidores'],
      metadata_json: { formato: 'Banner 1920×600' },
      creado_en: ago(30),
    }),
    T(3, {
      titulo: 'Reel «Un toque. Y ya estás abierto.» — portada y rotulación',
      descripcion: 'Portada del reel y rotulación de los 3 titulares. Fondo negro cálido con grano, texto crema. Respetar zona segura.',
      estado: 'EN_DISENO',
      prioridad: 'ALTA',
      creado_por: U.red,
      asignado_a: U.dis,
      fecha_limite: at(2, 17),
      etiquetas: ['reel', 'producto'],
      metadata_json: { formato: 'Reel 9:16 · 1080×1920', social_post_id: 'p-02' },
      creado_en: ago(52),
    }),
    T(4, {
      titulo: 'Pack de stickers de WhatsApp — Connexo Card',
      descripcion: '12 stickers 512×512 con fondo transparente: «Un toque», «Conecta», «Listo», «Gracias»…',
      estado: 'EN_DISENO',
      prioridad: 'MEDIA',
      creado_por: U.mkt,
      asignado_a: U.dis2,
      fecha_limite: at(6, 18),
      etiquetas: ['whatsapp', 'stickers'],
      metadata_json: { formato: '512×512 PNG' },
      creado_en: ago(80),
    }),
    T(5, {
      titulo: 'Flyer de capacitación grupal de vendedores',
      descripcion: 'Flyer digital con fecha, hora y enlace de inscripción. Cupos abiertos, modalidad grupal.',
      estado: 'EN_REVISION',
      prioridad: 'ALTA',
      creado_por: U.rrhh,
      asignado_a: U.dis,
      fecha_limite: at(1, 10),
      etiquetas: ['capacitacion'],
      metadata_json: {
        formato: '1080×1350',
        entregables: [{ titulo: 'Flyer — Figma', url: 'https://figma.com/design/demo-flyer-capacitacion' }],
      },
      creado_en: ago(100),
    }),
    T(6, {
      titulo: 'Historias de prueba social — Brasa & Mar',
      descripcion: '3 historias con las capturas de Comandas y Analíticas de la cuenta demo Brasa & Mar. Cifras tomadas de la captura real.',
      estado: 'EN_REVISION',
      prioridad: 'MEDIA',
      creado_por: U.red,
      asignado_a: U.dis2,
      fecha_limite: at(2, 12),
      etiquetas: ['story', 'prueba-social'],
      metadata_json: {
        formato: 'Story 1080×1920',
        social_post_id: 'p-04',
        entregables: [{ titulo: 'Historias — Drive', url: 'https://drive.google.com/drive/folders/demo-historias' }],
      },
      creado_en: ago(70),
    }),
    T(7, {
      titulo: 'Portada de Facebook — plan CONNECTA',
      descripcion: 'Portada con el nuevo plan. El texto central se recorta en móvil: mantenerlo en el 60 % central.',
      estado: 'AJUSTES',
      prioridad: 'MEDIA',
      creado_por: U.mkt,
      asignado_a: U.dis,
      fecha_limite: at(4, 15),
      etiquetas: ['facebook', 'plan'],
      metadata_json: { formato: 'Portada 1640×624' },
      creado_en: ago(120),
    }),
    T(8, {
      titulo: 'Tarjeta física Connexo Card — versión ULTRA',
      descripcion: 'Acabado negro mate, isotipo en línea fina y símbolo contactless. Entregar PDF a 300 dpi con sangrado de 3 mm.',
      estado: 'AJUSTES',
      prioridad: 'ALTA',
      creado_por: U.ceo,
      asignado_a: U.dis2,
      fecha_limite: at(-1, 17),
      etiquetas: ['impresion', 'tarjeta'],
      metadata_json: { formato: 'PDF 300 dpi + sangrado' },
      creado_en: ago(190),
    }),
    T(9, {
      titulo: 'Post de lanzamiento Black Friday',
      estado: 'APROBADO',
      prioridad: 'MEDIA',
      creado_por: U.red,
      asignado_a: U.dis,
      fecha_limite: at(-5, 12),
      etiquetas: ['campana'],
      metadata_json: {
        formato: '1080×1350',
        social_post_id: 'p-07',
        entregables: [{ titulo: 'Arte final — Drive', url: 'https://drive.google.com/drive/folders/demo-blackfriday' }],
      },
      creado_en: ago(260),
    }),
    T(10, {
      titulo: 'Plantilla LinkedIn — reclutamiento de vendedores',
      estado: 'APROBADO',
      prioridad: 'BAJA',
      creado_por: U.red,
      asignado_a: U.dis2,
      fecha_limite: at(-3, 12),
      etiquetas: ['linkedin', 'reclutamiento'],
      metadata_json: {
        formato: '1080×1350',
        social_post_id: 'p-06',
        entregables: [{ titulo: 'Plantilla — Figma', url: 'https://figma.com/design/demo-linkedin-reclutamiento' }],
      },
      creado_en: ago(200),
    }),
    T(11, {
      titulo: 'Infografía «Causa» — 10 % a Arupo',
      descripcion: 'Infografía sobre cómo cada venta aporta el 10 % a Arupo. Tono cálido, cifras sin inventar.',
      estado: 'PENDIENTE',
      prioridad: 'MEDIA',
      creado_por: U.red,
      asignado_a: null,
      fecha_limite: at(9, 18),
      etiquetas: ['causa'],
      metadata_json: { formato: '1080×1350', social_post_id: 'p-09' },
      creado_en: ago(10),
    }),
    T(12, {
      titulo: 'Manual de marca v2 — sección de tipografía',
      descripcion: 'Documentar el uso exclusivo de Tomorrow (titulares) y Space Grotesk (resto), con ejemplos correctos e incorrectos.',
      estado: 'EN_DISENO',
      prioridad: 'BAJA',
      creado_por: U.ceo,
      asignado_a: U.dis,
      fecha_limite: at(14, 18),
      etiquetas: ['marca', 'manual'],
      metadata_json: { formato: 'Documento A4' },
      creado_en: ago(150),
    }),
  ];

  const C = (n: number, task_id: string, user_id: string, contenido: string, h: number): TaskComment => ({
    id: `c-${n}`,
    task_id,
    user_id,
    contenido,
    creado_en: ago(h),
  });

  const comments: TaskComment[] = [
    C(1, 't-07', U.mkt, 'El texto central queda muy pegado al borde en móvil. ¿Lo bajamos al 60 % central?', 30),
    C(2, 't-07', U.dis, 'Listo, lo muevo y subo contraste del naranja sobre el fondo. Te aviso cuando esté.', 22),
    C(3, 't-08', U.ceo, 'El isotipo debe ir en línea fina, igual que en el render aprobado. Ajustar y reenviar.', 40),
    C(4, 't-05', U.dis, 'Flyer listo para revisión. El enlace de Figma está en Entregables.', 9),
    C(5, 't-03', U.red, 'Recuerda que el titular va entre y=150 y y=560 por la zona segura.', 18),
    C(6, 't-01', U.red, 'Necesito que alguien lo tome hoy: sale el jueves en el feed.', 5),
  ];

  const P = (
    n: number,
    p: Pick<SocialPost, 'red_social' | 'titulo' | 'formato' | 'pilar_contenido' | 'copy' | 'fecha_publicacion' | 'estado' | 'responsable_id'> &
      Partial<Pick<SocialPost, 'task_id_relacionada'>>,
  ): SocialPost => ({
    id: `p-${String(n).padStart(2, '0')}`,
    task_id_relacionada: null,
    creado_en: ago(24 * 5),
    ...p,
  });

  const posts: SocialPost[] = [
    P(1, {
      red_social: 'INSTAGRAM',
      titulo: 'Seis negocios, un solo enlace',
      formato: 'Carrusel',
      pilar_contenido: 'Producto',
      copy: 'Restaurante, clínica, barbería, veterinaria, artista y tienda. Cada uno con su propio perfil Connexo, todos a un toque. ¿Cuál es el tuyo? 👇\n\nConecta · Comparte · Crece',
      fecha_publicacion: at(4, 12),
      estado: 'ESPERANDO_DISENO',
      responsable_id: U.red,
      task_id_relacionada: 't-01',
    }),
    P(2, {
      red_social: 'TIKTOK',
      titulo: 'Un toque. Y ya estás abierto.',
      formato: 'Reel / Video',
      pilar_contenido: 'Producto',
      copy: 'Guion: 0–3 s tarjeta sobre el teléfono → 3–6 s se abre el perfil → 6–9 s «Seis negocios. Un solo enlace.» Cierre con logo.',
      fecha_publicacion: at(3, 19),
      estado: 'ESPERANDO_DISENO',
      responsable_id: U.red,
      task_id_relacionada: 't-03',
    }),
    P(3, {
      red_social: 'FACEBOOK',
      titulo: 'Tu carta, siempre abierta',
      formato: 'Post',
      pilar_contenido: 'Educación',
      copy: 'Tu menú en el bolsillo de cada cliente, sin apps ni PDFs pesados. Se actualiza solo cuando cambias un precio.',
      fecha_publicacion: at(6, 11),
      estado: 'GUION',
      responsable_id: U.red,
    }),
    P(4, {
      red_social: 'INSTAGRAM',
      titulo: 'Brasa & Mar: pedidos en el bolsillo',
      formato: 'Story',
      pilar_contenido: 'Prueba social',
      copy: 'Así ve Brasa & Mar sus comandas del día. (Cuenta demo, cifras de la captura real.)',
      fecha_publicacion: at(3, 10),
      estado: 'ESPERANDO_DISENO',
      responsable_id: U.red,
      task_id_relacionada: 't-06',
    }),
    P(5, {
      red_social: 'WHATSAPP',
      titulo: 'Capacitación grupal — cupos abiertos',
      formato: 'Difusión WhatsApp',
      pilar_contenido: 'Comunidad',
      copy: '¿Quieres vender Connexo? Mañana a las 10:00 hay capacitación grupal. Escríbenos para reservar tu cupo.',
      fecha_publicacion: at(1, 9),
      estado: 'PROGRAMADO',
      responsable_id: U.rrhh,
    }),
    P(6, {
      red_social: 'LINKEDIN',
      titulo: 'Súmate a la red de vendedores Connexo',
      formato: 'Post',
      pilar_contenido: 'Comunidad',
      copy: 'Estamos abriendo la red de vendedores y distribuidores. Capacitación, comisiones claras y una herramienta que se vende sola.',
      fecha_publicacion: at(2, 8, 30),
      estado: 'PROGRAMADO',
      responsable_id: U.red,
      task_id_relacionada: 't-10',
    }),
    P(7, {
      red_social: 'INSTAGRAM',
      titulo: 'Black Friday Connexo — último día',
      formato: 'Post',
      pilar_contenido: 'Producto',
      copy: 'Último día de Black Friday. Activa tu perfil Connexo con descuento en planes anuales.',
      fecha_publicacion: at(-4, 10),
      estado: 'PUBLICADO',
      responsable_id: U.red,
      task_id_relacionada: 't-09',
    }),
    P(8, {
      red_social: 'TIKTOK',
      titulo: 'Tu tarjeta en 10 segundos',
      formato: 'Reel / Video',
      pilar_contenido: 'Educación',
      copy: 'Idea: cronómetro en pantalla, de «toco la tarjeta» a «ya tengo el perfil abierto».',
      fecha_publicacion: at(10, 18),
      estado: 'IDEA',
      responsable_id: U.red,
    }),
    P(9, {
      red_social: 'FACEBOOK',
      titulo: 'Causa: el 10 % va a Arupo',
      formato: 'Post',
      pilar_contenido: 'Causa',
      copy: 'Cada venta Connexo aporta el 10 % a Arupo. Vender con propósito.',
      fecha_publicacion: at(8, 12),
      estado: 'IDEA',
      responsable_id: U.red,
      task_id_relacionada: 't-11',
    }),
    P(10, {
      red_social: 'INSTAGRAM',
      titulo: '5 negocios que ya cobran con Connexo',
      formato: 'Carrusel',
      pilar_contenido: 'Prueba social',
      copy: 'Cinco ejemplos reales de cómo un perfil Connexo se convierte en ventas. Desliza →',
      fecha_publicacion: at(-2, 12),
      estado: 'PUBLICADO',
      responsable_id: U.red,
    }),
  ];

  const E = (
    n: number,
    e: Pick<CalendarEvent, 'titulo' | 'tipo_evento' | 'fecha_inicio' | 'fecha_fin' | 'creado_por' | 'visibilidad'> &
      Partial<Pick<CalendarEvent, 'descripcion'>>,
  ): CalendarEvent => ({ id: `e-${String(n).padStart(2, '0')}`, descripcion: null, creado_en: ago(24 * 10), ...e });

  const events: CalendarEvent[] = [
    E(1, { titulo: 'Capacitación grupal de vendedores', descripcion: 'Sesión inicial en línea. Grupal: pueden inscribirse varias personas en el mismo horario.', tipo_evento: 'CAPACITACION', fecha_inicio: at(2, 10), fecha_fin: at(2, 12), creado_por: U.rrhh, visibilidad: 'GLOBAL' }),
    E(2, { titulo: 'Lanzamiento del plan CONNECTA', tipo_evento: 'CAMPANA', fecha_inicio: at(5, 9), fecha_fin: at(5, 10), creado_por: U.mkt, visibilidad: 'GLOBAL' }),
    E(3, { titulo: 'Comité de dirección', descripcion: 'Resultados del mes y prioridades. Reservado.', tipo_evento: 'GENERAL', fecha_inicio: at(1, 16), fecha_fin: at(1, 17, 30), creado_por: U.ceo, visibilidad: 'PRIVADO' }),
    E(4, { titulo: 'Revisión de nómina y comisiones', descripcion: 'Información sensible de RR. HH.', tipo_evento: 'GENERAL', fecha_inicio: at(4, 15), fecha_fin: at(4, 16), creado_por: U.rrhh, visibilidad: 'PRIVADO' }),
    E(5, { titulo: 'Revisión semanal de piezas', tipo_evento: 'DISENO', fecha_inicio: at(1, 11), fecha_fin: at(1, 12), creado_por: U.dis, visibilidad: 'AREA' }),
    E(6, { titulo: 'Sesión de grabación — reels', descripcion: 'Estudio. Traer tarjetas físicas y teléfono demo.', tipo_evento: 'REDES', fecha_inicio: at(3, 14), fecha_fin: at(3, 17), creado_por: U.red, visibilidad: 'GLOBAL' }),
    E(7, { titulo: 'Revisión de pauta — Meta Ads', tipo_evento: 'CAMPANA', fecha_inicio: at(7, 10), fecha_fin: at(7, 11), creado_por: U.mkt, visibilidad: 'AREA' }),
    E(8, { titulo: 'Reunión general del equipo', tipo_evento: 'GENERAL', fecha_inicio: at(8, 9), fecha_fin: at(8, 10), creado_por: U.ceo, visibilidad: 'GLOBAL' }),
    E(9, { titulo: 'Onboarding de vendedores — cohorte 12', tipo_evento: 'CAPACITACION', fecha_inicio: at(9, 9), fecha_fin: at(9, 13), creado_por: U.rrhh, visibilidad: 'GLOBAL' }),
    E(10, { titulo: 'Ventana de mantenimiento — base de datos', descripcion: 'Respaldo y revisión de políticas RLS.', tipo_evento: 'GENERAL', fecha_inicio: at(6, 22), fecha_fin: at(6, 23, 30), creado_por: U.sis, visibilidad: 'AREA' }),
  ];

  const A = (n: number, a: Omit<CalendarEventAccess, 'id'>): CalendarEventAccess => ({ id: `a-${n}`, ...a });

  const access: CalendarEventAccess[] = [
    A(1, { event_id: 'e-03', user_id: U.sis, rol_permitido: null, nivel_acceso: 'LECTURA' }),
    A(2, { event_id: 'e-04', user_id: U.ceo, rol_permitido: null, nivel_acceso: 'LECTURA' }),
    A(3, { event_id: 'e-05', user_id: null, rol_permitido: 'DISENO', nivel_acceso: 'EDICION' }),
    A(4, { event_id: 'e-05', user_id: null, rol_permitido: 'REDES', nivel_acceso: 'LECTURA' }),
    A(5, { event_id: 'e-07', user_id: null, rol_permitido: 'MARKETING', nivel_acceso: 'EDICION' }),
    A(6, { event_id: 'e-07', user_id: null, rol_permitido: 'REDES', nivel_acceso: 'LECTURA' }),
    A(7, { event_id: 'e-10', user_id: null, rol_permitido: 'SISTEMAS', nivel_acceso: 'EDICION' }),
  ];

  const wiki: WikiDoc[] = [
    { id: 'w-01', area: 'DISENO', titulo: 'Identidad de marca', contenido_markdown: WIKI_MARCA, actualizado_por: U.dis, actualizado_en: ago(48) },
    { id: 'w-02', area: 'DISENO', titulo: 'Formatos y entrega', contenido_markdown: WIKI_FORMATOS, actualizado_por: U.dis, actualizado_en: ago(120) },
    { id: 'w-03', area: 'DISENO', titulo: 'Checklist de aprobación', contenido_markdown: WIKI_CHECKLIST, actualizado_por: U.ceo, actualizado_en: ago(200) },
    { id: 'w-04', area: 'MARKETING', titulo: 'Cómo se aprueba una campaña', contenido_markdown: WIKI_MKT_APROBACION, actualizado_por: U.ceo, actualizado_en: ago(96) },
    { id: 'w-05', area: 'MARKETING', titulo: 'Guía de enlaces UTM', contenido_markdown: WIKI_MKT_UTM, actualizado_por: U.mkt, actualizado_en: ago(72) },
    { id: 'w-06', area: 'MARKETING', titulo: 'Métricas y cómo leerlas', contenido_markdown: WIKI_MKT_METRICAS, actualizado_por: U.mkt, actualizado_en: ago(150) },
    { id: 'w-07', area: 'RRHH', titulo: 'Cómo funciona el pipeline de vendedores', contenido_markdown: WIKI_RRHH_PIPELINE, actualizado_por: U.rrhh, actualizado_en: ago(110) },
    { id: 'w-08', area: 'RRHH', titulo: 'Validar el RUC', contenido_markdown: WIKI_RRHH_RUC, actualizado_por: U.rrhh, actualizado_en: ago(84) },
    { id: 'w-09', area: 'RRHH', titulo: 'Alertas, indicadores y retención', contenido_markdown: WIKI_RRHH_INDICADORES, actualizado_por: U.ceo, actualizado_en: ago(60) },
    { id: 'w-10', area: 'VENTAS', titulo: 'Cómo funciona el puente con Connexo Sellers', contenido_markdown: WIKI_VENTAS_PUENTE, actualizado_por: U.ceo, actualizado_en: ago(40) },
    { id: 'w-11', area: 'VENTAS', titulo: 'Leads: de prospecto a venta', contenido_markdown: WIKI_VENTAS_LEADS, actualizado_por: U.ven, actualizado_en: ago(30) },
    { id: 'w-12', area: 'VENTAS', titulo: 'Reparto de leads, comisiones y avisos', contenido_markdown: WIKI_VENTAS_REPARTO, actualizado_por: U.ceo, actualizado_en: ago(20) },
  ];

  const marketing = buildMarketingSeed({ ceo: U.ceo, mkt: U.mkt });
  // Los postulantes de pauta llegan con el código UTM de campañas reales de captación de vendedores.
  const codigosVendedores = marketing.campaigns
    .filter((c) => c.objetivo === 'VENDEDORES' && ['ACTIVA', 'PAUSADA', 'FINALIZADA'].includes(c.estado))
    .map((c) => c.utm_campaign);

  const rrhh = buildRrhhSeed({ ceo: U.ceo, rrhh: U.rrhh }, codigosVendedores);
  const codigosProspectos = marketing.campaigns
    .filter((c) => c.objetivo === 'PROSPECTOS' && ['ACTIVA', 'PAUSADA', 'FINALIZADA'].includes(c.estado))
    .map((c) => c.utm_campaign);
  const crm = buildCrmSeed({ ceo: U.ceo, ven: U.ven, candidatos: rrhh.candidates, codigosProspectos });

  // Sistemas aún no está en el literal: `ensureSistemas` lo agrega (y lo comparte con las bases ya guardadas).
  const db = {
    version: DEMO_VERSION,
    profiles,
    permissions: buildPermissions(profiles),
    tasks,
    comments,
    posts,
    events,
    access,
    wiki,
    ...marketing,
    ...rrhh,
    ...crm,
  } as DemoDB;
  ensureSistemas(db);
  ensureJornadas(db);
  ensureMiEspacio(db);
  ensureNotificaciones(db);
  ensureMejorasRol(db);
  ensurePlanes(db);
  ensurePedidos(db);
  ensureSeo(db);
  ensureAreas(db);
  ensureAudiovisual(db);
  return db;
}
