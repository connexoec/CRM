/**
 * Orden del Inicio según el rol: cada persona ve primero lo de su área. Lógica pura; el dibujo está en `pages/Dashboard.tsx`.
 *
 * El Inicio es una lista de «cifras» (la fila de arriba) y de «paneles» (dos columnas: principal y lateral). Aquí solo se decide
 * **en qué orden** salen; qué se muestra de verdad lo sigue decidiendo el permiso de cada módulo (un panel sin permiso no se dibuja,
 * esté donde esté en la lista). Por eso el orden de un rol nunca esconde nada: si a alguien le dan permiso sobre otra área, su
 * panel aparece igual, al final.
 *
 * Garantía: cada cifra y cada panel sale **exactamente una vez**, pase lo que pase con lo que pida el rol.
 */
import type { Rol } from '@/types/domain';

export const STATS_INICIO = ['MIS_TAREAS', 'DISENO_CURSO', 'DISENO_VENCEN', 'REDES', 'EVENTOS', 'CAMPANAS', 'RRHH', 'PROSPECTOS', 'SISTEMAS', 'SEO', 'AUDIOVISUAL'] as const;
export type StatId = (typeof STATS_INICIO)[number];

/** Paneles de la columna principal en su orden de siempre (el del CEO). */
export const PANELES_PRINCIPAL = ['BANDEJA', 'MI_DIA', 'VENTAS_DIA', 'MARKETING', 'CRM', 'RRHH', 'SISTEMAS', 'SISTEMAS_MIS', 'SEO', 'AUDIOVISUAL', 'MIS_REQ', 'TABLERO_DISENO'] as const;
/** Paneles de la columna lateral en su orden de siempre. */
export const PANELES_LATERAL = ['CARGA', 'EVENTOS', 'PUBLICACIONES'] as const;

export type PanelId = (typeof PANELES_PRINCIPAL)[number] | (typeof PANELES_LATERAL)[number];

export interface OrdenInicio {
  stats: StatId[];
  principal: PanelId[];
  lateral: PanelId[];
}

interface Preferencia {
  stats: StatId[];
  principal: PanelId[];
  lateral: PanelId[];
}

/** Lo que cada rol quiere ver primero. Lo que no nombra sale después, en el orden de siempre. */
const POR_ROL: Partial<Record<Rol, Preferencia>> = {
  DISENO: {
    stats: ['MIS_TAREAS', 'DISENO_CURSO', 'DISENO_VENCEN', 'EVENTOS', 'REDES'],
    principal: ['MIS_REQ', 'MI_DIA', 'TABLERO_DISENO'],
    lateral: ['EVENTOS', 'PUBLICACIONES'],
  },
  AUDIOVISUAL: {
    stats: ['AUDIOVISUAL', 'MIS_TAREAS', 'EVENTOS', 'REDES'],
    principal: ['AUDIOVISUAL', 'MI_DIA'],
    lateral: ['EVENTOS', 'PUBLICACIONES'],
  },
  REDES: {
    stats: ['REDES', 'MIS_TAREAS', 'EVENTOS', 'DISENO_CURSO'],
    principal: ['PUBLICACIONES', 'MI_DIA', 'TABLERO_DISENO'],
    lateral: ['EVENTOS'],
  },
  MARKETING: {
    stats: ['CAMPANAS', 'MIS_TAREAS', 'EVENTOS', 'PROSPECTOS'],
    principal: ['MARKETING', 'MI_DIA', 'CRM'],
    lateral: ['EVENTOS', 'PUBLICACIONES'],
  },
  RRHH: {
    stats: ['RRHH', 'MIS_TAREAS', 'EVENTOS'],
    principal: ['RRHH', 'MI_DIA'],
    lateral: ['EVENTOS'],
  },
  VENTAS: {
    stats: ['PROSPECTOS', 'MIS_TAREAS', 'CAMPANAS', 'EVENTOS'],
    principal: ['VENTAS_DIA', 'CRM', 'MI_DIA', 'MARKETING'],
    lateral: ['EVENTOS'],
  },
  SEO: {
    stats: ['SEO', 'MIS_TAREAS', 'EVENTOS'],
    principal: ['SEO', 'MI_DIA'],
    lateral: ['EVENTOS'],
  },
  SISTEMAS: {
    stats: ['SISTEMAS', 'MIS_TAREAS', 'EVENTOS'],
    principal: ['SISTEMAS', 'SISTEMAS_MIS', 'MI_DIA'],
    lateral: ['EVENTOS'],
  },
};

/** Sin repetidos, conservando el primer lugar de cada uno. */
const unicos = <T>(xs: readonly T[]): T[] => xs.filter((x, i) => xs.indexOf(x) === i);

/**
 * El orden del Inicio para un rol. El CEO (y un rol sin preferencia, o ninguno) ve el orden de siempre. Siempre devuelve todas las
 * cifras y todos los paneles, cada uno una sola vez: lo que el rol pide va primero y lo que falte se completa en el orden base.
 */
export function ordenInicio(rol: Rol | null | undefined): OrdenInicio {
  const pref = (rol && POR_ROL[rol]) || { stats: [], principal: [], lateral: [] };

  const stats = unicos<StatId>([...pref.stats, ...STATS_INICIO]);

  // Un panel pedido en una columna no se repite en la otra; lo que se pida de la principal gana sobre la lateral.
  const principalPedida = unicos(pref.principal);
  const lateralPedida = unicos(pref.lateral).filter((p) => !principalPedida.includes(p));
  const puestos = new Set<PanelId>([...principalPedida, ...lateralPedida]);
  const principal = [...principalPedida, ...PANELES_PRINCIPAL.filter((p) => !puestos.has(p))];
  const lateral = [...lateralPedida, ...PANELES_LATERAL.filter((p) => !puestos.has(p))];

  return { stats, principal, lateral };
}
