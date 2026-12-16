/**
 * Informes de Dirección General. Lógica pura.
 *
 * Resume una **semana** (lunes a domingo) o un **mes** en cuatro bloques —trabajo del equipo, horas y jornadas, ventas y Marketing,
 * RR. HH. y Sistemas— con listas que el CEO ya lee por RLS: no hay permisos ni tablas nuevas.
 *
 * Dos reglas que valen para todo el informe:
 * - **Los días son los de Ecuador**: un instante cae en el día que era en Guayaquil, mire quien mire y desde donde mire.
 * - **Un periodo en curso se compara con los mismos días del anterior** (lunes a hoy contra lunes a hoy), no con el anterior entero.
 *
 * Qué cuenta como «terminada»: en `tasks` (Diseño y Sistemas) llegar a `APROBADO` (`completada_en`, migración 0015); en las tareas que
 * Dirección asigna en Mi espacio, `HECHA`. «A tiempo» = el día en que se terminó no es posterior al día en que vencía.
 */
import { sinIdeas } from '@/lib/audiovisual';
import { cargaDelEquipo } from '@/lib/bandeja';
import { totalesVentas } from '@/lib/crm';
import { capitalize, fmtInt, fmtPct, fmtUsd } from '@/lib/format';
import {
  ZONA_ECUADOR,
  diaIsoDe,
  fechaLocal,
  fmtDuracion,
  horarioDePersona,
  horasDeDia,
  intervaloUtc,
  periodoDeFecha,
  planDelDiaDePersona,
  registraJornada,
  resumenDelDia,
  tiempoPorArea,
  sumarDias,
  sumarMeses,
  type TiempoPorArea,
} from '@/lib/jornada';
import { rolesDe } from '@/lib/permissions';
import { esAsignada, estaAbierta } from '@/lib/miEspacio';
import { nivelPresupuesto, sumar, type NivelPresupuesto } from '@/lib/marketing';
import { enProceso, esActivo, estaEstancado } from '@/lib/rrhh';
import { esGrave, sinAtender, tareaHecha } from '@/lib/sistemas';
import {
  CANALES_PAUTA,
  type Campaign,
  type CanalPauta,
  type Candidate,
  type ChannelBudget,
  type Lead,
  type MarketingMetric,
  type Profile,
  type SyncRun,
  type SysError,
  type Task,
  type UserTask,
  type Vendedor,
  type Venta,
  type WorkActivity,
  type WorkSchedule,
  type WorkSession,
} from '@/types/domain';

// ── Periodos ────────────────────────────────────────────────────────────────

export type Cadencia = 'SEMANA' | 'MES';

/** Un tramo de días (`YYYY-MM-DD`), con los dos extremos incluidos. */
export interface Rango {
  desde: string;
  hasta: string;
}

export interface Periodo extends Rango {
  cadencia: Cadencia;
}

/** El día de Ecuador en el que cae un instante. */
export const diaEc = (instante: string | number): string => fechaLocal(typeof instante === 'number' ? instante : Date.parse(instante), ZONA_ECUADOR);

export const enRango = (dia: string | null | undefined, r: Rango): boolean => !!dia && dia >= r.desde && dia <= r.hasta;

const cuando = (instante: string | null | undefined, r: Rango): boolean => !!instante && enRango(diaEc(instante), r);

/** La semana (lunes a domingo) o el mes que contiene `dia`. */
export function periodoQueContiene(cadencia: Cadencia, dia: string): Periodo {
  if (cadencia === 'SEMANA') {
    const desde = sumarDias(dia, 1 - diaIsoDe(dia));
    return { cadencia, desde, hasta: sumarDias(desde, 6) };
  }
  const desde = periodoDeFecha(dia);
  return { cadencia, desde, hasta: sumarDias(sumarMeses(desde, 1), -1) };
}

export function moverPeriodo(p: Periodo, n: number): Periodo {
  return periodoQueContiene(p.cadencia, p.cadencia === 'SEMANA' ? sumarDias(p.desde, 7 * n) : sumarMeses(p.desde, n));
}

/** Lo que se abre al entrar: la última semana **completa**, o el mes en curso. */
export function periodoInicial(cadencia: Cadencia, hoy: string): Periodo {
  const actual = periodoQueContiene(cadencia, hoy);
  return cadencia === 'SEMANA' ? moverPeriodo(actual, -1) : actual;
}

export const enCurso = (p: Rango, hoy: string): boolean => hoy >= p.desde && hoy <= p.hasta;
export const haySiguiente = (p: Periodo, hoy: string): boolean => moverPeriodo(p, 1).desde <= hoy;

const diasEntre = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Contra qué se compara: el periodo anterior; si `p` está en curso, solo sus mismos primeros días. */
export function comparacionDe(p: Periodo, hoy: string): Rango {
  const previo = moverPeriodo(p, -1);
  if (!enCurso(p, hoy)) return { desde: previo.desde, hasta: previo.hasta };
  const hasta = sumarDias(previo.desde, diasEntre(p.desde, hoy));
  return { desde: previo.desde, hasta: hasta < previo.hasta ? hasta : previo.hasta };
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const diaYMes = (dia: string): string => `${Number(dia.slice(8, 10))} de ${MESES[Number(dia.slice(5, 7)) - 1]}`;

/** «Semana del 30 de noviembre al 6 de diciembre de 2026» · «Diciembre de 2026». */
export function tituloPeriodo(p: Periodo): string {
  if (p.cadencia === 'MES') return capitalize(`${MESES[Number(p.desde.slice(5, 7)) - 1]} de ${p.desde.slice(0, 4)}`);
  const mismoMes = p.desde.slice(0, 7) === p.hasta.slice(0, 7);
  const inicio = mismoMes ? String(Number(p.desde.slice(8, 10))) : diaYMes(p.desde);
  return `Semana del ${inicio} al ${diaYMes(p.hasta)} de ${p.hasta.slice(0, 4)}`;
}

// ── Diferencia con el periodo anterior ──────────────────────────────────────

export interface Diferencia {
  texto: string;
  sentido: 'sube' | 'baja' | 'igual';
}

/**
 * Cómo se cuenta un cambio: las cantidades por diferencia («+3»), el dinero por porcentaje («+12 %») y las proporciones en puntos
 * («+5 puntos»). Devuelve `null` cuando no hay con qué comparar (sin dato en alguno, o dinero partiendo de cero).
 */
export function diferencia(actual: number | null, anterior: number | null, tipo: 'cantidad' | 'dinero' | 'proporcion'): Diferencia | null {
  if (actual == null || anterior == null) return null;
  const d = actual - anterior;
  const sentido = (x: number): Diferencia['sentido'] => (x > 0 ? 'sube' : x < 0 ? 'baja' : 'igual');
  const signo = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '');
  if (tipo === 'cantidad') return { texto: d === 0 ? 'igual' : `${signo(d)}${fmtInt(Math.abs(d))}`, sentido: sentido(d) };
  if (tipo === 'proporcion') {
    const puntos = Math.round(d * 100);
    return { texto: puntos === 0 ? 'igual' : `${signo(puntos)}${Math.abs(puntos)} ${Math.abs(puntos) === 1 ? 'punto' : 'puntos'}`, sentido: sentido(puntos) };
  }
  if (anterior === 0) return actual === 0 ? { texto: 'igual', sentido: 'igual' } : null;
  const pct = Math.round((d / anterior) * 100);
  return { texto: pct === 0 ? 'igual' : `${signo(pct)}${fmtInt(Math.abs(pct))} %`, sentido: sentido(pct) };
}

// ── Trabajo del equipo ──────────────────────────────────────────────────────

/** Sin la migración 0015 el campo ni viene en la fila: se usa el último cambio de una tarea aprobada, que es aproximado. */
export const conFechaDeCierre = (tareas: Task[]): boolean => tareas.every((t) => 'completada_en' in t);

export function terminadaEn(t: Task): string | null {
  if (!tareaHecha(t)) return null;
  return 'completada_en' in t ? (t.completada_en ?? null) : t.actualizado_en;
}

interface Trabajo {
  responsable: string | null;
  creada: string;
  terminada: string | null;
  vence: string | null;
}

function trabajos(tareas: Task[], miTareas: UserTask[]): Trabajo[] {
  return [
    ...tareas.map((t) => ({
      responsable: t.asignado_a,
      creada: diaEc(t.creado_en),
      terminada: terminadaEn(t) ? diaEc(terminadaEn(t)!) : null,
      vence: t.fecha_limite ? diaEc(t.fecha_limite) : null,
    })),
    ...miTareas.filter(esAsignada).map((t) => ({
      responsable: t.asignado_a,
      creada: diaEc(t.creado_en),
      terminada: !estaAbierta(t) && t.completada_en ? diaEc(t.completada_en) : null,
      vence: t.fecha_limite,
    })),
  ];
}

export interface CifrasTrabajo {
  creadas: number;
  terminadas: number;
  /** De las terminadas, cuántas tenían fecha y cuántas llegaron a ella. */
  conFecha: number;
  aTiempo: number;
  /** `aTiempo ÷ conFecha`; `null` si ninguna tenía fecha. */
  puntualidad: number | null;
}

function cifrasTrabajo(lista: Trabajo[], r: Rango): CifrasTrabajo {
  const terminadas = lista.filter((t) => enRango(t.terminada, r));
  const conFecha = terminadas.filter((t) => t.vence);
  const aTiempo = conFecha.filter((t) => t.terminada! <= t.vence!);
  return {
    creadas: lista.filter((t) => enRango(t.creada, r)).length,
    terminadas: terminadas.length,
    conFecha: conFecha.length,
    aTiempo: aTiempo.length,
    puntualidad: conFecha.length ? aTiempo.length / conFecha.length : null,
  };
}

export interface FilaTrabajo {
  id: string;
  nombre: string;
  terminadas: number;
  conFecha: number;
  aTiempo: number;
  /** Lo que tiene abierto y lo vencido **ahora mismo** (no del periodo). */
  abiertas: number;
  vencidas: number;
}

export interface InformeTrabajo {
  actual: CifrasTrabajo;
  anterior: CifrasTrabajo;
  /** Tareas abiertas que ya pasaron su fecha, ahora mismo. */
  vencidasHoy: number;
  personas: FilaTrabajo[];
  /** La fecha de cierre de las tareas de tablero es aproximada (falta la migración 0015). */
  aproximado: boolean;
}

export const SIN_RESPONSABLE = 'sin-responsable';

export function informeTrabajo(
  d: { perfiles: Profile[]; tareasDiseno: Task[]; tareasVideo?: Task[]; tareasSistemas: Task[]; tareasSeo?: Task[]; miTareas: UserTask[] },
  p: Rango,
  previo: Rango,
  ahora: number,
): InformeTrabajo {
  // Las ideas de video son apuntes, no trabajo encargado.
  const tareas = [...d.tareasDiseno, ...sinIdeas(d.tareasVideo ?? []), ...d.tareasSistemas, ...(d.tareasSeo ?? [])];
  const lista = trabajos(tareas, d.miTareas);
  const hoy = new Date(ahora);
  const carga = new Map(cargaDelEquipo({ ...d, hoy }).map((c) => [c.persona.id, c]));
  const nombre = new Map(d.perfiles.map((x) => [x.id, x.nombre]));

  const ids = new Set<string>(carga.keys());
  for (const t of lista) if (enRango(t.terminada, p)) ids.add(t.responsable ?? SIN_RESPONSABLE);

  const personas = [...ids]
    .map((id) => {
      const c = cifrasTrabajo(
        lista.filter((t) => (t.responsable ?? SIN_RESPONSABLE) === id),
        p,
      );
      return {
        id,
        nombre: id === SIN_RESPONSABLE ? 'Sin responsable' : (nombre.get(id) ?? 'Cuenta eliminada'),
        terminadas: c.terminadas,
        conFecha: c.conFecha,
        aTiempo: c.aTiempo,
        abiertas: carga.get(id)?.total ?? 0,
        vencidas: carga.get(id)?.vencidas ?? 0,
      };
    })
    .sort((a, b) => b.terminadas - a.terminadas || b.vencidas - a.vencidas || a.nombre.localeCompare(b.nombre, 'es'));

  const hoyDia = diaEc(ahora);
  const vencidasHoy =
    tareas.filter((t) => !tareaHecha(t) && !!t.fecha_limite && Date.parse(t.fecha_limite) < ahora).length +
    d.miTareas.filter((t) => esAsignada(t) && estaAbierta(t) && !!t.fecha_limite && t.fecha_limite < hoyDia).length;

  return { actual: cifrasTrabajo(lista, p), anterior: cifrasTrabajo(lista, previo), vencidasHoy, personas, aproximado: !conFechaDeCierre(tareas) };
}

// ── Horas y jornadas ────────────────────────────────────────────────────────

export interface CifrasJornada {
  trabajadoMs: number;
  /** Lo que sumaban los horarios de los días **ya terminados**. */
  previstoMs: number;
  /** Lo trabajado en esos mismos días terminados: es lo que se compara con lo previsto. */
  comparableMs: number;
  activoMs: number;
  inactivoMs: number;
  tardes: number;
  sinRegistro: number;
}

export interface FilaJornada extends CifrasJornada {
  id: string;
  nombre: string;
  /** Algún día del periodo tenía horario. */
  conHorario: boolean;
  /** Lo trabajado en el periodo en cada área (solo con quien lleva más de una; vacío si lleva una sola). */
  porArea: TiempoPorArea[];
}

export interface InformeJornadas {
  actual: CifrasJornada;
  anterior: CifrasJornada;
  personas: FilaJornada[];
  /** No hay ningún horario ni jornada que contar. */
  vacio: boolean;
}

const jornadaCero = (): CifrasJornada => ({ trabajadoMs: 0, previstoMs: 0, comparableMs: 0, activoMs: 0, inactivoMs: 0, tardes: 0, sinRegistro: 0 });

const CLAVES_JORNADA = Object.keys(jornadaCero()) as (keyof CifrasJornada)[];

function jornadaDePersona(
  persona: Profile,
  r: Rango,
  d: { horarios: WorkSchedule[]; sesiones: WorkSession[]; actividad: WorkActivity[] },
  ahora: number,
): CifrasJornada & { conHorario: boolean; porArea: TiempoPorArea[] } {
  const out = { ...jornadaCero(), conHorario: false, porArea: [] as TiempoPorArea[] };
  const sesiones = d.sesiones.filter((s) => s.user_id === persona.id);
  const tramos = d.actividad.filter((t) => t.user_id === persona.id);
  const alta = diaEc(persona.creado_en);

  for (let dia = r.desde; dia <= r.hasta; dia = sumarDias(dia, 1)) {
    // Todas las áreas de la persona: lo previsto de un día suma los tramos de cada una.
    const efectivo = horarioDePersona(d.horarios, persona, periodoDeFecha(dia));
    const zona = efectivo?.zona ?? ZONA_ECUADOR;
    if (dia > fechaLocal(ahora, zona)) break;
    const delDia = sesiones.filter((s) => s.dia === dia);
    // Antes de existir la cuenta no hay nada que exigir.
    if (dia < alta && delDia.length === 0) continue;

    const plan = efectivo
      ? planDelDiaDePersona(efectivo, dia)
      : { fecha: dia, trabaja: false, inicio: '', fin: '', excepcion: false, sinHorario: true };
    const res = resumenDelDia(plan, zona, delDia, tramos, ahora);
    const iv = intervaloUtc(plan, zona);
    // Hoy todavía no «debe» horas mientras no pase la hora de salida prevista (o el día, si no tocaba trabajar).
    const terminado = iv ? ahora >= iv.fin : dia < fechaLocal(ahora, zona);

    if (plan.trabaja) out.conHorario = true;
    out.trabajadoMs += res.trabajadoMs;
    out.activoMs += res.activoMs;
    out.inactivoMs += res.inactivoMs;
    if (terminado) {
      out.comparableMs += res.trabajadoMs;
      if (plan.trabaja) out.previstoMs += horasDeDia(plan) * 3_600_000;
    }
    if (res.tarde) out.tardes++;
    if (res.sinRegistro && dia >= alta) out.sinRegistro++;
  }
  // Lo trabajado por área: solo tiene sentido con más de una.
  if (rolesDe(persona).length > 1) {
    out.porArea = tiempoPorArea(sesiones.filter((s) => s.dia >= r.desde && s.dia <= r.hasta), tramos, persona.rol_principal, ahora);
  }
  return out;
}

export function informeJornadas(
  d: { perfiles: Profile[]; horarios: WorkSchedule[]; sesiones: WorkSession[]; actividad: WorkActivity[] },
  p: Rango,
  previo: Rango,
  ahora: number,
): InformeJornadas {
  const equipo = d.perfiles.filter(registraJornada);
  const sumarTodo = (lista: CifrasJornada[]): CifrasJornada =>
    lista.reduce((acc, x) => {
      for (const k of CLAVES_JORNADA) acc[k] += x[k];
      return acc;
    }, jornadaCero());

  const personas = equipo
    .map((persona) => ({ id: persona.id, nombre: persona.nombre, ...jornadaDePersona(persona, p, d, ahora) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const actual = sumarTodo(personas);
  return {
    actual,
    anterior: sumarTodo(equipo.map((persona) => jornadaDePersona(persona, previo, d, ahora))),
    personas,
    vacio: actual.trabajadoMs === 0 && personas.every((x) => !x.conHorario),
  };
}

// ── Ventas y Marketing ──────────────────────────────────────────────────────

export interface CifrasVentas {
  facturado: number;
  planes: number;
  anuales: number;
  pruebas: number;
  prospectos: number;
  ganados: number;
  perdidos: number;
}

function cifrasVentas(ventas: Venta[], leads: Lead[], r: Rango): CifrasVentas {
  const t = totalesVentas(ventas.filter((v) => cuando(v.creado_en, r)));
  return {
    facturado: t.facturado,
    planes: t.planes,
    anuales: t.anuales,
    pruebas: t.pruebas,
    prospectos: leads.filter((l) => cuando(l.creado_en, r)).length,
    ganados: leads.filter((l) => l.estado === 'GANADO' && cuando(l.cerrado_en, r)).length,
    perdidos: leads.filter((l) => l.estado === 'PERDIDO' && cuando(l.cerrado_en, r)).length,
  };
}

export const TOP_VENDEDORES = 5;

export interface FilaVendedor {
  id: string;
  nombre: string;
  planes: number;
  facturado: number;
}

export interface FilaCanal {
  canal: CanalPauta;
  gasto: number;
  leads: number;
  conversiones: number;
}

export interface InformeComercial {
  actual: CifrasVentas;
  anterior: CifrasVentas;
  vendedores: FilaVendedor[];
  pauta: { gasto: number; leads: number; conversiones: number };
  pautaAnterior: { gasto: number; leads: number; conversiones: number };
  canales: FilaCanal[];
  /** El tope del mes en que termina el periodo, contra lo gastado en ese mes hasta ese día. */
  presupuesto: { mes: string; asignado: number; gastado: number; nivel: NivelPresupuesto };
  /** Días de campañas activas del periodo que aún no tienen resultados cargados. */
  diasSinCargar: number;
  /** Última lectura de Connexo Sellers que salió bien (nulo si no hay ninguna). */
  leidoDeSellers: string | null;
}

export function informeComercial(
  d: {
    ventas: Venta[];
    leads: Lead[];
    vendedores: Vendedor[];
    campanas: Campaign[];
    metricas: MarketingMetric[];
    presupuestos: ChannelBudget[];
    lecturas: SyncRun[];
  },
  p: Rango,
  previo: Rango,
  ahora: number,
): InformeComercial {
  const nombre = new Map(d.vendedores.map((v) => [v.id, v.nombre]));
  const porVendedor = new Map<string, FilaVendedor>();
  for (const v of d.ventas) {
    if (v.anulada_en || v.monto <= 0 || !cuando(v.creado_en, p)) continue;
    const f = porVendedor.get(v.vendedor_id) ?? { id: v.vendedor_id, nombre: nombre.get(v.vendedor_id) ?? 'Vendedor sin nombre', planes: 0, facturado: 0 };
    f.planes++;
    f.facturado += v.monto;
    porVendedor.set(v.vendedor_id, f);
  }

  const canalDe = new Map(d.campanas.map((c) => [c.id, c.canal]));
  const enP = d.metricas.filter((m) => enRango(m.fecha, p));
  const pautaDe = (ms: MarketingMetric[]) => {
    const t = sumar(ms);
    return { gasto: t.gasto, leads: t.leads, conversiones: t.conversiones };
  };
  const canales = CANALES_PAUTA.map((canal) => ({ canal, ...pautaDe(enP.filter((m) => canalDe.get(m.campaign_id) === canal)) })).filter(
    (c) => c.gasto > 0 || c.leads > 0 || c.conversiones > 0,
  );

  const hoy = diaEc(ahora);
  const corte = p.hasta < hoy ? p.hasta : hoy;
  const mes = periodoDeFecha(corte);
  const asignado = d.presupuestos.filter((b) => b.periodo === mes).reduce((s, b) => s + b.monto, 0);
  const gastado = sumar(d.metricas.filter((m) => m.fecha >= mes && m.fecha <= corte)).gasto;

  // Un día cuenta como «sin cargar» cuando ya terminó, la campaña corría y no tiene registro.
  const ayer = sumarDias(hoy, -1);
  const cargados = new Set(d.metricas.map((m) => `${m.campaign_id}|${m.fecha}`));
  let diasSinCargar = 0;
  for (const c of d.campanas) {
    if (c.estado !== 'ACTIVA') continue;
    const desde = c.fecha_inicio > p.desde ? c.fecha_inicio : p.desde;
    const hasta = [c.fecha_fin, p.hasta, ayer].sort()[0];
    for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) if (!cargados.has(`${c.id}|${dia}`)) diasSinCargar++;
  }

  const leidoDeSellers =
    d.lecturas
      .filter((l) => l.estado !== 'ERROR')
      .map((l) => l.terminado_en)
      .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

  return {
    actual: cifrasVentas(d.ventas, d.leads, p),
    anterior: cifrasVentas(d.ventas, d.leads, previo),
    vendedores: [...porVendedor.values()].sort((a, b) => b.facturado - a.facturado || b.planes - a.planes || a.nombre.localeCompare(b.nombre, 'es')).slice(0, TOP_VENDEDORES),
    pauta: pautaDe(enP),
    pautaAnterior: pautaDe(d.metricas.filter((m) => enRango(m.fecha, previo))),
    canales,
    presupuesto: { mes, asignado, gastado, nivel: nivelPresupuesto(gastado, asignado) },
    diasSinCargar,
    leidoDeSellers,
  };
}

// ── RR. HH. y Sistemas ──────────────────────────────────────────────────────

export interface CifrasPersonal {
  postulantes: number;
  activados: number;
  descartados: number;
  bajas: number;
}

const cifrasPersonal = (cs: Candidate[], r: Rango): CifrasPersonal => ({
  postulantes: cs.filter((c) => cuando(c.creado_en, r)).length,
  activados: cs.filter((c) => cuando(c.activado_en, r)).length,
  descartados: cs.filter((c) => c.estado === 'DESCARTADO' && cuando(c.salida_en, r)).length,
  bajas: cs.filter((c) => c.estado === 'BAJA' && cuando(c.salida_en, r)).length,
});

export interface CifrasSistemas {
  /** Fallos graves distintos que aparecieron por primera vez. */
  erroresNuevos: number;
  erroresResueltos: number;
  solicitudesRecibidas: number;
  solicitudesHechas: number;
  tareasHechas: number;
}

function cifrasSistemas(errores: SysError[], tareas: Task[], r: Rango): CifrasSistemas {
  const solicitudes = tareas.filter((t) => t.metadata_json?.solicitud);
  return {
    erroresNuevos: errores.filter((e) => esGrave(e) && cuando(e.primera_vez, r)).length,
    erroresResueltos: errores.filter((e) => esGrave(e) && e.estado === 'RESUELTO' && cuando(e.atendido_en, r)).length,
    solicitudesRecibidas: solicitudes.filter((t) => cuando(t.creado_en, r)).length,
    solicitudesHechas: solicitudes.filter((t) => cuando(terminadaEn(t), r)).length,
    tareasHechas: tareas.filter((t) => cuando(terminadaEn(t), r)).length,
  };
}

export interface InformePersonasSistemas {
  rrhh: { actual: CifrasPersonal; anterior: CifrasPersonal; enProceso: number; estancados: number; activos: number };
  sistemas: { actual: CifrasSistemas; anterior: CifrasSistemas; sinAtender: number; solicitudesAbiertas: number };
}

export function informePersonasSistemas(
  d: { candidatos: Candidate[]; errores: SysError[]; tareasSistemas: Task[] },
  p: Rango,
  previo: Rango,
  ahora: number,
): InformePersonasSistemas {
  const hoy = new Date(ahora);
  return {
    rrhh: {
      actual: cifrasPersonal(d.candidatos, p),
      anterior: cifrasPersonal(d.candidatos, previo),
      enProceso: d.candidatos.filter(enProceso).length,
      estancados: d.candidatos.filter((c) => estaEstancado(c, hoy)).length,
      activos: d.candidatos.filter(esActivo).length,
    },
    sistemas: {
      actual: cifrasSistemas(d.errores, d.tareasSistemas, p),
      anterior: cifrasSistemas(d.errores, d.tareasSistemas, previo),
      sinAtender: d.errores.filter(sinAtender).length,
      solicitudesAbiertas: d.tareasSistemas.filter((t) => t.metadata_json?.solicitud && !tareaHecha(t)).length,
    },
  };
}

// ── En pocas líneas ─────────────────────────────────────────────────────────

const n = (x: number, uno: string, varios: string) => `${fmtInt(x)} ${x === 1 ? uno : varios}`;

export interface LineaResumen {
  area: 'Equipo' | 'Jornadas' | 'Ventas' | 'Marketing' | 'RR. HH.' | 'Sistemas';
  texto: string;
}

/** Una o dos frases por área, sin adjetivos: lo que pasó y lo que quedó pendiente. Es lo que se copia (y, más adelante, el correo). */
export function resumenEnLineas(i: { trabajo: InformeTrabajo; jornadas: InformeJornadas; comercial: InformeComercial; resto: InformePersonasSistemas }): LineaResumen[] {
  const { trabajo: t, jornadas: j, comercial: c, resto: r } = i;
  const out: LineaResumen[] = [];

  const puntual = t.actual.puntualidad == null ? '' : ` (${fmtPct(t.actual.puntualidad, 0)} a tiempo)`;
  out.push({
    area: 'Equipo',
    texto: `${n(t.actual.terminadas, 'tarea terminada', 'tareas terminadas')}${puntual} y ${n(t.actual.creadas, 'nueva', 'nuevas')}. ${
      t.vencidasHoy === 0 ? 'Nada vencido hoy.' : `${n(t.vencidasHoy, 'sigue vencida', 'siguen vencidas')} hoy.`
    }`,
  });

  if (!j.vacio) {
    const extras = [
      j.actual.tardes > 0 ? n(j.actual.tardes, 'llegada tarde', 'llegadas tarde') : '',
      j.actual.sinRegistro > 0 ? n(j.actual.sinRegistro, 'día sin registro', 'días sin registro') : '',
    ].filter(Boolean);
    // Lo previsto solo suma días terminados: si además hay horas de un día en curso, se dicen aparte para no mezclarlas.
    const { trabajadoMs, comparableMs, previstoMs } = j.actual;
    const horas =
      previstoMs === 0
        ? `${fmtDuracion(trabajadoMs)} trabajadas.`
        : comparableMs === trabajadoMs
          ? `${fmtDuracion(trabajadoMs)} trabajadas de ${fmtDuracion(previstoMs)} previstas.`
          : `${fmtDuracion(trabajadoMs)} trabajadas. En los días ya terminados, ${fmtDuracion(comparableMs)} de ${fmtDuracion(previstoMs)} previstas.`;
    out.push({ area: 'Jornadas', texto: `${horas}${extras.length ? ` ${capitalize(extras.join(' y '))}.` : ''}` });
  }

  out.push({
    area: 'Ventas',
    texto: `${fmtUsd(c.actual.facturado)} facturados en ${n(c.actual.planes, 'plan', 'planes')}. ${n(c.actual.prospectos, 'prospecto nuevo', 'prospectos nuevos')}, ${n(c.actual.ganados, 'ganado', 'ganados')} y ${n(c.actual.perdidos, 'perdido', 'perdidos')}.`,
  });
  out.push({
    area: 'Marketing',
    texto: `${fmtUsd(c.pauta.gasto)} en pauta y ${n(c.pauta.leads, 'contacto', 'contactos')}.${c.diasSinCargar > 0 ? ` Faltan ${n(c.diasSinCargar, 'día', 'días')} de resultados por cargar.` : ''}`,
  });
  out.push({
    area: 'RR. HH.',
    texto: `${n(r.rrhh.actual.postulantes, 'postulante nuevo', 'postulantes nuevos')} y ${n(r.rrhh.actual.activados, 'vendedor activado', 'vendedores activados')}. ${fmtInt(r.rrhh.enProceso)} en proceso${
      r.rrhh.estancados > 0 ? `, ${n(r.rrhh.estancados, 'estancado', 'estancados')}` : ''
    }.`,
  });
  out.push({
    area: 'Sistemas',
    texto: `${n(r.sistemas.actual.erroresNuevos, 'error grave nuevo', 'errores graves nuevos')} y ${n(r.sistemas.actual.erroresResueltos, 'resuelto', 'resueltos')}; ${
      r.sistemas.sinAtender === 0 ? 'ninguno sin atender' : `${fmtInt(r.sistemas.sinAtender)} sin atender`
    }. ${n(r.sistemas.actual.solicitudesRecibidas, 'solicitud recibida', 'solicitudes recibidas')}.`,
  });
  return out;
}

/** El texto que se copia al portapapeles. */
export function textoDelResumen(p: Periodo, lineas: LineaResumen[], hoy: string): string {
  const parcial = enCurso(p, hoy) ? ` (en curso, hasta el ${diaYMes(hoy)})` : '';
  return [`Connexo — ${tituloPeriodo(p)}${parcial}`, '', ...lineas.map((l) => `• ${l.area}: ${l.texto}`)].join('\n');
}

/** Nombre del archivo al guardar como PDF (el navegador usa el título de la página). */
export const nombreDeArchivo = (p: Periodo): string => `Informe Connexo ${p.cadencia === 'SEMANA' ? `semana ${p.desde}` : p.desde.slice(0, 7)}`;
