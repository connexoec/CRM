/**
 * ¿Trabaja esa persona ese día, y a qué horas? Cruza el horario que arma cada quien (`work_schedules`) con los calendarios en
 * preparación de Dirección. Lógica pura y solo de pantalla: la base no lo impone (en Preparación únicamente escribe el CEO).
 *
 * El «día» es el de la cuadrícula de quien mira (Dirección, en Ecuador) y se compara con esa misma fecha del horario de la persona,
 * que está en SU zona horaria. Las horas se convierten a instantes, así que cada quien las lee en la suya.
 */
import { startOfDay, toDateInput } from '@/lib/format';
import { convertirHora, DIAS_SEMANA, fechaLocal, horaLocal, horarioDelMes, localAUtc, offsetMs, periodoDeFecha, planDelDia } from '@/lib/jornada';
import { tieneRol } from '@/lib/permissions';
import type { AreaPlan, CalPlanItem, PatronDia, Profile, Rol, WorkSchedule } from '@/types/domain';

export type EstadoDisponible = 'TRABAJA' | 'LIBRE' | 'SIN_HORARIO';

export interface Turno {
  userId: string;
  estado: EstadoDisponible;
  /** Zona de la persona (vacía si no tiene horario). */
  zona: string;
  /** Horas «HH:MM» en SU zona (vacías si no trabaja). */
  inicio: string;
  fin: string;
  /** Los mismos extremos como instantes (0 si no trabaja). */
  desde: number;
  hasta: number;
  /** No armó ese mes: sigue la semana del último que sí. */
  provisional: boolean;
}

export interface Disponibilidad {
  estado: EstadoDisponible;
  turnos: Turno[];
}

export interface Horas {
  inicio: Date;
  fin: Date;
}

/** `DIA`: empieza o termina un día que no se trabaja. `HORA`: la entrega cae fuera de las horas de ese día. */
export interface Choque {
  tipo: 'DIA' | 'HORA';
  /** `YYYY-MM-DD` de la cuadrícula en el que choca. */
  fecha: string;
}

/** Solo los horarios de esa área (quien lleva varias arma uno por cada una). Las filas sin área, anteriores a la migración 0024, pertenecen a su área principal. */
export const horariosDelArea = (horarios: WorkSchedule[], area: Rol): WorkSchedule[] => horarios.filter((h) => !h.area || h.area === area);

/** Las personas activas que llevan el área, como principal o como adicional. */
export const personasDelArea = (perfiles: Profile[], area: AreaPlan): Profile[] => perfiles.filter((p) => p.activo && tieneRol(p, area));

/** A quién se le mira el horario: al responsable de la actividad; si no tiene, a las personas del área. */
export const quienesCuentan = (responsableId: string | null | undefined, personas: Pick<Profile, 'id'>[]): string[] =>
  responsableId ? [responsableId] : personas.map((p) => p.id);

/**
 * Qué horas trabaja una persona ese día EN ESA ÁREA. Quien lleva varias áreas arma un horario por cada una; para cargarle trabajo de
 * un área solo cuentan las horas de esa área (las demás están ocupadas con otro trabajo). Sin `area` (o con filas que no la traen,
 * antes de la migración 0024) se usan todos los horarios de la persona.
 */
export function turnoDe(horarios: WorkSchedule[], userId: string, fecha: string, area?: Rol): Turno {
  const vacio: Turno = { userId, estado: 'SIN_HORARIO', zona: '', inicio: '', fin: '', desde: 0, hasta: 0, provisional: false };
  const suyos = horarios
    .filter((h) => h.user_id === userId && (!area || !h.area || h.area === area))
    .sort((a, b) => b.periodo.localeCompare(a.periodo));
  const h = horarioDelMes(suyos, periodoDeFecha(fecha));
  if (!h) return vacio;
  const d = planDelDia(h, fecha);
  const base: Turno = { ...vacio, zona: h.zona_horaria, provisional: h.heredado };
  if (d.sinHorario) return base;
  if (!d.trabaja) return { ...base, estado: 'LIBRE' };
  return {
    ...base,
    estado: 'TRABAJA',
    inicio: d.inicio,
    fin: d.fin,
    desde: localAUtc(fecha, d.inicio, h.zona_horaria),
    hasta: localAUtc(fecha, d.fin, h.zona_horaria),
  };
}

/** De varias personas a la vez: basta con que una trabaje. Si de alguna no se sabe, el día no se da por libre. */
export function disponibilidad(horarios: WorkSchedule[], ids: string[], fecha: string, area?: Rol): Disponibilidad {
  const turnos = ids.map((id) => turnoDe(horarios, id, fecha, area));
  const estado: EstadoDisponible = turnos.some((t) => t.estado === 'TRABAJA')
    ? 'TRABAJA'
    : turnos.length === 0 || turnos.some((t) => t.estado === 'SIN_HORARIO')
      ? 'SIN_HORARIO'
      : 'LIBRE';
  return { estado, turnos };
}

/** `entrega` = hay que entregar algo a la hora en que termina (una tarea); si no, solo importa el día. */
export function choqueDe(horarios: WorkSchedule[], ids: string[], horas: Horas, entrega: boolean): Choque | null {
  if (Number.isNaN(horas.inicio.getTime()) || Number.isNaN(horas.fin.getTime())) return null;
  const diaIni = toDateInput(horas.inicio);
  if (disponibilidad(horarios, ids, diaIni).estado === 'LIBRE') return { tipo: 'DIA', fecha: diaIni };
  const diaFin = toDateInput(horas.fin);
  const fin = disponibilidad(horarios, ids, diaFin);
  if (fin.estado === 'LIBRE') return { tipo: 'DIA', fecha: diaFin };
  if (!entrega || fin.estado !== 'TRABAJA' || fin.turnos.some((t) => t.estado === 'SIN_HORARIO')) return null;
  const vence = horas.fin.getTime();
  return fin.turnos.some((t) => t.estado === 'TRABAJA' && vence > t.desde && vence <= t.hasta) ? null : { tipo: 'HORA', fecha: diaFin };
}

/**
 * El choque de una actividad guardada. Con tablero (Diseño, Sistemas) solo las tareas pueden chocar: una «solo fecha» no le pide
 * trabajar a nadie. Sin tablero todo es una fecha del área, así que se avisa del día y no de la hora.
 */
export function choqueDeActividad(
  horarios: WorkSchedule[],
  personas: Pick<Profile, 'id'>[],
  a: Pick<CalPlanItem, 'fecha_inicio' | 'fecha_fin' | 'es_tarea' | 'detalles'>,
  conTablero: boolean,
): Choque | null {
  const entrega = conTablero && a.es_tarea !== false;
  if (conTablero && !entrega) return null;
  const ids = quienesCuentan(a.detalles?.responsable_id, personas);
  return choqueDe(horarios, ids, { inicio: new Date(a.fecha_inicio), fin: new Date(a.fecha_fin) }, entrega);
}

/**
 * Las horas con las que arranca algo ese día para caer dentro del horario: la jornada entera si es una entrega, una hora desde que
 * empieza si no. `null` si ese día no se trabaja o no se sabe. Nunca se sale del día elegido en la cuadrícula.
 */
export function horasSugeridas(horarios: WorkSchedule[], ids: string[], dia: Date, entrega: boolean): Horas | null {
  const turno = disponibilidad(horarios, ids, toDateInput(dia))
    .turnos.filter((t) => t.estado === 'TRABAJA')
    .sort((a, b) => b.hasta - a.hasta)[0];
  if (!turno) return null;
  const abre = startOfDay(dia);
  const cierra = new Date(abre);
  cierra.setHours(23, 59, 0, 0);
  const inicio = Math.min(Math.max(turno.desde, abre.getTime()), cierra.getTime() - 60_000);
  let fin = entrega ? Math.min(turno.hasta, cierra.getTime()) : inicio + 3_600_000;
  if (fin <= inicio) fin = inicio + 3_600_000;
  return { inicio: new Date(inicio), fin: new Date(fin) };
}

/** Para una tarea: los mismos días, con las horas del horario. `null` si el día de entrega no se trabaja. */
export function ajustarEntrega(horarios: WorkSchedule[], ids: string[], actual: Horas): Horas | null {
  const fin = horasSugeridas(horarios, ids, actual.fin, true);
  if (!fin) return null;
  const inicio = horasSugeridas(horarios, ids, actual.inicio, true)?.inicio ?? actual.inicio;
  return inicio < fin.fin ? { inicio, fin: fin.fin } : null;
}

// ── Textos ──────────────────────────────────────────────────────────────────

const diaCorto = new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric' });
/** «sábado 12». */
export function nombreDelDia(fecha: string): string {
  const [y, m, d] = fecha.split('-').map(Number);
  return diaCorto.format(new Date(y, m - 1, d)).replace(',', '');
}

export const primerNombre = (nombre: string): string => nombre.trim().split(/\s+/)[0] ?? nombre;

export function textoChoque(horarios: WorkSchedule[], ids: string[], perfiles: Pick<Profile, 'id' | 'nombre'>[], horas: Horas, choque: Choque): string {
  const unico = ids.length === 1 ? perfiles.find((p) => p.id === ids[0]) : undefined;
  if (choque.tipo === 'DIA') return `${unico ? `${primerNombre(unico.nombre)} no trabaja` : 'Nadie del área trabaja'} el ${nombreDelDia(choque.fecha)}.`;
  const turno = unico ? turnoDe(horarios, unico.id, choque.fecha) : undefined;
  if (!unico || !turno || turno.estado !== 'TRABAJA') return 'La entrega cae fuera del horario del área.';
  const vence = horas.fin.getTime();
  const otroDia = fechaLocal(vence, turno.zona);
  const cuando = otroDia === choque.fecha ? `a las ${horaLocal(vence, turno.zona)}` : `el ${nombreDelDia(otroDia)} a las ${horaLocal(vence, turno.zona)}`;
  return `Para ${primerNombre(unico.nombre)} vence ${cuando}, y ese día trabaja de ${turno.inicio} a ${turno.fin} (su hora).`;
}

/** «6 h más que tú», «5 h 30 min menos que tú» o `null` si es la misma hora. */
export function diferenciaHoraria(zona: string, miZona: string, ahora: number): string | null {
  const min = Math.round((offsetMs(ahora, zona) - offsetMs(ahora, miZona)) / 60_000);
  if (min === 0) return null;
  const a = Math.abs(min);
  const resto = a % 60;
  return `${Math.floor(a / 60)} h${resto ? ` ${resto} min` : ''} ${min > 0 ? 'más' : 'menos'} que tú`;
}

export interface TramoSemana {
  /** «Lun a vie», «Sáb». */
  dias: string;
  inicio: string;
  fin: string;
  /** Las mismas horas en mi zona. */
  inicioAqui: string;
  finAqui: string;
}

/** La semana de trabajo en pocas palabras: días seguidos con las mismas horas van juntos. `desde` es una fecha del mes que se mira. */
export function semanaEnTramos(patron: PatronDia[], zona: string, miZona: string, desde: string): TramoSemana[] {
  const dias = patron.slice().sort((a, b) => a.dia - b.dia);
  const grupos: PatronDia[][] = [];
  for (const d of dias) {
    if (!d.trabaja) continue;
    const g = grupos.at(-1);
    const u = g?.at(-1);
    if (g && u && u.dia === d.dia - 1 && u.inicio === d.inicio && u.fin === d.fin) g.push(d);
    else grupos.push([d]);
  }
  const corto = (dia: number) => DIAS_SEMANA[dia - 1].corto;
  return grupos.map((g) => {
    const [a, z] = [g[0], g[g.length - 1]];
    return {
      dias: g.length === 1 ? corto(a.dia) : `${corto(a.dia)} ${g.length === 2 ? 'y' : 'a'} ${corto(z.dia).toLowerCase()}`,
      inicio: a.inicio,
      fin: a.fin,
      inicioAqui: convertirHora(desde, a.inicio, zona, miZona).hora,
      finAqui: convertirHora(desde, a.fin, zona, miZona).hora,
    };
  });
}
