import type { Candidate } from '@/types/domain';
import type { SellersPago, SellersPerfil, SellersSede, SellersSnapshot, SellersVenta } from '@/lib/crmSync';

/**
 * «Connexo Sellers» simulado para el modo demo. En producción esto es otra base de Supabase que la Edge
 * Function `sellers-sync` lee; aquí es un conjunto de datos que vive junto a la demo y que «crece» con cada
 * sincronización (aparecen ventas nuevas), para poder ver el puente funcionando sin servidor.
 *
 * Todo es determinista (PRNG con semilla): la misma demo muestra siempre las mismas ventas.
 */

export interface SellersSim {
  sedes: SellersSede[];
  perfiles: SellersPerfil[];
  ventas: SellersVenta[];
  pagos: SellersPago[];
  /** Ventas que todavía «no ocurrieron»: se van revelando, una o dos por sincronización. */
  guion: SellersVenta[];
  /** Contador para los ids de venta. */
  n_ventas: number;
  paso: number;
  ultimo_avance: string;
}

const DIA = 86_400_000;
const HORA = 3_600_000;

function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const pad = (n: number, w = 4) => String(n).padStart(w, '0');
const money = (n: number) => Math.round(n * 100) / 100;
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');

// ── Equipo ──────────────────────────────────────────────────────────────────

export const SEDE_EC = 'sede-ec-1';
export const SEDE_VE = 'sede-ve-1';

interface DefVendedor {
  id: string;
  nombre: string;
  rol: 'DISTRIBUTOR' | 'SELLER';
  tier: string | null;
  certificado: boolean;
  padre: string | null;
  sede: string;
  /** Ventas por día en su época activa. */
  ritmo: number;
  /** Primer y último día (hace N días) en que vendió; 0 = hoy. */
  desde: number;
  hasta: number;
  /** Nombre del postulante de RR.HH. que corresponde a esta persona (se enlaza por RUC o correo). */
  candidato?: string;
  /** Teléfonos con prefijo de este país. */
  pais: 'EC' | 'VE';
}

export const EQUIPO: DefVendedor[] = [
  { id: 'sl-d1', nombre: 'Rodrigo Estévez', rol: 'DISTRIBUTOR', tier: 'D2', certificado: true, padre: null, sede: SEDE_EC, ritmo: 0.3, desde: 100, hasta: 0, pais: 'EC' },
  { id: 'sl-d2', nombre: 'Gabriela Soria', rol: 'DISTRIBUTOR', tier: 'D1', certificado: true, padre: null, sede: SEDE_EC, ritmo: 0.35, desde: 100, hasta: 0, pais: 'EC' },
  { id: 'sl-d3', nombre: 'Carlos Luna', rol: 'DISTRIBUTOR', tier: 'D1', certificado: true, padre: null, sede: SEDE_VE, ritmo: 0.25, desde: 100, hasta: 0, pais: 'VE' },
  { id: 'sl-s01', nombre: 'Byron Aguirre', rol: 'SELLER', tier: 'ULTRA', certificado: true, padre: 'sl-d1', sede: SEDE_EC, ritmo: 0.55, desde: 100, hasta: 0, candidato: 'Byron Aguirre', pais: 'EC' },
  { id: 'sl-s02', nombre: 'Verónica Cabezas', rol: 'SELLER', tier: null, certificado: true, padre: 'sl-d1', sede: SEDE_EC, ritmo: 0.45, desde: 82, hasta: 0, candidato: 'Verónica Cabezas', pais: 'EC' },
  { id: 'sl-s03', nombre: 'Luis Alarcón', rol: 'SELLER', tier: null, certificado: true, padre: 'sl-d1', sede: SEDE_EC, ritmo: 0.4, desde: 64, hasta: 0, candidato: 'Luis Alarcón', pais: 'EC' },
  { id: 'sl-s04', nombre: 'Johana Carrión', rol: 'SELLER', tier: null, certificado: true, padre: 'sl-d2', sede: SEDE_EC, ritmo: 0.35, desde: 47, hasta: 0, candidato: 'Johana Carrión', pais: 'EC' },
  { id: 'sl-s05', nombre: 'Santiago Rea', rol: 'SELLER', tier: null, certificado: true, padre: 'sl-d2', sede: SEDE_EC, ritmo: 0.3, desde: 36, hasta: 0, candidato: 'Santiago Rea', pais: 'EC' },
  { id: 'sl-s06', nombre: 'Mónica Játiva', rol: 'SELLER', tier: null, certificado: true, padre: 'sl-d2', sede: SEDE_EC, ritmo: 0.28, desde: 21, hasta: 0, candidato: 'Mónica Játiva', pais: 'EC' },
  // Se activó hace poco y todavía no aprobó la Academia: no recibe leads ni comisiona.
  { id: 'sl-s07', nombre: 'Pablo Yánez', rol: 'SELLER', tier: null, certificado: false, padre: 'sl-d2', sede: SEDE_EC, ritmo: 0.2, desde: 6, hasta: 0, candidato: 'Pablo Yánez', pais: 'EC' },
  // Ya no están en RR.HH. (baja): conservan su historial pero no reciben leads.
  { id: 'sl-s08', nombre: 'Cecilia Moreira', rol: 'SELLER', tier: null, certificado: true, padre: 'sl-d1', sede: SEDE_EC, ritmo: 0.22, desde: 62, hasta: 40, candidato: 'Cecilia Moreira', pais: 'EC' },
  { id: 'sl-s09', nombre: 'Teófilo Reyes', rol: 'SELLER', tier: null, certificado: true, padre: 'sl-d2', sede: SEDE_EC, ritmo: 0.2, desde: 85, hasta: 30, candidato: 'Teófilo Reyes', pais: 'EC' },
  { id: 'sl-s10', nombre: 'Andrea Briceño', rol: 'SELLER', tier: null, certificado: true, padre: 'sl-d3', sede: SEDE_VE, ritmo: 0.4, desde: 90, hasta: 0, pais: 'VE' },
  { id: 'sl-s11', nombre: 'José Rondón', rol: 'SELLER', tier: null, certificado: true, padre: 'sl-d3', sede: SEDE_VE, ritmo: 0.3, desde: 70, hasta: 0, pais: 'VE' },
  { id: 'sl-s12', nombre: 'Mariana Colmenares', rol: 'SELLER', tier: 'ULTRA', certificado: true, padre: 'sl-d3', sede: SEDE_VE, ritmo: 0.25, desde: 55, hasta: 0, pais: 'VE' },
];

// ── Clientes de ejemplo ─────────────────────────────────────────────────────

const NEGOCIOS: Record<string, string[]> = {
  BARBERIA: ['Barbería El Corte', 'Navaja y Cuero', 'Barber Kings', 'Estilo Urbano'],
  GASTRONOMIA: ['Café Aroma', 'Brasa & Mar', 'Pastelería Dulce Aroma', 'El Fogón de Doña Rosa', 'Sabor Andino'],
  PETCARE: ['Huellitas Veterinaria', 'Patitas Spa', 'Mundo Mascota'],
  SALUD: ['Clínica Sonríe', 'Vitalis Centro Médico', 'Fisio Activa', 'Nutrir Consultorio'],
  ECOMMERCE: ['Tienda Modernista', 'Bazar La Esquina', 'Moda Express'],
  ARTISTA: ['Estudio Colibrí', 'Taller Pincel', 'Música en Vivo'],
  INMOBILIARIA: ['Inmobiliaria Cumbre', 'Casas del Valle', 'Hogar Seguro'],
  SUBLIMADOS: ['Sublimados Express', 'Estampa Total'],
  GIMNASIO: ['Gimnasio Titán', 'Fit Zone', 'Crossfit Altura'],
  HOTEL: ['Hostal Mirador', 'Hotel Plaza Sur', 'Cabañas del Río'],
  LIBRERIA: ['Librería Don Quijote', 'Papelería Escolar'],
  FOTOGRAFIA: ['Mateo Villacís Fotografía', 'Estudio Luz Natural'],
  ESTANDAR: ['Ferretería Central', 'Comercial Andes', 'Servicios Integrales', 'Taller Mecánico Rápido', 'Distribuidora Mora'],
};
const PERFILES_PESO = [
  'ESTANDAR', 'ESTANDAR', 'ESTANDAR', 'GASTRONOMIA', 'GASTRONOMIA', 'GASTRONOMIA', 'BARBERIA', 'BARBERIA', 'SALUD', 'SALUD', 'PETCARE', 'ECOMMERCE', 'ECOMMERCE',
  'ARTISTA', 'INMOBILIARIA', 'SUBLIMADOS', 'GIMNASIO', 'HOTEL', 'LIBRERIA', 'FOTOGRAFIA',
] as const;
const SUFIJOS = ['', '', '', ' Norte', ' Centro', ' Sur', ' 2', ' Plaza'];
const NOMBRES = ['Ana', 'Luis', 'María', 'Carlos', 'Sofía', 'Jorge', 'Paola', 'Diego', 'Lucía', 'Andrés', 'Camila', 'Pedro', 'Valentina', 'Miguel', 'Daniela', 'Fernando'];
const APELLIDOS = ['Pérez', 'Mora', 'Vera', 'Cruz', 'Andrade', 'Salazar', 'Paredes', 'Ríos', 'Ortiz', 'Suárez', 'Cevallos', 'Torres', 'Navarrete', 'Delgado', 'Montalvo', 'Herrera'];
const DOMINIOS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com'];

interface ClienteSim {
  nombre: string;
  empresa: string | null;
  telefono: string;
  email: string | null;
  perfil: string;
}

function telefono(r: Rand, pais: 'EC' | 'VE'): string {
  const d = (n: number) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');
  if (pais === 'EC') {
    const base = d(8); // tras el 9
    const f = r();
    if (f < 0.55) return `09${base}`;
    if (f < 0.8) return `+593 9${base.slice(0, 1)} ${base.slice(1, 4)} ${base.slice(4)}`;
    return `09${base.slice(0, 1)}-${base.slice(1, 4)}-${base.slice(4)}`;
  }
  const pre = pick(r, ['412', '414', '416', '424', '426']);
  const n = d(7);
  return r() < 0.6 ? `0${pre}-${n}` : `+58 ${pre} ${n}`;
}

function nuevoCliente(r: Rand, pais: 'EC' | 'VE'): ClienteSim {
  const perfil = pick(r, PERFILES_PESO);
  const esNegocio = r() < 0.62;
  const persona = `${pick(r, NOMBRES)} ${pick(r, APELLIDOS)}`;
  const negocio = pick(r, NEGOCIOS[perfil]) + pick(r, SUFIJOS);
  const nombre = esNegocio ? negocio : persona;
  const email = r() < 0.45 ? `${slug(nombre)}${Math.floor(r() * 90 + 10)}@${pick(r, DOMINIOS)}` : null;
  return { nombre, empresa: esNegocio ? null : r() < 0.3 ? negocio : null, telefono: telefono(r, pais), email, perfil };
}

// ── Ventas ──────────────────────────────────────────────────────────────────

const PLANES: { raw: string; monto: number; peso: number }[] = [
  { raw: 'PRO ANUAL', monto: 97, peso: 45 },
  { raw: 'ULTRA ANUAL', monto: 179, peso: 22 },
  { raw: 'PRO MENSUAL', monto: 9, peso: 13 },
  { raw: 'ULTRA MENSUAL', monto: 17, peso: 8 },
  { raw: 'CONNECTA 7 DIAS', monto: 0, peso: 12 },
];
const PESO_TOTAL = PLANES.reduce((a, p) => a + p.peso, 0);
function planAleatorio(r: Rand) {
  let x = r() * PESO_TOTAL;
  for (const p of PLANES) {
    x -= p.peso;
    if (x <= 0) return p;
  }
  return PLANES[0];
}

function tasa(p: Pick<SellersPerfil, 'role' | 'tier'>): number {
  if (p.role === 'DISTRIBUTOR') return p.tier === 'D2' ? 0.15 : p.tier === 'D3' ? 0.18 : 0.12;
  return p.tier === 'ULTRA' ? 0.09 : 0.07;
}

function crearVenta(sim: SellersSim, p: SellersPerfil, cli: ClienteSim, plan: { raw: string; monto: number }, cuando: Date): SellersVenta {
  sim.n_ventas++;
  const comision = p.is_certified ? money(plan.monto * tasa(p)) : 0;
  return {
    id: `sv-${pad(sim.n_ventas)}`,
    created_at: cuando.toISOString(),
    seller_id: p.id,
    plan_type: plan.raw,
    amount: plan.monto,
    commission_earned: comision,
    customer_name: cli.nombre,
    customer_phone: cli.telefono,
    customer_email: cli.email,
    customer_company: cli.empresa,
    customer_notes: null,
    status: 'COMPLETED',
    sede_id: p.sede_asignada,
    profile_type: cli.perfil,
  };
}

export interface OpcionesSellers {
  candidatos: Candidate[];
}

/** Arma el Sellers simulado: equipo, ~450 ventas de los últimos 100 días, pagos de los meses cerrados y un guion de ventas por venir. */
export function construirSellers(ahora: Date, { candidatos }: OpcionesSellers): SellersSim {
  const r = prng(20260805);
  const t0 = ahora.getTime();
  const sim: SellersSim = {
    sedes: [
      { id: SEDE_EC, nombre_sede: 'Sede Ecuador', pais: 'Ecuador' },
      { id: SEDE_VE, nombre_sede: 'Sede Venezuela', pais: 'Venezuela' },
    ],
    perfiles: [],
    ventas: [],
    pagos: [],
    guion: [],
    n_ventas: 0,
    paso: 0,
    ultimo_avance: ahora.toISOString(),
  };

  sim.perfiles.push({
    id: 'sl-admin',
    full_name: 'Connexo Admin',
    email: 'admin@connexo.example',
    role: 'SUPER_ADMIN',
    tier: null,
    is_certified: true,
    wallet_balance: 0,
    parent_id: null,
    sede_asignada: null,
    ruc: null,
    terms_accepted_at: null,
    created_at: new Date(t0 - 400 * DIA).toISOString(),
  });
  for (const d of EQUIPO) {
    const cand = d.candidato ? candidatos.find((c) => c.nombre === d.candidato) : undefined;
    sim.perfiles.push({
      id: d.id,
      full_name: d.nombre,
      email: cand?.email ?? `${slug(d.nombre)}@example.com`,
      role: d.rol,
      tier: d.tier,
      is_certified: d.certificado,
      wallet_balance: 0,
      parent_id: d.padre,
      sede_asignada: d.sede,
      ruc: cand?.ruc ?? (d.rol === 'DISTRIBUTOR' ? `1790${pad(Math.floor(r() * 1e6), 6)}001` : null),
      terms_accepted_at: new Date(t0 - (d.desde + 3) * DIA).toISOString(),
      created_at: new Date(t0 - (d.desde + 8) * DIA).toISOString(),
    });
  }

  // Ventas por día y vendedor (con conversiones de prueba a plan de pago unos días después).
  const clientesPrevios: { cli: ClienteSim; pais: 'EC' | 'VE'; seller: SellersPerfil }[] = [];
  const pendientes: { cuando: number; cli: ClienteSim; seller: SellersPerfil }[] = [];
  const porId = new Map(sim.perfiles.map((p) => [p.id, p]));
  const ventas: SellersVenta[] = [];
  for (let dia = 100; dia >= 0; dia--) {
    for (const d of EQUIPO) {
      if (dia > d.desde || dia < d.hasta) continue;
      const seller = porId.get(d.id)!;
      // Número de ventas: parte entera del ritmo + una más con la probabilidad de la fracción.
      let n = Math.floor(d.ritmo);
      if (r() < d.ritmo - n) n++;
      if (r() < 0.08) n++;
      for (let i = 0; i < n; i++) {
        const base = new Date(t0 - dia * DIA);
        base.setHours(8 + Math.floor(r() * 12), Math.floor(r() * 60), Math.floor(r() * 60), 0);
        if (base.getTime() > t0 - 20 * 60_000) continue;
        const repetido = clientesPrevios.length > 20 && r() < 0.09;
        const previo = repetido ? pick(r, clientesPrevios) : null;
        const cli = previo ? previo.cli : nuevoCliente(r, d.pais);
        const plan = planAleatorio(r);
        const v = crearVenta(sim, seller, cli, plan, base);
        ventas.push(v);
        if (!previo) clientesPrevios.push({ cli, pais: d.pais, seller });
        if (plan.monto === 0 && r() < 0.5) {
          // La prueba se convierte en plan de pago a los 4–8 días.
          pendientes.push({ cuando: base.getTime() + (4 + Math.floor(r() * 5)) * DIA + Math.floor(r() * 6) * HORA, cli, seller });
        }
      }
    }
  }
  for (const p of pendientes) {
    if (p.cuando > t0 - 20 * 60_000) continue;
    const plan = r() < 0.65 ? PLANES[0] : PLANES[1];
    ventas.push(crearVenta(sim, p.seller, p.cli, plan, new Date(p.cuando)));
  }
  ventas.sort((a, b) => a.created_at.localeCompare(b.created_at));
  // Los ids siguen el orden del tiempo.
  ventas.forEach((v, i) => (v.id = `sv-${pad(i + 1)}`));
  sim.ventas = ventas;
  sim.n_ventas = ventas.length;

  // Pagos de los meses cerrados.
  const ahoraD = new Date(t0);
  // Las fechas de los pagos nunca quedan en el futuro (el pago del mes pasado se factura/paga a inicios de este mes).
  const hastaAhora = (t: number) => new Date(Math.min(t, ahoraD.getTime() - 3_600_000)).toISOString();
  const per = (offset: number) => {
    const d = new Date(ahoraD.getFullYear(), ahoraD.getMonth() - offset, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}`;
  };
  const periodoDeVenta = (iso: string) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}`;
  };
  let nPago = 0;
  let nFactura = 120;
  for (const offset of [3, 2, 1]) {
    const periodo = per(offset);
    const sumas = new Map<string, number>();
    for (const v of ventas) {
      if (periodoDeVenta(v.created_at) !== periodo || !v.commission_earned) continue;
      sumas.set(v.seller_id, money((sumas.get(v.seller_id) ?? 0) + v.commission_earned));
    }
    let i = 0;
    for (const [seller, monto] of [...sumas.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      i++;
      nPago++;
      const finMes = new Date(ahoraD.getFullYear(), ahoraD.getMonth() - offset + 1, 0, 18, 0, 0);
      // 3 meses atrás y 2 meses atrás: pagados. El mes pasado: varios estados para ver la conciliación.
      const estado = offset >= 2 ? 'PAGADA' : i % 5 === 0 ? 'PENDIENTE' : i % 3 === 0 ? 'FACTURADA' : 'PAGADA';
      const factura = estado === 'PENDIENTE' ? null : `001-001-${pad(++nFactura, 9)}`;
      // Una diferencia a propósito en el mes pasado: Sellers pagó menos de lo que sumaron las ventas.
      const montoPago = offset === 1 && i === 2 ? money(monto - 4.5) : monto;
      sim.pagos.push({
        id: `sp-${pad(nPago)}`,
        seller_id: seller,
        period: periodo,
        concept: 'COMISIONES',
        amount: montoPago,
        status: estado,
        invoice_number: factura,
        paid_at: estado === 'PAGADA' ? hastaAhora(finMes.getTime() + 9 * DIA) : null,
        notes: offset === 1 && i === 2 ? 'Se descontó una devolución del periodo.' : null,
        created_at: hastaAhora(finMes.getTime() + 2 * DIA),
      });
    }
    // Bono del distribuidor con más ventas en el periodo.
    const topDist = [...sumas.entries()].filter(([id]) => porId.get(id)?.role === 'DISTRIBUTOR').sort((a, b) => b[1] - a[1])[0];
    if (topDist) {
      nPago++;
      const finMes = new Date(ahoraD.getFullYear(), ahoraD.getMonth() - offset + 1, 0, 18, 0, 0);
      sim.pagos.push({
        id: `sp-${pad(nPago)}`,
        seller_id: topDist[0],
        period: periodo,
        concept: 'BONO',
        amount: 500,
        status: offset === 1 ? 'FACTURADA' : 'PAGADA',
        invoice_number: `001-001-${pad(++nFactura, 9)}`,
        paid_at: offset === 1 ? null : hastaAhora(finMes.getTime() + 9 * DIA),
        notes: 'Bono por meta de planes anuales.',
        created_at: hastaAhora(finMes.getTime() + 2 * DIA),
      });
    }
  }

  // Saldo = comisiones del mes en curso (lo que todavía no entra en un pago).
  const mesActual = periodoDeVenta(ahoraD.toISOString());
  for (const p of sim.perfiles) {
    if (p.role === 'SUPER_ADMIN') continue;
    p.wallet_balance = money(ventas.filter((v) => v.seller_id === p.id && periodoDeVenta(v.created_at) === mesActual).reduce((a, v) => a + (v.commission_earned ?? 0), 0));
  }

  sim.guion = guionDeVentas();
  return sim;
}

/** Ventas que llegarán en las próximas sincronizaciones de la demo; las crea `construirSellers` con leads que las esperan (ver seedCrm). */
function guionDeVentas(): SellersVenta[] {
  const v = (n: number, seller: string, plan: string, monto: number, nombre: string, tel: string | null, email: string | null, perfil: string, sede: string): SellersVenta => ({
    id: `guion-${n}`,
    created_at: '',
    seller_id: seller,
    plan_type: plan,
    amount: monto,
    commission_earned: 0,
    customer_name: nombre,
    customer_phone: tel,
    customer_email: email,
    customer_company: null,
    customer_notes: null,
    status: 'COMPLETED',
    sede_id: sede,
    profile_type: perfil,
  });
  return [
    // Un lead en «Cierre» que compra (el teléfono llega con otro formato: se reconoce igual).
    v(1, 'sl-s01', 'ULTRA ANUAL', 179, 'Marcela Quiroga', '+593 98 765 4321', null, 'SALUD', SEDE_EC),
    // Un lead «Calificado» que empieza la prueba de CONNECTA (se reconoce por correo).
    v(2, 'sl-s02', 'CONNECTA 7 DIAS', 0, 'Hostal Mirador', null, 'reservas@hostalmirador.example', 'HOTEL', SEDE_EC),
    // Un cliente que nadie esperaba.
    v(3, 'sl-s03', 'PRO ANUAL', 97, 'Pastelería Los Almendros', '0993456712', null, 'GASTRONOMIA', SEDE_EC),
    v(4, 'sl-s04', 'PRO ANUAL', 97, 'Gimnasio Titán', '099 112 2334', null, 'GIMNASIO', SEDE_EC),
    v(5, 'sl-s10', 'ULTRA ANUAL', 179, 'Clínica Dental Sonrisas', '0414-5558899', null, 'SALUD', SEDE_VE),
  ];
}

/** Hace «pasar el tiempo» en Sellers: aparecen ventas nuevas (las del guion y algunas al azar). */
export function avanzarSellers(sim: SellersSim, ahora: Date): { nuevas: number } {
  sim.paso++;
  const r = prng(9000 + sim.paso);
  const antes = sim.ventas.length;
  const horas = Math.max(0, (ahora.getTime() - new Date(sim.ultimo_avance).getTime()) / HORA);
  const porId = new Map(sim.perfiles.map((p) => [p.id, p]));

  // 1) Las del guion (una o dos por sincronización).
  const reveladas = sim.guion.splice(0, sim.paso === 1 ? 2 : 1);
  reveladas.forEach((g, i) => {
    sim.n_ventas++;
    const seller = porId.get(g.seller_id);
    const comision = seller?.is_certified ? money((g.amount ?? 0) * tasa(seller)) : 0;
    sim.ventas.push({ ...g, id: `sv-${pad(sim.n_ventas)}`, commission_earned: comision, created_at: new Date(ahora.getTime() - (i + 1) * 4 * 60_000).toISOString() });
  });

  // 2) Algunas al azar, según el tiempo transcurrido.
  const activos = EQUIPO.filter((d) => d.hasta === 0 && d.certificado);
  const n = Math.min(4, Math.max(1, Math.round(horas * 0.2)));
  for (let i = 0; i < n; i++) {
    const d = pick(r, activos);
    const seller = porId.get(d.id);
    if (!seller) continue;
    const cli = nuevoCliente(r, d.pais);
    sim.ventas.push(crearVenta(sim, seller, cli, planAleatorio(r), new Date(ahora.getTime() - Math.floor(r() * 50 + 2) * 60_000)));
  }
  sim.ultimo_avance = ahora.toISOString();
  return { nuevas: sim.ventas.length - antes };
}

/** Lo que lee la sincronización: todo el equipo, las ventas y los pagos. Las ventas completas son las del mes anterior en adelante. */
export function leerSellers(sim: SellersSim, ahora: Date): SellersSnapshot {
  const ventasDesde = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1).toISOString();
  return {
    sedes: sim.sedes.map((s) => ({ ...s })),
    perfiles: sim.perfiles.map((p) => ({ ...p })),
    ventas: sim.ventas.filter((v) => v.created_at >= ventasDesde).map((v) => ({ ...v })),
    pagos: sim.pagos.map((p) => ({ ...p })),
    ventas_desde: ventasDesde,
  };
}
