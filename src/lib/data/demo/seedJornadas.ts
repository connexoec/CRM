import {
  DIAS_SEMANA,
  ZONA_ECUADOR,
  fechaLocal,
  horarioDelMes,
  intervaloUtc,
  patronLaboral,
  periodoActualEn,
  periodoDeFecha,
  planDelDia,
  sumarDias,
  sumarMeses,
  zonaDe,
} from '@/lib/jornada';
import { PRIVACIDAD_VERSION } from '@/lib/privacidad';
import type { EstadoActividad, ExcepcionDia, PatronDia, PrivacyAcceptance, Profile, WorkActivity, WorkSchedule, WorkSession } from '@/types/domain';

/** Lo que `ensureJornadas` necesita de la base de la demo (sin importar `DemoDB`, para no crear un ciclo). */
export interface BaseConJornadas {
  profiles: Profile[];
  aceptaciones?: PrivacyAcceptance[];
  horarios?: WorkSchedule[];
  sesiones?: WorkSession[];
  actividad?: WorkActivity[];
}

type BaseCompleta = Required<BaseConJornadas>;

// ── Aleatoriedad reproducible: la demo siempre cuenta la misma historia ─────

function semilla(texto: string): number {
  let h = 1779033703 ^ texto.length;
  for (let i = 0; i < texto.length; i++) {
    h = Math.imul(h ^ texto.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

function rng(texto: string): () => number {
  let a = semilla(texto);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MIN = 60_000;

// ── El equipo de ejemplo ────────────────────────────────────────────────────

interface Config {
  zona: string;
  patron: PatronDia[];
  /** Días libres sueltos del mes en curso (día del mes). */
  libres?: number[];
}

const sab = (p: PatronDia[], inicio: string, fin: string): PatronDia[] => p.map((d) => (d.dia === 6 ? { ...d, trabaja: true, inicio, fin } : d));

const CONFIG: Record<string, Config> = {
  'u-sis': { zona: ZONA_ECUADOR, patron: patronLaboral('08:00', '17:00') },
  'u-dis': { zona: ZONA_ECUADOR, patron: patronLaboral('09:00', '18:00') },
  // Diseño desde Italia: horas de Roma (09:00–17:00 = 03:00–11:00 en Quito).
  'u-dis2': { zona: 'Europe/Rome', patron: patronLaboral('09:00', '17:00'), libres: [15] },
  'u-red': { zona: ZONA_ECUADOR, patron: sab(patronLaboral('10:00', '19:00'), '10:00', '14:00') },
  'u-mkt': { zona: ZONA_ECUADOR, patron: patronLaboral('09:30', '18:30') },
  'u-rrhh': { zona: ZONA_ECUADOR, patron: patronLaboral('08:30', '17:30') },
  'u-ven': { zona: ZONA_ECUADOR, patron: DIAS_SEMANA.map(({ dia }) => ({ dia, trabaja: dia >= 2 && dia <= 6, inicio: '10:00', fin: '19:00' })) },
};
const CONFIG_BASE: Config = { zona: ZONA_ECUADOR, patron: patronLaboral() };

const libre = (fecha: string): ExcepcionDia => ({ fecha, trabaja: false, inicio: '09:00', fin: '18:00' });

// ── Sesiones y tramos de un día ─────────────────────────────────────────────

/** Los tramos ACTIVO / INACTIVO de una jornada, de `ini` a `fin`: rachas largas de actividad con pausas cortas y algún hueco. */
function tramosDe(sesionId: string, userId: string, ini: number, fin: number): WorkActivity[] {
  const r = rng(`tramos|${sesionId}`);
  const out: WorkActivity[] = [];
  let t = ini;
  let estado: EstadoActividad = 'ACTIVO';
  let n = 0;
  while (t < fin) {
    const dur = (estado === 'ACTIVO' ? 35 + r() * 75 : 3 + r() * 12) * MIN;
    const hasta = Math.min(fin, t + dur);
    out.push({ id: `${sesionId}-t${n++}`, session_id: sesionId, user_id: userId, estado, desde: new Date(t).toISOString(), hasta: new Date(hasta).toISOString() });
    t = hasta;
    if (estado === 'INACTIVO' && r() < 0.15) t += (4 + r() * 10) * MIN; // una caída de conexión
    estado = estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';
  }
  return out;
}

interface Franja {
  inicio: number;
  fin: number;
}

/** Cuándo entra y sale una persona de ejemplo un día: con sus pequeñas variaciones, y a veces un descanso a mitad de jornada. */
function franjasDelDia(userId: string, fecha: string, plan: { inicio: number; fin: number }, esHoy: boolean): Franja[] | null {
  const r = rng(`dia|${userId}|${fecha}`);
  const omitir = r() < 0.07;
  const tarde = r() < 0.12;
  const entrada = plan.inicio + (tarde ? 15 + r() * 30 : -8 + r() * 14) * MIN;
  const salida = plan.fin + (-20 + r() * 45) * MIN;
  const partido = r() < 0.35;
  const pausa = (45 + r() * 25) * MIN;
  if (omitir && !esHoy) return null;
  if (!partido) return [{ inicio: entrada, fin: salida }];
  const corte = entrada + (salida - entrada) * (0.45 + r() * 0.1);
  return [
    { inicio: entrada, fin: corte },
    { inicio: corte + pausa, fin: salida },
  ];
}

/** El equipo de ejemplo «trabaja» solo en su área principal: los horarios de otras áreas (migración 0024) no se simulan. */
const horariosDe = (db: BaseCompleta, userId: string) => {
  const principal = db.profiles.find((p) => p.id === userId)?.rol_principal;
  return db.horarios.filter((h) => h.user_id === userId && (!h.area || !principal || h.area === principal));
};

/**
 * Hace que las jornadas de ejemplo de `fecha` (en la zona de cada persona) existan hasta `ahora`: abre las que ya
 * debieron abrirse, cierra las que ya terminaron y alarga la actividad de las abiertas. Los días pasados se
 * generan completos. Devuelve `true` si una jornada se abrió o se cerró (lo que avisa a Dirección General).
 */
function generarDia(db: BaseCompleta, userId: string, fecha: string, ahora: number): boolean {
  const hs = horariosDe(db, userId);
  const ef = horarioDelMes(hs, periodoDeFecha(fecha));
  if (!ef) return false;
  const plan = planDelDia(ef, fecha);
  const iv = intervaloUtc(plan, ef.zona_horaria);
  if (!iv) return false;
  const hoy = fechaLocal(ahora, ef.zona_horaria);
  const franjas = franjasDelDia(userId, fecha, iv, fecha === hoy);
  if (!franjas) return false;

  let cambio = false;
  franjas.forEach((f, k) => {
    if (ahora < f.inicio) return;
    const id = `jse-${userId}-${fecha}-${k}`;
    const cerrada = ahora >= f.fin;
    let s = db.sesiones.find((x) => x.id === id);
    if (!s) {
      s = {
        id,
        user_id: userId,
        area: db.profiles.find((p) => p.id === userId)?.rol_principal,
        dia: fecha,
        zona_horaria: ef.zona_horaria,
        entrada: new Date(f.inicio).toISOString(),
        entrada_origen: k === 0 ? 'AUTO' : 'MANUAL',
        salida: null,
        salida_origen: null,
        nota_cierre: null,
      };
      db.sesiones.push(s);
      cambio = true;
    }
    if (cerrada && !s.salida) {
      s.salida = new Date(f.fin).toISOString();
      s.salida_origen = 'MANUAL';
      cambio = true;
    }
    // La actividad se rehace entera (es determinista): hasta el cierre, o hasta hace medio minuto si sigue abierta.
    const hasta = s.salida ? Date.parse(s.salida) : ahora - 30_000;
    if (s.salida && db.actividad.some((a) => a.session_id === id)) return;
    db.actividad = db.actividad.filter((a) => a.session_id !== id);
    if (hasta > f.inicio) db.actividad.push(...tramosDe(id, userId, f.inicio, hasta));
  });
  return cambio;
}

/**
 * El «servidor» de la demo: hace avanzar el día de las personas de ejemplo (todas menos quien está usando la demo,
 * que marca su jornada de verdad). Se llama de vez en cuando: así Dirección General ve entrar, salir y pasar de
 * activo a inactivo con el reloj real. Devuelve `true` si cambió alguna jornada (entrada o salida).
 */
export function avanzarDemo(db: BaseConJornadas, yoId: string | null, ahora: number): boolean {
  const b = db as BaseCompleta;
  if (!b.horarios) return false;
  let cambio = false;
  for (const p of b.profiles) {
    if (!p.activo || p.rol_principal === 'CEO' || p.id === yoId) continue;
    const hs = horariosDe(b, p.id);
    if (hs.length === 0) continue;
    // Ayer también: las jornadas de otra zona (Roma) pueden cruzar el día de Quito.
    const hoy = fechaLocal(ahora, zonaDe(hs));
    if (generarDia(b, p.id, hoy, ahora)) cambio = true;
  }
  return cambio;
}

// ── Semilla ─────────────────────────────────────────────────────────────────

/**
 * Añade la privacidad, los horarios y las jornadas a una base de la demo que todavía no los tiene (se usa al sembrar
 * y al cargar una base ya guardada: así no hace falta subir `DEMO_VERSION`). Devuelve `true` si cambió algo.
 */
export function ensureJornadas(db: BaseConJornadas): boolean {
  if (db.horarios) return false;
  const b = db as BaseCompleta;
  b.aceptaciones = [];
  b.horarios = [];
  b.sesiones = [];
  b.actividad = [];

  const ahora = Date.now();
  const actual = periodoActualEn(ahora, ZONA_ECUADOR);
  const previo = sumarMeses(actual, -1);

  for (const p of b.profiles) {
    if (!p.activo) continue;
    b.aceptaciones.push({ id: `pa-${p.id}`, user_id: p.id, version: PRIVACIDAD_VERSION, aceptada_en: new Date(ahora - 20 * 86_400_000).toISOString() });
    if (p.rol_principal === 'CEO') continue;

    const c = CONFIG[p.id] ?? CONFIG_BASE;
    const mes = (periodo: string, cambios: number, libres: number[] = []): WorkSchedule => ({
      id: `hs-${p.id}-${periodo}`,
      user_id: p.id,
      area: p.rol_principal,
      periodo,
      zona_horaria: c.zona,
      patron: c.patron.map((d) => ({ ...d })),
      excepciones: libres.map((n) => libre(`${periodo.slice(0, 8)}${String(n).padStart(2, '0')}`)),
      desde: periodo,
      cambios,
      creado_en: new Date(ahora - 40 * 86_400_000).toISOString(),
      actualizado_en: new Date(ahora - 20 * 86_400_000).toISOString(),
    });
    b.horarios.push(mes(previo, p.id === 'u-red' ? 1 : 0));
    // Andrea no armó este mes: su horario continúa igual que el anterior (se ve la herencia). Joel ya usó su cambio.
    if (p.id !== 'u-rrhh') b.horarios.push(mes(actual, p.id === 'u-dis2' ? 1 : 0, c.libres));
  }

  // Historia: los últimos 24 días (sin hoy: de hoy se encarga `avanzarDemo`).
  for (const p of b.profiles) {
    if (!p.activo || p.rol_principal === 'CEO') continue;
    const hs = horariosDe(b, p.id);
    if (hs.length === 0) continue;
    const hoy = fechaLocal(ahora, zonaDe(hs));
    for (let i = 24; i >= 1; i--) generarDia(b, p.id, sumarDias(hoy, -i), ahora);
  }
  avanzarDemo(b, null, ahora);
  return true;
}
