import type {
  Candidate,
  Cliente,
  ConceptoPago,
  EstadoPago,
  Lead,
  LeadEvent,
  Pago,
  PerfilCliente,
  Sede,
  SyncResumen,
  Vendedor,
  Venta,
} from '@/types/domain';
import { claveCliente, claveTelefono, idxEtapaLead, interpretarPlan, limpio, normEmail } from '@/lib/crm';

/**
 * Sincronización con Connexo Sellers. Es la MISMA lógica que la función SQL `crm_sync_aplicar`
 * (supabase/migrations/0004_hub_crm.sql); aquí la usa el modo demo contra una copia simulada de Sellers.
 *
 * Sellers es la fuente de verdad: el Hub NO escribe ventas, vendedores ni pagos; solo guarda su espejo y
 * le agrega lo suyo (clientes unificados, enlace con leads y con RR.HH.). Cada corrida es idempotente:
 * repetirla con los mismos datos no cambia nada.
 */

// ── Forma de los datos de Sellers (columnas tal cual las llama su base) ──────

export interface SellersPerfil {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string;
  tier: string | null;
  is_certified: boolean | null;
  wallet_balance: number | null;
  parent_id: string | null;
  sede_asignada: string | null;
  ruc: string | null;
  terms_accepted_at: string | null;
  created_at: string;
}

export interface SellersVenta {
  id: string;
  created_at: string;
  seller_id: string;
  plan_type: string | null;
  amount: number | null;
  commission_earned: number | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  customer_company: string | null;
  customer_notes: string | null;
  status: string | null;
  sede_id: string | null;
  profile_type: string | null;
}

export interface SellersPago {
  id: string;
  seller_id: string;
  period: string;
  concept: string;
  amount: number;
  status: string;
  invoice_number: string | null;
  paid_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface SellersSede {
  id: string;
  nombre_sede: string | null;
  pais: string | null;
}

export interface SellersSnapshot {
  sedes: SellersSede[];
  perfiles: SellersPerfil[];
  ventas: SellersVenta[];
  pagos: SellersPago[];
  /**
   * Desde cuándo se envían TODAS las ventas (así se detecta la que se borró en Sellers). `null` = el
   * histórico completo (primera sincronización).
   */
  ventas_desde: string | null;
}

/** Lo que la sincronización lee y modifica. */
export interface EstadoCrm {
  sedes: Sede[];
  vendedores: Vendedor[];
  clientes: Cliente[];
  ventas: Venta[];
  pagos: Pago[];
  leads: Lead[];
  leadEvents: LeadEvent[];
  candidates: Candidate[];
}

const DIA = 86_400_000;
const num = (n: number | null | undefined) => (n == null ? 0 : Number(n));

export const PERFILES_VALIDOS = new Set<string>([
  'ESTANDAR', 'BARBERIA', 'GASTRONOMIA', 'PETCARE', 'SALUD', 'ECOMMERCE', 'ARTISTA', 'INMOBILIARIA', 'SUBLIMADOS', 'GIMNASIO', 'HOTEL', 'LIBRERIA', 'FOTOGRAFIA',
]);
const perfilDe = (p: string | null | undefined): PerfilCliente | null => {
  const x = (p ?? '').trim().toUpperCase();
  return PERFILES_VALIDOS.has(x) ? (x as PerfilCliente) : null;
};

export function resumenVacio(): SyncResumen {
  return {
    sedes: 0,
    vendedores: 0,
    vendedores_nuevos: 0,
    ventas: 0,
    ventas_nuevas: 0,
    ventas_actualizadas: 0,
    ventas_anuladas: 0,
    clientes_nuevos: 0,
    pagos: 0,
    pagos_nuevos: 0,
    leads_ganados: 0,
    leads_en_prueba: 0,
    omitidas: 0,
  };
}

/** Aplica una lectura de Sellers al CRM. Modifica `estado` y devuelve cuántas cosas cambiaron. */
export function aplicarSync(estado: EstadoCrm, snap: SellersSnapshot, ahora: Date, uid: () => string): SyncResumen {
  const iso = ahora.toISOString();
  const r = resumenVacio();

  // ── 1. Sedes: espejo completo ────────────────────────────────────────────
  estado.sedes = snap.sedes.map((s) => ({ id: s.id, nombre: limpio(s.nombre_sede) ?? s.id, pais: limpio(s.pais) }));
  r.sedes = estado.sedes.length;

  // ── 2. Vendedores: espejo, sin pisar lo que es del Hub ───────────────────
  const enSnap = new Set<string>();
  for (const p of snap.perfiles) {
    if (p.role !== 'DISTRIBUTOR' && p.role !== 'SELLER') continue; // el Super Admin no vende ni comisiona
    enSnap.add(p.id);
    const previo = estado.vendedores.find((v) => v.id === p.id);
    const datos = {
      nombre: limpio(p.full_name) ?? p.email ?? 'Sin nombre',
      email: limpio(p.email)?.toLowerCase() ?? null,
      rol: p.role as Vendedor['rol'],
      tier: limpio(p.tier),
      certificado: !!p.is_certified,
      saldo: num(p.wallet_balance),
      padre_id: p.parent_id ?? null,
      sede_id: limpio(p.sede_asignada),
      ruc: limpio(p.ruc),
      terminos_en: p.terms_accepted_at ?? null,
      creado_ext: p.created_at,
      en_sellers: true,
      sync_en: iso,
    };
    if (previo) Object.assign(previo, datos);
    else {
      estado.vendedores.push({ id: p.id, ...datos, pausado: false, nota: null, candidate_id: null });
      r.vendedores_nuevos++;
    }
  }
  for (const v of estado.vendedores) if (!enSnap.has(v.id)) v.en_sellers = false;
  r.vendedores = enSnap.size;

  // Enlace con RR.HH. por correo o RUC (solo si todavía no está enlazado).
  for (const v of estado.vendedores) {
    if (v.candidate_id || !v.en_sellers) continue;
    const cand = estado.candidates.find((c) => (v.email && c.email && c.email.toLowerCase() === v.email) || (v.ruc && c.ruc && c.ruc === v.ruc));
    if (cand) v.candidate_id = cand.id;
  }

  // ── 3. Ventas y clientes ─────────────────────────────────────────────────
  const clientePorClave = new Map(estado.clientes.map((c) => [c.clave, c]));
  const ventaPorId = new Map(estado.ventas.map((v) => [v.id, v]));
  const enSnapVentas = new Set<string>();
  const nuevas: Venta[] = [];

  for (const s of [...snap.ventas].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))) {
    if (!enSnap.has(s.seller_id)) {
      r.omitidas++;
      continue;
    }
    enSnapVentas.add(s.id);
    const monto = num(s.amount);
    const { plan, frecuencia } = interpretarPlan(s.plan_type, monto);
    const clave = claveCliente({ telefono: s.customer_phone, email: s.customer_email, nombre: s.customer_name, vendedor_id: s.seller_id });
    const perfil = perfilDe(s.profile_type);
    let cliente = clientePorClave.get(clave);
    if (!cliente) {
      cliente = {
        id: uid(),
        clave,
        nombre: limpio(s.customer_name) ?? 'Cliente sin nombre',
        empresa: limpio(s.customer_company),
        telefono: limpio(s.customer_phone),
        email: normEmail(s.customer_email),
        perfil,
        sede_id: limpio(s.sede_id),
        vendedor_id: s.seller_id,
        origen: 'SELLERS',
        notas: null,
        creado_por: null,
        creado_en: iso,
        actualizado_en: iso,
      };
      estado.clientes.push(cliente);
      clientePorClave.set(clave, cliente);
      r.clientes_nuevos++;
    } else {
      // Solo completa lo que falta: lo que el equipo editó a mano no se pisa.
      let cambio = false;
      const rellena = <K extends 'empresa' | 'telefono' | 'email' | 'sede_id'>(k: K, v: string | null) => {
        if (!cliente![k] && v) {
          cliente![k] = v as Cliente[K];
          cambio = true;
        }
      };
      rellena('empresa', limpio(s.customer_company));
      rellena('telefono', limpio(s.customer_phone));
      rellena('email', normEmail(s.customer_email));
      rellena('sede_id', limpio(s.sede_id));
      if (perfil && perfil !== 'ESTANDAR' && (!cliente.perfil || cliente.perfil === 'ESTANDAR')) {
        cliente.perfil = perfil;
        cambio = true;
      } else if (perfil && !cliente.perfil) {
        cliente.perfil = perfil;
        cambio = true;
      }
      if (cambio) cliente.actualizado_en = iso;
    }

    const datos = {
      vendedor_id: s.seller_id,
      cliente_id: cliente.id,
      plan,
      frecuencia,
      plan_raw: limpio(s.plan_type),
      monto,
      comision: num(s.commission_earned),
      sede_id: limpio(s.sede_id),
      perfil,
      notas: limpio(s.customer_notes),
      cliente_nombre: limpio(s.customer_name),
      cliente_telefono: limpio(s.customer_phone),
      cliente_email: limpio(s.customer_email),
      cliente_empresa: limpio(s.customer_company),
      creado_en: s.created_at,
    };
    const previa = ventaPorId.get(s.id);
    if (!previa) {
      const nueva: Venta = { id: s.id, ...datos, anulada_en: null, sync_en: iso };
      estado.ventas.push(nueva);
      ventaPorId.set(s.id, nueva);
      nuevas.push(nueva);
      r.ventas_nuevas++;
    } else {
      const cambio =
        previa.monto !== datos.monto ||
        previa.comision !== datos.comision ||
        previa.plan !== datos.plan ||
        previa.frecuencia !== datos.frecuencia ||
        previa.vendedor_id !== datos.vendedor_id ||
        previa.cliente_id !== datos.cliente_id ||
        previa.anulada_en !== null;
      Object.assign(previa, datos, { anulada_en: null, sync_en: iso });
      if (cambio) r.ventas_actualizadas++;
    }
  }
  r.ventas = enSnapVentas.size;

  // Ventas que Sellers ya no tiene (dentro de la ventana enviada completa): se anulan, no se borran.
  const desde = snap.ventas_desde ? new Date(snap.ventas_desde).getTime() : -Infinity;
  for (const v of estado.ventas) {
    if (v.anulada_en || enSnapVentas.has(v.id)) continue;
    if (new Date(v.creado_en).getTime() < desde) continue;
    v.anulada_en = iso;
    r.ventas_anuladas++;
    // Un lead ganado con una venta que ya no existe vuelve a «Cierre».
    for (const l of estado.leads) {
      if (l.venta_id !== v.id || l.estado !== 'GANADO') continue;
      l.estado = 'EN_CURSO';
      l.etapa = 'CIERRE';
      l.venta_id = null;
      l.cerrado_en = null;
      l.etapa_desde = iso;
      l.actualizado_en = iso;
      estado.leadEvents.push(evento(uid, l.id, 'VENTA', iso, { etapa: 'CIERRE', estado: 'EN_CURSO', contenido: 'La venta se anuló en Connexo Sellers: el lead vuelve a Cierre.' }));
    }
  }

  // ── 4. Pagos: espejo completo ────────────────────────────────────────────
  const pagosPrevios = new Set(estado.pagos.map((p) => p.id));
  estado.pagos = snap.pagos
    .filter((p) => enSnap.has(p.seller_id))
    .map<Pago>((p) => ({
      id: p.id,
      vendedor_id: p.seller_id,
      periodo: p.period,
      concepto: (['COMISIONES', 'BONO', 'COMISIONES_BONO'].includes(p.concept) ? p.concept : 'COMISIONES') as ConceptoPago,
      monto: num(p.amount),
      estado: (['PENDIENTE', 'FACTURADA', 'PAGADA'].includes(p.status) ? p.status : 'PENDIENTE') as EstadoPago,
      factura: limpio(p.invoice_number),
      pagado_en: p.paid_at ?? null,
      notas: limpio(p.notes),
      creado_en: p.created_at,
    }));
  r.pagos = estado.pagos.length;
  r.pagos_nuevos = estado.pagos.filter((p) => !pagosPrevios.has(p.id)).length;

  // ── 5. Leads: una venta de Sellers los mueve sola ────────────────────────
  const idsNuevas = new Set(nuevas.map((v) => v.id));
  const candidatas = estado.ventas
    .filter((v) => !v.anulada_en && enSnapVentas.has(v.id) && (v.monto > 0 ? !estado.leads.some((l) => l.venta_id === v.id) : idsNuevas.has(v.id)))
    .sort((a, b) => a.creado_en.localeCompare(b.creado_en) || a.id.localeCompare(b.id));

  for (const v of candidatas) {
    const lead = leadQueCoincide(estado.leads, v);
    if (!lead) continue;
    if (v.monto > 0) {
      lead.estado = 'GANADO';
      lead.etapa = 'CIERRE';
      lead.venta_id = v.id;
      lead.cliente_id = v.cliente_id;
      lead.cerrado_en = iso;
      lead.primer_contacto_en = lead.primer_contacto_en ?? iso;
      if (!lead.vendedor_id) {
        lead.vendedor_id = v.vendedor_id;
        lead.asignado_en = iso;
        lead.asignado_modo = 'MANUAL';
      }
      lead.etapa_desde = iso;
      lead.actualizado_en = iso;
      estado.leadEvents.push(
        evento(uid, lead.id, 'VENTA', iso, { etapa: 'CIERRE', estado: 'GANADO', vendedor_id: v.vendedor_id, contenido: `Venta registrada en Connexo Sellers: ${v.plan_raw ?? v.plan} · $${v.monto.toFixed(2)}` }),
      );
      r.leads_ganados++;
    } else if (idxEtapaLead(lead.etapa) < idxEtapaLead('PRUEBA')) {
      lead.etapa = 'PRUEBA';
      lead.cliente_id = v.cliente_id;
      lead.primer_contacto_en = lead.primer_contacto_en ?? iso;
      if (!lead.vendedor_id) {
        lead.vendedor_id = v.vendedor_id;
        lead.asignado_en = iso;
        lead.asignado_modo = 'MANUAL';
      }
      lead.etapa_desde = iso;
      lead.actualizado_en = iso;
      estado.leadEvents.push(evento(uid, lead.id, 'ETAPA', iso, { etapa: 'PRUEBA', estado: 'EN_CURSO', vendedor_id: v.vendedor_id, contenido: 'Prueba CONNECTA activada en Connexo Sellers.' }));
      r.leads_en_prueba++;
    }
  }

  return r;
}

/**
 * ¿Qué lead abierto corresponde a esta venta? Mismo teléfono o correo, creado antes de la venta (o hasta
 * un día después: a veces el vendedor registra la venta antes de pasar el lead a «Cierre») y no más de
 * 180 días antes. Si hay varios, el del mismo vendedor y, entre esos, el más reciente.
 */
export function leadQueCoincide(leads: Lead[], v: Pick<Venta, 'vendedor_id' | 'creado_en' | 'cliente_telefono' | 'cliente_email'>): Lead | null {
  const tel = claveTelefono(v.cliente_telefono);
  const mail = normEmail(v.cliente_email);
  if (!tel && !mail) return null;
  const t = new Date(v.creado_en).getTime();
  const cands = leads.filter((l) => {
    if (l.estado !== 'EN_CURSO') return false;
    const mismo = (tel && claveTelefono(l.telefono) === tel) || (mail && normEmail(l.email) === mail);
    if (!mismo) return false;
    const lt = new Date(l.creado_en).getTime();
    return lt <= t + DIA && t - lt <= 180 * DIA;
  });
  if (!cands.length) return null;
  cands.sort((a, b) => {
    const sa = a.vendedor_id === v.vendedor_id ? 0 : 1;
    const sb = b.vendedor_id === v.vendedor_id ? 0 : 1;
    return sa - sb || b.creado_en.localeCompare(a.creado_en) || (a.id < b.id ? -1 : 1);
  });
  return cands[0];
}

function evento(uid: () => string, leadId: string, tipo: LeadEvent['tipo'], iso: string, extra: Partial<LeadEvent>): LeadEvent {
  return {
    id: uid(),
    lead_id: leadId,
    tipo,
    etapa: null,
    estado: null,
    motivo: null,
    vendedor_id: null,
    contenido: null,
    por: null,
    creado_en: iso,
    ...extra,
  };
}

