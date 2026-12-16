const LOCALE = 'es-EC';

const dayMonth = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });
const dayMonthYear = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
const weekdayLong = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const monthYear = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
const time = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false });

const monthOnly = new Intl.DateTimeFormat(LOCALE, { month: 'long' });
const monthShortYear = new Intl.DateTimeFormat(LOCALE, { month: 'short', year: '2-digit' });

export const fmtDay = (iso: string | Date) => dayMonth.format(new Date(iso)).replace('.', '');
export const fmtDate = (iso: string | Date) => dayMonthYear.format(new Date(iso)).replace(/\./g, '');
export const fmtWeekdayLong = (d: Date) => capitalize(weekdayLong.format(d));
export const fmtMonthYear = (d: Date) => capitalize(monthYear.format(d));
export const fmtTime = (iso: string | Date) => time.format(new Date(iso));
/** «Diciembre» (solo el mes). */
export const fmtMes = (d: Date) => capitalize(monthOnly.format(d));
/** «Dic 26». */
export const fmtMesCorto = (d: Date) => capitalize(monthShortYear.format(d).replace(/\./g, ''));

// ── Números ──────────────────────────────────────────────────────────────────

const usd0 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int0 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 });
const pct1 = new Intl.NumberFormat(LOCALE, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct0 = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 0 });

/** Dólares. Con `cents` muestra centavos (costos unitarios como CPA); sin él, enteros. */
export const fmtUsd = (n: number, cents = false) => (cents ? usd2 : usd0).format(n);
export const fmtInt = (n: number) => int0.format(n);
/** 1.234 → «1.234»; 1.234.567 → «1,2 M» (para ejes y espacios chicos). */
export const fmtCompact = (n: number) => (Math.abs(n) >= 10_000 ? compact.format(n) : int0.format(n));
/** Proporción 0–1 → «12,3 %». */
export const fmtPct = (p: number, decimals: 0 | 1 = 1) => (decimals === 0 ? pct0 : pct1).format(p).replace(/\s?%/, ' %');
/** Multiplicador (ROAS): «3,4×». */
export const fmtX = (n: number) => `${n.toFixed(1).replace('.', ',')}×`;

/** `YYYY-MM-DD` → fecha local a medianoche (sin el desfase de zona horaria de `new Date('YYYY-MM-DD')`). */
export function parseDia(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

// ── Fechas locales (sin sorpresas de zona horaria) ───────────────────────────

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Lunes de la semana de `d` (la agenda de Connexo arranca en lunes). */
export function startOfWeek(d: Date): Date {
  const x = startOfDay(d);
  const dow = (x.getDay() + 6) % 7; // lunes = 0
  return addDays(x, -dow);
}

/** `YYYY-MM-DD` en hora local, para `<input type="date">`. */
export function toDateInput(iso: string | Date | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** `YYYY-MM-DDTHH:mm` en hora local, para `<input type="datetime-local">`. */
export function toDateTimeInput(iso: string | Date | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${toDateInput(d)}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Fecha límite → texto relativo y tono. */
export function deadlineInfo(iso: string | null): { label: string; tone: 'late' | 'soon' | 'ok' | 'none' } {
  if (!iso) return { label: 'Sin fecha', tone: 'none' };
  const today = startOfDay(new Date());
  const due = startOfDay(new Date(iso));
  const diff = Math.round((due.getTime() - today.getTime()) / 86_400_000);
  if (diff < 0) return { label: `Vencida hace ${-diff} d`, tone: 'late' };
  // El día de la entrega, pasada la hora ya está vencida (así lo cuentan los tableros en «Tareas vencidas»).
  if (diff === 0) return new Date(iso).getTime() < Date.now() ? { label: 'Venció hoy', tone: 'late' } : { label: 'Vence hoy', tone: 'soon' };
  if (diff === 1) return { label: 'Vence mañana', tone: 'soon' };
  if (diff <= 3) return { label: `En ${diff} días`, tone: 'soon' };
  return { label: fmtDay(due), tone: 'ok' };
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60_000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  if (d < 7) return `hace ${d} d`;
  return fmtDay(iso);
}
