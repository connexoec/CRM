/**
 * Las páginas del Hub como entradas del buscador («Ir a…»): el menú, más las pestañas que valen la pena para llegar directo
 * (Comisiones, Presupuestos, Errores…). Solo salen las que la persona puede abrir: la misma regla que el menú y que la ruta.
 */
import type { ModulePermission, Profile } from '@/types/domain';
import type { EntradaBusqueda } from '@/lib/busqueda';
import { canAccess, type AccessRule } from '@/lib/permissions';
import { allNavItems } from '@/components/layout/nav';

/** Otras palabras con las que alguien puede buscar cada página («prospectos» → CRM, «horario» → Mi jornada…). */
const SINONIMOS: Record<string, string[]> = {
  '/': ['inicio', 'resumen', 'panel', 'dashboard', 'hoy'],
  '/mi-espacio': ['tareas', 'notas', 'pendientes', 'mis tareas', 'apuntes'],
  '/diseno': ['requerimientos', 'piezas', 'tablero', 'brand wiki', 'marca', 'grafico'],
  '/audiovisual': ['videos', 'reels', 'testimonios', 'grabaciones', 'edicion', 'voz en off', 'guion', 'camara'],
  '/redes': ['publicaciones', 'parrilla', 'instagram', 'tiktok', 'facebook', 'linkedin', 'contenido', 'social'],
  '/marketing': ['campanas', 'pauta', 'presupuestos', 'utm', 'anuncios', 'meta', 'google'],
  '/rrhh': ['recursos humanos', 'candidatos', 'postulantes', 'pipeline', 'reclutamiento', 'capacitacion'],
  '/sistemas': ['errores', 'aplicaciones', 'servicios', 'programacion', 'tecnologia', 'ti'],
  '/seo': ['textos', 'pagina web', 'posicionamiento', 'palabras clave', 'plan de trabajo', 'sitio'],
  '/calendario': ['agenda', 'eventos', 'fechas', 'reuniones'],
  '/mi-jornada': ['horario', 'jornada', 'entrada', 'salida', 'asistencia', 'marcar'],
  '/crm': ['ventas', 'prospectos', 'clientes', 'leads', 'comisiones', 'vendedores', 'sellers'],
  '/admin/informes': ['informe', 'reporte', 'resumen', 'semana', 'mes', 'pdf', 'estadisticas'],
  '/admin/jornadas': ['horarios', 'jornadas', 'asistencia', 'equipo', 'en vivo'],
  '/admin/permisos': ['usuarios', 'permisos', 'roles', 'accesos', 'clave', 'contrasena', 'cuentas', 'personas'],
};

interface Subseccion {
  /** Ruta del menú de la que cuelga (hereda su regla de acceso). */
  padre: string;
  to: string;
  titulo: string;
  palabras: string[];
  /** Si exige algo más que ver el módulo. */
  regla?: AccessRule;
}

const SUBSECCIONES: Subseccion[] = [
  { padre: '/mi-espacio', to: '/mi-espacio?tab=notas', titulo: 'Mis notas', palabras: ['apuntes', 'notas privadas'] },
  { padre: '/mi-espacio', to: '/mi-espacio?tab=solicitudes', titulo: 'Pedir a Sistemas (mis solicitudes)', palabras: ['solicitud', 'solicitar', 'soporte', 'ayuda', 'error', 'falla', 'ticket', 'sistemas'] },
  { padre: '/mi-espacio', to: '/mi-espacio?tab=equipo', titulo: 'Tareas del equipo', palabras: ['asignadas', 'carga', 'equipo'], regla: { ceoOnly: true } },
  { padre: '/mi-espacio', to: '/mi-espacio?tab=preparacion', titulo: 'Preparación de calendarios por área', palabras: ['preparar', 'calendario', 'calendarios', 'enviar', 'programar', 'planificar', 'mes', 'actividades'], regla: { ceoOnly: true } },
  { padre: '/audiovisual', to: '/audiovisual?tab=ideas', titulo: 'Ideas de video', palabras: ['banco de ideas', 'futuro', 'pendientes'] },
  { padre: '/audiovisual', to: '/audiovisual?tab=grabaciones', titulo: 'Agenda de grabaciones', palabras: ['grabar', 'rodaje', 'locacion'] },
  { padre: '/audiovisual', to: '/audiovisual?tab=calendario', titulo: 'Calendario de Audiovisual', palabras: ['entregas', 'fechas'] },
  { padre: '/audiovisual', to: '/audiovisual?tab=guia', titulo: 'Guía de Audiovisual', palabras: ['wiki', 'documentos', 'manual'] },
  { padre: '/marketing', to: '/marketing?tab=campanas', titulo: 'Campañas', palabras: ['aprobacion', 'pauta'] },
  { padre: '/marketing', to: '/marketing?tab=presupuestos', titulo: 'Presupuestos de Marketing', palabras: ['topes', 'gasto', 'canal'] },
  { padre: '/marketing', to: '/marketing?tab=utm', titulo: 'Enlaces UTM', palabras: ['utm', 'links', 'tracking'] },
  { padre: '/marketing', to: '/marketing?tab=guia', titulo: 'Guía de Marketing', palabras: ['wiki', 'documentos', 'manual'] },
  { padre: '/rrhh', to: '/rrhh?tab=pipeline', titulo: 'Pipeline de candidatos', palabras: ['postulantes', 'etapas', 'vendedores'] },
  { padre: '/rrhh', to: '/rrhh?tab=formacion', titulo: 'Formación y listas de requisitos', palabras: ['checklist', 'capacitacion', 'material', 'onboarding'] },
  { padre: '/rrhh', to: '/rrhh?tab=guia', titulo: 'Guía de RR. HH.', palabras: ['wiki', 'documentos', 'manual'] },
  { padre: '/crm', to: '/crm?tab=leads', titulo: 'Prospectos', palabras: ['leads', 'tablero', 'embudo'] },
  { padre: '/crm', to: '/crm?tab=clientes', titulo: 'Clientes', palabras: ['renovaciones', 'cartera'] },
  { padre: '/crm', to: '/crm?tab=ventas', titulo: 'Ventas', palabras: ['facturado', 'planes', 'sellers'] },
  { padre: '/crm', to: '/crm?tab=vendedores', titulo: 'Vendedores', palabras: ['certificados', 'red', 'equipo de ventas'] },
  { padre: '/crm', to: '/crm?tab=comisiones', titulo: 'Comisiones', palabras: ['pagos', 'liquidacion', 'bonos'] },
  { padre: '/crm', to: '/crm?tab=puente', titulo: 'Puente con Connexo Sellers', palabras: ['sincronizar', 'ingesta', 'reparto', 'fuentes'] },
  { padre: '/crm', to: '/crm?tab=guia', titulo: 'Guía del CRM', palabras: ['wiki', 'documentos', 'manual'] },
  { padre: '/seo', to: '/seo?tab=tareas', titulo: 'Tareas de SEO', palabras: ['tablero', 'envios'] },
  { padre: '/seo', to: '/seo?tab=guia', titulo: 'Guía de SEO', palabras: ['notas', 'wiki', 'documentos', 'manual'] },
  { padre: '/sistemas', to: '/sistemas?tab=errores', titulo: 'Errores en vivo', palabras: ['fallos', 'incidentes', 'reportes'] },
  { padre: '/sistemas', to: '/sistemas?tab=tareas', titulo: 'Tareas de Sistemas', palabras: ['tablero', 'mantenimiento', 'desarrollo'] },
  { padre: '/sistemas', to: '/sistemas?tab=aplicaciones', titulo: 'Aplicaciones y servicios', palabras: ['inventario', 'dominios', 'licencias', 'tokens', 'vencimientos'] },
  { padre: '/sistemas', to: '/sistemas?tab=guia', titulo: 'Guía de Sistemas', palabras: ['wiki', 'documentos', 'manual'] },
  { padre: '/admin/jornadas', to: '/admin/jornadas?tab=calendario', titulo: 'Calendario del mes del equipo', palabras: ['horarios', 'turnos'] },
  { padre: '/admin/jornadas', to: '/admin/jornadas?tab=registro', titulo: 'Registro de jornadas', palabras: ['privacidad', 'aceptaciones', 'historial'] },
];

export function entradasPaginas(profile: Profile | null | undefined, perms: ModulePermission[]): EntradaBusqueda[] {
  const entradas: EntradaBusqueda[] = [];
  const abiertos = new Map<string, string>();

  for (const item of allNavItems) {
    if (!canAccess(profile, perms, item)) continue;
    abiertos.set(item.to, item.label);
    entradas.push({
      clave: `PAGINA:${item.to}`,
      tipo: 'PAGINA',
      titulo: item.label,
      // La etiqueta «Página» ya sale a la derecha de cada resultado: aquí no se repite.
      detalle: '',
      ruta: item.to,
      campos: SINONIMOS[item.to] ?? [],
    });
  }

  for (const s of SUBSECCIONES) {
    const padre = allNavItems.find((i) => i.to === s.padre);
    if (!padre || !canAccess(profile, perms, padre)) continue;
    if (s.regla && !canAccess(profile, perms, s.regla)) continue;
    entradas.push({
      clave: `PAGINA:${s.to}`,
      tipo: 'PAGINA',
      titulo: s.titulo,
      detalle: abiertos.get(s.padre) ?? padre.label,
      ruta: s.to,
      campos: s.palabras,
    });
  }
  return entradas;
}
