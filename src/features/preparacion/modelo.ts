import type { CalItem } from '@/features/calendario/calendarModel';
import { AREA_PLAN_LABEL, TIPO_EVENTO_DE_AREA } from '@/lib/planes';
import { PLAN_COLOR_STYLE } from '@/lib/styles';
import type { CalPlan, CalPlanItem } from '@/types/domain';

/**
 * Lógica pura de la pantalla «Preparación»: qué calendarios se ven superpuestos y cómo se vuelven elementos del calendario
 * mensual. Las reglas de los calendarios (estados, envío…) están en `lib/planes.ts`.
 */

/** Las actividades de los calendarios que se ven, como elementos del calendario mensual (cada calendario con el color de su capa). */
export function itemsDeCapas(planes: CalPlan[], actividades: CalPlanItem[], visibles: ReadonlySet<string>): CalItem[] {
  const porId = new Map(planes.map((p) => [p.id, p]));
  const out: CalItem[] = [];
  for (const a of actividades) {
    if (!visibles.has(a.plan_id)) continue;
    const plan = porId.get(a.plan_id);
    if (!plan) continue;
    out.push({
      key: `pl-${a.id}`,
      titulo: a.titulo,
      inicio: new Date(a.fecha_inicio),
      fin: new Date(a.fecha_fin),
      tipo: TIPO_EVENTO_DE_AREA[plan.area],
      origen: 'plan',
      refId: a.id,
      sub: `${plan.nombre} · ${AREA_PLAN_LABEL[plan.area]}`,
      barra: PLAN_COLOR_STYLE[plan.color % PLAN_COLOR_STYLE.length].bar,
      atenuado: plan.estado === 'ENVIADO',
    });
  }
  return out.sort((x, y) => x.inicio.getTime() - y.inicio.getTime());
}

/**
 * Qué calendarios se ven: el que se está trabajando siempre, más los que la persona encendió. Lo que ya no existe se ignora
 * (un calendario borrado no deja un id colgado).
 */
export function capasVisibles(planes: Pick<CalPlan, 'id'>[], encendidos: string[], activoId: string | null): Set<string> {
  const existen = new Set(planes.map((p) => p.id));
  const out = new Set(encendidos.filter((id) => existen.has(id)));
  if (activoId && existen.has(activoId)) out.add(activoId);
  return out;
}

// ── Capas encendidas, por persona (viven en el navegador) ───────────────────

const claveCapas = (userId: string) => `connexo-hub:planes-capas:${userId}`;

export function leerCapas(userId: string | undefined): string[] {
  if (!userId) return [];
  try {
    const crudo = localStorage.getItem(claveCapas(userId));
    const v: unknown = crudo ? JSON.parse(crudo) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 200) : [];
  } catch {
    return [];
  }
}

export function guardarCapas(userId: string | undefined, ids: string[]): void {
  if (!userId) return;
  try {
    localStorage.setItem(claveCapas(userId), JSON.stringify(ids.slice(0, 200)));
  } catch {
    /* sin almacenamiento: las capas se pierden al recargar, nada más */
  }
}
