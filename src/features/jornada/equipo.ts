import {
  areaDeSesion,
  estadoDelDia,
  expandirMesDePersona,
  fechaLocal,
  horarioDePersona,
  periodoDeFecha,
  planDelDiaDePersona,
  presenciaDe,
  registraJornada,
  resumenDelDia,
  resumenDelMes,
  tiempoDeSesion,
  tiempoPorArea,
  zonaDePersona,
  type DiaPlan,
  type EstadoDia,
  type EstadoPresencia,
  type HorarioDePersona,
  type HorarioEfectivo,
  type ResumenDia,
  type ResumenMes,
  type TiempoPorArea,
} from '@/lib/jornada';
import { rolesDe } from '@/lib/permissions';
import type { Profile, Rol, WorkActivity, WorkSchedule, WorkSession } from '@/types/domain';

/** Las personas que marcan jornada: cuentas activas que no son Dirección General. */
export const personasQueMarcan = (perfiles: Profile[]): Profile[] => perfiles.filter(registraJornada).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

// ── «En vivo»: dónde está cada persona ahora mismo ───────────────────────────

export interface FilaEquipo {
  perfil: Profile;
  zona: string;
  /** Fecha de hoy para la persona (en su zona). */
  hoy: string;
  /** El horario del mes de su primera área con horario. */
  efectivo: HorarioEfectivo | null;
  /** El horario del mes de cada una de sus áreas. */
  horario: HorarioDePersona | null;
  /** Lo que le toca hoy, sumando todas sus áreas. */
  plan: DiaPlan | null;
  /** Las áreas que lleva (la principal primero). */
  areas: Rol[];
  /** En qué área trabaja la jornada abierta (o la última de hoy). */
  areaActual: Rol | null;
  /** Cuánto trabajó hoy en cada área (solo con tiempo). */
  porAreaHoy: TiempoPorArea[];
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
    const hs = horarios.filter((h) => h.user_id === perfil.id);
    const zona = zonaDePersona(hs, perfil);
    const hoy = fechaLocal(ahora, zona);
    const horario = horarioDePersona(hs, perfil, periodoDeFecha(hoy));
    const efectivo = horario?.areas[0]?.horario ?? null;
    const plan = horario ? planDelDiaDePersona(horario, hoy) : null;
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
    const areaActual = referencia ? areaDeSesion(referencia, perfil.rol_principal) : null;
    return {
      perfil,
      zona,
      hoy,
      efectivo,
      horario,
      plan,
      areas: rolesDe(perfil),
      areaActual,
      porAreaHoy: tiempoPorArea(sesionesHoy, tramos, perfil.rol_principal, ahora),
      sesionesHoy,
      abierta,
      estadoDia,
      presencia,
      totalMs,
      activoMs,
      inactivoMs,
      entrada: sesionesHoy[0]?.entrada ?? null,
    };
  });
  const peso = (f: FilaEquipo) => (f.estadoDia === 'EN_JORNADA' ? PESO[f.presencia.estado] : PESO[f.estadoDia]);
  return filas.sort((a, b) => peso(a) - peso(b) || a.perfil.nombre.localeCompare(b.perfil.nombre, 'es'));
}

export interface Movimiento {
  /** `CAMBIO_AREA`: la persona pasó de un área a otra (no es una entrada ni una salida del día). */
  tipo: 'ENTRADA' | 'SALIDA' | 'CAMBIO_AREA';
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
    if (e >= desde) out.push({ tipo: s.entrada_origen === 'AREA' ? 'CAMBIO_AREA' : 'ENTRADA', instante: e, sesion: s, perfil });
    // Pasar de un área a otra cierra una jornada y abre otra al instante: no cuenta como salida.
    if (s.salida && s.salida_origen !== 'AREA') {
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
  /** El horario del mes de cada una de sus áreas. */
  horario: HorarioDePersona | null;
  dias: ResumenDia[];
  resumen: ResumenMes;
  /** Lo trabajado en el mes, por área (solo las que tienen tiempo). */
  porArea: TiempoPorArea[];
}

/** Lo previsto frente a lo real, día por día, de una persona en un mes. */
export function mesDePersona(perfil: Profile, horarios: WorkSchedule[], sesiones: WorkSession[], actividad: WorkActivity[], periodo: string, ahora: number): MesDePersona {
  const hs = horarios.filter((h) => h.user_id === perfil.id);
  const horario = horarioDePersona(hs, perfil, periodo);
  const efectivo = horario?.areas[0]?.horario ?? null;
  const zona = horario?.zona ?? zonaDePersona(hs, perfil);
  if (!horario) return { perfil, zona, efectivo, horario, dias: [], resumen: resumenDelMes([], fechaLocal(ahora, zona)), porArea: [] };
  const suyas = sesiones.filter((s) => s.user_id === perfil.id);
  const tramos = actividad.filter((a) => a.user_id === perfil.id);
  const dias = expandirMesDePersona(horario, periodo).map((plan) => resumenDelDia(plan, zona, suyas, tramos, ahora));
  const delMes = suyas.filter((s) => s.dia.slice(0, 7) === periodo.slice(0, 7));
  return { perfil, zona, efectivo, horario, dias, resumen: resumenDelMes(dias, fechaLocal(ahora, zona)), porArea: tiempoPorArea(delMes, tramos, perfil.rol_principal, ahora) };
}

/** Porcentaje (0–1) del tiempo trabajado en que la persona estuvo activa. */
export const proporcionActiva = (activoMs: number, inactivoMs: number): number => (activoMs + inactivoMs > 0 ? activoMs / (activoMs + inactivoMs) : 0);
