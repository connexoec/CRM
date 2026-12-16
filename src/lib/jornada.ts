import type {
  DiaIso,
  EstadoActividad,
  ExcepcionDia,
  HorarioBase,
  NewWorkSchedule,
  PatronDia,
  Profile,
  Rol,
  WorkActivity,
  WorkSchedule,
  WorkSession,
} from '@/types/domain';
import { AREA_HORARIO_LABEL } from '@/lib/labels';
import { rolesDe } from '@/lib/permissions';

/**
 * Lógica pura de horarios y jornadas (sin React ni red). Las reglas con efecto —quién puede cambiar un horario,
 * cuántas veces, cuándo se cierra una jornada olvidada— viven TAMBIÉN en `supabase/migrations/0007_hub_jornadas.sql`
 * y en `demoRepo.ts`: si cambias una, cámbiala en los tres sitios.
 */

// ── Constantes ───────────────────────────────────────────────────────────────

/** Zona horaria de referencia de Connexo (Quito, sin horario de verano). */
export const ZONA_ECUADOR = 'America/Guayaquil';

/** Minutos sin tocar el Hub a partir de los cuales una persona pasa de ACTIVA a INACTIVA. */
export const IDLE_MS = 5 * 60_000;
/** Cada cuánto manda el Hub «sigo aquí» mientras la jornada está abierta. */
export const LATIDO_MS = 60_000;
/** Si pasa más que esto sin latido, la persona figura «sin señal» (y el hueco queda sin cubrir en la bitácora). */
export const SENAL_PERDIDA_MS = 150_000;
/** Una jornada abierta sin señal durante tanto se cierra sola, en el último momento con señal. */
export const CIERRE_SIN_SENAL_MS = 3 * 3_600_000;
/** El servidor ignora un latido del mismo estado que llegue antes de este margen. */
export const MIN_ENTRE_LATIDOS_MS = 20_000;
/** Minutos de gracia antes de contar una entrada como tardía. */
export const TOLERANCIA_TARDE_MIN = 10;

/** Dirección General no marca jornada (es quien la supervisa); todas las demás cuentas activas, sí. */
export const registraJornada = (p: Profile | null | undefined): boolean => !!p && p.activo && p.rol_principal !== 'CEO';

export const DIAS_SEMANA: { dia: DiaIso; largo: string; corto: string }[] = [
  { dia: 1, largo: 'Lunes', corto: 'Lun' },
  { dia: 2, largo: 'Martes', corto: 'Mar' },
  { dia: 3, largo: 'Miércoles', corto: 'Mié' },
  { dia: 4, largo: 'Jueves', corto: 'Jue' },
  { dia: 5, largo: 'Viernes', corto: 'Vie' },
  { dia: 6, largo: 'Sábado', corto: 'Sáb' },
  { dia: 7, largo: 'Domingo', corto: 'Dom' },
];

/** Zonas que se ofrecen primero (el resto sale de la lista completa del navegador). */
export const ZONAS_COMUNES: { zona: string; etiqueta: string }[] = [
  { zona: ZONA_ECUADOR, etiqueta: 'Ecuador (Quito)' },
  { zona: 'Europe/Rome', etiqueta: 'Italia (Roma)' },
  { zona: 'Europe/Madrid', etiqueta: 'España (Madrid)' },
  { zona: 'America/Bogota', etiqueta: 'Colombia (Bogotá)' },
  { zona: 'America/Lima', etiqueta: 'Perú (Lima)' },
  { zona: 'America/Mexico_City', etiqueta: 'México (Ciudad de México)' },
  { zona: 'America/Panama', etiqueta: 'Panamá' },
  { zona: 'America/Santiago', etiqueta: 'Chile (Santiago)' },
  { zona: 'America/Argentina/Buenos_Aires', etiqueta: 'Argentina (Buenos Aires)' },
  { zona: 'America/Sao_Paulo', etiqueta: 'Brasil (São Paulo)' },
  { zona: 'America/New_York', etiqueta: 'EE. UU. (Nueva York)' },
  { zona: 'America/Los_Angeles', etiqueta: 'EE. UU. (Los Ángeles)' },
  { zona: 'Europe/London', etiqueta: 'Reino Unido (Londres)' },
  { zona: 'Europe/Paris', etiqueta: 'Francia (París)' },
  { zona: 'Europe/Berlin', etiqueta: 'Alemania (Berlín)' },
  { zona: 'Europe/Lisbon', etiqueta: 'Portugal (Lisboa)' },
];

// ── Zonas horarias (sin librerías: Intl) ─────────────────────────────────────

const formateadores = new Map<string, Intl.DateTimeFormat>();

function fmtZona(zona: string): Intl.DateTimeFormat {
  let f = formateadores.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zona,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formateadores.set(zona, f);
  }
  return f;
}

/** ¿La zona existe? (`Intl` lanza RangeError con una zona desconocida). */
export function zonaValida(zona: string): boolean {
  if (!zona || zona.length > 64) return false;
  try {
    fmtZona(zona);
    return true;
  } catch {
    return false;
  }
}

/** Zona del navegador, o Ecuador si no se puede saber. */
export function zonaDelNavegador(): string {
  try {
    const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return z && zonaValida(z) ? z : ZONA_ECUADOR;
  } catch {
    return ZONA_ECUADOR;
  }
}

/** Todas las zonas que conoce el navegador (si no sabe listarlas, las comunes). */
export function todasLasZonas(): string[] {
  try {
    const f = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
    if (f) return f('timeZone');
  } catch {
    /* navegador antiguo */
  }
  return ZONAS_COMUNES.map((z) => z.zona);
}

interface Partes {
  y: number;
  m: number;
  d: number;
  h: number;
  mi: number;
  s: number;
}

function partes(ms: number, zona: string): Partes {
  const out: Partes = { y: 0, m: 0, d: 0, h: 0, mi: 0, s: 0 };
  for (const p of fmtZona(zona).formatToParts(new Date(ms))) {
    if (p.type === 'year') out.y = +p.value;
    else if (p.type === 'month') out.m = +p.value;
    else if (p.type === 'day') out.d = +p.value;
    else if (p.type === 'hour') out.h = +p.value % 24;
    else if (p.type === 'minute') out.mi = +p.value;
    else if (p.type === 'second') out.s = +p.value;
  }
  return out;
}

/** Diferencia (ms) entre la hora de pared de `zona` y UTC en el instante `ms` (Roma en invierno = +3 600 000). */
export function offsetMs(ms: number, zona: string): number {
  const p = partes(ms, zona);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** Fecha local (`YYYY-MM-DD`) de un instante en una zona. */
export function fechaLocal(ms: number, zona: string): string {
  const p = partes(ms, zona);
  return `${p.y}-${p2(p.m)}-${p2(p.d)}`;
}

/** Hora local («HH:MM») de un instante en una zona. */
export function horaLocal(ms: number, zona: string): string {
  const p = partes(ms, zona);
  return `${p2(p.h)}:${p2(p.mi)}`;
}

/** Instante (ms UTC) en que en `zona` son las `hhmm` del día `fecha`. Resuelve el cambio de horario de verano. */
export function localAUtc(fecha: string, hhmm: string, zona: string): number {
  const [y, m, d] = fecha.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const primera = guess - offsetMs(guess, zona);
  return guess - offsetMs(primera, zona);
}

/**
 * Pasa una hora de pared de una zona a otra. `dias` dice si cae en el día anterior (-1) o el siguiente (+1)
 * de la fecha de origen: «09:00 en Roma» es «03:00 en Quito», el mismo día; «22:00 en Quito» es «04:00 del día siguiente en Roma».
 */
export function convertirHora(fecha: string, hhmm: string, desde: string, hacia: string): { hora: string; dias: number } {
  const ms = localAUtc(fecha, hhmm, desde);
  const f = fechaLocal(ms, hacia);
  return { hora: horaLocal(ms, hacia), dias: Math.round((Date.parse(`${f}T00:00:00Z`) - Date.parse(`${fecha}T00:00:00Z`)) / 86_400_000) };
}

/** «UTC+1», «UTC−5», «UTC+5:30». */
export function etiquetaOffset(ms: number, zona: string): string {
  const min = Math.round(offsetMs(ms, zona) / 60_000);
  const signo = min < 0 ? '−' : '+';
  const a = Math.abs(min);
  const h = Math.floor(a / 60);
  const r = a % 60;
  return `UTC${signo}${h}${r ? `:${p2(r)}` : ''}`;
}

/** Nombre corto de una zona para la interfaz: «Italia (Roma)», o la ciudad si no está en la lista. */
export function etiquetaZona(zona: string): string {
  const c = ZONAS_COMUNES.find((z) => z.zona === zona);
  if (c) return c.etiqueta;
  return zona.split('/').pop()!.replace(/_/g, ' ');
}

/** «Roma» (solo la ciudad), para etiquetas pequeñas. */
export function ciudadDeZona(zona: string): string {
  const c = ZONAS_COMUNES.find((z) => z.zona === zona);
  const m = c?.etiqueta.match(/\(([^)]+)\)/);
  return m ? m[1] : zona.split('/').pop()!.replace(/_/g, ' ');
}

// ── Fechas calendario (`YYYY-MM-DD`, sin zona) ───────────────────────────────

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export const esFecha = (s: string): boolean => RE_FECHA.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const esHora = (s: string): boolean => RE_HORA.test(s);

export const minutosDe = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Día ISO (1 = lunes … 7 = domingo) de una fecha calendario. */
export function diaIsoDe(fecha: string): DiaIso {
  const d = new Date(`${fecha}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return (d === 0 ? 7 : d) as DiaIso;
}

export function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Primer día del mes de una fecha: `YYYY-MM-01`. */
export const periodoDeFecha = (fecha: string): string => `${fecha.slice(0, 7)}-01`;

/** `periodo` ± n meses (siempre `YYYY-MM-01`). */
export function sumarMeses(periodo: string, n: number): string {
  const [y, m] = periodo.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${p2((t % 12) + 1)}-01`;
}

/** Todas las fechas del mes de `periodo`. */
export function fechasDelMes(periodo: string): string[] {
  const [y, m] = periodo.split('-').map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${y}-${p2(m)}-${p2(i + 1)}`);
}

/** Mes en curso (`YYYY-MM-01`) en la hora de pared de `zona`. */
export const periodoActualEn = (ms: number, zona: string): string => periodoDeFecha(fechaLocal(ms, zona));

// ── Horarios ─────────────────────────────────────────────────────────────────

export const horarioVacio = (): Pick<HorarioBase, 'patron' | 'excepciones'> => ({
  patron: DIAS_SEMANA.map(({ dia }) => ({ dia, trabaja: false, inicio: '09:00', fin: '18:00' })),
  excepciones: [],
});

/** Lunes a viernes de 09:00 a 18:00: el punto de partida de quien arma su horario. */
export function patronLaboral(inicio = '09:00', fin = '18:00'): PatronDia[] {
  return DIAS_SEMANA.map(({ dia }) => ({ dia, trabaja: dia <= 5, inicio, fin }));
}

/** Mensaje de lo que está mal en un tramo, o `null` si está bien. */
function problemaTramo(t: { trabaja: boolean; inicio: string; fin: string }, nombre: string): string | null {
  if (typeof t.trabaja !== 'boolean') return `${nombre}: indica si se trabaja o no.`;
  if (!esHora(t.inicio) || !esHora(t.fin)) return `${nombre}: las horas deben ser HH:MM.`;
  if (t.trabaja && minutosDe(t.inicio) >= minutosDe(t.fin)) return `${nombre}: la hora de salida debe ser posterior a la de entrada (el horario no cruza la medianoche).`;
  return null;
}

/** Espejo de `jornada__validar_horario` (SQL). */
export function validarHorario(h: HorarioBase, periodo: string): string | null {
  if (!zonaValida(h.zona_horaria)) return 'Elige una zona horaria válida.';
  if (!Array.isArray(h.patron) || h.patron.length !== 7) return 'El patrón semanal debe tener los 7 días.';
  const vistos = new Set<number>();
  for (const d of h.patron) {
    if (!Number.isInteger(d.dia) || d.dia < 1 || d.dia > 7 || vistos.has(d.dia)) return 'El patrón semanal tiene un día repetido o inválido.';
    vistos.add(d.dia);
    const p = problemaTramo(d, DIAS_SEMANA[d.dia - 1].largo);
    if (p) return p;
  }
  const fechas = new Set(fechasDelMes(periodo));
  if (!Array.isArray(h.excepciones) || h.excepciones.length > 62) return 'Hay demasiadas excepciones.';
  const usadas = new Set<string>();
  for (const e of h.excepciones) {
    if (!esFecha(e.fecha) || !fechas.has(e.fecha)) return 'Una excepción cae fuera del mes.';
    if (usadas.has(e.fecha)) return 'Hay dos excepciones para la misma fecha.';
    usadas.add(e.fecha);
    const p = problemaTramo(e, `Día ${e.fecha}`);
    if (p) return p;
  }
  if (!esFecha(h.desde) || !fechas.has(h.desde)) return 'El horario debe regir desde un día del mes.';
  if (!h.patron.some((d) => d.trabaja) && !h.excepciones.some((e) => e.trabaja)) return 'Marca al menos un día de trabajo.';
  return null;
}

export interface DiaPlan {
  fecha: string;
  /** ¿Se trabaja ese día? */
  trabaja: boolean;
  /** Horas locales de la persona («HH:MM»). */
  inicio: string;
  fin: string;
  /** Viene de una excepción y no del patrón. */
  excepcion: boolean;
  /** Antes de que rigiera el horario: no hay nada registrado. */
  sinHorario: boolean;
  /**
   * Solo cuando la persona lleva más de un área con horario: qué área ocupa cada tramo del día (horas en la zona de
   * referencia de la persona). `inicio` y `fin` pasan a ser el primer inicio y el último fin del día.
   */
  tramos?: TramoDePlan[];
}

export interface TramoDePlan {
  area: Rol;
  inicio: string;
  fin: string;
}

/** Qué le toca a la persona un día concreto, según su horario. */
export function planDelDia(h: HorarioBase, fecha: string): DiaPlan {
  if (fecha < h.desde) return { fecha, trabaja: false, inicio: '', fin: '', excepcion: false, sinHorario: true };
  const ex = h.excepciones.find((e) => e.fecha === fecha);
  if (ex) return { fecha, trabaja: ex.trabaja, inicio: ex.inicio, fin: ex.fin, excepcion: true, sinHorario: false };
  const p = h.patron.find((d) => d.dia === diaIsoDe(fecha));
  return { fecha, trabaja: !!p?.trabaja, inicio: p?.inicio ?? '', fin: p?.fin ?? '', excepcion: false, sinHorario: false };
}

export const expandirMes = (h: HorarioBase, periodo: string): DiaPlan[] => fechasDelMes(periodo).map((f) => planDelDia(h, f));

/** Instantes (ms UTC) de entrada y salida previstas de un día de trabajo. */
export function intervaloUtc(plan: DiaPlan, zona: string): { inicio: number; fin: number } | null {
  if (!plan.trabaja) return null;
  return { inicio: localAUtc(plan.fecha, plan.inicio, zona), fin: localAUtc(plan.fecha, plan.fin, zona) };
}

/** Horas previstas de un día: la suma de sus tramos (si hay varios) o de inicio a fin. */
export function horasDeDia(plan: DiaPlan): number {
  if (!plan.trabaja) return 0;
  if (plan.tramos && plan.tramos.length > 0) return plan.tramos.reduce((s, t) => s + (minutosDe(t.fin) - minutosDe(t.inicio)) / 60, 0);
  return (minutosDe(plan.fin) - minutosDe(plan.inicio)) / 60;
}

export const horasDelPlan = (planes: DiaPlan[]): number => planes.reduce((s, d) => s + horasDeDia(d), 0);

/** Lo que rige en un mes para una persona: el horario propio, o el patrón del último mes que armó. */
export interface HorarioEfectivo extends HorarioBase {
  periodo: string;
  /** No lo armó para este mes: continúa el patrón de `origenPeriodo` (las excepciones no se arrastran). */
  heredado: boolean;
  origenPeriodo: string;
  /** El registro propio de este mes (nulo si es heredado). */
  propio: WorkSchedule | null;
}

export function horarioDelMes(horarios: WorkSchedule[], periodo: string): HorarioEfectivo | null {
  const propio = horarios.find((h) => h.periodo === periodo);
  if (propio) return { ...propio, heredado: false, origenPeriodo: periodo, propio };
  const previo = horarios.filter((h) => h.periodo < periodo).sort((a, b) => b.periodo.localeCompare(a.periodo))[0];
  if (!previo) return null;
  return {
    zona_horaria: previo.zona_horaria,
    patron: previo.patron.map((d) => ({ ...d })),
    excepciones: [],
    desde: periodo,
    periodo,
    heredado: true,
    origenPeriodo: previo.periodo,
    propio: null,
  };
}

/** Horarios de una persona, del más reciente al más antiguo. */
export const deLaPersona = (horarios: WorkSchedule[], userId: string): WorkSchedule[] =>
  horarios.filter((h) => h.user_id === userId).sort((a, b) => b.periodo.localeCompare(a.periodo));

/** Zona en la que trabaja hoy una persona: la de su horario más reciente (o la del navegador si aún no tiene). */
export const zonaDe = (horarios: WorkSchedule[]): string => horarios.slice().sort((a, b) => b.periodo.localeCompare(a.periodo))[0]?.zona_horaria ?? zonaDelNavegador();


// ── Varias áreas por persona (migración 0024) ────────────────────────────────

/** Área de un horario guardado; sin la migración 0024 la fila no la trae y es la principal de su dueño. */
export const areaDeHorario = (h: { area?: Rol | null }, principal: Rol): Rol => h.area ?? principal;

type PersonaConAreas = Pick<Profile, 'id' | 'rol_principal'> & { roles_extra?: Rol[] | null };

/** Horarios de una persona en un área, del más reciente al más antiguo. */
export const deLaPersonaEnArea = (horarios: WorkSchedule[], persona: Pick<Profile, 'id' | 'rol_principal'>, area: Rol): WorkSchedule[] =>
  horarios.filter((h) => h.user_id === persona.id && areaDeHorario(h, persona.rol_principal) === area).sort((a, b) => b.periodo.localeCompare(a.periodo));

export interface AreaHorario {
  area: Rol;
  horario: HorarioEfectivo;
}

/** Lo que rige en un mes para una persona: el horario de cada una de sus áreas que ya tiene uno (propio o heredado). */
export interface HorarioDePersona {
  periodo: string;
  /** Zona de referencia para mostrar el día completo: la del horario de su área principal (o de la primera que tenga). */
  zona: string;
  areas: AreaHorario[];
}

/** Los horarios del mes de una persona, uno por área. Solo cuentan las áreas que lleva hoy (un área quitada ya no pesa). */
export function horarioDePersona(horarios: WorkSchedule[], persona: PersonaConAreas, periodo: string): HorarioDePersona | null {
  const areas: AreaHorario[] = [];
  for (const area of rolesDe(persona)) {
    const horario = horarioDelMes(deLaPersonaEnArea(horarios, persona, area), periodo);
    if (horario) areas.push({ area, horario });
  }
  if (areas.length === 0) return null;
  return { periodo, zona: zonaDePersona(horarios, persona), areas };
}

/** Zona en la que trabaja hoy una persona: la de su horario más reciente en su área principal, luego en las demás. */
export function zonaDePersona(horarios: WorkSchedule[], persona: PersonaConAreas): string {
  for (const area of rolesDe(persona)) {
    const hs = deLaPersonaEnArea(horarios, persona, area);
    if (hs.length > 0) return hs[0].zona_horaria;
  }
  return zonaDelNavegador();
}

/** El horario de una persona en un área concreta, para el mes (propio o heredado). */
export const horarioEnArea = (h: HorarioDePersona | null, area: Rol): HorarioEfectivo | null => h?.areas.find((a) => a.area === area)?.horario ?? null;

/**
 * Qué le toca a la persona un día, sumando todas sus áreas. Con una sola área con horario es exactamente `planDelDia`;
 * con varias, `tramos` dice qué área ocupa cada tramo (las horas se pasan a la zona de referencia) y `inicio`/`fin`
 * abarcan del primero al último.
 */
export function planDelDiaDePersona(h: HorarioDePersona, fecha: string): DiaPlan {
  if (h.areas.length === 1) return planDelDia(h.areas[0].horario, fecha);
  const tramos: TramoDePlan[] = [];
  let excepcion = false;
  let todoSinHorario = true;
  for (const { area, horario } of h.areas) {
    const propio = planDelDia(horario, fecha);
    if (!propio.sinHorario) todoSinHorario = false;
    if (propio.excepcion) excepcion = true;
    if (horario.zona_horaria === h.zona) {
      if (propio.trabaja) tramos.push({ area, inicio: propio.inicio, fin: propio.fin });
      continue;
    }
    // Otra zona: el tramo cuenta en el día de la zona de referencia en que EMPIEZA. Se miran los días vecinos de su zona.
    for (const df of [-1, 0, 1]) {
      const f = sumarDias(fecha, df);
      const p = planDelDia(horario, f);
      if (!p.trabaja) continue;
      const a = convertirHora(f, p.inicio, horario.zona_horaria, h.zona);
      if (a.dias + df !== 0) continue;
      const b = convertirHora(f, p.fin, horario.zona_horaria, h.zona);
      tramos.push({ area, inicio: a.hora, fin: b.dias + df > 0 ? '23:59' : b.hora });
    }
  }
  if (todoSinHorario) return { fecha, trabaja: false, inicio: '', fin: '', excepcion: false, sinHorario: true };
  if (tramos.length === 0) return { fecha, trabaja: false, inicio: '', fin: '', excepcion, sinHorario: false };
  tramos.sort((x, y) => minutosDe(x.inicio) - minutosDe(y.inicio));
  const fin = tramos.reduce((m, t) => (minutosDe(t.fin) > minutosDe(m) ? t.fin : m), tramos[0].fin);
  return { fecha, trabaja: true, inicio: tramos[0].inicio, fin, excepcion, sinHorario: false, tramos };
}

export const expandirMesDePersona = (h: HorarioDePersona, periodo: string): DiaPlan[] => fechasDelMes(periodo).map((f) => planDelDiaDePersona(h, f));

/**
 * Qué área toca trabajar «ahora»: la que tiene un tramo en curso; si no, la que empieza más pronto hoy; si no, la principal.
 * Sirve para abrir la jornada automática en el área correcta.
 */
export function areaDeAhora(h: HorarioDePersona | null, ahora: number, principal: Rol): Rol {
  if (!h || h.areas.length <= 1) return h?.areas[0]?.area ?? principal;
  let proxima: { area: Rol; ini: number } | null = null;
  for (const { area, horario } of h.areas) {
    const zona = horario.zona_horaria;
    const plan = planDelDia(horario, fechaLocal(ahora, zona));
    const iv = intervaloUtc(plan, zona);
    if (!iv) continue;
    if (ahora >= iv.inicio && ahora < iv.fin) return area;
    if (iv.inicio > ahora && (!proxima || iv.inicio < proxima.ini)) proxima = { area, ini: iv.inicio };
  }
  return proxima?.area ?? principal;
}

/** El área cuyo tramo de horario está en curso en este instante (nulo si ahora no toca ninguna). Solo tiene sentido con varias áreas. */
export function areaEnCurso(h: HorarioDePersona | null, ahora: number): Rol | null {
  if (!h || h.areas.length <= 1) return null;
  for (const { area, horario } of h.areas) {
    const zona = horario.zona_horaria;
    const iv = intervaloUtc(planDelDia(horario, fechaLocal(ahora, zona)), zona);
    if (iv && ahora >= iv.inicio && ahora < iv.fin) return area;
  }
  return null;
}

/** Los tramos de trabajo de un horario en un mes, en instantes absolutos (para compararlos aunque estén en zonas distintas). */
export interface VentanaTrabajo {
  fecha: string;
  ini: number;
  fin: number;
}

export function ventanasDelMes(h: HorarioBase, periodo: string): VentanaTrabajo[] {
  const out: VentanaTrabajo[] = [];
  for (const f of fechasDelMes(periodo)) {
    const p = planDelDia(h, f);
    if (!p.trabaja) continue;
    out.push({ fecha: f, ini: localAUtc(f, p.inicio, h.zona_horaria), fin: localAUtc(f, p.fin, h.zona_horaria) });
  }
  return out;
}

/** Un cruce entre el horario que se edita y el de otra área: el primer día en que coinciden. */
export interface Choque {
  area: Rol;
  /** Fecha (en la zona del horario que se edita). */
  fecha: string;
  /** Horas del otro horario, escritas en la zona del que se edita. */
  inicio: string;
  fin: string;
}

/**
 * Cruces del horario `editado` con los de las demás áreas de la persona en el mismo mes (espejo de `jornada__choque`).
 * Se compara en hora absoluta, así que vale aunque estén en zonas distintas; dos horarios que solo se tocan en un
 * extremo (uno acaba a las 12:00 y el otro empieza a las 12:00) NO se cruzan. A lo sumo un cruce por área.
 */
export function choquesEntre(editado: HorarioBase, periodo: string, otros: AreaHorario[]): Choque[] {
  const mias = ventanasDelMes(editado, periodo);
  const out: Choque[] = [];
  for (const o of otros) {
    const ajenas = ventanasDelMes(o.horario, periodo);
    for (const a of mias) {
      const b = ajenas.find((x) => a.ini < x.fin && x.ini < a.fin);
      if (b) {
        out.push({ area: o.area, fecha: a.fecha, inicio: horaLocal(b.ini, editado.zona_horaria), fin: horaLocal(b.fin, editado.zona_horaria) });
        break;
      }
    }
  }
  return out;
}

/** «Diseño 08:00–12:00 · SEO 14:00–18:00»: el día de quien lleva varias áreas, con el área de cada tramo (vacío si el día no tiene tramos). */
export function textoTramos(plan: DiaPlan | null, desde: string, hacia: string, etiqueta: (a: Rol) => string): string {
  if (!plan?.trabaja || !plan.tramos || plan.tramos.length < 2) return '';
  return plan.tramos.map((t) => `${etiqueta(t.area)} ${rangoEn({ ...plan, inicio: t.inicio, fin: t.fin, tramos: undefined }, desde, hacia)}`).join(' · ');
}

/** Cuánto se trabajó en cada área (por la `area` de cada jornada). Solo cuenta las que tienen tiempo. */
export interface TiempoPorArea {
  area: Rol;
  trabajadoMs: number;
  activoMs: number;
}

export function tiempoPorArea(sesiones: WorkSession[], tramos: WorkActivity[], principal: Rol, ahora: number): TiempoPorArea[] {
  const mapa = new Map<Rol, TiempoPorArea>();
  for (const s of sesiones) {
    const area = areaDeSesion(s, principal);
    const t = tiempoDeSesion(s, tramos, ahora);
    const cur = mapa.get(area) ?? { area, trabajadoMs: 0, activoMs: 0 };
    cur.trabajadoMs += t.totalMs;
    cur.activoMs += t.activoMs;
    mapa.set(area, cur);
  }
  return [...mapa.values()].filter((x) => x.trabajadoMs > 0).sort((a, b) => b.trabajadoMs - a.trabajadoMs);
}

/** Todos los días del mes en que el horario que se edita pisa el de otra área (para marcarlos en el calendario). */
export function fechasQueChocan(editado: HorarioBase, periodo: string, otros: AreaHorario[]): Set<string> {
  const out = new Set<string>();
  const ajenas = otros.flatMap((o) => ventanasDelMes(o.horario, periodo));
  for (const a of ventanasDelMes(editado, periodo)) if (ajenas.some((x) => a.ini < x.fin && x.ini < a.fin)) out.add(a.fecha);
  return out;
}

/** Las horas que ya ocupan las demás áreas, día por día, escritas en la zona de quien edita (para mostrarlas bloqueadas). */
export interface HoraOcupada {
  area: Rol;
  inicio: string;
  fin: string;
}

export function horasOcupadasPorDia(otros: AreaHorario[], periodo: string, zona: string): Map<string, HoraOcupada[]> {
  const out = new Map<string, HoraOcupada[]>();
  for (const o of otros) {
    for (const v of ventanasDelMes(o.horario, periodo)) {
      const fecha = fechaLocal(v.ini, zona);
      const lista = out.get(fecha) ?? [];
      lista.push({ area: o.area, inicio: horaLocal(v.ini, zona), fin: horaLocal(v.fin, zona) });
      out.set(fecha, lista);
    }
  }
  return out;
}

/** El mismo texto que da la base de datos al rechazar el horario. */
export const textoChoque = (c: Choque): string =>
  `Se cruza con tu horario de ${AREA_HORARIO_LABEL[c.area]} el ${c.fecha.slice(8, 10)}/${c.fecha.slice(5, 7)} (${c.inicio}–${c.fin}, hora de tu zona). Una misma hora no puede estar en dos áreas.`;

/** Áreas de la persona que todavía no tienen ningún horario (ni propio ni de meses anteriores). */
export const areasSinHorario = (horarios: WorkSchedule[], persona: PersonaConAreas): Rol[] =>
  rolesDe(persona).filter((area) => deLaPersonaEnArea(horarios, persona, area).length === 0);

/** En qué área se trabaja en una jornada (la principal si la fila no la trae). */
export const areaDeSesion = (s: Pick<WorkSession, 'area'>, principal: Rol): Rol => s.area ?? principal;

export interface ReglaEdicion {
  puede: boolean;
  /** `crear` = aún no hay horario propio de ese mes (continúa el anterior o no hay); `cambiar` = ya lo armó. */
  accion: 'crear' | 'cambiar';
  /** Por qué no se puede (o aviso para quien sí). */
  motivo: string | null;
  /** Cambios que le quedan después de guardar en este mes. */
  cambiosRestantes: number;
}

/**
 * Reglas del horario (espejo de `trg_work_schedules_guard`): se arma una vez por mes —solo el mes en curso o el
 * siguiente—; una vez guardado queda bloqueado, con UN cambio permitido; los meses pasados no se tocan.
 */
export function reglaEdicion(horarios: WorkSchedule[], periodo: string, periodoActual: string): ReglaEdicion {
  if (periodo < periodoActual) return { puede: false, accion: 'cambiar', motivo: 'Los meses que ya pasaron no se editan.', cambiosRestantes: 0 };
  if (periodo > sumarMeses(periodoActual, 1)) return { puede: false, accion: 'crear', motivo: 'Solo puedes armar el horario de este mes y el del siguiente.', cambiosRestantes: 0 };
  const propio = horarios.find((h) => h.periodo === periodo);
  if (!propio) return { puede: true, accion: 'crear', motivo: null, cambiosRestantes: 1 };
  if (propio.cambios >= 1) {
    return { puede: false, accion: 'cambiar', motivo: 'Ya usaste el único cambio de este mes. Si necesitas otro, pídeselo a Dirección General.', cambiosRestantes: 0 };
  }
  return { puede: true, accion: 'cambiar', motivo: null, cambiosRestantes: 0 };
}

const mismoTramo = (a: { trabaja: boolean; inicio: string; fin: string }, b: { trabaja: boolean; inicio: string; fin: string }) =>
  a.trabaja === b.trabaja && (!a.trabaja || (a.inicio === b.inicio && a.fin === b.fin));

/**
 * Arma lo que se guarda a partir de lo que edita la persona. Dos cosas que el editor no puede garantizar solas:
 *  · los días que ya pasaron conservan lo que regía (cambiar el horario no reescribe la historia): se fijan como excepciones;
 *  · las excepciones iguales al patrón se descartan y el resto se ordena.
 * `anterior` es lo que regía antes (propio o heredado); `hoy` es la fecha local de la persona.
 */
export function construirHorario(editado: HorarioBase, anterior: HorarioEfectivo | null, periodo: string, hoy: string): NewWorkSchedule {
  const desde = anterior?.propio?.desde ?? (anterior ? periodo : hoy > periodo && hoy <= fechasDelMes(periodo).at(-1)! ? hoy : periodo);
  const base: HorarioBase = { zona_horaria: editado.zona_horaria, patron: editado.patron.map((d) => ({ ...d })), excepciones: [], desde };
  const mapa = new Map<string, ExcepcionDia>();
  for (const e of editado.excepciones) mapa.set(e.fecha, { ...e });

  // Lo que ya pasó no cambia: se fija tal como estaba.
  if (anterior) {
    for (const f of fechasDelMes(periodo)) {
      if (f >= hoy || f < desde) continue;
      const antes = planDelDia(anterior, f);
      const despues = planDelDia({ ...base, excepciones: [...mapa.values()] }, f);
      if (!mismoTramo(antes, despues)) mapa.set(f, { fecha: f, trabaja: antes.trabaja, inicio: antes.inicio || '09:00', fin: antes.fin || '18:00' });
    }
  }

  const excepciones = [...mapa.values()]
    .filter((e) => e.fecha >= desde)
    .filter((e) => {
      const p = base.patron.find((d) => d.dia === diaIsoDe(e.fecha))!;
      return !mismoTramo(e, p);
    })
    .map((e) => (e.trabaja ? e : { ...e, inicio: e.inicio || '09:00', fin: e.fin || '18:00' }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  return { periodo, zona_horaria: base.zona_horaria, patron: base.patron, excepciones, desde };
}

/** ¿Lo editado es idéntico a lo que ya rige? (Un cambio idéntico no debe gastar el único cambio del mes.) */
export function sinCambios(a: HorarioBase, b: HorarioBase): boolean {
  return a.zona_horaria === b.zona_horaria && JSON.stringify(normalizar(a)) === JSON.stringify(normalizar(b));
}

function normalizar(h: HorarioBase) {
  const t = (x: { trabaja: boolean; inicio: string; fin: string }) => (x.trabaja ? [true, x.inicio, x.fin] : [false]);
  return {
    p: h.patron.slice().sort((a, b) => a.dia - b.dia).map((d) => [d.dia, ...t(d)]),
    e: h.excepciones.slice().sort((a, b) => a.fecha.localeCompare(b.fecha)).map((e) => [e.fecha, ...t(e)]),
  };
}

// ── Jornadas: tiempos y presencia ────────────────────────────────────────────

const ms = (iso: string) => Date.parse(iso);

export interface Tiempos {
  /** De la entrada a la salida (o a ahora, si sigue abierta). */
  totalMs: number;
  activoMs: number;
  inactivoMs: number;
  /** Lo que no cubre ningún latido: la conexión se había perdido. */
  sinSenalMs: number;
  /** Último momento con señal (la entrada, si nunca llegó un latido). */
  ultimaSenal: number;
}

/** Cuánto de la jornada estuvo la persona activa, inactiva o sin señal. Los tramos se recortan a la jornada. */
export function tiempoDeSesion(s: WorkSession, tramos: WorkActivity[], ahora: number): Tiempos {
  const ini = ms(s.entrada);
  let ultima = ini;
  for (const t of tramos) if (t.session_id === s.id) ultima = Math.max(ultima, ms(t.hasta));
  // Una jornada abierta que perdió la señal no sigue sumando horas: llega hasta el último latido (el servidor la
  // cerrará allí mismo en cuanto la persona vuelva o corra el cierre automático).
  const fin = s.salida ? ms(s.salida) : ahora - ultima > SENAL_PERDIDA_MS ? Math.max(ultima, ini) : ahora;
  let activo = 0;
  let inactivo = 0;
  for (const t of tramos) {
    if (t.session_id !== s.id) continue;
    const d = Math.max(ms(t.desde), ini);
    const h = Math.min(ms(t.hasta), fin);
    if (h > d) {
      if (t.estado === 'ACTIVO') activo += h - d;
      else inactivo += h - d;
    }
  }
  const total = Math.max(0, fin - ini);
  return { totalMs: total, activoMs: activo, inactivoMs: inactivo, sinSenalMs: Math.max(0, total - activo - inactivo), ultimaSenal: Math.min(ultima, Math.max(fin, ini)) };
}

export type Presencia = 'ACTIVO' | 'INACTIVO' | 'SIN_SENAL' | 'CERRADA' | 'NO_INICIADA';

export interface EstadoPresencia {
  estado: Presencia;
  /** Desde cuándo está en ese estado (ms), si se sabe. */
  desde: number | null;
  ultimaSenal: number | null;
}

/** Estado de una persona ahora mismo, a partir de su jornada de hoy y de sus tramos. */
export function presenciaDe(sesion: WorkSession | null, tramos: WorkActivity[], ahora: number): EstadoPresencia {
  if (!sesion) return { estado: 'NO_INICIADA', desde: null, ultimaSenal: null };
  if (sesion.salida) return { estado: 'CERRADA', desde: ms(sesion.salida), ultimaSenal: ms(sesion.salida) };
  const suyos = tramos.filter((t) => t.session_id === sesion.id).sort((a, b) => ms(a.desde) - ms(b.desde));
  const ultimo = suyos.at(-1);
  const ultimaSenal = ultimo ? ms(ultimo.hasta) : ms(sesion.entrada);
  if (ahora - ultimaSenal > SENAL_PERDIDA_MS) return { estado: 'SIN_SENAL', desde: ultimaSenal, ultimaSenal };
  if (!ultimo) return { estado: 'ACTIVO', desde: ms(sesion.entrada), ultimaSenal };
  // «Desde cuándo» = inicio de la racha de tramos contiguos con el mismo estado.
  let desde = ms(ultimo.desde);
  for (let i = suyos.length - 2; i >= 0; i--) {
    if (suyos[i].estado !== ultimo.estado || desde - ms(suyos[i].hasta) > SENAL_PERDIDA_MS) break;
    desde = ms(suyos[i].desde);
  }
  return { estado: ultimo.estado, desde, ultimaSenal };
}

/**
 * Qué hace el servidor con un latido (espejo de `jornada_latido`): nada, alargar el último tramo, o abrir uno nuevo
 * (cuando cambió el estado o hubo un hueco sin señal).
 */
export function accionDeLatido(ultimo: Pick<WorkActivity, 'estado' | 'hasta'> | null, estado: EstadoActividad, ahora: number): 'OMITIR' | 'EXTENDER' | 'NUEVO_CERRANDO' | 'NUEVO' {
  if (!ultimo) return 'NUEVO';
  const hueco = ahora - ms(ultimo.hasta);
  if (hueco > SENAL_PERDIDA_MS) return 'NUEVO';
  if (ultimo.estado !== estado) return 'NUEVO_CERRANDO';
  return hueco < MIN_ENTRE_LATIDOS_MS ? 'OMITIR' : 'EXTENDER';
}

/** Estado de una persona hoy frente a su horario (para el tablero «En vivo»). */
export type EstadoDia = 'EN_JORNADA' | 'CERRADA' | 'PENDIENTE' | 'TARDE' | 'AUSENTE' | 'LIBRE' | 'SIN_HORARIO';

export function estadoDelDia(plan: DiaPlan | null, zona: string, sesionesDelDia: WorkSession[], ahora: number): EstadoDia {
  if (sesionesDelDia.some((s) => !s.salida)) return 'EN_JORNADA';
  if (sesionesDelDia.length > 0) return 'CERRADA';
  if (!plan || plan.sinHorario) return 'SIN_HORARIO';
  if (!plan.trabaja) return 'LIBRE';
  const iv = intervaloUtc(plan, zona)!;
  if (ahora < iv.inicio + TOLERANCIA_TARDE_MIN * 60_000) return 'PENDIENTE';
  return ahora <= iv.fin ? 'TARDE' : 'AUSENTE';
}

export interface ResumenDia {
  fecha: string;
  plan: DiaPlan;
  sesiones: WorkSession[];
  trabajadoMs: number;
  activoMs: number;
  inactivoMs: number;
  /** Entró después de la hora prevista más la gracia. */
  tarde: boolean;
  /** Estaba programado, ya terminó y no hay ninguna jornada. */
  sinRegistro: boolean;
  /** Hubo jornada un día que no era de trabajo. */
  extra: boolean;
}

/** Cruza lo previsto con lo real de un día. */
export function resumenDelDia(plan: DiaPlan, zona: string, sesiones: WorkSession[], tramos: WorkActivity[], ahora: number): ResumenDia {
  const ses = sesiones.filter((s) => s.dia === plan.fecha).sort((a, b) => ms(a.entrada) - ms(b.entrada));
  let trabajado = 0;
  let activo = 0;
  let inactivo = 0;
  for (const s of ses) {
    const t = tiempoDeSesion(s, tramos, ahora);
    trabajado += t.totalMs;
    activo += t.activoMs;
    inactivo += t.inactivoMs;
  }
  const iv = intervaloUtc(plan, zona);
  const tarde = !!iv && ses.length > 0 && ms(ses[0].entrada) > iv.inicio + TOLERANCIA_TARDE_MIN * 60_000;
  const sinRegistro = !!iv && ses.length === 0 && ahora > iv.fin;
  const extra = ses.length > 0 && !plan.trabaja && !plan.sinHorario;
  return { fecha: plan.fecha, plan, sesiones: ses, trabajadoMs: trabajado, activoMs: activo, inactivoMs: inactivo, tarde, sinRegistro, extra };
}

export interface ResumenMes {
  diasProgramados: number;
  /** Programados que ya pasaron (o son hoy y ya hay jornada). */
  diasCumplidos: number;
  diasSinRegistro: number;
  diasTarde: number;
  diasExtra: number;
  horasPlan: number;
  trabajadoMs: number;
  activoMs: number;
  inactivoMs: number;
}

export function resumenDelMes(dias: ResumenDia[], hoy: string): ResumenMes {
  const r: ResumenMes = { diasProgramados: 0, diasCumplidos: 0, diasSinRegistro: 0, diasTarde: 0, diasExtra: 0, horasPlan: 0, trabajadoMs: 0, activoMs: 0, inactivoMs: 0 };
  for (const d of dias) {
    if (d.plan.trabaja) {
      r.diasProgramados++;
      r.horasPlan += horasDeDia(d.plan);
      if (d.sesiones.length > 0 && d.fecha <= hoy) r.diasCumplidos++;
      if (d.sinRegistro) r.diasSinRegistro++;
      if (d.tarde) r.diasTarde++;
    }
    if (d.extra) r.diasExtra++;
    r.trabajadoMs += d.trabajadoMs;
    r.activoMs += d.activoMs;
    r.inactivoMs += d.inactivoMs;
  }
  return r;
}

// ── Formato ──────────────────────────────────────────────────────────────────

/** «7 h 58 min», «42 min», «—» si no hay nada. */
export function fmtDuracion(msTotal: number): string {
  const min = Math.round(msTotal / 60_000);
  if (min <= 0) return '0 min';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Horas con un decimal: «7,5 h». */
export const fmtHoras = (h: number): string => `${(Math.round(h * 10) / 10).toString().replace('.', ',')} h`;

/** `HH:MM` de un instante en una zona. */
export const fmtHoraEn = (instante: number | string, zona: string): string => horaLocal(typeof instante === 'string' ? Date.parse(instante) : instante, zona);

/** «03:00–11:00» (con «+1»/«−1» si el día cambia al pasar de zona). */
export function rangoEn(plan: DiaPlan, desde: string, hacia: string): string {
  if (!plan.trabaja) return '';
  // Con varias áreas, cada tramo por separado (el hueco entre uno y otro no se trabaja).
  if (plan.tramos && plan.tramos.length > 1) return plan.tramos.map((t) => rangoEn({ ...plan, inicio: t.inicio, fin: t.fin, tramos: undefined }, desde, hacia)).join(' · ');
  if (desde === hacia) return `${plan.inicio}–${plan.fin}`;
  const a = convertirHora(plan.fecha, plan.inicio, desde, hacia);
  const b = convertirHora(plan.fecha, plan.fin, desde, hacia);
  const marca = (d: number) => (d === 0 ? '' : d > 0 ? ` +${d}` : ` −${-d}`);
  return `${a.hora}${marca(a.dias)}–${b.hora}${marca(b.dias)}`;
}

// ── Avisos a Dirección General ───────────────────────────────────────────────

export type TipoAvisoJornada = 'ENTRADA' | 'SALIDA' | 'SALIDA_AUTO' | 'CAMBIO_AREA';

export interface AvisoJornada {
  tipo: TipoAvisoJornada;
  sesion: WorkSession;
}

/** Entradas recientes: una jornada que aparece de golpe pero empezó hace rato no es una «entrada nueva» (cambió la ventana de lectura). */
const ENTRADA_RECIENTE_MS = 15 * 60_000;

/**
 * Qué avisar al comparar dos lecturas de las jornadas: quién entró y quién salió (a mano o porque se perdió la señal).
 * La primera lectura (`previa` indefinida) no avisa nada: lo que ya estaba abierto no es noticia.
 */
export function avisosDeJornada(previa: WorkSession[] | undefined, actual: WorkSession[], ahora: number): AvisoJornada[] {
  if (!previa) return [];
  const antes = new Map(previa.map((s) => [s.id, s]));
  const out: AvisoJornada[] = [];
  const salida = (s: WorkSession): AvisoJornada => ({ tipo: s.salida_origen === 'MANUAL' ? 'SALIDA' : 'SALIDA_AUTO', sesion: s });
  for (const s of actual) {
    const a = antes.get(s.id);
    // Pasar de un área a otra cierra una jornada y abre otra el mismo instante: no es una salida ni una entrada, es un cambio.
    if (!a) {
      if (ahora - ms(s.entrada) <= ENTRADA_RECIENTE_MS) {
        out.push({ tipo: s.entrada_origen === 'AREA' ? 'CAMBIO_AREA' : 'ENTRADA', sesion: s });
        if (s.salida && s.salida_origen !== 'AREA') out.push(salida(s));
      }
    } else if (!a.salida && s.salida && s.salida_origen !== 'AREA') {
      out.push(salida(s));
    }
  }
  return out.sort((x, y) => ms(x.sesion.entrada) - ms(y.sesion.entrada));
}
