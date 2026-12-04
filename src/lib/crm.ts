import { ETAPAS_LEAD } from '@/types/domain';
import type {
  Candidate,
  Cliente,
  CrmConfig,
  EtapaLead,
  FrecuenciaPlan,
  Lead,
  LeadEvent,
  LeadPatch,
  ModoAsignacion,
  NewLead,
  Pago,
  PlanCrm,
  TipoEventoLead,
  Vendedor,
  Venta,
} from '@/types/domain';
import { RE_CODIGO_UTM, soloDigitos } from '@/lib/rrhh';

/**
 * Reglas del CRM de ventas. Las que tocan al lead (pipeline, asignación, ganar con una venta) y a la
 * sincronización son las MISMAS que aplican los triggers y funciones de Postgres
 * (supabase/migrations/0004_hub_crm.sql): aquí sirven para pintar la interfaz y emular la base en modo
 * demo; la barrera real es la base de datos.
 */

const DIA = 86_400_000;
const HORA = 3_600_000;

// ── Planes, precios y niveles (espejo de Connexo Sellers) ───────────────────

/** Precios de lista (Sellers: `PLANS`). Solo sirven para estimar el valor de un lead; la venta trae su monto real. */
export const PRECIO_PLAN: Record<PlanCrm, Partial<Record<FrecuenciaPlan, number>>> = {
  PRO: { ANUAL: 97, MENSUAL: 9 },
  ULTRA: { ANUAL: 179, MENSUAL: 17 },
  CONNECTA: { PRUEBA: 0 },
};

/** Valor anual de un plan: lo que vale cerrar a alguien que pregunta por él. */
export const valorAnualPlan = (plan: PlanCrm | null | undefined): number => (plan ? (PRECIO_PLAN[plan].ANUAL ?? 0) : 0);

/** Días que dura la prueba gratuita de CONNECTA. */
export const DIAS_PRUEBA = 7;
/** Una venta anual se renueva a los 365 días. */
export const DIAS_ANUAL = 365;
/** Con cuántos días de antelación se avisa de una renovación. */
export const AVISO_RENOVACION_DIAS = 30;

export type NivelId = 'PRO' | 'ULTRA' | 'D1' | 'D2' | 'D3';

export interface Nivel {
  id: NivelId;
  label: string;
  /** Comisión sobre el precio del plan. */
  tasa: number;
  /** Bono al cumplir la meta de planes anuales del mes. */
  bono: number;
  /** Planes anuales del mes que desbloquean el bono. */
  meta: number;
  /** Planes (de pago) en el mes que completan el nivel. */
  cuota: number;
}

/** Tabla vigente de Sellers desde 2026-08-05 (`TIERS` + `NIVELES`). */
export const NIVELES: Record<NivelId, Nivel> = {
  PRO: { id: 'PRO', label: 'Vendedor PRO', tasa: 0.07, bono: 250, meta: 8, cuota: 31 },
  ULTRA: { id: 'ULTRA', label: 'Vendedor ULTRA', tasa: 0.09, bono: 350, meta: 13, cuota: 50 },
  D1: { id: 'D1', label: 'Distribuidor 1', tasa: 0.12, bono: 500, meta: 25, cuota: 100 },
  D2: { id: 'D2', label: 'Distribuidor 2', tasa: 0.15, bono: 700, meta: 50, cuota: 200 },
  D3: { id: 'D3', label: 'Distribuidor 3', tasa: 0.18, bono: 850, meta: 75, cuota: 300 },
};

const ORDEN_DIST: NivelId[] = ['D1', 'D2', 'D3'];

/**
 * Nivel de un vendedor en un mes. Sin certificar no hay nivel (comisión 0). El rango fijado a mano en
 * Sellers se respeta, pero sube solo si el volumen del mes supera el umbral del siguiente.
 * `planesMes` = planes de pago del mes (propios; en un distribuidor, los de toda su red).
 */
export function nivelDelMes(v: Pick<Vendedor, 'rol' | 'tier' | 'certificado'>, planesMes: number): Nivel | null {
  if (!v.certificado) return null;
  if (v.rol === 'SELLER') {
    return NIVELES[v.tier === 'ULTRA' || planesMes >= NIVELES.ULTRA.cuota ? 'ULTRA' : 'PRO'];
  }
  const base = ORDEN_DIST.includes(v.tier as NivelId) ? (v.tier as NivelId) : 'D1';
  const porVolumen: NivelId = planesMes >= NIVELES.D3.cuota ? 'D3' : planesMes >= NIVELES.D2.cuota ? 'D2' : 'D1';
  return NIVELES[ORDEN_DIST.indexOf(porVolumen) > ORDEN_DIST.indexOf(base) ? porVolumen : base];
}

const redondea = (n: number) => Math.round(n * 100) / 100;

// ── Normalización: teléfono, correo, plan y llave de cliente ────────────────

const RE_TELEFONO = /^[0-9+()\s-]{7,20}$/;
const RE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Llave del teléfono: sus últimos 9 dígitos. Así «0991234567», «+593 99 123 4567» y «593991234567»
 * son la misma persona, y lo mismo con los números de Venezuela. `null` si no hay al menos 7 dígitos.
 */
export function claveTelefono(t: string | null | undefined): string | null {
  const d = soloDigitos(t ?? '');
  if (d.length < 7) return null;
  return d.slice(-9);
}

export function normEmail(e: string | null | undefined): string | null {
  const x = (e ?? '').trim().toLowerCase();
  return x && RE_EMAIL.test(x) ? x : null;
}

const normNombre = (n: string | null | undefined) => (n ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Llave de deduplicación del cliente: teléfono → correo → nombre + vendedor. Espejo de `crm_cliente_clave`. */
export function claveCliente(d: { telefono?: string | null; email?: string | null; nombre?: string | null; vendedor_id?: string | null }): string {
  const t = claveTelefono(d.telefono);
  if (t) return `tel:${t}`;
  const m = normEmail(d.email);
  if (m) return `mail:${m}`;
  return `nom:${normNombre(d.nombre)}|${d.vendedor_id ?? ''}`;
}

/** Lee el texto de plan de Sellers («PRO ANUAL», «ULTRA MENSUAL», «CONNECTA 7 DIAS»). */
export function interpretarPlan(raw: string | null | undefined, monto = 0): { plan: PlanCrm; frecuencia: FrecuenciaPlan } {
  const t = (raw ?? '').toUpperCase();
  if (t.includes('CONNECTA')) return { plan: 'CONNECTA', frecuencia: 'PRUEBA' };
  const plan: PlanCrm = t.includes('ULTRA') ? 'ULTRA' : t.includes('PRO') ? 'PRO' : monto >= 150 ? 'ULTRA' : 'PRO';
  return { plan, frecuencia: t.includes('MENSUAL') ? 'MENSUAL' : 'ANUAL' };
}

/** Texto opcional: vacío = nulo (como la normalización de los triggers). */
export const limpio = (v: string | null | undefined): string | null => (v?.trim() ? v.trim() : null);

/** Dos teléfonos / correos corresponden a la misma persona. */
export function mismoContacto(a: { telefono?: string | null; email?: string | null }, b: { telefono?: string | null; email?: string | null }): boolean {
  const ta = claveTelefono(a.telefono);
  const tb = claveTelefono(b.telefono);
  if (ta && tb && ta === tb) return true;
  const ea = normEmail(a.email);
  const eb = normEmail(b.email);
  return !!ea && !!eb && ea === eb;
}

// ── Validación de datos del lead ────────────────────────────────────────────

type DatosLead = Pick<NewLead, 'nombre'> & Partial<Pick<NewLead, 'telefono' | 'email' | 'utm_campaign' | 'mensaje'>>;

export function validarLead(l: DatosLead): string | null {
  if (!l.nombre?.trim()) return 'Escribe el nombre del prospecto.';
  const tel = l.telefono?.trim();
  const mail = l.email?.trim();
  if (!tel && !mail) return 'Registra al menos un teléfono o un correo para poder contactarlo.';
  if (tel && !RE_TELEFONO.test(tel)) return 'El teléfono solo lleva números (7 a 20 caracteres; se permiten +, espacios y guiones).';
  if (mail && !RE_EMAIL.test(mail)) return 'El correo no parece válido.';
  const utm = l.utm_campaign?.trim();
  if (utm && !RE_CODIGO_UTM.test(utm)) return 'El código de campaña solo lleva minúsculas, números, guion y guion bajo.';
  if (l.mensaje && l.mensaje.length > 2000) return 'El mensaje es demasiado largo (máximo 2000 caracteres).';
  return null;
}

export function validarCliente(c: { nombre: string; telefono?: string | null; email?: string | null }): string | null {
  if (!c.nombre?.trim()) return 'Escribe el nombre del cliente.';
  const tel = c.telefono?.trim();
  const mail = c.email?.trim();
  if (tel && !RE_TELEFONO.test(tel)) return 'El teléfono solo lleva números (7 a 20 caracteres; se permiten +, espacios y guiones).';
  if (mail && !RE_EMAIL.test(mail)) return 'El correo no parece válido.';
  return null;
}

// ── Vendedores elegibles ────────────────────────────────────────────────────

/**
 * ¿Por qué este vendedor NO puede recibir leads? `null` = puede. «Validado» significa: aprobó la
 * academia de Sellers (certificado), sigue en Sellers, no está pausado y, si RR.HH. lo conoce, no
 * figura como descartado ni dado de baja.
 */
export function motivoNoElegible(v: Vendedor | undefined | null, candidato?: Candidate | null): string | null {
  if (!v) return 'ese vendedor no existe en el CRM';
  if (!v.en_sellers) return 'ya no está en Connexo Sellers';
  if (!v.certificado) return 'todavía no aprobó la certificación de la Academia';
  if (v.pausado) return 'está pausado en la distribución';
  if (candidato && candidato.estado !== 'EN_CURSO') return 'en RR.HH. figura como descartado o dado de baja';
  return null;
}

export function candidatoDe(v: Pick<Vendedor, 'candidate_id'> | undefined | null, candidatos: Candidate[]): Candidate | null {
  return v?.candidate_id ? (candidatos.find((c) => c.id === v.candidate_id) ?? null) : null;
}

// ── Pipeline del lead ───────────────────────────────────────────────────────

export const idxEtapaLead = (e: EtapaLead) => ETAPAS_LEAD.indexOf(e);

export const abierto = (l: Pick<Lead, 'estado'>) => l.estado === 'EN_CURSO';

/** Horas desde que llegó el lead sin que nadie lo contactara (solo si sigue en «Nuevo»). */
export function horasSinContacto(l: Pick<Lead, 'estado' | 'etapa' | 'primer_contacto_en' | 'creado_en'>, ahora: Date = new Date()): number | null {
  if (l.estado !== 'EN_CURSO' || l.etapa !== 'NUEVO' || l.primer_contacto_en) return null;
  return Math.max(0, (ahora.getTime() - new Date(l.creado_en).getTime()) / HORA);
}

/** Días máximos en cada etapa antes de que el lead se considere estancado. `PRUEBA` = lo que dura la prueba + 2. */
export const UMBRAL_LEAD_DIAS: Record<EtapaLead, number> = {
  NUEVO: 1,
  CONTACTADO: 3,
  CALIFICADO: 5,
  PRUEBA: DIAS_PRUEBA + 2,
  CIERRE: 7,
};

export function diasEnEtapaLead(l: Pick<Lead, 'etapa_desde'>, ahora: Date = new Date()): number {
  return Math.max(0, Math.floor((ahora.getTime() - new Date(l.etapa_desde).getTime()) / DIA));
}

export function leadEstancado(l: Pick<Lead, 'estado' | 'etapa' | 'etapa_desde'>, ahora: Date = new Date()): boolean {
  return l.estado === 'EN_CURSO' && diasEnEtapaLead(l, ahora) > UMBRAL_LEAD_DIAS[l.etapa];
}

export function seguimientoVencido(l: Pick<Lead, 'estado' | 'proxima_accion_en'>, ahora: Date = new Date()): boolean {
  return l.estado === 'EN_CURSO' && !!l.proxima_accion_en && new Date(l.proxima_accion_en).getTime() < ahora.getTime();
}

export type EventoNuevo = Omit<LeadEvent, 'id' | 'lead_id' | 'por' | 'creado_en'>;

const ev = (tipo: TipoEventoLead, extra: Partial<EventoNuevo> = {}): EventoNuevo => ({
  tipo,
  etapa: null,
  estado: null,
  motivo: null,
  vendedor_id: null,
  contenido: null,
  ...extra,
});

export interface ContextoLead {
  vendedores: Vendedor[];
  candidatos: Candidate[];
  ventas: Venta[];
  leads: Lead[];
  ahora: Date;
  /** Cómo se asigna el vendedor en esta operación. */
  modo?: ModoAsignacion;
}

export type ResultadoLead = { error: string } | { error?: undefined; lead: Lead; eventos: EventoNuevo[] };

function validarVendedorAsignable(id: string, ctx: ContextoLead): string | null {
  const v = ctx.vendedores.find((x) => x.id === id);
  const motivo = motivoNoElegible(v, candidatoDe(v, ctx.candidatos));
  return motivo ? `${v?.nombre ?? 'Ese vendedor'} no puede recibir leads: ${motivo}.` : null;
}

/** Texto libre → nulo si está vacío. Aplica a los campos opcionales del lead. */
function normalizarCampos<T extends Partial<Lead>>(l: T): T {
  const out = { ...l };
  for (const k of ['empresa', 'telefono', 'email', 'ciudad', 'utm_source', 'utm_medium', 'utm_campaign', 'mensaje', 'notas', 'detalle_perdida', 'proxima_accion'] as const) {
    if (k in out) (out as Record<string, unknown>)[k] = limpio(out[k] as string | null | undefined);
  }
  if ('nombre' in out && typeof out.nombre === 'string') out.nombre = out.nombre.trim() as T['nombre'];
  if ('email' in out && out.email) out.email = out.email.toLowerCase() as T['email'];
  return out;
}

/**
 * Alta de un lead (espejo del trigger `trg_leads_guard`, rama INSERT): nace «Nuevo» y «En curso», lo cree
 * quien lo cree. Puede nacer ya asignado si el vendedor es elegible.
 */
export function crearLead(input: NewLead, id: string, por: string | null, ctx: ContextoLead): ResultadoLead {
  const e = validarLead(input);
  if (e) return { error: e };
  const base = normalizarCampos({ ...input } as Partial<Lead>);
  const eventos: EventoNuevo[] = [ev('CREADO', { etapa: 'NUEVO', estado: 'EN_CURSO' })];
  let vendedor_id: string | null = null;
  if (input.vendedor_id) {
    const err = validarVendedorAsignable(input.vendedor_id, ctx);
    if (err) return { error: err };
    vendedor_id = input.vendedor_id;
    eventos.push(ev('ASIGNACION', { vendedor_id, contenido: ctx.modo === 'AUTO' ? 'Asignado automáticamente' : null }));
  }
  const ahora = ctx.ahora.toISOString();
  const lead: Lead = {
    id,
    nombre: base.nombre as string,
    empresa: base.empresa ?? null,
    telefono: base.telefono ?? null,
    email: base.email ?? null,
    ciudad: base.ciudad ?? null,
    perfil: input.perfil ?? null,
    plan_interes: input.plan_interes ?? null,
    origen: input.origen,
    fuente: null,
    utm_source: base.utm_source ?? null,
    utm_medium: base.utm_medium ?? null,
    utm_campaign: base.utm_campaign ?? null,
    mensaje: base.mensaje ?? null,
    notas: base.notas ?? null,
    sede_id: input.sede_id ?? null,
    etapa: 'NUEVO',
    estado: 'EN_CURSO',
    motivo_perdida: null,
    detalle_perdida: null,
    vendedor_id,
    asignado_en: vendedor_id ? ahora : null,
    asignado_modo: vendedor_id ? (ctx.modo ?? 'MANUAL') : null,
    primer_contacto_en: null,
    proxima_accion: null,
    proxima_accion_en: null,
    etapa_desde: ahora,
    cerrado_en: null,
    venta_id: null,
    cliente_id: null,
    creado_por: por,
    creado_en: ahora,
    actualizado_en: ahora,
  };
  return { lead, eventos };
}

/**
 * Cambio sobre un lead existente (espejo del trigger `trg_leads_guard`, rama UPDATE).
 *  · «Ganado» se congela: la venta quedó en Sellers.   · «Perdido» solo se puede reabrir.
 *  · Para pasar de «Nuevo» hace falta un vendedor; el vendedor debe ser elegible.
 *  · Perder exige motivo (y detalle si es «Otro»). Ganar exige una venta de pago vigente y libre.
 */
export function aplicarCambioLead(actual: Lead, patch: LeadPatch, ctx: ContextoLead): ResultadoLead {
  const ahora = ctx.ahora.toISOString();

  if (actual.estado === 'GANADO') return { error: 'Un lead ganado ya no se edita: la venta quedó registrada en Connexo Sellers.' };

  if (actual.estado === 'PERDIDO') {
    if (patch.estado === 'EN_CURSO') {
      if (patch.etapa && patch.etapa !== actual.etapa) return { error: 'Para reabrir un lead no cambies su etapa a la vez.' };
      const lead: Lead = {
        ...actual,
        estado: 'EN_CURSO',
        motivo_perdida: null,
        detalle_perdida: null,
        cerrado_en: null,
        etapa_desde: ahora,
        actualizado_en: ahora,
      };
      return { lead, eventos: [ev('ETAPA', { etapa: lead.etapa, estado: 'EN_CURSO', contenido: 'Reabierto' })] };
    }
    return { error: 'Un lead perdido no se edita: reábrelo primero.' };
  }

  // ── Lead en curso ─────────────────────────────────────────────────────────
  const datos = normalizarCampos({ ...patch } as Partial<Lead>);
  const eventos: EventoNuevo[] = [];
  const lead: Lead = { ...actual };
  for (const k of ['nombre', 'empresa', 'telefono', 'email', 'ciudad', 'perfil', 'plan_interes', 'origen', 'utm_source', 'utm_medium', 'utm_campaign', 'mensaje', 'notas', 'sede_id', 'proxima_accion', 'proxima_accion_en'] as const) {
    if (k in patch) (lead as unknown as Record<string, unknown>)[k] = (datos as Record<string, unknown>)[k] ?? null;
  }
  if ('nombre' in patch && !lead.nombre) return { error: 'Escribe el nombre del prospecto.' };
  const errDatos = validarLead(lead);
  if (errDatos) return { error: errDatos };

  // Asignación
  if ('vendedor_id' in patch && (patch.vendedor_id ?? null) !== actual.vendedor_id) {
    const nuevo = patch.vendedor_id ?? null;
    if (nuevo === null) {
      if (actual.etapa !== 'NUEVO') return { error: 'No se le quita el vendedor a un lead que ya se contactó: reasígnalo a otro.' };
      lead.vendedor_id = null;
      lead.asignado_en = null;
      lead.asignado_modo = null;
    } else {
      const err = validarVendedorAsignable(nuevo, ctx);
      if (err) return { error: err };
      lead.vendedor_id = nuevo;
      lead.asignado_en = ahora;
      lead.asignado_modo = ctx.modo ?? 'MANUAL';
    }
    eventos.push(ev('ASIGNACION', { vendedor_id: lead.vendedor_id, contenido: lead.vendedor_id === null ? 'Sin vendedor' : ctx.modo === 'AUTO' ? 'Asignado automáticamente' : null }));
  }

  // Cierre
  if (patch.estado === 'PERDIDO') {
    if (patch.etapa && patch.etapa !== actual.etapa) return { error: 'No cambies la etapa al registrar la pérdida.' };
    const motivo = patch.motivo_perdida ?? null;
    if (!motivo) return { error: 'Elige el motivo de la pérdida: alimenta el análisis de por qué no cerramos.' };
    const detalle = limpio(patch.detalle_perdida);
    if (motivo === 'OTRO' && !detalle) return { error: 'Cuéntanos brevemente el motivo.' };
    lead.estado = 'PERDIDO';
    lead.motivo_perdida = motivo;
    lead.detalle_perdida = detalle;
    lead.cerrado_en = ahora;
    eventos.push(ev('ETAPA', { etapa: lead.etapa, estado: 'PERDIDO', motivo, contenido: detalle }));
  } else if (patch.estado === 'GANADO') {
    const ventaId = patch.venta_id ?? actual.venta_id;
    if (!ventaId) return { error: 'Para ganar el lead enlaza la venta que registró el vendedor en Connexo Sellers.' };
    const venta = ctx.ventas.find((v) => v.id === ventaId);
    if (!venta || venta.anulada_en) return { error: 'Esa venta no existe o fue anulada en Connexo Sellers.' };
    if (venta.monto <= 0) return { error: 'Una prueba gratuita no gana el lead: espera la venta de un plan de pago.' };
    if (ctx.leads.some((l) => l.id !== actual.id && l.venta_id === venta.id)) return { error: 'Esa venta ya está enlazada a otro lead.' };
    lead.estado = 'GANADO';
    lead.venta_id = venta.id;
    lead.cliente_id = venta.cliente_id ?? lead.cliente_id;
    if (!lead.vendedor_id) {
      lead.vendedor_id = venta.vendedor_id;
      lead.asignado_en = ahora;
      lead.asignado_modo = 'MANUAL';
    }
    lead.etapa = 'CIERRE';
    lead.cerrado_en = ahora;
    lead.primer_contacto_en = lead.primer_contacto_en ?? ahora;
    lead.etapa_desde = ahora;
    eventos.push(ev('VENTA', { etapa: 'CIERRE', estado: 'GANADO', vendedor_id: venta.vendedor_id, contenido: `${venta.plan_raw ?? venta.plan} · $${venta.monto.toFixed(2)}` }));
  } else {
    if (patch.venta_id && patch.venta_id !== actual.venta_id) return { error: 'La venta solo se enlaza al ganar el lead.' };
    if (patch.etapa && patch.etapa !== actual.etapa) {
      if (patch.etapa !== 'NUEVO' && !lead.vendedor_id) return { error: 'Asigna un vendedor antes de avanzar el lead.' };
      lead.etapa = patch.etapa;
      lead.etapa_desde = ahora;
      if (patch.etapa !== 'NUEVO' && !lead.primer_contacto_en) lead.primer_contacto_en = ahora;
      eventos.push(ev('ETAPA', { etapa: lead.etapa, estado: 'EN_CURSO' }));
    }
  }

  lead.actualizado_en = ahora;
  return { lead, eventos };
}

// ── Distribución de leads ───────────────────────────────────────────────────

export function leadsAbiertosDe(vendedorId: string, leads: Lead[]): number {
  let n = 0;
  for (const l of leads) if (l.vendedor_id === vendedorId && l.estado === 'EN_CURSO') n++;
  return n;
}

/** Última vez que se le asignó un lead (cualquiera). `0` si nunca. */
export function ultimaAsignacion(vendedorId: string, leads: Lead[]): number {
  let max = 0;
  for (const l of leads) {
    if (l.vendedor_id === vendedorId && l.asignado_en) max = Math.max(max, new Date(l.asignado_en).getTime());
  }
  return max;
}

/** Rendimiento de los últimos 90 días: leads ganados y leads ya resueltos (ganados + perdidos). */
export function rendimiento90(vendedorId: string, leads: Lead[], ahora: Date = new Date()): { ganados: number; cerrados: number; tasa: number } {
  const desde = ahora.getTime() - 90 * DIA;
  let ganados = 0;
  let cerrados = 0;
  for (const l of leads) {
    if (l.vendedor_id !== vendedorId || l.estado === 'EN_CURSO' || !l.cerrado_en) continue;
    if (new Date(l.cerrado_en).getTime() < desde) continue;
    cerrados++;
    if (l.estado === 'GANADO') ganados++;
  }
  // Suavizado: con pocos datos nadie parte con 100 % ni con 0 %.
  return { ganados, cerrados, tasa: (ganados + 1) / (cerrados + 5) };
}

export interface ArgsDistribucion {
  config: Pick<CrmConfig, 'modo_distribucion' | 'capacidad_max' | 'solo_misma_sede'>;
  vendedores: Vendedor[];
  candidatos: Candidate[];
  leads: Lead[];
  sede: string | null;
  ahora?: Date;
}

/** Vendedores que hoy pueden recibir un lead, ya con el cupo y la sede aplicados. */
export function vendedoresDisponibles(a: ArgsDistribucion): Vendedor[] {
  return a.vendedores.filter((v) => {
    if (motivoNoElegible(v, candidatoDe(v, a.candidatos))) return false;
    if (a.config.capacidad_max > 0 && leadsAbiertosDe(v.id, a.leads) >= a.config.capacidad_max) return false;
    if (a.config.solo_misma_sede && a.sede && v.sede_id !== a.sede) return false;
    return true;
  });
}

const porId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Elige a quién se le entrega el próximo lead. Los empates se resuelven siempre igual (por id) para que
 * el reparto sea predecible y se pueda probar. `MANUAL` no reparte nada.
 */
export function elegirVendedor(a: ArgsDistribucion): Vendedor | null {
  if (a.config.modo_distribucion === 'MANUAL') return null;
  const ahora = a.ahora ?? new Date();
  const lista = vendedoresDisponibles(a).map((v) => ({
    v,
    id: v.id,
    abiertos: leadsAbiertosDe(v.id, a.leads),
    ultima: ultimaAsignacion(v.id, a.leads),
    tasa: rendimiento90(v.id, a.leads, ahora).tasa,
  }));
  if (!lista.length) return null;
  lista.sort((x, y) => {
    if (a.config.modo_distribucion === 'EQUILIBRADO') return x.abiertos - y.abiertos || x.ultima - y.ultima || porId(x, y);
    if (a.config.modo_distribucion === 'RENDIMIENTO') return y.tasa - x.tasa || x.abiertos - y.abiertos || x.ultima - y.ultima || porId(x, y);
    return x.ultima - y.ultima || porId(x, y); // ROTATIVO
  });
  return lista[0].v;
}

// ── Periodos y totales ──────────────────────────────────────────────────────

const dos = (n: number) => String(n).padStart(2, '0');

/** `AAAA-MM` en hora local. */
export const periodoDe = (iso: string | Date): string => {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}`;
};

/** `AAAA-MM-DD` en hora local. */
export const diaLocal = (iso: string | Date): string => {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
};

export function periodoAnterior(periodo: string): string {
  const [y, m] = periodo.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return periodoDe(d);
}

export function periodoSiguiente(periodo: string): string {
  const [y, m] = periodo.split('-').map(Number);
  return periodoDe(new Date(y, m, 1));
}

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function etiquetaPeriodo(periodo: string): string {
  const [y, m] = periodo.split('-').map(Number);
  return `${MESES[m - 1]} ${y}`;
}

export const vigente = (v: Pick<Venta, 'anulada_en'>) => !v.anulada_en;
/** Venta de un plan de pago (CONNECTA es una prueba gratuita y no cuenta como venta). */
export const esDePago = (v: Pick<Venta, 'monto' | 'anulada_en'>) => !v.anulada_en && v.monto > 0;
export const esAnual = (v: Pick<Venta, 'frecuencia'>) => v.frecuencia === 'ANUAL';

export interface TotalesVentas {
  ventas: number;
  planes: number;
  anuales: number;
  pruebas: number;
  facturado: number;
  comisiones: number;
}

export function totalesVentas(ventas: Venta[]): TotalesVentas {
  const t: TotalesVentas = { ventas: 0, planes: 0, anuales: 0, pruebas: 0, facturado: 0, comisiones: 0 };
  for (const v of ventas) {
    if (v.anulada_en) continue;
    t.ventas++;
    if (v.monto > 0) {
      t.planes++;
      if (v.frecuencia === 'ANUAL') t.anuales++;
      t.facturado += v.monto;
      t.comisiones += v.comision;
    } else if (v.plan === 'CONNECTA') t.pruebas++;
  }
  t.facturado = redondea(t.facturado);
  t.comisiones = redondea(t.comisiones);
  return t;
}

// ── Liquidación de comisiones ───────────────────────────────────────────────

export interface FilaLiquidacion {
  vendedor: Vendedor;
  nivel: Nivel | null;
  /** Planes de pago del mes (en un distribuidor, los de toda su red: define su nivel). */
  planes: number;
  anuales: number;
  facturado: number;
  /** Suma de `commission_earned` de sus propias ventas, tal como la calculó Sellers. */
  directa: number;
  /** Solo distribuidores: lo que gana por las ventas de su red. ESTIMADO con la tabla de niveles. */
  override: number;
  /** Bono por cumplir la meta de planes anuales del mes. */
  bono: number;
  metaCumplida: boolean;
  total: number;
  /** Lo ya registrado en Sellers como pago de este periodo (en cualquier estado). */
  registrado: number;
  pagado: number;
  /** Lo que falta por registrar para cubrir el total. */
  porLiquidar: number;
  pagos: Pago[];
}

/**
 * Qué se le debe a cada vendedor por un mes y cuánto de eso ya está registrado como pago en Sellers.
 * La comisión directa viene de Sellers; el override de red y el bono se estiman con la tabla de niveles
 * (`NIVELES`) y por eso se muestran como «estimado».
 */
export function liquidacionDelPeriodo(periodo: string, vendedores: Vendedor[], ventas: Venta[], pagos: Pago[]): FilaLiquidacion[] {
  const delMes = ventas.filter((v) => esDePago(v) && periodoDe(v.creado_en) === periodo);
  const hijos = new Map<string, string[]>();
  for (const v of vendedores) {
    if (v.padre_id) hijos.set(v.padre_id, [...(hijos.get(v.padre_id) ?? []), v.id]);
  }
  const porVendedor = new Map<string, Venta[]>();
  for (const v of delMes) porVendedor.set(v.vendedor_id, [...(porVendedor.get(v.vendedor_id) ?? []), v]);

  const redDe = (v: Vendedor): string[] => [v.id, ...(v.rol === 'DISTRIBUTOR' ? (hijos.get(v.id) ?? []) : [])];

  const filas: FilaLiquidacion[] = [];
  for (const vend of vendedores) {
    const red = redDe(vend);
    const ventasRed = red.flatMap((id) => porVendedor.get(id) ?? []);
    const propias = porVendedor.get(vend.id) ?? [];
    const pagosPeriodo = pagos.filter((p) => p.vendedor_id === vend.id && p.periodo === periodo);
    if (!ventasRed.length && !pagosPeriodo.length) continue;

    const planes = ventasRed.length;
    const anuales = ventasRed.filter(esAnual).length;
    const nivel = nivelDelMes(vend, planes);
    const directa = redondea(propias.reduce((s, x) => s + x.comision, 0));
    let override = 0;
    if (nivel && vend.rol === 'DISTRIBUTOR') {
      const deLaRed = ventasRed.filter((x) => x.vendedor_id !== vend.id);
      override = redondea(deLaRed.reduce((s, x) => s + x.monto * nivel.tasa, 0));
    }
    const metaCumplida = !!nivel && anuales >= nivel.meta;
    const bono = metaCumplida && nivel ? nivel.bono : 0;
    const total = redondea(directa + override + bono);
    const registrado = redondea(pagosPeriodo.reduce((s, p) => s + p.monto, 0));
    const pagado = redondea(pagosPeriodo.filter((p) => p.estado === 'PAGADA').reduce((s, p) => s + p.monto, 0));
    filas.push({
      vendedor: vend,
      nivel,
      planes,
      anuales,
      facturado: redondea(propias.reduce((s, x) => s + x.monto, 0)),
      directa,
      override,
      bono,
      metaCumplida,
      total,
      registrado,
      pagado,
      porLiquidar: Math.max(0, redondea(total - registrado)),
      pagos: pagosPeriodo,
    });
  }
  return filas.sort((a, b) => b.total - a.total || a.vendedor.nombre.localeCompare(b.vendedor.nombre));
}

// ── Clientes ────────────────────────────────────────────────────────────────

export type EstadoCliente = 'ACTIVO' | 'POR_RENOVAR' | 'VENCIDO' | 'EN_PRUEBA' | 'PRUEBA_VENCIDA' | 'SIN_COMPRAS';

export interface ResumenCliente {
  cliente: Cliente;
  ventas: Venta[];
  compras: number;
  total: number;
  primera: string | null;
  ultima: string | null;
  /** Plan de la última compra de pago o, si solo probó, CONNECTA. */
  plan: PlanCrm | null;
  frecuencia: FrecuenciaPlan | null;
  estado: EstadoCliente;
  /** Cuándo vence la prueba o se renueva el plan anual (`null` si no aplica). */
  vence: string | null;
  diasParaVencer: number | null;
}

/** Foto de cada cliente a partir de sus ventas vigentes: qué plan tiene, si está al día o hay que llamarlo. */
export function resumenClientes(clientes: Cliente[], ventas: Venta[], ahora: Date = new Date()): ResumenCliente[] {
  const porCliente = new Map<string, Venta[]>();
  for (const v of ventas) {
    if (v.anulada_en || !v.cliente_id) continue;
    const arr = porCliente.get(v.cliente_id);
    if (arr) arr.push(v);
    else porCliente.set(v.cliente_id, [v]);
  }
  return clientes.map((cliente) => {
    const vs = (porCliente.get(cliente.id) ?? []).sort((a, b) => a.creado_en.localeCompare(b.creado_en));
    const pagos = vs.filter((v) => v.monto > 0);
    const ultimaPago = pagos[pagos.length - 1] ?? null;
    const ultimaPrueba = [...vs].reverse().find((v) => v.plan === 'CONNECTA') ?? null;
    const total = redondea(pagos.reduce((s, v) => s + v.monto, 0));
    let estado: EstadoCliente = 'SIN_COMPRAS';
    let vence: string | null = null;
    let plan: PlanCrm | null = null;
    let frecuencia: FrecuenciaPlan | null = null;

    if (ultimaPago) {
      plan = ultimaPago.plan;
      frecuencia = ultimaPago.frecuencia;
      estado = 'ACTIVO';
      if (ultimaPago.frecuencia === 'ANUAL') {
        vence = new Date(new Date(ultimaPago.creado_en).getTime() + DIAS_ANUAL * DIA).toISOString();
        const dias = Math.ceil((new Date(vence).getTime() - ahora.getTime()) / DIA);
        estado = dias < 0 ? 'VENCIDO' : dias <= AVISO_RENOVACION_DIAS ? 'POR_RENOVAR' : 'ACTIVO';
      }
    } else if (ultimaPrueba) {
      plan = 'CONNECTA';
      frecuencia = 'PRUEBA';
      vence = new Date(new Date(ultimaPrueba.creado_en).getTime() + DIAS_PRUEBA * DIA).toISOString();
      estado = new Date(vence).getTime() >= ahora.getTime() ? 'EN_PRUEBA' : 'PRUEBA_VENCIDA';
    }
    return {
      cliente,
      ventas: vs,
      compras: pagos.length,
      total,
      primera: vs[0]?.creado_en ?? null,
      ultima: vs[vs.length - 1]?.creado_en ?? null,
      plan,
      frecuencia,
      estado,
      vence,
      diasParaVencer: vence ? Math.ceil((new Date(vence).getTime() - ahora.getTime()) / DIA) : null,
    };
  });
}

// ── Vendedores ──────────────────────────────────────────────────────────────

export interface ResumenVendedor {
  vendedor: Vendedor;
  nivel: Nivel | null;
  planesMes: number;
  anualesMes: number;
  facturadoMes: number;
  ventasTotal: number;
  ultimaVenta: string | null;
  diasSinVender: number | null;
  leadsAbiertos: number;
  ganados90: number;
  cerrados90: number;
  /** Ganados ÷ resueltos de los últimos 90 días (`null` si todavía no resolvió ninguno). */
  conversion: number | null;
  elegible: string | null;
}

export function resumenVendedores(
  vendedores: Vendedor[],
  ventas: Venta[],
  leads: Lead[],
  candidatos: Candidate[],
  periodo: string,
  ahora: Date = new Date(),
): ResumenVendedor[] {
  const hijos = new Map<string, string[]>();
  for (const v of vendedores) if (v.padre_id) hijos.set(v.padre_id, [...(hijos.get(v.padre_id) ?? []), v.id]);
  const vigentes = ventas.filter(vigente);
  const porVend = new Map<string, Venta[]>();
  for (const v of vigentes) porVend.set(v.vendedor_id, [...(porVend.get(v.vendedor_id) ?? []), v]);

  return vendedores.map((vendedor) => {
    const propias = porVend.get(vendedor.id) ?? [];
    const delMes = propias.filter((x) => x.monto > 0 && periodoDe(x.creado_en) === periodo);
    const red = vendedor.rol === 'DISTRIBUTOR' ? [vendedor.id, ...(hijos.get(vendedor.id) ?? [])] : [vendedor.id];
    const planesRed = red.flatMap((id) => porVend.get(id) ?? []).filter((x) => x.monto > 0 && periodoDe(x.creado_en) === periodo).length;
    const ultima = propias.reduce<string | null>((m, x) => (m === null || x.creado_en > m ? x.creado_en : m), null);
    const r = rendimiento90(vendedor.id, leads, ahora);
    return {
      vendedor,
      nivel: nivelDelMes(vendedor, planesRed),
      planesMes: delMes.length,
      anualesMes: delMes.filter(esAnual).length,
      facturadoMes: redondea(delMes.reduce((s, x) => s + x.monto, 0)),
      ventasTotal: propias.filter((x) => x.monto > 0).length,
      ultimaVenta: ultima,
      diasSinVender: ultima ? Math.floor((ahora.getTime() - new Date(ultima).getTime()) / DIA) : null,
      leadsAbiertos: leadsAbiertosDe(vendedor.id, leads),
      ganados90: r.ganados,
      cerrados90: r.cerrados,
      conversion: r.cerrados > 0 ? r.ganados / r.cerrados : null,
      elegible: motivoNoElegible(vendedor, candidatoDe(vendedor, candidatos)),
    };
  });
}

// ── Embudo de leads y atribución ────────────────────────────────────────────

export interface PasoEmbudoLead {
  etapa: EtapaLead;
  /** Cuántos leads llegaron al menos hasta esta etapa (incluye los ganados). */
  alcanzaron: number;
  conversion: number | null;
}

/** Etapa más avanzada que el lead alcanzó, mirando la bitácora (un lead que retrocede o se pierde sigue contando). */
export function maxEtapaLead(l: Lead, eventos: LeadEvent[]): number {
  let max = idxEtapaLead(l.etapa);
  for (const e of eventos) if (e.lead_id === l.id && e.tipo === 'ETAPA' && e.etapa) max = Math.max(max, idxEtapaLead(e.etapa));
  if (l.estado === 'GANADO') max = ETAPAS_LEAD.length - 1;
  return max;
}

export function embudoLeads(leads: Lead[], eventos: LeadEvent[]): PasoEmbudoLead[] {
  const porLead = new Map<string, LeadEvent[]>();
  for (const e of eventos) porLead.set(e.lead_id, [...(porLead.get(e.lead_id) ?? []), e]);
  const maximos = leads.map((l) => maxEtapaLead(l, porLead.get(l.id) ?? []));
  return ETAPAS_LEAD.map((etapa, i) => {
    const alcanzaron = maximos.filter((m) => m >= i).length;
    const previo = i > 0 ? maximos.filter((m) => m >= i - 1).length : 0;
    return { etapa, alcanzaron, conversion: i > 0 && previo > 0 ? alcanzaron / previo : null };
  });
}

export interface AtribucionCampana {
  leads: number;
  enCurso: number;
  ganados: number;
  perdidos: number;
  ingresos: number;
  /** Ganados ÷ leads resueltos (`null` si ninguno se resolvió). */
  conversion: number | null;
}

/** Lo que cerró de verdad una campaña: leads con su `utm_campaign`, cuántos ganó y cuánto facturó. */
export function atribucionCampana(codigo: string, leads: Lead[], ventas: Venta[]): AtribucionCampana {
  const suyos = leads.filter((l) => l.utm_campaign === codigo);
  const ganados = suyos.filter((l) => l.estado === 'GANADO');
  const perdidos = suyos.filter((l) => l.estado === 'PERDIDO');
  const ventaPorId = new Map(ventas.map((v) => [v.id, v]));
  const ingresos = redondea(ganados.reduce((s, l) => s + (l.venta_id ? (ventaPorId.get(l.venta_id)?.monto ?? 0) : 0), 0));
  const resueltos = ganados.length + perdidos.length;
  return {
    leads: suyos.length,
    enCurso: suyos.length - resueltos,
    ganados: ganados.length,
    perdidos: perdidos.length,
    ingresos,
    conversion: resueltos > 0 ? ganados.length / resueltos : null,
  };
}

/** Horas que tardó el primer contacto (promedio) entre los leads ya atendidos. `null` si no hay datos. */
export function tiempoPrimeraRespuestaHoras(leads: Lead[]): number | null {
  const xs = leads.filter((l) => l.primer_contacto_en).map((l) => (new Date(l.primer_contacto_en as string).getTime() - new Date(l.creado_en).getTime()) / HORA);
  if (!xs.length) return null;
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}
