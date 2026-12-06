import { addDays, parseDia, startOfDay, toDateInput } from '@/lib/format';
import type { Campaign, CampanaEstado, CanalPauta, MarketingMetric, NewUtmLink } from '@/types/domain';

/**
 * Reglas del módulo de Marketing. Son las MISMAS que aplican los triggers de Postgres
 * (supabase/migrations/0002_hub_marketing.sql): aquí sirven para pintar la interfaz y
 * emular la base en modo demo; la barrera real es la base de datos.
 */

// ── Aprobación de presupuesto: máquina de estados ───────────────────────────

/** Lo que puede hacer quien edita Marketing. */
const EDITOR: Record<CampanaEstado, CampanaEstado[]> = {
  BORRADOR: ['PENDIENTE_APROBACION'],
  PENDIENTE_APROBACION: ['BORRADOR'], // retirar la solicitud
  APROBADA: ['ACTIVA', 'BORRADOR'], // volver a borrador exige nueva aprobación
  RECHAZADA: ['BORRADOR'],
  ACTIVA: ['PAUSADA', 'FINALIZADA'],
  PAUSADA: ['ACTIVA', 'FINALIZADA'],
  FINALIZADA: [],
};

/** Lo que solo puede hacer Dirección General (aprobación ejecutiva del presupuesto). */
const SOLO_CEO: Record<CampanaEstado, CampanaEstado[]> = {
  BORRADOR: ['APROBADA'], // la dirección puede aprobar sin pasar por la cola
  PENDIENTE_APROBACION: ['APROBADA', 'RECHAZADA'],
  APROBADA: [],
  RECHAZADA: [],
  ACTIVA: [],
  PAUSADA: [],
  FINALIZADA: [],
};

export function transicionesPermitidas(desde: CampanaEstado, o: { esCeo: boolean; puedeEditar: boolean }): CampanaEstado[] {
  const out: CampanaEstado[] = [];
  if (o.puedeEditar || o.esCeo) out.push(...EDITOR[desde]);
  if (o.esCeo) out.push(...SOLO_CEO[desde]);
  return out;
}

export const esDecision = (a: CampanaEstado) => a === 'APROBADA' || a === 'RECHAZADA';

/** Estados en los que aún se puede cambiar lo «estructural» (canal, objetivo, código UTM). */
export const ES_BORRADOR_O_RECHAZADA = (e: CampanaEstado) => e === 'BORRADOR' || e === 'RECHAZADA';

/** El presupuesto de una campaña ya aprobada solo lo cambia Dirección General. */
export const puedeCambiarPresupuesto = (e: CampanaEstado, esCeo: boolean) => esCeo || ES_BORRADOR_O_RECHAZADA(e);

/** ¿Se puede registrar gasto/resultados? Nunca en campañas que nadie aprobó o lanzó. */
export const aceptaMetricas = (e: CampanaEstado) => e === 'ACTIVA' || e === 'PAUSADA' || e === 'FINALIZADA';

// ── Métricas ────────────────────────────────────────────────────────────────

export interface Totales {
  gasto: number;
  impresiones: number;
  clics: number;
  leads: number;
  conversiones: number;
  ingresos: number;
}

export const CERO: Totales = { gasto: 0, impresiones: 0, clics: 0, leads: 0, conversiones: 0, ingresos: 0 };

export function sumar(ms: Pick<MarketingMetric, keyof Totales>[]): Totales {
  const t = { ...CERO };
  for (const m of ms) {
    t.gasto += m.gasto;
    t.impresiones += m.impresiones;
    t.clics += m.clics;
    t.leads += m.leads;
    t.conversiones += m.conversiones;
    t.ingresos += m.ingresos;
  }
  return t;
}

const div = (a: number, b: number): number | null => (b > 0 ? a / b : null);

export interface Ratios {
  /** Clics / impresiones. */
  ctr: number | null;
  /** Costo por clic. */
  cpc: number | null;
  /** Costo por lead (postulante o prospecto). */
  cpl: number | null;
  /** Costo por adquisición: gasto / conversiones. */
  cpa: number | null;
  /** Retorno del gasto publicitario: ingresos atribuidos / gasto. */
  roas: number | null;
  /** Leads / clics. */
  clicALead: number | null;
  /** Conversiones / leads. */
  leadAConversion: number | null;
}

export function ratios(t: Totales): Ratios {
  return {
    ctr: div(t.clics, t.impresiones),
    cpc: div(t.gasto, t.clics),
    cpl: div(t.gasto, t.leads),
    cpa: div(t.gasto, t.conversiones),
    roas: t.ingresos > 0 ? div(t.ingresos, t.gasto) : null,
    clicALead: div(t.leads, t.clics),
    leadAConversion: div(t.conversiones, t.leads),
  };
}

/** Agrupa métricas por campaña. */
export function porCampana(ms: MarketingMetric[]): Map<string, MarketingMetric[]> {
  const out = new Map<string, MarketingMetric[]>();
  for (const m of ms) {
    const arr = out.get(m.campaign_id);
    if (arr) arr.push(m);
    else out.set(m.campaign_id, [m]);
  }
  return out;
}

// ── Periodos y presupuesto ──────────────────────────────────────────────────

/** Primer día del mes de `d` como `YYYY-MM-01`. */
export function periodoDe(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

/** Suma `n` meses a un periodo `YYYY-MM-01`. */
export function sumarMeses(periodo: string, n: number): string {
  const d = parseDia(periodo);
  return periodoDe(new Date(d.getFullYear(), d.getMonth() + n, 1));
}

export const enPeriodo = (fecha: string, periodo: string) => fecha.slice(0, 7) === periodo.slice(0, 7);

export type NivelPresupuesto = 'sin' | 'ok' | 'cerca' | 'excedido';

/** Semáforo de un presupuesto: <80 % bien, 80–100 % cerca, >100 % excedido. */
export function nivelPresupuesto(gastado: number, asignado: number): NivelPresupuesto {
  if (asignado <= 0) return gastado > 0 ? 'excedido' : 'sin';
  const p = gastado / asignado;
  if (p > 1) return 'excedido';
  if (p >= 0.8) return 'cerca';
  return 'ok';
}

/** Estados cuyo presupuesto ya está «apartado» del presupuesto mensual del canal. */
export const ESTADOS_COMPROMETIDOS: readonly CampanaEstado[] = ['APROBADA', 'ACTIVA', 'PAUSADA', 'FINALIZADA'];

const diasDelMes = (periodo: string) => {
  const d = parseDia(periodo);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
};

/** Días de la campaña que caen dentro del mes `periodo` (`YYYY-MM-01`). */
export function diasEnMes(c: Pick<Campaign, 'fecha_inicio' | 'fecha_fin'>, periodo: string): number {
  const ini = parseDia(c.fecha_inicio);
  const fin = parseDia(c.fecha_fin);
  const mIni = parseDia(periodo);
  const mFin = new Date(mIni.getFullYear(), mIni.getMonth(), diasDelMes(periodo));
  const a = ini > mIni ? ini : mIni;
  const b = fin < mFin ? fin : mFin;
  return b >= a ? diasInclusivos(a, b) : 0;
}

/** Meses (`YYYY-MM-01`) que toca una campaña. */
export function mesesDeCampana(c: Pick<Campaign, 'fecha_inicio' | 'fecha_fin'>): string[] {
  const out: string[] = [];
  let p = `${c.fecha_inicio.slice(0, 7)}-01`;
  const ultimo = `${c.fecha_fin.slice(0, 7)}-01`;
  while (p <= ultimo && out.length < 36) {
    out.push(p);
    p = sumarMeses(p, 1);
  }
  return out;
}

/** Parte del presupuesto de una campaña que corresponde a un mes (reparto lineal por días). */
export function presupuestoEnMes(c: Pick<Campaign, 'fecha_inicio' | 'fecha_fin' | 'presupuesto'>, periodo: string): number {
  const total = Math.max(diasInclusivos(parseDia(c.fecha_inicio), parseDia(c.fecha_fin)), 1);
  return (c.presupuesto * diasEnMes(c, periodo)) / total;
}

/** Presupuesto de campañas de un canal que cae en un mes, para los estados indicados. */
export function comprometidoEnMes(
  campanas: Pick<Campaign, 'canal' | 'estado' | 'fecha_inicio' | 'fecha_fin' | 'presupuesto'>[],
  canal: CanalPauta,
  periodo: string,
  estados: readonly CampanaEstado[] = ESTADOS_COMPROMETIDOS,
): number {
  return campanas.filter((c) => c.canal === canal && estados.includes(c.estado)).reduce((s, c) => s + presupuestoEnMes(c, periodo), 0);
}

/** Días del calendario entre dos fechas, ambas incluidas. */
export function diasInclusivos(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000) + 1;
}

export interface Ritmo {
  pctTiempo: number;
  pctGasto: number;
  tono: 'ok' | 'rapido' | 'lento';
  etiqueta: string;
}

/** Compara lo gastado con el tiempo transcurrido de la campaña (¿gasta al ritmo previsto?). */
export function ritmoCampana(c: Pick<Campaign, 'fecha_inicio' | 'fecha_fin' | 'presupuesto'>, gastado: number, hoy = new Date()): Ritmo {
  const ini = parseDia(c.fecha_inicio);
  const fin = parseDia(c.fecha_fin);
  const total = Math.max(diasInclusivos(ini, fin), 1);
  const transcurridos = Math.min(Math.max(diasInclusivos(ini, hoy), 0), total);
  const pctTiempo = transcurridos / total;
  const pctGasto = c.presupuesto > 0 ? gastado / c.presupuesto : 0;
  const desvio = pctGasto - pctTiempo;
  if (desvio > 0.15) return { pctTiempo, pctGasto, tono: 'rapido', etiqueta: 'Gasta más rápido de lo previsto' };
  if (desvio < -0.2) return { pctTiempo, pctGasto, tono: 'lento', etiqueta: 'Gasta más lento de lo previsto' };
  return { pctTiempo, pctGasto, tono: 'ok', etiqueta: 'Gasto en ritmo' };
}

// ── Enlaces UTM ─────────────────────────────────────────────────────────────

/** Códigos UTM: minúsculas, números, guion y guion bajo (así «Meta» y «meta» no se cuentan aparte). */
export const UTM_RE = /^[a-z0-9][a-z0-9_-]*$/;

export function slugUtm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}

/** Propuesta de `utm_campaign`: nombre + año-mes de inicio (p. ej. `reclutamiento-vendedores-2026-12`). */
export function codigoUtmSugerido(nombre: string, fechaInicio: string): string {
  const base = slugUtm(nombre) || 'campana';
  return `${base}-${fechaInicio.slice(0, 7)}`;
}

/** Origen y medio habituales de cada canal de pauta. */
export const UTM_POR_CANAL: Record<CanalPauta, { source: string; medium: string }> = {
  META_ADS: { source: 'meta', medium: 'paid_social' },
  TIKTOK_ADS: { source: 'tiktok', medium: 'paid_social' },
  GOOGLE_ADS: { source: 'google', medium: 'cpc' },
};

export type UtmInput = Pick<NewUtmLink, 'url_destino' | 'utm_source' | 'utm_medium' | 'utm_campaign' | 'utm_content' | 'utm_term'>;

/** URL final con los parámetros UTM; `null` si el destino no es una URL http(s) válida. */
export function buildUtmUrl(l: UtmInput): string | null {
  const raw = l.url_destino.trim();
  if (!raw) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const set = (k: string, v: string | null | undefined) => {
      if (v && v.trim()) u.searchParams.set(k, v.trim());
    };
    set('utm_source', l.utm_source);
    set('utm_medium', l.utm_medium);
    set('utm_campaign', l.utm_campaign);
    set('utm_content', l.utm_content);
    set('utm_term', l.utm_term);
    return u.toString();
  } catch {
    return null;
  }
}

/** Mensaje de error de un enlace UTM, o `null` si está bien. */
export function validarUtm(l: UtmInput): string | null {
  if (!buildUtmUrl(l)) return 'La URL de destino no es válida (debe empezar por http:// o https://).';
  if (!UTM_RE.test(l.utm_source)) return 'El origen (utm_source) solo admite minúsculas, números, guion y guion bajo.';
  if (!UTM_RE.test(l.utm_medium)) return 'El medio (utm_medium) solo admite minúsculas, números, guion y guion bajo.';
  if (!UTM_RE.test(l.utm_campaign)) return 'El código de campaña solo admite minúsculas, números, guion y guion bajo.';
  for (const [k, v] of [['contenido', l.utm_content], ['término', l.utm_term]] as const) {
    if (v && !UTM_RE.test(v)) return `El ${k} solo admite minúsculas, números, guion y guion bajo.`;
  }
  return null;
}

/** Llave de unicidad de un enlace (la misma que el índice único de la base). */
export const llaveUtm = (l: UtmInput) =>
  [l.url_destino.trim().toLowerCase(), l.utm_source, l.utm_medium, l.utm_campaign, l.utm_content ?? '', l.utm_term ?? ''].join('|');

// ── Validación de formularios ───────────────────────────────────────────────

export function validarCampana(c: {
  nombre: string;
  presupuesto: number;
  fecha_inicio: string;
  fecha_fin: string;
  utm_campaign: string;
}): string | null {
  if (!c.nombre.trim()) return 'Ponle un nombre a la campaña.';
  if (!Number.isFinite(c.presupuesto) || c.presupuesto <= 0) return 'El presupuesto debe ser mayor que cero.';
  if (!c.fecha_inicio || !c.fecha_fin) return 'Indica las fechas de inicio y fin.';
  if (c.fecha_fin < c.fecha_inicio) return 'La fecha de fin no puede ser anterior a la de inicio.';
  if (!UTM_RE.test(c.utm_campaign)) return 'El código UTM solo admite minúsculas, números, guion y guion bajo.';
  return null;
}

export type MetricaInput = Pick<MarketingMetric, 'fecha' | keyof Totales>;

export function validarMetrica(m: MetricaInput): string | null {
  if (!m.fecha) return 'Indica la fecha.';
  for (const k of ['gasto', 'impresiones', 'clics', 'leads', 'conversiones', 'ingresos'] as const) {
    if (!Number.isFinite(m[k]) || m[k] < 0) return 'Los valores no pueden ser negativos.';
  }
  if (m.clics > m.impresiones) return 'Los clics no pueden superar a las impresiones.';
  return null;
}

/** Rango `[desde, hasta]` en `YYYY-MM-DD` de los últimos `n` días terminando hoy. */
export function ultimosDias(n: number, hoy = new Date()): { desde: string; hasta: string } {
  return { desde: toDateInput(addDays(hoy, -(n - 1))), hasta: toDateInput(hoy) };
}

/** Todos los días `YYYY-MM-DD` de un rango, ambos incluidos. */
export function diasDeRango(desde: string, hasta: string): string[] {
  const out: string[] = [];
  const fin = parseDia(hasta);
  for (let d = parseDia(desde); d <= fin && out.length < 800; d = addDays(d, 1)) out.push(toDateInput(d));
  return out;
}

/** Cuántos días hacia atrás se le recuerda a Marketing que cargue resultados (más viejo que eso ya no se persigue). */
export const DIAS_RECORDATORIO_METRICAS = 7;

/**
 * Los días (`YYYY-MM-DD`, del más viejo al más reciente) en que una campaña en curso todavía no tiene resultados cargados.
 *
 * Los resultados se copian a mano del administrador de anuncios, y un día no está completo hasta que termina: por eso se
 * recuerda desde AYER (nunca hoy) hacia atrás, sin salirse de las fechas de la campaña ni de la ventana de `atras` días.
 * Solo cuentan las campañas ACTIVA (una pausada o finalizada ya no genera gasto que registrar).
 */
export function diasSinResultados(c: Pick<Campaign, 'estado' | 'fecha_inicio' | 'fecha_fin'>, ms: Pick<MarketingMetric, 'fecha'>[], hoy = new Date(), atras = DIAS_RECORDATORIO_METRICAS): string[] {
  if (c.estado !== 'ACTIVA') return [];
  const ayer = toDateInput(addDays(startOfDay(hoy), -1));
  const hasta = ayer < c.fecha_fin ? ayer : c.fecha_fin;
  const ventana = toDateInput(addDays(startOfDay(hoy), -atras));
  const desde = ventana > c.fecha_inicio ? ventana : c.fecha_inicio;
  if (desde > hasta) return [];
  const cargados = new Set(ms.map((m) => m.fecha));
  return diasDeRango(desde, hasta).filter((d) => !cargados.has(d));
}

/** Variación porcentual frente a un periodo anterior (`null` si no hay base de comparación). */
export const variacion = (actual: number | null, previo: number | null): number | null =>
  actual == null || previo == null || previo === 0 ? null : (actual - previo) / previo;
