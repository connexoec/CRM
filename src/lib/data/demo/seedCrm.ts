import { aplicarSync, type EstadoCrm } from '@/lib/crmSync';
import { candidatoDe, motivoNoElegible, normEmail } from '@/lib/crm';
import { construirSellers, leerSellers, type SellersSim } from './sellersFuente';
import type {
  Candidate,
  Cliente,
  CrmConfig,
  EtapaLead,
  IngestSource,
  Lead,
  LeadEvent,
  MotivoPerdida,
  OrigenLead,
  OutboxItem,
  Pago,
  PerfilCliente,
  PlanCrm,
  Sede,
  SyncRun,
  TipoEventoLead,
  Vendedor,
  Venta,
} from '@/types/domain';

/**
 * Semilla del CRM de la demo. El espejo de Sellers (vendedores, clientes, ventas, pagos) no se escribe a
 * mano: se obtiene corriendo la MISMA sincronización (`aplicarSync`) sobre el Sellers simulado. Encima se
 * siembran leads en todas las etapas, con su bitácora, para que cada pantalla y cada alerta tenga qué mostrar.
 */

export interface CrmSeed {
  crmSedes: Sede[];
  vendedores: Vendedor[];
  clientes: Cliente[];
  ventas: Venta[];
  pagos: Pago[];
  leads: Lead[];
  leadEvents: LeadEvent[];
  crmConfig: CrmConfig;
  fuentes: IngestSource[];
  syncRuns: SyncRun[];
  outbox: OutboxItem[];
  sellersSim: SellersSim;
}

const MIN = 60_000;
const HORA = 3_600_000;
const DIA = 86_400_000;
const pad = (n: number, w = 3) => String(n).padStart(w, '0');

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

const NOMBRES = ['Alejandra', 'Bruno', 'Cristina', 'Daniel', 'Elena', 'Felipe', 'Graciela', 'Hugo', 'Isabel', 'Javier', 'Karla', 'Leonardo', 'Mireya', 'Nicolás', 'Olga', 'Patricio'];
const APELLIDOS = ['Aguilar', 'Benítez', 'Calderón', 'Dávila', 'Espinoza', 'Freire', 'Guamán', 'Hidalgo', 'Jaramillo', 'Lasso', 'Meneses', 'Naranjo', 'Obando', 'Proaño', 'Quinteros', 'Rosero'];
const NEGOCIOS: Record<string, string[]> = {
  BARBERIA: ['Barbería Don Filo', 'Corte Real'],
  GASTRONOMIA: ['Cevichería La Ola', 'Pizzería Il Forno', 'Heladería Polar', 'Asados El Fogón'],
  PETCARE: ['Veterinaria Cola Feliz', 'Peluquería Canina Fido'],
  SALUD: ['Consultorio Bienestar', 'Óptica Visión Clara', 'Centro Dental Perla'],
  ECOMMERCE: ['Tienda Click & Go', 'Boutique Aurora'],
  ARTISTA: ['Estudio Tinta Viva', 'Orquesta Los Andes'],
  INMOBILIARIA: ['Bienes Raíces Pichincha'],
  SUBLIMADOS: ['Sublimarte'],
  GIMNASIO: ['Box Fuerza Total', 'Yoga Prana'],
  HOTEL: ['Hostería Los Pinos'],
  LIBRERIA: ['Librería El Rincón'],
  FOTOGRAFIA: ['Luz y Sombra Fotografía'],
  ESTANDAR: ['Servicios Contables Mena', 'Taller Hermanos Cruz', 'Repuestos El Ñato'],
};
const PERFILES = Object.keys(NEGOCIOS) as PerfilCliente[];
const CIUDADES_EC = ['Quito', 'Guayaquil', 'Cuenca', 'Ambato', 'Manta', 'Loja', 'Riobamba', 'Ibarra'];
const CIUDADES_VE = ['Caracas', 'Valencia', 'Maracay', 'Barquisimeto'];
const MENSAJES = [
  'Vi su anuncio y quiero saber cuánto cuesta.',
  'Me interesa para mi negocio, ¿me pueden llamar?',
  'Quiero la tarjeta con mis redes y un catálogo.',
  '¿Funciona para pedidos por WhatsApp?',
  'Necesito algo para mis clientes de la peluquería.',
  'Un amigo me la recomendó, ¿cómo se contrata?',
];
const NOTAS_LLAMADA = [
  'Contestó, le interesa el plan anual. Pidió la propuesta por WhatsApp.',
  'No contestó. Se le dejó mensaje.',
  'Pide que le llamen después de las 4 p. m.',
  'Comparó con otra herramienta; le gustó el catálogo.',
  'Quiere probar antes de pagar: se le ofreció CONNECTA.',
];

const PESO_ORIGEN: OrigenLead[] = ['WEBHOOK', 'WEBHOOK', 'WEBHOOK', 'FORMULARIO', 'FORMULARIO', 'REFERIDO', 'REFERIDO', 'REDES', 'REDES', 'EVENTO', 'MANUAL'];
const PESO_MOTIVO: MotivoPerdida[] = ['PRECIO', 'PRECIO', 'PRECIO', 'SIN_RESPUESTA', 'SIN_RESPUESTA', 'SIN_RESPUESTA', 'SIN_RESPUESTA', 'NO_INTERESADO', 'NO_INTERESADO', 'COMPETENCIA', 'NO_ES_EL_MOMENTO', 'NO_ES_EL_MOMENTO', 'DATOS_INVALIDOS', 'DUPLICADO', 'FUERA_DE_COBERTURA', 'OTRO'];

export interface CrmSeedIn {
  /** Usuarios del Hub (ceo y quien carga leads a mano). */
  ceo: string;
  ven: string;
  candidatos: Candidate[];
  /** `utm_campaign` de las campañas de Marketing que traen prospectos (para atribuir los leads). */
  codigosProspectos: string[];
}

interface Recorrido {
  etapa: EtapaLead;
  /** Cuándo entró (ms). */
  en: number;
}

interface Interaccion {
  tipo: 'NOTA' | 'LLAMADA' | 'WHATSAPP' | 'CORREO' | 'DUPLICADO';
  en: number;
  texto: string;
  por?: string | null;
}

interface LeadIn {
  nombre: string;
  empresa?: string | null;
  telefono?: string | null;
  email?: string | null;
  ciudad?: string | null;
  perfil?: PerfilCliente | null;
  plan?: PlanCrm | null;
  origen: OrigenLead;
  fuente?: string | null;
  utm?: string | null;
  utmSrc?: string | null;
  utmMed?: string | null;
  mensaje?: string | null;
  notas?: string | null;
  sede?: string | null;
  vendedor?: string | null;
  modo?: 'AUTO' | 'MANUAL';
  creado: number;
  recorrido?: Recorrido[];
  interacciones?: Interaccion[];
  proxima?: { texto: string; en: number };
  cierre?: { estado: 'GANADO' | 'PERDIDO'; en: number; venta?: Venta; motivo?: MotivoPerdida; detalle?: string };
  por?: string | null;
  clienteId?: string | null;
}

export function buildCrmSeed(inp: CrmSeedIn): CrmSeed {
  const ahora = new Date();
  const t0 = ahora.getTime();
  const iso = (ms: number) => new Date(ms).toISOString();
  const r = prng(4242);
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];

  // ── 1. Sellers simulado y espejo (misma lógica que la sincronización real) ───
  const sim = construirSellers(ahora, { candidatos: inp.candidatos });
  const estado: EstadoCrm = { sedes: [], vendedores: [], clientes: [], ventas: [], pagos: [], leads: [], leadEvents: [], candidates: inp.candidatos };
  let nCli = 0;
  const completa = { ...leerSellers(sim, ahora), ventas: sim.ventas.map((v) => ({ ...v })), ventas_desde: null };
  const resumenInicial = aplicarSync(estado, completa, ahora, () => `cl-${pad(++nCli, 4)}`);

  // Un par de situaciones para ver las reglas en acción.
  const rea = estado.vendedores.find((v) => v.nombre === 'Santiago Rea');
  if (rea) {
    rea.pausado = true;
    rea.nota = 'De vacaciones hasta fin de mes.';
  }
  const ordenados = [...estado.vendedores].sort((a, b) => (a.id < b.id ? -1 : 1));
  const elegibles = ordenados.filter((v) => !motivoNoElegible(v, candidatoDe(v, inp.candidatos)));
  const elegiblesEc = elegibles.filter((v) => v.sede_id === 'sede-ec-1');
  const elegiblesVe = elegibles.filter((v) => v.sede_id === 'sede-ve-1');
  const porNombre = (n: string) => estado.vendedores.find((v) => v.nombre === n)!;

  // ── 2. Leads ────────────────────────────────────────────────────────────────
  const leads: Lead[] = [];
  const eventos: LeadEvent[] = [];
  let nL = 0;
  let nE = 0;
  const ev = (lead_id: string, tipo: TipoEventoLead, en: number, extra: Partial<LeadEvent> = {}) => {
    eventos.push({ id: `le-${pad(++nE, 4)}`, lead_id, tipo, etapa: null, estado: null, motivo: null, vendedor_id: null, contenido: null, por: null, creado_en: iso(en), ...extra });
  };
  const codigos = inp.codigosProspectos.length ? inp.codigosProspectos : ['bio-instagram'];
  let nPhone = 0;
  const telefonoLead = (ve: boolean) => {
    nPhone++;
    const n = String(2_000_000 + nPhone * 13_791).padStart(7, '0').slice(-7);
    return ve ? `0424-${n}` : `098${n}`;
  };

  const add = (o: LeadIn): Lead => {
    const id = `l-${pad(++nL)}`;
    const rec = (o.recorrido ?? []).slice().sort((a, b) => a.en - b.en);
    const vend = o.vendedor ? estado.vendedores.find((v) => v.id === o.vendedor) : null;
    const asignado = vend ? o.creado + (o.modo === 'AUTO' ? (1 + Math.floor(r() * 2)) * MIN : (20 + Math.floor(r() * 70)) * MIN) : null;
    const contactos = (o.interacciones ?? []).filter((i) => ['LLAMADA', 'WHATSAPP', 'CORREO'].includes(i.tipo)).map((i) => i.en);
    const primerRec = rec.find((x) => x.etapa !== 'NUEVO')?.en;
    const primerContacto = [primerRec, ...contactos].filter((x): x is number => x != null).sort((a, b) => a - b)[0] ?? null;
    const ultimo = rec[rec.length - 1];
    const cierre = o.cierre;
    const etapa: EtapaLead = cierre?.estado === 'GANADO' ? 'CIERRE' : (ultimo?.etapa ?? 'NUEVO');
    const etapaDesde = cierre?.estado === 'GANADO' ? cierre.en : (ultimo?.en ?? o.creado);
    const lead: Lead = {
      id,
      nombre: o.nombre,
      empresa: o.empresa ?? null,
      telefono: o.telefono ?? null,
      email: o.email ? o.email.toLowerCase() : null,
      ciudad: o.ciudad ?? null,
      perfil: o.perfil ?? null,
      plan_interes: o.plan ?? null,
      origen: o.origen,
      fuente: o.fuente ?? null,
      utm_source: o.utmSrc ?? null,
      utm_medium: o.utmMed ?? null,
      utm_campaign: o.utm ?? null,
      mensaje: o.mensaje ?? null,
      notas: o.notas ?? null,
      sede_id: o.sede ?? vend?.sede_id ?? null,
      etapa,
      estado: cierre?.estado ?? 'EN_CURSO',
      motivo_perdida: cierre?.estado === 'PERDIDO' ? (cierre.motivo ?? 'OTRO') : null,
      detalle_perdida: cierre?.estado === 'PERDIDO' ? (cierre.detalle ?? null) : null,
      vendedor_id: vend?.id ?? null,
      asignado_en: asignado != null ? iso(asignado) : null,
      asignado_modo: vend ? (o.modo ?? 'MANUAL') : null,
      primer_contacto_en: primerContacto != null ? iso(primerContacto) : null,
      proxima_accion: cierre ? null : (o.proxima?.texto ?? null),
      proxima_accion_en: cierre ? null : o.proxima ? iso(o.proxima.en) : null,
      etapa_desde: iso(cierre?.estado === 'PERDIDO' ? etapaDesde : etapaDesde),
      cerrado_en: cierre ? iso(cierre.en) : null,
      venta_id: cierre?.venta?.id ?? null,
      cliente_id: o.clienteId ?? cierre?.venta?.cliente_id ?? null,
      creado_por: o.por === undefined ? null : o.por,
      creado_en: iso(o.creado),
      actualizado_en: iso(cierre?.en ?? Math.max(etapaDesde, ...(o.interacciones ?? []).map((i) => i.en), o.creado)),
    };
    leads.push(lead);

    ev(id, 'CREADO', o.creado, { etapa: 'NUEVO', estado: 'EN_CURSO', por: o.por ?? null });
    if (vend && asignado != null) ev(id, 'ASIGNACION', asignado, { vendedor_id: vend.id, contenido: o.modo === 'AUTO' ? 'Asignado automáticamente' : null, por: o.modo === 'AUTO' ? null : (o.por ?? inp.ven) });
    for (const x of rec) ev(id, 'ETAPA', x.en, { etapa: x.etapa, estado: 'EN_CURSO', por: inp.ven });
    for (const i of o.interacciones ?? []) ev(id, i.tipo, i.en, { contenido: i.texto, por: i.tipo === 'DUPLICADO' ? null : (i.por ?? inp.ven) });
    if (cierre?.estado === 'GANADO' && cierre.venta) {
      ev(id, 'VENTA', cierre.en, { etapa: 'CIERRE', estado: 'GANADO', vendedor_id: cierre.venta.vendedor_id, contenido: `Venta registrada en Connexo Sellers: ${cierre.venta.plan_raw ?? cierre.venta.plan} · $${cierre.venta.monto.toFixed(2)}` });
    } else if (cierre?.estado === 'PERDIDO') {
      ev(id, 'ETAPA', cierre.en, { etapa, estado: 'PERDIDO', motivo: cierre.motivo ?? 'OTRO', contenido: cierre.detalle ?? null, por: inp.ven });
    }
    return lead;
  };

  /** Prospecto nuevo con datos verosímiles. */
  let nPros = 0;
  const prospecto = (ve = false) => {
    nPros++;
    const perfil = PERFILES[(nPros * 5 + 2) % PERFILES.length];
    const negocio = NEGOCIOS[perfil][nPros % NEGOCIOS[perfil].length];
    const persona = `${NOMBRES[(nPros * 3) % NOMBRES.length]} ${APELLIDOS[(nPros * 7 + 1) % APELLIDOS.length]}`;
    const esNegocio = nPros % 5 < 3;
    return {
      nombre: esNegocio ? negocio : persona,
      empresa: esNegocio ? null : nPros % 3 === 0 ? negocio : null,
      perfil,
      plan: (['PRO', 'ULTRA', 'PRO', 'CONNECTA'] as PlanCrm[])[nPros % 4],
      ciudad: ve ? CIUDADES_VE[nPros % CIUDADES_VE.length] : CIUDADES_EC[nPros % CIUDADES_EC.length],
      telefono: telefonoLead(ve),
      email: nPros % 3 === 0 ? `contacto${nPros}@${pick(['gmail.com', 'hotmail.com', 'outlook.com'])}` : null,
    };
  };
  const origenPara = (i: number) => {
    const origen = PESO_ORIGEN[i % PESO_ORIGEN.length];
    const campana = ['WEBHOOK', 'FORMULARIO', 'REDES'].includes(origen) ? codigos[i % codigos.length] : null;
    return {
      origen,
      fuente: origen === 'WEBHOOK' ? 'Meta Lead Ads' : origen === 'FORMULARIO' ? 'Formulario web' : null,
      utm: campana,
      utmSrc: origen === 'WEBHOOK' ? 'meta' : origen === 'FORMULARIO' ? 'web' : origen === 'REDES' ? 'instagram' : null,
      utmMed: campana ? (origen === 'WEBHOOK' ? 'cpc' : 'social') : null,
      mensaje: origen === 'WEBHOOK' || origen === 'FORMULARIO' ? MENSAJES[i % MENSAJES.length] : null,
      por: origen === 'WEBHOOK' || origen === 'FORMULARIO' ? null : inp.ven,
      modo: (origen === 'WEBHOOK' || origen === 'FORMULARIO' ? 'AUTO' : 'MANUAL') as 'AUTO' | 'MANUAL',
    };
  };

  // 2a. Ganados: nacieron de ventas reales del espejo (así «lo que trajo cada campaña» cuadra con Sellers).
  const ventasDePago = estado.ventas.filter((v) => !v.anulada_en && v.monto > 0 && v.cliente_telefono && t0 - new Date(v.creado_en).getTime() < 80 * DIA && t0 - new Date(v.creado_en).getTime() > 2 * HORA);
  const paso = Math.max(1, Math.floor(ventasDePago.length / 38));
  let iGan = 0;
  for (let i = 3; i < ventasDePago.length && iGan < 38; i += paso) {
    const v = ventasDePago[i];
    const vt = new Date(v.creado_en).getTime();
    const o = origenPara(iGan);
    const antes = (1 + Math.floor(r() * 8)) * DIA + Math.floor(r() * 10) * HORA;
    const creado = vt - antes;
    const asig = creado + 40 * MIN;
    const t1 = asig + (1 + Math.floor(r() * 5)) * HORA;
    const t2 = t1 + Math.floor(antes * 0.25);
    const t3 = vt - Math.floor(antes * 0.25);
    const rec: Recorrido[] = [{ etapa: 'CONTACTADO', en: t1 }, { etapa: 'CALIFICADO', en: Math.min(t2, vt - HORA) }];
    if (iGan % 4 === 0) rec.push({ etapa: 'PRUEBA', en: Math.min(t3, vt - 30 * MIN) });
    rec.push({ etapa: 'CIERRE', en: Math.max(...rec.map((x) => x.en)) + 30 * MIN > vt ? vt - 5 * MIN : Math.max(...rec.map((x) => x.en)) + 30 * MIN });
    add({
      ...o,
      nombre: v.cliente_nombre ?? 'Cliente',
      empresa: v.cliente_empresa,
      telefono: v.cliente_telefono,
      email: v.cliente_email,
      ciudad: (v.sede_id === 'sede-ve-1' ? CIUDADES_VE : CIUDADES_EC)[iGan % 4],
      perfil: v.perfil,
      plan: v.plan === 'CONNECTA' ? 'PRO' : v.plan,
      vendedor: v.vendedor_id,
      creado,
      recorrido: rec,
      interacciones: [{ tipo: 'LLAMADA', en: t1 - 10 * MIN, texto: NOTAS_LLAMADA[iGan % NOTAS_LLAMADA.length] }],
      cierre: { estado: 'GANADO', en: vt + 10 * MIN, venta: v },
      sede: v.sede_id,
    });
    iGan++;
  }

  // 2b. Perdidos.
  const pool = (ve: boolean) => (ve ? elegiblesVe : elegiblesEc);
  for (let i = 0; i < 26; i++) {
    const ve = i % 6 === 5;
    const p = prospecto(ve);
    const o = origenPara(i + 7);
    const motivo = PESO_MOTIVO[(i * 5 + 1) % PESO_MOTIVO.length];
    const hasta: EtapaLead = (['NUEVO', 'CONTACTADO', 'CONTACTADO', 'CALIFICADO', 'CALIFICADO', 'PRUEBA', 'CIERRE'] as EtapaLead[])[i % 7];
    const sinContacto = motivo === 'DATOS_INVALIDOS' || motivo === 'DUPLICADO';
    const alcance = sinContacto ? 'NUEVO' : hasta;
    const vend = pool(ve)[i % pool(ve).length];
    const cerradoHace = (1 + Math.floor(r() * 38)) * DIA + Math.floor(r() * 8) * HORA;
    const creado = t0 - cerradoHace - (2 + Math.floor(r() * 14)) * DIA;
    const cierre = t0 - cerradoHace;
    const orden: EtapaLead[] = ['CONTACTADO', 'CALIFICADO', 'PRUEBA', 'CIERRE'];
    const hasta_i = alcance === 'NUEVO' ? -1 : orden.indexOf(alcance);
    const rec: Recorrido[] = orden.slice(0, hasta_i + 1).map((e, k, arr) => ({ etapa: e, en: creado + ((cierre - creado) * (k + 1)) / (arr.length + 1) }));
    add({
      ...o,
      ...p,
      vendedor: vend.id,
      creado,
      recorrido: rec,
      interacciones: sinContacto ? [] : [{ tipo: i % 2 ? 'WHATSAPP' : 'LLAMADA', en: creado + 3 * HORA, texto: NOTAS_LLAMADA[i % NOTAS_LLAMADA.length] }],
      cierre: {
        estado: 'PERDIDO',
        en: cierre,
        motivo,
        detalle: motivo === 'OTRO' ? 'Cerró el local y se muda de ciudad.' : motivo === 'COMPETENCIA' ? 'Eligió una herramienta de catálogos que ya usaba un conocido.' : undefined,
      },
      sede: vend.sede_id,
    });
  }

  // 2c. Abiertos.
  const hace = (h: number) => t0 - h * HORA;
  const o = (i: number) => origenPara(i + 20);

  // Nuevos sin asignar (el reparto manual los deja esperando; los más viejos ya pasaron el SLA).
  [1, 5, 27, 53].forEach((h, i) => {
    const p = prospecto(i === 3);
    add({ ...o(i), ...p, origen: i % 2 ? 'FORMULARIO' : 'WEBHOOK', fuente: i % 2 ? 'Formulario web' : 'Meta Lead Ads', utm: codigos[i % codigos.length], utmSrc: i % 2 ? 'web' : 'meta', utmMed: 'cpc', mensaje: MENSAJES[i + 1], por: null, modo: 'AUTO', vendedor: null, creado: hace(h), sede: i === 3 ? 'sede-ve-1' : 'sede-ec-1' });
  });
  // Nuevos ya asignados pero sin contactar.
  [2, 6, 9].forEach((h, i) => {
    const p = prospecto();
    const v = elegiblesEc[(i * 2 + 1) % elegiblesEc.length];
    add({ ...o(i + 4), ...p, vendedor: v.id, creado: hace(h), modo: 'AUTO', sede: v.sede_id });
  });
  // Contactados (uno estancado, uno con seguimiento vencido).
  const dias = [0.4, 0.9, 1.5, 2.2, 2.8, 5.5, 4.2];
  dias.forEach((d, i) => {
    const ve = i === 6;
    const p = prospecto(ve);
    const v = pool(ve)[(i * 3 + 2) % pool(ve).length];
    const creado = hace(d * 24 + 30);
    add({
      ...o(i + 9),
      ...p,
      vendedor: v.id,
      creado,
      recorrido: [{ etapa: 'CONTACTADO', en: hace(d * 24) }],
      interacciones: [{ tipo: 'WHATSAPP', en: hace(d * 24 + 0.2), texto: 'Se le envió el catálogo y los precios.' }],
      proxima: i === 4 ? { texto: 'Llamar para resolver dudas del plan anual', en: hace(20) } : i < 3 ? { texto: 'Dar seguimiento por WhatsApp', en: t0 + (i + 1) * 5 * HORA } : undefined,
      sede: v.sede_id,
    });
  });
  // Un lead que volvió a escribir (duplicado).
  const dup = leads.find((l) => l.estado === 'EN_CURSO' && l.etapa === 'CONTACTADO');
  if (dup) ev(dup.id, 'DUPLICADO', hace(3), { contenido: '«Hola, sigo interesada, ¿me pueden enviar el precio otra vez?»' });

  // Calificados (incluye al que empezará una prueba en la siguiente sincronización).
  const verónica = porNombre('Verónica Cabezas');
  add({
    ...o(30),
    nombre: 'Hostal Mirador',
    email: 'reservas@hostalmirador.example',
    telefono: telefonoLead(false),
    ciudad: 'Baños',
    perfil: 'HOTEL',
    plan: 'ULTRA',
    vendedor: verónica.id,
    creado: hace(90),
    recorrido: [{ etapa: 'CONTACTADO', en: hace(80) }, { etapa: 'CALIFICADO', en: hace(30) }],
    interacciones: [{ tipo: 'LLAMADA', en: hace(80.3), texto: 'Quiere reservas por WhatsApp y un menú de habitaciones. Prefiere probar antes de pagar.' }],
    proxima: { texto: 'Activarle la prueba de CONNECTA', en: t0 + 4 * HORA },
    sede: verónica.sede_id,
  });
  for (let i = 0; i < 6; i++) {
    const p = prospecto(i === 5);
    const ve = i === 5;
    const v = pool(ve)[(i * 2 + 4) % pool(ve).length];
    const d = [0.6, 1.1, 2.4, 3.3, 7.2, 1.8][i];
    add({
      ...o(i + 40),
      ...p,
      vendedor: v.id,
      creado: hace(d * 24 + 60),
      recorrido: [{ etapa: 'CONTACTADO', en: hace(d * 24 + 40) }, { etapa: 'CALIFICADO', en: hace(d * 24) }],
      interacciones: [{ tipo: 'LLAMADA', en: hace(d * 24 + 38), texto: NOTAS_LLAMADA[i % NOTAS_LLAMADA.length] }],
      proxima: i % 2 ? { texto: 'Enviar propuesta con el plan ULTRA', en: t0 + (i + 2) * 7 * HORA } : undefined,
      sede: v.sede_id,
    });
  }

  // En prueba (de pruebas CONNECTA reales de la última semana).
  const pruebas = estado.ventas
    .filter((v) => !v.anulada_en && v.monto === 0 && (v.cliente_telefono || v.cliente_email) && t0 - new Date(v.creado_en).getTime() < 8.5 * DIA && t0 - new Date(v.creado_en).getTime() > 3 * HORA)
    .sort((a, b) => b.creado_en.localeCompare(a.creado_en));
  const vistos = new Set<string>();
  let nPrueba = 0;
  for (const v of pruebas) {
    const clave = v.cliente_id ?? v.id;
    if (vistos.has(clave) || nPrueba >= 5) continue;
    const fueConvertido = estado.ventas.some((x) => x.cliente_id === v.cliente_id && x.monto > 0 && x.creado_en > v.creado_en);
    if (fueConvertido) continue;
    vistos.add(clave);
    const vt = new Date(v.creado_en).getTime();
    const vend = estado.vendedores.find((x) => x.id === v.vendedor_id)!;
    const asignable = !motivoNoElegible(vend, candidatoDe(vend, inp.candidatos)) ? vend : elegiblesEc[nPrueba % elegiblesEc.length];
    add({
      ...o(nPrueba + 50),
      nombre: v.cliente_nombre ?? 'Cliente',
      empresa: v.cliente_empresa,
      telefono: v.cliente_telefono,
      email: v.cliente_email,
      ciudad: CIUDADES_EC[nPrueba % CIUDADES_EC.length],
      perfil: v.perfil,
      plan: 'PRO',
      vendedor: asignable.id,
      creado: vt - 3 * DIA,
      recorrido: [{ etapa: 'CONTACTADO', en: vt - 2.5 * DIA }, { etapa: 'CALIFICADO', en: vt - 1 * DIA }, { etapa: 'PRUEBA', en: vt + 5 * MIN }],
      interacciones: [{ tipo: 'WHATSAPP', en: vt + 20 * MIN, texto: 'Se activó la prueba; se le explicó cómo cargar su catálogo.' }],
      proxima: { texto: 'Llamar antes de que venza la prueba', en: vt + 6 * DIA },
      clienteId: v.cliente_id,
      sede: v.sede_id,
    });
    nPrueba++;
  }

  // En cierre (dos esperan una venta que Sellers registrará en la próxima sincronización).
  const byron = porNombre('Byron Aguirre');
  const johana = porNombre('Johana Carrión');
  add({
    ...o(60),
    nombre: 'Marcela Quiroga',
    telefono: '0987654321',
    email: 'marcela.quiroga@gmail.com',
    ciudad: 'Quito',
    perfil: 'SALUD',
    plan: 'ULTRA',
    mensaje: 'Soy nutricionista y quiero agenda y catálogo en una sola tarjeta.',
    vendedor: byron.id,
    creado: hace(24 * 6),
    recorrido: [{ etapa: 'CONTACTADO', en: hace(24 * 6 - 2) }, { etapa: 'CALIFICADO', en: hace(24 * 4) }, { etapa: 'CIERRE', en: hace(30) }],
    interacciones: [{ tipo: 'LLAMADA', en: hace(30.5), texto: 'Aceptó el plan ULTRA anual. Hoy hace la transferencia.' }],
    proxima: { texto: 'Confirmar el pago y activarle la tarjeta', en: t0 + 2 * HORA },
    sede: byron.sede_id,
  });
  add({
    ...o(61),
    nombre: 'Gimnasio Titán',
    telefono: '0991122334',
    ciudad: 'Ambato',
    perfil: 'GIMNASIO',
    plan: 'PRO',
    vendedor: johana.id,
    creado: hace(24 * 5),
    recorrido: [{ etapa: 'CONTACTADO', en: hace(24 * 5 - 3) }, { etapa: 'CALIFICADO', en: hace(24 * 3) }, { etapa: 'CIERRE', en: hace(26) }],
    interacciones: [{ tipo: 'WHATSAPP', en: hace(26.4), texto: 'Pidió factura a nombre de la empresa.' }],
    proxima: { texto: 'Enviar datos para el pago', en: hace(3) },
    sede: johana.sede_id,
  });
  for (let i = 0; i < 4; i++) {
    const ve = i === 3;
    const p = prospecto(ve);
    const v = pool(ve)[(i * 2 + 5) % pool(ve).length];
    const d = [1.2, 3.5, 6.5, 0.7][i];
    add({
      ...o(i + 65),
      ...p,
      vendedor: v.id,
      creado: hace(d * 24 + 96),
      recorrido: [{ etapa: 'CONTACTADO', en: hace(d * 24 + 90) }, { etapa: 'CALIFICADO', en: hace(d * 24 + 50) }, { etapa: 'CIERRE', en: hace(d * 24) }],
      interacciones: [{ tipo: 'LLAMADA', en: hace(d * 24 + 1), texto: 'Está comparando; pidió un descuento por pago anual.' }],
      proxima: i === 1 ? { texto: 'Responder su propuesta de descuento', en: hace(30) } : undefined,
      sede: v.sede_id,
    });
  }

  // ── 3. Configuración, fuentes, historial ────────────────────────────────────
  const crmConfig: CrmConfig = {
    modo_distribucion: 'EQUILIBRADO',
    capacidad_max: 15,
    solo_misma_sede: true,
    sla_contacto_horas: 4,
    dedupe_dias: 60,
    modo_puente: 'SOLO_LECTURA',
    actualizado_en: iso(t0 - 9 * DIA),
  };

  const recibidos = (nombre: string) => leads.filter((l) => l.fuente === nombre).length;
  const fuentes: IngestSource[] = [
    { id: 'f-01', nombre: 'Meta Lead Ads', tipo: 'WEBHOOK', utm_campaign: codigos[0], utm_source: 'meta', token_prefijo: 'cnx_9f3a1c', activa: true, total_recibidos: recibidos('Meta Lead Ads') + 41, ultimo_uso: iso(t0 - 70 * MIN), creado_en: iso(t0 - 60 * DIA) },
    { id: 'f-02', nombre: 'Formulario web', tipo: 'FORMULARIO', utm_campaign: null, utm_source: 'web', token_prefijo: 'cnx_b72e08', activa: true, total_recibidos: recibidos('Formulario web') + 18, ultimo_uso: iso(t0 - 5 * HORA), creado_en: iso(t0 - 45 * DIA) },
  ];

  const ventasEnVentana = sim.ventas.filter((v) => v.created_at >= iso(new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1).getTime())).length;
  const corrida = (n: number, estadoRun: SyncRun['estado'], error: string | null, nuevas: number): SyncRun => {
    const fin = t0 - (12 + n * 15) * MIN;
    const dur = 900 + ((n * 373) % 1800);
    return {
      id: `sr-${pad(10 - n, 3)}`,
      origen: n === 7 ? 'MANUAL' : 'PROGRAMADA',
      estado: estadoRun,
      iniciado_en: iso(fin - dur),
      terminado_en: iso(fin),
      duracion_ms: dur,
      resumen: { ...resumenInicial, ventas: ventasEnVentana, ventas_nuevas: nuevas, ventas_actualizadas: 0, ventas_anuladas: 0, clientes_nuevos: nuevas, pagos_nuevos: 0, vendedores_nuevos: 0, leads_ganados: 0, leads_en_prueba: 0, omitidas: estadoRun === 'PARCIAL' ? 1 : 0 },
      error,
      por: n === 7 ? inp.ceo : null,
    };
  };
  const syncRuns: SyncRun[] = [
    corrida(0, 'OK', null, 0),
    corrida(1, 'OK', null, 1),
    corrida(2, 'OK', null, 0),
    corrida(3, 'OK', null, 2),
    corrida(4, 'PARCIAL', 'Se omitió 1 venta: su vendedor todavía no aparece en Connexo Sellers.', 1),
    corrida(5, 'OK', null, 0),
    corrida(6, 'OK', null, 1),
    corrida(7, 'OK', null, 0),
    { ...corrida(8, 'ERROR', 'Connexo Sellers no respondió (tiempo agotado).', 0), resumen: { ...resumenInicial, ventas: 0, ventas_nuevas: 0, clientes_nuevos: 0, pagos_nuevos: 0, vendedores_nuevos: 0, leads_ganados: 0, leads_en_prueba: 0 } },
    corrida(9, 'OK', null, 3),
  ];

  // Los correos no se normalizan en el espejo por azar: verificamos que `normEmail` y el espejo coinciden.
  for (const c of estado.clientes) if (c.email && normEmail(c.email) !== c.email) c.email = normEmail(c.email);

  return {
    crmSedes: estado.sedes,
    vendedores: estado.vendedores,
    clientes: estado.clientes,
    ventas: estado.ventas,
    pagos: estado.pagos,
    leads,
    leadEvents: eventos,
    crmConfig,
    fuentes,
    syncRuns,
    outbox: [],
    sellersSim: sim,
  };
}
