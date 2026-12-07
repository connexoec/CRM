import { detallesIniciales, sanearDetalles } from '@/lib/camposActividad';
import { aplicarAvisos, avisosDePlan } from '@/lib/notificaciones';
import { crearActividad, crearPlan, eventosDelPlan, marcarEnviado, periodoDe } from '@/lib/planes';
import type {
  AreaPlan,
  CalendarEvent,
  CalendarEventAccess,
  CalPlan,
  CalPlanItem,
  DetallesActividad,
  ModulePermission,
  Notificacion,
  Profile,
} from '@/types/domain';

/** Lo que `ensurePlanes` necesita de la base de la demo (sin importar `DemoDB`, para no crear un ciclo). */
export interface BaseConPlanes {
  profiles: Profile[];
  permissions: ModulePermission[];
  events: CalendarEvent[];
  access: CalendarEventAccess[];
  notificaciones: Notificacion[];
  planes?: CalPlan[];
  planItems?: CalPlanItem[];
}

const HORA = 3_600_000;

/** Actividades de áreas con tablero que son una fecha (reunión, ventana de mantenimiento) y no una tarea. */
const SOLO_FECHA = new Set(['Revisión de marca con Dirección', 'Ventana de mantenimiento: base de datos', 'Ventana de mantenimiento: servidores']);

/** [día del mes, hora de inicio, minutos, duración en horas, título, detalle opcional] */
type Fila = [number, number, number, number, string, string?];

const DISENO_DICIEMBRE: Fila[] = [
  [3, 9, 0, 2, 'Banners de Navidad para redes', 'Tres formatos: feed, historia y portada de Facebook.'],
  [5, 10, 0, 1, 'Revisión de marca con Dirección'],
  [9, 9, 30, 3, 'Piezas de la promo de fin de año (Meta Ads)', 'Versión 1:1 y 9:16. Con el precio del plan anual.'],
  [12, 15, 0, 1, 'Entrega: kit de plantillas para vendedores'],
  [16, 9, 0, 2, 'Rediseño de la portada del catálogo'],
  [18, 11, 0, 1, 'Flyer de la capacitación de enero'],
  [22, 9, 0, 4, 'Artes finales de la campaña de Año Nuevo'],
  [29, 14, 0, 1, 'Cierre del mes: archivar y ordenar entregables'],
];

const DISENO_ANO_NUEVO: Fila[] = [
  [10, 9, 0, 2, 'Moodboard «Año Nuevo Connexo»'],
  [15, 10, 0, 3, 'Propuesta de tres líneas gráficas'],
  [19, 9, 0, 2, 'Ajustes tras la elección de Dirección'],
  [26, 9, 0, 4, 'Pack de historias de cuenta regresiva'],
];

const REDES_DICIEMBRE: Fila[] = [
  [2, 18, 0, 1, 'Post: testimonio de una vendedora destacada'],
  [4, 12, 0, 1, 'Reel: un día de vendedor Connexo', 'Con subtítulos y música animada.'],
  [8, 19, 0, 1, 'Carrusel: 5 errores al cobrar en tu negocio'],
  [11, 12, 0, 1, 'Encuesta en historias: ¿cómo cobras hoy?'],
  [15, 18, 30, 1, 'Post: promo de fin de año'],
  [19, 12, 0, 1, 'Reel: cómo conectar tu negocio en 3 minutos'],
  [24, 10, 0, 1, 'Saludo de Navidad'],
  [31, 20, 0, 1, 'Saludo de Año Nuevo'],
];

const MARKETING_DICIEMBRE: Fila[] = [
  [4, 9, 0, 1, 'Revisión semanal de presupuesto de pauta'],
  [8, 9, 0, 2, 'Lanzar pauta de fin de año en Meta Ads'],
  [11, 9, 0, 1, 'Revisión semanal de presupuesto de pauta'],
  [15, 10, 0, 2, 'Reporte de resultados de la primera quincena'],
  [18, 9, 0, 1, 'Revisión semanal de presupuesto de pauta'],
  [29, 9, 0, 3, 'Cierre del mes: costo por vendedor y por prospecto'],
];

const SISTEMAS_DICIEMBRE: Fila[] = [
  [6, 22, 0, 2, 'Ventana de mantenimiento: base de datos'],
  [10, 9, 0, 2, 'Rotación de claves de los servicios'],
  [17, 9, 0, 1, 'Revisión de certificados y dominios'],
  [20, 22, 0, 3, 'Ventana de mantenimiento: servidores'],
  [30, 9, 0, 2, 'Respaldo completo y prueba de restauración'],
];

/** Opciones de ejemplo de algunas actividades (el resto lleva las de arranque de su área). */
const EJEMPLOS: Record<string, DetallesActividad> = {
  'Banners de Navidad para redes': {
    prioridad: 'ALTA',
    formato: '1080×1350',
    etiquetas: ['navidad', 'redes'],
    enlaces: [{ titulo: 'Tablero en Figma', url: 'https://www.figma.com/' }],
  },
  'Reel: un día de vendedor Connexo': { formato: 'Reel / Video', pilar: 'Comunidad' },
  'Lanzar pauta de fin de año en Meta Ads': { canal: 'META_ADS', objetivo: 'VENDEDORES', presupuesto: 1500, utm_campaign: 'fin-de-ano-vendedores' },
  'Ventana de mantenimiento: base de datos': { categoria: 'INFRAESTRUCTURA', prioridad: 'ALTA' },
  'Rotación de claves de los servicios': { categoria: 'SEGURIDAD', etiquetas: ['claves'] },
};

/**
 * Añade a una base de la demo ya guardada los calendarios en preparación (sin subir `DEMO_VERSION`): varios del mes en curso, dos
 * de Diseño para ver las capas superpuestas, uno programado, y uno de Sistemas ya enviado (con sus eventos y su aviso en la campana).
 * Nada con fecha de creación futura. Devuelve `true` si cambió algo.
 */
export function ensurePlanes(db: BaseConPlanes): boolean {
  if (db.planes) return false;
  const ahora = Date.now();
  const hoy = new Date(ahora);
  const periodo = periodoDe(hoy);
  const diasDelMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  const ceo = db.profiles.find((p) => p.rol_principal === 'CEO' && p.activo)?.id;
  db.planes = [];
  db.planItems = [];
  if (!ceo) return true;

  let n = 0;
  const id = () => `plan-${(n += 1).toString().padStart(3, '0')}`;
  const iso = (offsetMs: number) => new Date(ahora + offsetMs).toISOString();

  function armar(nombre: string, area: AreaPlan, color: number, filas: Fila[], descripcion: string | null, creadoHace: number): CalPlan {
    const plan = crearPlan({ nombre, descripcion, area, periodo, color }, ceo!, id(), iso(-creadoHace * HORA));
    db.planes!.push(plan);
    for (const [dia, h, m, dur, titulo, detalle] of filas) {
      const d = Math.min(dia, diasDelMes);
      const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), d, h, m, 0, 0);
      const fin = new Date(inicio.getTime() + dur * HORA);
      const detalles = sanearDetalles(area, {
        ...detallesIniciales(area),
        responsable_id: db.profiles.find((p) => p.activo && p.rol_principal === area)?.id,
        ...EJEMPLOS[titulo],
      });
      // El calendario de Sistemas de ejemplo ya salió como fechas (así está sembrado su envío, más abajo).
      const es_tarea = area !== 'SISTEMAS' && !SOLO_FECHA.has(titulo);
      db.planItems!.push(crearActividad({ plan_id: plan.id, titulo, descripcion: detalle ?? null, fecha_inicio: inicio.toISOString(), fecha_fin: fin.toISOString(), detalles, es_tarea }, id(), plan.creado_en));
    }
    return plan;
  }

  armar('Diseño · mes completo', 'DISENO', 0, DISENO_DICIEMBRE, 'Entregas y revisiones del mes.', 40);
  armar('Diseño · campaña de Año Nuevo', 'DISENO', 1, DISENO_ANO_NUEVO, 'Línea gráfica de la campaña, en paralelo al calendario normal.', 30);
  armar('Parrilla de publicaciones', 'REDES', 0, REDES_DICIEMBRE, null, 28);
  armar('Plan de pauta y reportes', 'MARKETING', 0, MARKETING_DICIEMBRE, 'Presupuesto semanal y cierre de mes.', 20);

  // Uno de Redes queda programado para mañana a las 8:00 (la demo hace de «cron»: lo envía solo cuando llega la hora).
  const redes = db.planes.find((p) => p.area === 'REDES')!;
  const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1, 8, 0, 0, 0);
  Object.assign(redes, { estado: 'PROGRAMADO', programado_para: manana.toISOString(), actualizado_en: iso(-26 * HORA) });

  // Uno de Sistemas ya enviado hace 3 horas: sus eventos están en el Calendario y la persona de Sistemas tiene el aviso sin leer.
  const sis = armar('Mantenimientos del mes', 'SISTEMAS', 3, SISTEMAS_DICIEMBRE, null, 50);
  const enviadoEn = iso(-3 * HORA);
  const enviado = marcarEnviado(sis, ceo, enviadoEn);
  Object.assign(sis, enviado);
  const { eventos, acceso } = eventosDelPlan(sis, db.planItems.filter((i) => i.plan_id === sis.id), ceo, enviadoEn, id);
  db.events.push(...eventos);
  db.access.push(...acceso);
  db.notificaciones = aplicarAvisos(db.notificaciones, avisosDePlan(sis, eventos.length, ceo, db.profiles), db.profiles, new Date(ahora - 3 * HORA), id);
  return true;
}
