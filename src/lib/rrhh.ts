import { ETAPAS_VENDEDOR } from '@/types/domain';
import type {
  Candidate,
  CandidateCheck,
  CandidateEvent,
  CandidatoEstado,
  ChecklistItem,
  EtapaVendedor,
  FormatoMaterial,
  MotivoSalida,
  NewCandidate,
  TipoItem,
} from '@/types/domain';

/**
 * Reglas del módulo de RR.HH. Son las MISMAS que aplican los triggers de Postgres
 * (supabase/migrations/0003_hub_rrhh.sql): aquí sirven para pintar la interfaz y emular la
 * base en modo demo; la barrera real es la base de datos.
 */

const DIA = 86_400_000;

// ── Etapas ──────────────────────────────────────────────────────────────────

export const idxEtapa = (e: EtapaVendedor) => ETAPAS_VENDEDOR.indexOf(e);
export const siguienteEtapa = (e: EtapaVendedor): EtapaVendedor | null => ETAPAS_VENDEDOR[idxEtapa(e) + 1] ?? null;
export const etapaAnterior = (e: EtapaVendedor): EtapaVendedor | null => ETAPAS_VENDEDOR[idxEtapa(e) - 1] ?? null;

/** Todavía no es vendedor activo y sigue en el proceso. */
export const enProceso = (c: Pick<Candidate, 'estado' | 'etapa'>) => c.estado === 'EN_CURSO' && c.etapa !== 'ACTIVO';
export const esActivo = (c: Pick<Candidate, 'estado' | 'etapa'>) => c.estado === 'EN_CURSO' && c.etapa === 'ACTIVO';

// ── Estancamiento ───────────────────────────────────────────────────────────

/**
 * Días en una etapa a partir de los cuales el candidato se considera estancado y salta la alerta.
 * `null` = sin umbral (el vendedor activo ya no está «avanzando»). Ajusta estos valores según
 * el ritmo real del equipo de RR.HH.
 */
export const UMBRAL_ESTANCADO_DIAS: Record<EtapaVendedor, number | null> = {
  POSTULANTE: 3,
  VALIDACION_DOCS: 7,
  CAPACITACION: 14,
  PRACTICA: 21,
  PRIMERA_VENTA: 30,
  ACTIVO: null,
};

export function diasEnEtapa(c: Pick<Candidate, 'etapa_desde'>, ahora: Date = new Date()): number {
  return Math.max(0, Math.floor((ahora.getTime() - new Date(c.etapa_desde).getTime()) / DIA));
}

export function estaEstancado(c: Pick<Candidate, 'etapa_desde' | 'etapa' | 'estado'>, ahora: Date = new Date()): boolean {
  if (c.estado !== 'EN_CURSO') return false;
  const umbral = UMBRAL_ESTANCADO_DIAS[c.etapa];
  return umbral != null && diasEnEtapa(c, ahora) > umbral;
}

// ── Próxima acción (migración 0010) ─────────────────────────────────────────

export const ACCION_MAX = 200;

/** ¿La base ya tiene las columnas de próxima acción? Sin la migración 0010 el campo ni siquiera viene en la fila. */
export const soportaAccion = (c: Pick<Candidate, 'proxima_accion'>) => 'proxima_accion' in c;

/**
 * Espejo de `trg_candidates_zaccion`: el texto se recorta (en blanco = sin acción), una fecha sin texto no tiene sentido y
 * quien salió del proceso (descartado o dado de baja) no tiene acción pendiente.
 */
export function normalizarAccion(
  texto: string | null | undefined,
  cuando: string | null | undefined,
  estado: CandidatoEstado,
): { proxima_accion: string | null; proxima_accion_en: string | null } {
  const t = texto?.trim() ? texto.trim() : null;
  if (!t || estado !== 'EN_CURSO') return { proxima_accion: null, proxima_accion_en: null };
  return { proxima_accion: t, proxima_accion_en: cuando || null };
}

export const validarAccion = (texto: string | null | undefined): string | null =>
  texto && texto.trim().length > ACCION_MAX ? `La próxima acción admite hasta ${ACCION_MAX} caracteres.` : null;

/**
 * La persona elige un DÍA (sin hora): la acción vence al terminar ese día, hora local. Así «para hoy» no aparece vencida a las 00:01.
 * Devuelve el instante ISO que se guarda; `diaDeAccion` hace el camino inverso para el campo de fecha.
 */
export function fechaDeAccion(dia: string | null | undefined): string | null {
  if (!dia) return null;
  const [y, m, d] = dia.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 23, 59, 0, 0).toISOString();
}

export function diaDeAccion(iso: string | null | undefined): string {
  if (!iso) return '';
  const f = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${f.getFullYear()}-${p(f.getMonth() + 1)}-${p(f.getDate())}`;
}

/** ¿Hay una acción pendiente (con o sin fecha)? Solo para quien sigue en el proceso. */
export const tieneAccion = (c: Pick<Candidate, 'estado' | 'proxima_accion'>) => c.estado === 'EN_CURSO' && !!c.proxima_accion;

/** La acción tenía fecha y ya pasó (solo para quien sigue en el proceso). */
export function accionVencida(c: Pick<Candidate, 'estado' | 'proxima_accion' | 'proxima_accion_en'>, ahora: Date = new Date()): boolean {
  return c.estado === 'EN_CURSO' && !!c.proxima_accion && !!c.proxima_accion_en && new Date(c.proxima_accion_en).getTime() < ahora.getTime();
}

/** La acción es para hoy (a cualquier hora) o ya venció: lo que RR.HH. tiene que mirar hoy. */
export function accionParaHoy(c: Pick<Candidate, 'estado' | 'proxima_accion' | 'proxima_accion_en'>, ahora: Date = new Date()): boolean {
  if (c.estado !== 'EN_CURSO' || !c.proxima_accion || !c.proxima_accion_en) return false;
  const finDelDia = new Date(ahora);
  finDelDia.setHours(23, 59, 59, 999);
  return new Date(c.proxima_accion_en).getTime() <= finDelDia.getTime();
}

// ── RUC y datos de contacto ─────────────────────────────────────────────────

export const soloDigitos = (s: string) => s.replace(/\D/g, '');

const provinciaValida = (p: number) => (p >= 1 && p <= 24) || p === 30;

/** Dígito verificador de la cédula (módulo 10), base del RUC de persona natural. */
function cedulaValida(c10: string): boolean {
  if (!/^\d{10}$/.test(c10)) return false;
  if (!provinciaValida(Number(c10.slice(0, 2)))) return false;
  if (Number(c10[2]) > 5) return false;
  const coef = [2, 1, 2, 1, 2, 1, 2, 1, 2];
  let suma = 0;
  for (let i = 0; i < 9; i++) {
    let p = Number(c10[i]) * coef[i];
    if (p >= 10) p -= 9;
    suma += p;
  }
  return (10 - (suma % 10)) % 10 === Number(c10[9]);
}

/**
 * Valida el FORMATO del RUC ecuatoriano: 13 dígitos, provincia (01–24 o 30), establecimiento
 * distinto de 000 y, en persona natural (tercer dígito 0–5), el dígito verificador de la cédula.
 * No consulta al SRI: que el RUC exista y esté activo se verifica en el checklist de la etapa.
 * Devuelve el mensaje de error o `null` si es válido.
 */
export function validarRuc(ruc: string): string | null {
  const r = ruc.trim();
  if (!/^\d{13}$/.test(r)) return 'El RUC tiene 13 dígitos (solo números).';
  if (!provinciaValida(Number(r.slice(0, 2)))) return 'Los dos primeros dígitos del RUC no corresponden a una provincia.';
  if (r.slice(10) === '000') return 'Los tres últimos dígitos del RUC no pueden ser 000.';
  const tercero = Number(r[2]);
  if (tercero <= 5) return cedulaValida(r.slice(0, 10)) ? null : 'El RUC no es válido: revisa los números (falla el dígito verificador).';
  if (tercero === 6 || tercero === 9) return null; // sociedad pública / privada: solo formato
  return 'El tercer dígito del RUC no es válido.';
}

const RE_TELEFONO = /^[0-9+()\s-]{7,20}$/;
const RE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const RE_CODIGO_UTM = /^[a-z0-9][a-z0-9_-]*$/;

type DatosCandidato = Pick<NewCandidate, 'nombre'> & Partial<Pick<NewCandidate, 'telefono' | 'email' | 'ruc' | 'utm_campaign'>>;

export function validarCandidato(c: DatosCandidato): string | null {
  if (!c.nombre?.trim()) return 'Escribe el nombre del postulante.';
  const tel = c.telefono?.trim();
  const mail = c.email?.trim();
  if (!tel && !mail) return 'Registra al menos un teléfono o un correo para poder contactarlo.';
  if (tel && !RE_TELEFONO.test(tel)) return 'El teléfono solo lleva números (7 a 20 caracteres; se permiten +, espacios y guiones).';
  if (mail && !RE_EMAIL.test(mail)) return 'El correo no parece válido.';
  const ruc = c.ruc?.trim();
  if (ruc) {
    const e = validarRuc(ruc);
    if (e) return e;
  }
  const utm = c.utm_campaign?.trim();
  if (utm && !RE_CODIGO_UTM.test(utm)) return 'El código de campaña solo lleva minúsculas, números, guion y guion bajo.';
  return null;
}

// ── Checklist y requisitos para avanzar ─────────────────────────────────────

export const itemsDeEtapa = (items: ChecklistItem[], etapa: EtapaVendedor) =>
  items.filter((i) => i.etapa === etapa).sort((a, b) => a.orden - b.orden || a.titulo.localeCompare(b.titulo));

/** Ids de los elementos ya completados por un candidato. */
export function hechosDe(candidateId: string, checks: CandidateCheck[]): Set<string> {
  const s = new Set<string>();
  for (const k of checks) if (k.candidate_id === candidateId) s.add(k.item_id);
  return s;
}

/** Lo que falta para salir de la etapa actual (vacío = listo para avanzar). */
export function pendientesParaAvanzar(c: Candidate, items: ChecklistItem[], hechos: Set<string>): string[] {
  const out: string[] = [];
  if (c.etapa === 'VALIDACION_DOCS' && !c.ruc) out.push('Registrar el RUC del postulante');
  for (const i of itemsDeEtapa(items, c.etapa)) {
    if (i.activo && i.obligatorio && !hechos.has(i.id)) out.push(i.titulo);
  }
  return out;
}

/** Avance del checklist de la etapa actual (solo cuenta lo obligatorio y activo). */
export function progresoEtapa(c: Candidate, items: ChecklistItem[], hechos: Set<string>): { hechos: number; total: number } {
  const req = itemsDeEtapa(items, c.etapa).filter((i) => i.activo && i.obligatorio);
  return { hechos: req.filter((i) => hechos.has(i.id)).length, total: req.length };
}

export interface CambioEtapa {
  ok: boolean;
  error?: string;
  /** Si no se puede avanzar por requisitos, cuáles faltan. */
  pendientes: string[];
}

/**
 * ¿Puede el candidato pasar a `destino`? Se avanza o se retrocede UNA etapa a la vez; para avanzar
 * hay que haber cumplido lo obligatorio de la etapa actual. Retroceder (corregir un error) no pide nada.
 */
export function evaluarCambioEtapa(c: Candidate, destino: EtapaVendedor, items: ChecklistItem[], hechos: Set<string>): CambioEtapa {
  if (c.estado !== 'EN_CURSO') return { ok: false, error: 'Reabre al candidato antes de moverlo de etapa.', pendientes: [] };
  const delta = idxEtapa(destino) - idxEtapa(c.etapa);
  if (Math.abs(delta) !== 1) return { ok: false, error: 'Solo se avanza o se retrocede una etapa a la vez.', pendientes: [] };
  if (delta === -1) return { ok: true, pendientes: [] };
  const pendientes = pendientesParaAvanzar(c, items, hechos);
  if (pendientes.length) return { ok: false, error: `Antes de avanzar falta: ${pendientes.join(', ')}.`, pendientes };
  return { ok: true, pendientes: [] };
}

/** Validación de una salida (descartar o dar de baja). Devuelve el mensaje de error o `null`. */
export function validarSalida(c: Pick<Candidate, 'etapa' | 'estado'>, estado: CandidatoEstado, motivo: MotivoSalida | null | undefined, detalle?: string | null): string | null {
  if (c.estado !== 'EN_CURSO') return 'El candidato ya salió del proceso.';
  if (estado === 'BAJA' && c.etapa !== 'ACTIVO') return 'Solo un vendedor activo puede darse de baja; antes de activarse se descarta.';
  if (estado === 'DESCARTADO' && c.etapa === 'ACTIVO') return 'Un vendedor activo no se descarta: se da de baja.';
  if (!motivo) return 'Elige el motivo de la salida: alimenta los indicadores de retención.';
  if (motivo === 'OTRO' && !detalle?.trim()) return 'Cuéntanos brevemente el motivo.';
  return null;
}

export function validarItem(i: { titulo: string; tipo: TipoItem; url?: string | null; formato?: FormatoMaterial | null; duracion_min?: number | null }): string | null {
  if (!i.titulo.trim()) return 'Escribe el título del elemento.';
  if (i.url?.trim() && !/^https?:\/\//i.test(i.url.trim())) return 'El enlace debe empezar por http:// o https://.';
  if (i.tipo === 'MATERIAL' && !i.formato) return 'Indica el formato del material (video, documento…).';
  if (i.duracion_min != null && (!Number.isInteger(i.duracion_min) || i.duracion_min <= 0 || i.duracion_min > 600)) {
    return 'La duración es un número entero de minutos (1 a 600).';
  }
  return null;
}

// ── Indicadores ─────────────────────────────────────────────────────────────

const ordenCronologico = (a: CandidateEvent, b: CandidateEvent) => a.creado_en.localeCompare(b.creado_en);

/** Etapa más avanzada que el candidato llegó a alcanzar (aunque luego retrocediera o saliera). */
export function maxEtapaAlcanzada(c: Candidate, eventos: CandidateEvent[]): number {
  let max = idxEtapa(c.etapa);
  for (const e of eventos) if (e.tipo === 'ETAPA' && e.etapa) max = Math.max(max, idxEtapa(e.etapa));
  return max;
}

export interface PasoEmbudo {
  etapa: EtapaVendedor;
  /** Cuántos candidatos llegaron a esta etapa o más allá. */
  alcanzaron: number;
  /** Frente a la etapa anterior (`null` en la primera o si la anterior es 0). */
  conversion: number | null;
}

/** Embudo acumulado: cuántos llegaron al menos hasta cada etapa. */
export function embudo(cands: Candidate[], eventos: CandidateEvent[]): PasoEmbudo[] {
  const porCand = new Map<string, CandidateEvent[]>();
  for (const e of eventos) {
    const arr = porCand.get(e.candidate_id);
    if (arr) arr.push(e);
    else porCand.set(e.candidate_id, [e]);
  }
  const alcance = cands.map((c) => maxEtapaAlcanzada(c, porCand.get(c.id) ?? []));
  return ETAPAS_VENDEDOR.map((etapa, i) => {
    const alcanzaron = alcance.filter((m) => m >= i).length;
    const previo = i > 0 ? alcance.filter((m) => m >= i - 1).length : 0;
    return { etapa, alcanzaron, conversion: i > 0 && previo > 0 ? alcanzaron / previo : null };
  });
}

export interface TiempoEtapa {
  etapa: EtapaVendedor;
  /** Días promedio que tardan en completar la etapa (solo etapas ya cerradas). */
  promedio: number | null;
  muestras: number;
}

/** Promedio de días por etapa, calculado de la bitácora (cada paso entre dos cambios de etapa). */
export function tiempoPorEtapa(cands: Candidate[], eventos: CandidateEvent[]): TiempoEtapa[] {
  const porCand = new Map<string, CandidateEvent[]>();
  for (const e of eventos) {
    if (e.tipo !== 'ETAPA') continue;
    const arr = porCand.get(e.candidate_id);
    if (arr) arr.push(e);
    else porCand.set(e.candidate_id, [e]);
  }
  const suma = new Map<EtapaVendedor, number>();
  const n = new Map<EtapaVendedor, number>();
  const ids = new Set(cands.map((c) => c.id));
  for (const [id, evs] of porCand) {
    if (!ids.has(id)) continue;
    const ord = [...evs].sort(ordenCronologico);
    for (let i = 0; i < ord.length - 1; i++) {
      const a = ord[i];
      if (a.estado !== 'EN_CURSO' || !a.etapa) continue;
      const dias = (new Date(ord[i + 1].creado_en).getTime() - new Date(a.creado_en).getTime()) / DIA;
      suma.set(a.etapa, (suma.get(a.etapa) ?? 0) + dias);
      n.set(a.etapa, (n.get(a.etapa) ?? 0) + 1);
    }
  }
  return ETAPAS_VENDEDOR.map((etapa) => {
    const m = n.get(etapa) ?? 0;
    return { etapa, promedio: m > 0 ? (suma.get(etapa) ?? 0) / m : null, muestras: m };
  });
}

export interface Retencion {
  dias: number;
  /** Vendedores activados hace al menos `dias`. */
  cohorte: number;
  /** De ellos, los que seguían activos al cumplirse esos días. */
  retenidos: number;
  tasa: number | null;
}

/**
 * Retención a N días: de los vendedores que se activaron hace al menos N días, qué parte no se
 * había dado de baja al cumplirse esos N días.
 */
export function retencion(cands: Candidate[], dias: number, ahora: Date = new Date()): Retencion {
  const cohorte = cands.filter((c) => c.activado_en && ahora.getTime() - new Date(c.activado_en).getTime() >= dias * DIA);
  const retenidos = cohorte.filter((c) => !(c.estado === 'BAJA' && c.salida_en && new Date(c.salida_en).getTime() < new Date(c.activado_en as string).getTime() + dias * DIA));
  return { dias, cohorte: cohorte.length, retenidos: retenidos.length, tasa: cohorte.length ? retenidos.length / cohorte.length : null };
}

/** Mediana de días entre que el postulante entra y se activa. */
export function medianaHastaActivar(cands: Candidate[]): number | null {
  const d = cands
    .filter((c) => c.activado_en)
    .map((c) => (new Date(c.activado_en as string).getTime() - new Date(c.creado_en).getTime()) / DIA)
    .sort((a, b) => a - b);
  if (!d.length) return null;
  const m = Math.floor(d.length / 2);
  return d.length % 2 ? d[m] : (d[m - 1] + d[m]) / 2;
}

export interface FilaOrigen {
  clave: string;
  origen: Candidate['origen'];
  utm: string | null;
  total: number;
  enProceso: number;
  /** Llegaron a «Vendedor activo» alguna vez. */
  activados: number;
  /** Descartados sin haberse activado nunca: junto a `activados`, son quienes ya terminaron el proceso. */
  descartados: number;
  salidas: number;
}

/** Agrupa por origen; las campañas de pauta se separan por su código UTM. */
export function porOrigen(cands: Candidate[]): FilaOrigen[] {
  const m = new Map<string, FilaOrigen>();
  for (const c of cands) {
    const utm = c.origen === 'CAMPANA' ? c.utm_campaign : null;
    const clave = utm ? `utm:${utm}` : `origen:${c.origen}`;
    let f = m.get(clave);
    if (!f) m.set(clave, (f = { clave, origen: c.origen, utm, total: 0, enProceso: 0, activados: 0, descartados: 0, salidas: 0 }));
    f.total++;
    if (c.estado === 'EN_CURSO') f.enProceso++;
    else f.salidas++;
    if (c.activado_en) f.activados++;
    else if (c.estado === 'DESCARTADO') f.descartados++;
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

/** Salidas (descartes y bajas) agrupadas por motivo. */
export function salidasPorMotivo(cands: Candidate[], estado: Exclude<CandidatoEstado, 'EN_CURSO'>): { motivo: MotivoSalida; n: number }[] {
  const m = new Map<MotivoSalida, number>();
  for (const c of cands) if (c.estado === estado && c.motivo_salida) m.set(c.motivo_salida, (m.get(c.motivo_salida) ?? 0) + 1);
  return [...m.entries()].map(([motivo, n]) => ({ motivo, n })).sort((a, b) => b.n - a.n);
}
