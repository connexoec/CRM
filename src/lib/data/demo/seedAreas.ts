import { PRIVACIDAD_VERSION } from '@/lib/privacidad';
import { permisosDeRoles } from '@/lib/permissions';
import { ZONA_ECUADOR, patronLaboral, periodoActualEn } from '@/lib/jornada';
import type { Flags, Modulo, ModulePermission, PrivacyAcceptance, Profile, WorkSchedule, WorkSession } from '@/types/domain';

/** Lo que `ensureAreas` necesita de la base de la demo (sin importar `DemoDB`, para no crear un ciclo). */
export interface BaseConAreas {
  profiles: Profile[];
  permissions: ModulePermission[];
  aceptaciones?: PrivacyAcceptance[];
  horarios?: WorkSchedule[];
  sesiones?: WorkSession[];
}

/**
 * Áreas adicionales (migración 0024). Pone a una demo ya guardada al día sin subir `DEMO_VERSION`:
 *  - cada persona recibe `roles_extra: []`, y cada horario y jornada, su área (la principal de su dueña o dueño);
 *  - **una sola vez** (al hacer esa actualización) la persona de Diseño de ejemplo recibe SEO como área adicional,
 *    con su horario de SEO de 18:00 a 20:00 (después de Diseño), para ver cómo se ve alguien con dos áreas.
 * Devuelve `true` si cambió algo.
 */
export function ensureAreas(db: BaseConAreas): boolean {
  if (db.profiles.every((p) => 'roles_extra' in p)) return false;
  for (const p of db.profiles) if (!('roles_extra' in p)) p.roles_extra = [];
  const principal = new Map(db.profiles.map((p) => [p.id, p.rol_principal]));
  for (const h of db.horarios ?? []) if (!h.area) h.area = principal.get(h.user_id) ?? 'SISTEMAS';
  for (const s of db.sesiones ?? []) if (!s.area) s.area = principal.get(s.user_id);

  const dis = db.profiles.find((p) => p.id === 'u-dis' && p.activo && p.rol_principal === 'DISENO');
  if (dis) {
    dis.roles_extra = ['SEO'];
    // Suma lo que da SEO sin bajar nada (misma regla que al agregar un área desde «Equipo y permisos»).
    for (const [modulo, f] of Object.entries(permisosDeRoles(['SEO'])) as [Modulo, Flags][]) {
      const cur = db.permissions.find((x) => x.user_id === dis.id && x.modulo === modulo);
      if (!cur) {
        db.permissions.push({ ...f, id: `perm-${dis.id}-${modulo}-seo`, user_id: dis.id, modulo });
      } else {
        cur.puede_ver ||= f.puede_ver;
        cur.puede_crear ||= f.puede_crear;
        cur.puede_editar ||= f.puede_editar;
        cur.puede_eliminar ||= f.puede_eliminar;
      }
    }
    if (db.horarios && !db.horarios.some((h) => h.user_id === dis.id && h.area === 'SEO')) {
      const periodo = periodoActualEn(Date.now(), ZONA_ECUADOR);
      const ahora = new Date().toISOString();
      db.horarios.push({
        id: `hs-${dis.id}-${periodo}-seo`,
        user_id: dis.id,
        area: 'SEO',
        periodo,
        zona_horaria: ZONA_ECUADOR,
        patron: patronLaboral('18:00', '20:00'),
        excepciones: [],
        desde: periodo,
        cambios: 0,
        creado_en: ahora,
        actualizado_en: ahora,
      });
    }
    if (db.aceptaciones && !db.aceptaciones.some((a) => a.user_id === dis.id)) {
      db.aceptaciones.push({ id: `pa-${dis.id}`, user_id: dis.id, version: PRIVACIDAD_VERSION, aceptada_en: new Date(Date.now() - 20 * 86_400_000).toISOString() });
    }
  }
  return true;
}
