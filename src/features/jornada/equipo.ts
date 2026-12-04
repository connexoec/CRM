import {
  estadoDelDia,
  expandirMes,
  fechaLocal,
  horarioDelMes,
  periodoDeFecha,
  planDelDia,
  presenciaDe,
  registraJornada,
  resumenDelDia,
  resumenDelMes,
  tiempoDeSesion,
  zonaDe,
  deLaPersona,
  type DiaPlan,
  type EstadoDia,
  type EstadoPresencia,
  type HorarioEfectivo,
  type ResumenDia,
  type ResumenMes,
} from '@/lib/jornada';
import type { Profile, WorkActivity, WorkSchedule, WorkSession } from '@/types/domain';

/** Las personas que marcan jornada: cuentas activas que no son Dirección General. */
export const personasQueMarcan = (perfiles: Profile[]): Profile[] => perfiles.filter(registraJornada).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

// ── «En vivo»: dónde está cada persona ahora mismo ───────────────────────────

export interface FilaEquipo {
  perfil: Profile;
  zona: string;
  /** Fecha de hoy para la persona (en su zona). */
  hoy: string;
  efectivo: HorarioEfectivo | null;
  plan: DiaPlan | null;
  sesionesHoy: WorkSession[];
  abierta: WorkSession | null;
  estadoDia: EstadoDia;
  presencia: EstadoPresencia;
  /** Lo acumulado hoy (todas las jornadas del día). */
  totalMs: number;
  activoMs: number;
  inactivoMs: number;
  /** Primera entrada de hoy (ISO). */
  entrada: string | null;
}

/** Qué tan pronto hay que mirar a cada uno: quien trabaja primero; luego quien debería estar y no está. */
const PESO: Record<string, number> = { ACTIVO: 0, INACTIVO: 1, SIN_SENAL: 2, TARDE: 3, AUSENTE: 4, PENDIENTE: 5, CERRADA: 6, LIBRE: 7, SIN_HORARIO: 8, NO_INICIADA: 9 };

export function construirEquipo(perfiles: Profile[], horarios: WorkSchedule[], sesiones: WorkSession[], actividad: WorkActivity[], ahora: number): FilaEquipo[] {
  const filas = personasQueMarcan(perfiles).map((perfil): FilaEquipo => {
    const hs = deLaPersona(horarios, perfil.id);
    const zona = zonaDe(hs);
    const hoy = fechaLocal(ahora, zona);
    const efectivo = horarioDelMes(hs, periodoDeFecha(hoy));
    const plan = efectivo ? planDelDia(efectivo, hoy) : null;
    const sesionesHoy = sesiones.filter((s) => s.user_id === perfil.id && s.dia === hoy).sort((a, b) => a.entrada.localeCompare(b.entrada));
    // Una jornada abierta de ayer (olvidada) sigue contando como abierta hasta que el servidor la cierre.
    const abierta = sesiones.find((s) => s.user_id === perfil.id && !s.salida) ?? null;
    const referencia = abierta ?? sesionesHoy.at(-1) ?? null;
    const tramos = actividad.filter((a) => a.user_id === perfil.id);
    const presencia = presenciaDe(referencia, tramos, ahora);
    let totalMs = 0;
    let activoMs = 0;
    let inactivoMs = 0;
    for (const s of sesionesHoy) {
      const t = tiempoDeSesion(s, tramos, ahora);
      totalMs += t.totalMs;
      activoMs += t.activoMs;
      inactivoMs += t.inactivoMs;
    }
    const estadoDia = abierta && !sesionesHoy.some((s) => !s.salida) ? 'EN_JORNADA' : estadoDelDia(plan, zona, sesionesHoy, ahora);
    return { perfil, zona, hoy, efectivo, plan, sesionesHoy, abierta, estadoDia, presencia, totalMs, activoMs, inactivoMs, entrada: sesionesHoy[0]?.entrada ?? null };
  });
  const peso = (f: FilaEquipo) => (f.estadoDia === 'EN_JORNADA' ? PESO[f.presencia.estado] : PESO[f.estadoDia]);
  return filas.sort((a, b) => peso(a) - peso(b) || a.perfil.nombre.localeCompare(b.perfil.nombre, 'es'));
}

export interface Movimiento {
  tipo: 'ENTRADA' | 'SALIDA';
  instante: number;
  sesion: WorkSession;
  perfil: Profile | undefined;
}

/** Entradas y salidas de las últimas horas, de la más reciente a la más antigua. */
export function movimientos(sesiones: WorkSession[], perfiles: Profile[], ahora: number, horas = 24): Movimiento[] {
  const desde = ahora - horas * 3_600_000;
  const out: Movimiento[] = [];
  for (const s of sesiones) {
    const perfil = perfiles.find((p) => p.id === s.user_id);
    const e = Date.parse(s.entrada);
    if (e >= desde) out.push({ tipo: 'ENTRADA', instante: e, sesion: s, perfil });
    if (s.salida) {
      const x = Date.parse(s.salida);
      if (x >= desde) out.push({ tipo: 'SALIDA', instante: x, sesion: s, perfil });
    }
  }
  return out.sort((a, b) => b.instante - a.instante);
}

// ── Un mes de una persona ────────────────────────────────────────────────────

export interface MesDePersona {
  perfil: Profile;
  zona: string;
  efectivo: HorarioEfectivo | null;
  dias: ResumenDia[];
  resumen: ResumenMes;
}

/** Lo previsto frente a lo real, día por día, de una persona en un mes. */
export function mesDePersona(perfil: Profile, horarios: WorkSchedule[], sesiones: WorkSession[], actividad: WorkActivity[], periodo: string, ahora: number): MesDePersona {
  const hs = deLaPersona(horarios, perfil.id);
  const efectivo = horarioDelMes(hs, periodo);
  const zona = efectivo?.zona_horaria ?? zonaDe(hs);
  if (!efectivo) return { perfil, zona, efectivo, dias: [], resumen: resumenDelMes([], fechaLocal(ahora, zona)) };
  const suyas = sesiones.filter((s) => s.user_id === perfil.id);
  const tramos = actividad.filter((a) => a.user_id === perfil.id);
  const dias = expandirMes(efectivo, periodo).map((plan) => resumenDelDia(plan, zona, suyas, tramos, ahora));
  return { perfil, zona, efectivo, dias, resumen: resumenDelMes(dias, fechaLocal(ahora, zona)) };
}

/** Porcentaje (0–1) del tiempo trabajado en que la persona estuvo activa. */
export const proporcionActiva = (activoMs: number, inactivoMs: number): number => (activoMs + inactivoMs > 0 ? activoMs / (activoMs + inactivoMs) : 0);
