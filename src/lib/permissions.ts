import type {
  Accion,
  CalendarEvent,
  CalendarEventAccess,
  Flags,
  Modulo,
  ModulePermission,
  Profile,
  Rol,
  Task,
  TaskPatch,
} from '@/types/domain';

/**
 * RBAC en dos capas (documento de arquitectura §2):
 *  1. El rol principal da un punto de partida (matriz de abajo).
 *  2. La tabla `module_permissions` lo afina por usuario — solo el CEO la modifica.
 * El CEO es superusuario: no depende de la tabla.
 *
 * Esta lógica es la MISMA que aplican las políticas RLS en Postgres
 * (supabase/migrations). Aquí sirve para pintar la interfaz; la barrera real es la base.
 */

const F = (ver: boolean, crear = false, editar = false, eliminar = false): Flags => ({
  puede_ver: ver,
  puede_crear: crear,
  puede_editar: editar,
  puede_eliminar: eliminar,
});

const TODO = F(true, true, true, true);
const GESTIONA = F(true, true, true, false);
const SOLO_VER = F(true);

/** Permisos por defecto al dar de alta a un usuario con cierto rol. */
export const PERMISOS_POR_ROL: Record<Rol, Partial<Record<Modulo, Flags>>> = {
  CEO: { DISENO: TODO, AUDIOVISUAL: TODO, REDES_SOCIALES: TODO, CALENDARIO: TODO, MARKETING: TODO, RRHH: TODO, VENTAS: TODO, SISTEMAS: TODO, SEO: TODO },
  SISTEMAS: {
    SISTEMAS: TODO,
    DISENO: SOLO_VER,
    REDES_SOCIALES: SOLO_VER,
    CALENDARIO: GESTIONA,
    MARKETING: SOLO_VER,
    VENTAS: SOLO_VER,
    SEO: SOLO_VER,
  },
  DISENO: { DISENO: GESTIONA, REDES_SOCIALES: SOLO_VER, CALENDARIO: GESTIONA },
  AUDIOVISUAL: { AUDIOVISUAL: GESTIONA, REDES_SOCIALES: SOLO_VER, CALENDARIO: GESTIONA },
  REDES: {
    REDES_SOCIALES: GESTIONA,
    DISENO: F(true, true), // puede ver y solicitar piezas, no editar el tablero de Diseño
    AUDIOVISUAL: SOLO_VER, // ve los videos (y sus enlaces) que le mandan para publicar
    CALENDARIO: GESTIONA,
  },
  MARKETING: { MARKETING: GESTIONA, REDES_SOCIALES: SOLO_VER, CALENDARIO: GESTIONA, VENTAS: SOLO_VER },
  RRHH: { RRHH: GESTIONA, CALENDARIO: GESTIONA },
  VENTAS: { VENTAS: GESTIONA, CALENDARIO: GESTIONA, MARKETING: SOLO_VER },
  SEO: { SEO: TODO, CALENDARIO: GESTIONA },
};

export const SIN_PERMISOS: Flags = F(false);

/**
 * Aplica un cambio a un juego de permisos manteniendo la coherencia:
 * sin «ver» no hay crear/editar/eliminar, y activar cualquiera de estos enciende «ver».
 */
export function normalizeFlags(cur: Flags, patch: Partial<Flags>): Flags {
  const next: Flags = { ...cur, ...patch };
  if (!next.puede_ver) return F(false);
  if (patch.puede_crear || patch.puede_editar || patch.puede_eliminar) next.puede_ver = true;
  return next;
}

export function flagsFor(rol: Rol, modulo: Modulo): Flags {
  return PERMISOS_POR_ROL[rol][modulo] ?? SIN_PERMISOS;
}

// ── Áreas adicionales (migración 0024) ──────────────────────────────────────

/** Cuántas áreas adicionales puede llevar una persona (además de la principal). */
export const MAX_AREAS_EXTRA = 3;

/** Áreas que se pueden dar como adicionales (todas menos Dirección General). */
export const ROLES_ADICIONABLES: Rol[] = ['SISTEMAS', 'DISENO', 'AUDIOVISUAL', 'REDES', 'MARKETING', 'RRHH', 'VENTAS', 'SEO'];

type ConAreas = Pick<Profile, 'rol_principal'> & { roles_extra?: Rol[] | null };

/** Las áreas de una persona: la principal primero y luego las adicionales (sin repetir). */
export function rolesDe(p: ConAreas | null | undefined): Rol[] {
  if (!p) return [];
  const extras = (p.roles_extra ?? []).filter((r, i, a) => r !== p.rol_principal && a.indexOf(r) === i);
  return [p.rol_principal, ...extras];
}

/** ¿La persona lleva esta área, como principal o como adicional? */
export const tieneRol = (p: ConAreas | null | undefined, rol: Rol): boolean => rolesDe(p).includes(rol);

/** ¿La base de datos ya trae las áreas adicionales? (Sin la migración 0024 el campo no existe.) */
export const soportaAreasExtra = (p: object | null | undefined): boolean => !!p && 'roles_extra' in p;

/** Los permisos de cada módulo que dan, juntas, estas áreas: la unión de los de cada una (espejo de `aplicar_permisos_por_defecto`). */
export function permisosDeRoles(roles: Rol[]): Partial<Record<Modulo, Flags>> {
  const out: Partial<Record<Modulo, Flags>> = {};
  for (const rol of roles) {
    for (const [m, f] of Object.entries(PERMISOS_POR_ROL[rol]) as [Modulo, Flags][]) {
      const cur = out[m];
      out[m] = cur
        ? { puede_ver: cur.puede_ver || f.puede_ver, puede_crear: cur.puede_crear || f.puede_crear, puede_editar: cur.puede_editar || f.puede_editar, puede_eliminar: cur.puede_eliminar || f.puede_eliminar }
        : { ...f };
    }
  }
  return out;
}

/**
 * Suma lo que dan unas áreas nuevas a los permisos que la persona ya tiene, sin bajar nada: un permiso que Dirección
 * General le dio a mano se conserva (espejo de `permisos_sumar_areas`).
 */
export function permisosAlSumarAreas(actuales: Partial<Record<Modulo, Flags>>, nuevas: Rol[]): Partial<Record<Modulo, Flags>> {
  const suma = permisosDeRoles(nuevas);
  const out: Partial<Record<Modulo, Flags>> = { ...actuales };
  for (const [m, f] of Object.entries(suma) as [Modulo, Flags][]) {
    const cur = out[m];
    out[m] = cur
      ? { puede_ver: cur.puede_ver || f.puede_ver, puede_crear: cur.puede_crear || f.puede_crear, puede_editar: cur.puede_editar || f.puede_editar, puede_eliminar: cur.puede_eliminar || f.puede_eliminar }
      : f;
  }
  return out;
}

/** Valida una lista de áreas adicionales para una persona; devuelve el mensaje de lo que está mal o `null`. */
export function validarAreasExtra(rolPrincipal: Rol, extras: Rol[]): string | null {
  if (extras.some((r) => !ROLES_ADICIONABLES.includes(r))) return 'Hay un área adicional que no existe.';
  if (rolPrincipal === 'CEO' && extras.length > 0) return 'Dirección General no lleva áreas adicionales.';
  if (extras.includes(rolPrincipal)) return 'El área principal no puede repetirse como adicional.';
  if (new Set(extras).size > MAX_AREAS_EXTRA) return `Una persona puede llevar hasta ${MAX_AREAS_EXTRA} áreas adicionales.`;
  return null;
}

const KEY: Record<Accion, keyof Flags> = {
  ver: 'puede_ver',
  crear: 'puede_crear',
  editar: 'puede_editar',
  eliminar: 'puede_eliminar',
};

export function isCeo(profile: Profile | null | undefined): boolean {
  return !!profile && profile.activo && profile.rol_principal === 'CEO';
}

export function canDo(
  profile: Profile | null | undefined,
  perms: ModulePermission[],
  modulo: Modulo,
  accion: Accion,
): boolean {
  if (!profile || !profile.activo) return false;
  if (profile.rol_principal === 'CEO') return true;
  const p = perms.find((x) => x.user_id === profile.id && x.modulo === modulo);
  return !!p && p[KEY[accion]];
}

/** Regla de acceso de un ítem de menú / ruta. */
export interface AccessRule {
  /** Módulo cuyo `puede_ver` se exige. Sin él: cualquier usuario activo. */
  modulo?: Modulo;
  /** Solo Dirección General. */
  ceoOnly?: boolean;
  /** Todas las cuentas activas menos Dirección General (lo que es personal del equipo, como «Mi jornada»). */
  noCeo?: boolean;
}

export function canAccess(
  profile: Profile | null | undefined,
  perms: ModulePermission[],
  rule: AccessRule,
): boolean {
  if (!profile || !profile.activo) return false;
  if (rule.ceoOnly) return isCeo(profile);
  if (rule.noCeo && isCeo(profile)) return false;
  if (rule.modulo) return canDo(profile, perms, rule.modulo, 'ver');
  return true;
}

// ── Fechas que manda Dirección General (espejo de `trg_tasks_fechas_guard`, 0013) ──

export const MENSAJE_FECHA_DE_DIRECCION = 'La fecha de esta tarea la fijó Dirección General. Deja un comentario para pedir el cambio.';

type TareaConFechas = Pick<Task, 'plan_id' | 'fecha_de_direccion' | 'creado_por'>;

/** La tarea salió de un calendario en preparación, la creó un CEO o un CEO fijó su fecha. */
export function fechaDeDireccion(task: TareaConFechas, perfiles: Profile[]): boolean {
  return !!task.plan_id || !!task.fecha_de_direccion || perfiles.some((p) => p.id === task.creado_por && p.rol_principal === 'CEO');
}

/** El permiso de editar el tablero se comprueba aparte. */
export function puedeCambiarFechas(profile: Profile | null | undefined, task: TareaConFechas, perfiles: Profile[]): boolean {
  return isCeo(profile) || !fechaDeDireccion(task, perfiles);
}

/** ¿El cambio mueve alguna fecha de la tarea? Reenviar el mismo instante no cuenta. */
export function cambiaFechas(task: Pick<Task, 'fecha_inicio' | 'fecha_limite'>, patch: TaskPatch): boolean {
  const instante = (v: string | null | undefined) => (v ? new Date(v).getTime() : null);
  return (['fecha_inicio', 'fecha_limite'] as const).some((k) => patch[k] !== undefined && instante(patch[k]) !== instante(task[k]));
}

// ── Aprobar un diseño o un video es de Dirección General (espejo de `trg_tasks_aprobacion_guard`, 0018 y 0025) ──

export const MENSAJE_APROBACION_DE_DIRECCION = 'Solo Dirección General aprueba un diseño o un video, o le quita la aprobación.';

type TareaConEstado = Pick<Task, 'area' | 'estado'>;

/** Las áreas cuyo trabajo aprueba Dirección General. */
export const conAprobacionDeDireccion = (area: Task['area']): boolean => area === 'DISENO' || area === 'AUDIOVISUAL';

const aprobadoPorDireccion = (t: TareaConEstado | null) => !!t && conAprobacionDeDireccion(t.area) && t.estado === 'APROBADO';

/** ¿El cambio pone o quita la aprobación de un diseño o video? `antes` es `null` al crear. Sistemas cierra sus propias tareas. */
export function cambiaAprobacion(antes: TareaConEstado | null, despues: TareaConEstado): boolean {
  return aprobadoPorDireccion(antes) !== aprobadoPorDireccion(despues);
}

// ── Visibilidad de eventos del calendario (§3.3) ────────────────────────────

/**
 * ¿Puede este usuario ver el evento?
 *  - CEO: todo.   - Creador: siempre.   - GLOBAL: todos.
 *  - AREA: hay una fila de acceso con su rol (o con su usuario).
 *  - PRIVADO: hay una fila de acceso con su usuario.
 */
export function canSeeEvent(
  profile: Profile | null | undefined,
  event: CalendarEvent,
  access: CalendarEventAccess[],
): boolean {
  if (!profile || !profile.activo) return false;
  if (isCeo(profile) || event.creado_por === profile.id) return true;
  if (event.visibilidad === 'GLOBAL') return true;
  const rows = access.filter((a) => a.event_id === event.id);
  if (event.visibilidad === 'AREA') {
    return rows.some((a) => a.user_id === profile.id || (!!a.rol_permitido && tieneRol(profile, a.rol_permitido)));
  }
  return rows.some((a) => a.user_id === profile.id);
}

export function canEditEvent(
  profile: Profile | null | undefined,
  event: CalendarEvent,
  access: CalendarEventAccess[],
): boolean {
  if (!profile || !profile.activo) return false;
  if (isCeo(profile) || event.creado_por === profile.id) return true;
  return access.some(
    (a) =>
      a.event_id === event.id &&
      a.nivel_acceso === 'EDICION' &&
      (a.user_id === profile.id || (!!a.rol_permitido && tieneRol(profile, a.rol_permitido))),
  );
}
