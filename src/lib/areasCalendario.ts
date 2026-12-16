import { canDo, isCeo, tieneRol } from './permissions';
import type { AreaPlan, CalendarEvent, CalendarEventAccess, Modulo, ModulePermission, Profile, Rol, TipoEvento } from '@/types/domain';
import { AREAS_PLAN } from '@/types/domain';

/**
 * El calendario de cada área. Regla de Dirección General: nadie ve el calendario de otra área; solo el CEO los ve todos.
 * «Solo ver» sobre un módulo ajeno (p. ej. Redes sobre Diseño) no abre su calendario.
 */

export const MODULO_DE_AREA: Record<AreaPlan, Modulo> = {
  DISENO: 'DISENO',
  AUDIOVISUAL: 'AUDIOVISUAL',
  REDES: 'REDES_SOCIALES',
  MARKETING: 'MARKETING',
  RRHH: 'RRHH',
  VENTAS: 'VENTAS',
  SISTEMAS: 'SISTEMAS',
  SEO: 'SEO',
};

/** Capas del calendario que son de cada área. */
export const TIPOS_DE_AREA: Record<AreaPlan, readonly TipoEvento[]> = {
  DISENO: ['DISENO'],
  AUDIOVISUAL: ['AUDIOVISUAL'],
  REDES: ['REDES'],
  MARKETING: ['MARKETING', 'CAMPANA'],
  RRHH: ['RRHH', 'CAPACITACION'],
  VENTAS: ['VENTAS'],
  SISTEMAS: ['SISTEMAS'],
  SEO: ['SEO'],
};

/** Es su área (y puede ver el módulo), o trabaja en ella porque el CEO le dio permiso de editar. */
export function veCalendarioDeArea(profile: Profile | null | undefined, perms: ModulePermission[], area: AreaPlan): boolean {
  if (!profile || !profile.activo) return false;
  if (isCeo(profile)) return true;
  const modulo = MODULO_DE_AREA[area];
  if (canDo(profile, perms, modulo, 'editar')) return true;
  return tieneRol(profile, area) && canDo(profile, perms, modulo, 'ver');
}

export function areasDeCalendario(profile: Profile | null | undefined, perms: ModulePermission[]): AreaPlan[] {
  return AREAS_PLAN.filter((a) => veCalendarioDeArea(profile, perms, a));
}

/**
 * ¿El evento va en el calendario de esa área? Lo que es de su gente (dirigido a ella o creado por ella) y, de lo que ve todo el
 * equipo, lo general y lo de su capa. Así el CEO mira el calendario de un área tal como lo mira ella.
 */
export function eventoDeArea(
  evento: CalendarEvent,
  access: CalendarEventAccess[],
  area: AreaPlan,
  rolDe: (userId: string) => Rol | undefined,
): boolean {
  if (rolDe(evento.creado_por) === area) return true;
  const dirigido = access.some(
    (a) => a.event_id === evento.id && (a.rol_permitido === area || (!!a.user_id && rolDe(a.user_id) === area)),
  );
  if (dirigido) return true;
  return evento.visibilidad === 'GLOBAL' && (evento.tipo_evento === 'GENERAL' || TIPOS_DE_AREA[area].includes(evento.tipo_evento));
}
