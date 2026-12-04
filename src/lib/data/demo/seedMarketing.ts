import { addDays, toDateInput } from '@/lib/format';
import { codigoUtmSugerido, enPeriodo, periodoDe, sumar, sumarMeses, UTM_POR_CANAL } from '@/lib/marketing';
import type { Campaign, CampanaEstado, CanalPauta, ChannelBudget, MarketingMetric, ObjetivoCampana, UtmLink } from '@/types/domain';

/**
 * Datos de ejemplo de Marketing. Todo es ficticio y determinista (PRNG con semilla) y las
 * fechas son relativas a hoy, de modo que la demo siempre se ve «viva» y los números cuadran:
 * los contadores de cada enlace UTM salen de las métricas de su campaña.
 */

interface Ids {
  ceo: string;
  mkt: string;
}

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const dia = (offset: number) => toDateInput(addDays(new Date(), offset));

/** mulberry32: números pseudoaleatorios repetibles. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Costos típicos por canal: CPM (USD por mil impresiones) y CTR. */
const CANAL_BASE: Record<CanalPauta, { cpm: number; ctr: number }> = {
  META_ADS: { cpm: 6.5, ctr: 0.013 },
  TIKTOK_ADS: { cpm: 4.2, ctr: 0.009 },
  GOOGLE_ADS: { cpm: 40, ctr: 0.055 },
};

interface Def {
  n: number;
  nombre: string;
  descripcion: string;
  canal: CanalPauta;
  objetivo: ObjetivoCampana;
  estado: CampanaEstado;
  presupuesto: number;
  /** Desfase de inicio y fin respecto a hoy, en días. */
  ini: number;
  fin: number;
  /** Último día con datos (desfase respecto a hoy); null = sin métricas. */
  hasta: number | null;
  /** leads/clics, conversiones/leads y USD atribuidos por conversión. */
  leadRate: number;
  convRate: number;
  ticket: number;
  /** Multiplicador del gasto diario previsto (1 = justo en ritmo). */
  ritmo: number;
  decision?: { por: 'ceo'; hace: number; nota: string | null };
}

const DEFS: Def[] = [
  {
    n: 1,
    nombre: 'Reclutamiento de vendedores — fin de año',
    descripcion: 'Captar vendedores y distribuidores con el mensaje «Vende Connexo y gana con cada venta». Video testimonial + carrusel de ingresos.',
    canal: 'META_ADS',
    objetivo: 'VENDEDORES',
    estado: 'ACTIVA',
    presupuesto: 1800,
    ini: -20,
    fin: 11,
    hasta: -1,
    leadRate: 0.09,
    convRate: 0.12,
    ticket: 85,
    ritmo: 1.02,
    decision: { por: 'ceo', hace: 24 * 21, nota: 'Aprobada. Prioridad de la temporada.' },
  },
  {
    n: 2,
    nombre: 'Connexo Card — lanzamiento ULTRA',
    descripcion: 'Tarjeta física negra mate con perfil Connexo. Tráfico a la página de planes; foco en negocios con local.',
    canal: 'META_ADS',
    objetivo: 'PROSPECTOS',
    estado: 'ACTIVA',
    presupuesto: 1200,
    ini: -12,
    fin: 18,
    hasta: -1,
    leadRate: 0.062,
    convRate: 0.16,
    ticket: 118,
    ritmo: 1.5,
    decision: { por: 'ceo', hace: 24 * 13, nota: null },
  },
  {
    n: 3,
    nombre: 'TikTok · Ingresos extra sin local',
    descripcion: 'Spark Ads con vendedores reales contando cómo cierran su primera venta. Público 22–40 años, Guayas y Pichincha.',
    canal: 'TIKTOK_ADS',
    objetivo: 'VENDEDORES',
    estado: 'ACTIVA',
    presupuesto: 900,
    ini: -15,
    fin: 15,
    hasta: -1,
    leadRate: 0.07,
    convRate: 0.1,
    ticket: 85,
    ritmo: 0.55,
    decision: { por: 'ceo', hace: 24 * 16, nota: 'Aprobada con tope de $900.' },
  },
  {
    n: 4,
    nombre: 'Google Search — cobra con tu enlace',
    descripcion: 'Búsquedas de «tarjeta digital para negocios», «perfil para restaurante» y similares. Aterriza en la página de planes.',
    canal: 'GOOGLE_ADS',
    objetivo: 'PROSPECTOS',
    estado: 'ACTIVA',
    presupuesto: 1500,
    ini: -30,
    fin: 30,
    hasta: -1,
    leadRate: 0.085,
    convRate: 0.18,
    ticket: 64,
    ritmo: 1.05,
    decision: { por: 'ceo', hace: 24 * 31, nota: null },
  },
  {
    n: 5,
    nombre: 'Black Friday — planes anuales',
    descripcion: 'Oferta de planes anuales con descuento durante la semana de Black Friday.',
    canal: 'META_ADS',
    objetivo: 'PROSPECTOS',
    estado: 'FINALIZADA',
    presupuesto: 1000,
    ini: -34,
    fin: -4,
    hasta: -4,
    leadRate: 0.07,
    convRate: 0.2,
    ticket: 96,
    ritmo: 0.98,
    decision: { por: 'ceo', hace: 24 * 36, nota: null },
  },
  {
    n: 6,
    nombre: 'Plan CONNECTA — lanzamiento',
    descripcion: 'Lanzamiento comercial del plan de prueba gratuita CONNECTA. Coincide con el evento del calendario.',
    canal: 'TIKTOK_ADS',
    objetivo: 'PROSPECTOS',
    estado: 'APROBADA',
    presupuesto: 800,
    ini: 5,
    fin: 25,
    hasta: null,
    leadRate: 0.045,
    convRate: 0.14,
    ticket: 70,
    ritmo: 1,
    decision: { por: 'ceo', hace: 30, nota: 'Aprobada. Lanzar el día del evento.' },
  },
  {
    n: 7,
    nombre: 'Distribuidores — captación de enero',
    descripcion: 'Campaña de captación de distribuidores para el primer trimestre. Formulario instantáneo + WhatsApp.',
    canal: 'META_ADS',
    objetivo: 'VENDEDORES',
    estado: 'PENDIENTE_APROBACION',
    presupuesto: 2200,
    ini: 12,
    fin: 40,
    hasta: null,
    leadRate: 0.09,
    convRate: 0.12,
    ticket: 85,
    ritmo: 1,
  },
  {
    n: 8,
    nombre: 'Retargeting a visitantes del sitio',
    descripcion: 'Remarketing a quienes vieron la página de planes y no se registraron.',
    canal: 'GOOGLE_ADS',
    objetivo: 'PROSPECTOS',
    estado: 'PAUSADA',
    presupuesto: 600,
    ini: -25,
    fin: 5,
    hasta: -9,
    leadRate: 0.11,
    convRate: 0.22,
    ticket: 64,
    ritmo: 0.9,
    decision: { por: 'ceo', hace: 24 * 26, nota: null },
  },
  {
    n: 9,
    nombre: 'TikTok · Reels de prueba social',
    descripcion: 'Impulsar los reels de clientes (Brasa & Mar, Vitalis) a prospectos con negocio.',
    canal: 'TIKTOK_ADS',
    objetivo: 'PROSPECTOS',
    estado: 'RECHAZADA',
    presupuesto: 1400,
    ini: 8,
    fin: 38,
    hasta: null,
    leadRate: 0.045,
    convRate: 0.14,
    ticket: 70,
    ritmo: 1,
    decision: {
      por: 'ceo',
      hace: 26,
      nota: 'El presupuesto supera lo asignado a TikTok este mes. Redúcelo a $500 o divídelo en dos fases y la reviso de nuevo.',
    },
  },
  {
    n: 10,
    nombre: 'Webinar de capacitación — inscripción',
    descripcion: 'Anuncios de búsqueda para llenar los cupos del webinar de capacitación de vendedores.',
    canal: 'GOOGLE_ADS',
    objetivo: 'VENDEDORES',
    estado: 'BORRADOR',
    presupuesto: 500,
    ini: 14,
    fin: 28,
    hasta: null,
    leadRate: 0.05,
    convRate: 0.1,
    ticket: 85,
    ritmo: 1,
  },
  // Campañas de meses anteriores: dan historia para comparar periodos y para los presupuestos pasados.
  {
    n: 11,
    nombre: 'Reclutamiento de vendedores — primera ola',
    descripcion: 'Primera ola de reclutamiento en Meta con video testimonial. Sirvió para validar el mensaje.',
    canal: 'META_ADS',
    objetivo: 'VENDEDORES',
    estado: 'FINALIZADA',
    presupuesto: 1500,
    ini: -78,
    fin: -45,
    hasta: -45,
    leadRate: 0.075,
    convRate: 0.1,
    ticket: 85,
    ritmo: 0.97,
    decision: { por: 'ceo', hace: 24 * 80, nota: null },
  },
  {
    n: 12,
    nombre: 'Google Search — piloto de tarjeta digital',
    descripcion: 'Piloto de búsqueda con doce palabras clave antes de dejar la campaña permanente.',
    canal: 'GOOGLE_ADS',
    objetivo: 'PROSPECTOS',
    estado: 'FINALIZADA',
    presupuesto: 900,
    ini: -62,
    fin: -32,
    hasta: -32,
    leadRate: 0.07,
    convRate: 0.15,
    ticket: 64,
    ritmo: 1.04,
    decision: { por: 'ceo', hace: 24 * 64, nota: null },
  },
  {
    n: 13,
    nombre: 'TikTok · piloto de reclutamiento',
    descripcion: 'Prueba corta de Spark Ads para medir si TikTok trae postulantes a un costo razonable.',
    canal: 'TIKTOK_ADS',
    objetivo: 'VENDEDORES',
    estado: 'FINALIZADA',
    presupuesto: 600,
    ini: -58,
    fin: -31,
    hasta: -31,
    leadRate: 0.06,
    convRate: 0.09,
    ticket: 85,
    ritmo: 0.9,
    decision: { por: 'ceo', hace: 24 * 60, nota: 'Aprobada como prueba; si el CPA baja de $60 la ampliamos.' },
  },
];

export interface MarketingSeed {
  campaigns: Campaign[];
  metrics: MarketingMetric[];
  budgets: ChannelBudget[];
  utm: UtmLink[];
}

export function buildMarketingSeed(U: Ids): MarketingSeed {
  const campaigns: Campaign[] = [];
  const metrics: MarketingMetric[] = [];
  const hoy = new Date();

  for (const d of DEFS) {
    const id = `k-${String(d.n).padStart(2, '0')}`;
    campaigns.push({
      id,
      nombre: d.nombre,
      descripcion: d.descripcion,
      canal: d.canal,
      objetivo: d.objetivo,
      estado: d.estado,
      presupuesto: d.presupuesto,
      fecha_inicio: dia(d.ini),
      fecha_fin: dia(d.fin),
      utm_campaign: codigoUtmSugerido(d.nombre, dia(d.ini)),
      creado_por: U.mkt,
      decidido_por: d.decision ? U[d.decision.por] : null,
      decidido_en: d.decision ? ago(d.decision.hace) : null,
      nota_decision: d.decision?.nota ?? null,
      creado_en: ago(24 * (Math.abs(d.ini) + 5)),
      actualizado_en: ago(d.decision?.hace ?? 12),
    });

    if (d.hasta === null) continue;
    const rand = rng(1000 + d.n * 97);
    const total = d.fin - d.ini + 1;
    const base = CANAL_BASE[d.canal];
    // Los leads y las conversiones de un día son pocos: se arrastra la fracción al día siguiente
    // para que los totales respeten las tasas (si no, un canal pequeño redondea siempre a cero).
    let restoLeads = 0;
    let restoConv = 0;
    for (let off = d.ini; off <= Math.min(d.hasta, d.fin); off++) {
      const fecha = addDays(hoy, off);
      const finDeSemana = fecha.getDay() === 0 || fecha.getDay() === 6;
      // Gasto previsto por día con ruido, y un poco menos en fin de semana (menos conversión).
      const gasto = (d.presupuesto / total) * d.ritmo * (0.82 + rand() * 0.36) * (finDeSemana ? 0.9 : 1);
      const impresiones = Math.round(((gasto / base.cpm) * 1000) * (0.92 + rand() * 0.16));
      const clics = Math.min(impresiones, Math.round(impresiones * base.ctr * (0.85 + rand() * 0.3)));
      const leadsExactos = clics * d.leadRate * (0.75 + rand() * 0.5) + restoLeads;
      const leads = Math.floor(leadsExactos);
      restoLeads = leadsExactos - leads;
      const convExactas = leads * d.convRate * (0.6 + rand() * 0.8) + restoConv;
      const conversiones = Math.floor(convExactas);
      restoConv = convExactas - conversiones;
      const ingresos = Math.round(conversiones * d.ticket * (0.85 + rand() * 0.3));
      metrics.push({
        id: `m-${id}-${toDateInput(fecha)}`,
        campaign_id: id,
        fecha: toDateInput(fecha),
        gasto: Math.round(gasto * 100) / 100,
        impresiones,
        clics,
        leads,
        conversiones,
        ingresos,
        creado_por: U.mkt,
        creado_en: ago(Math.max(off * -24 + 8, 1)),
      });
    }
  }

  // ── Presupuestos mensuales por canal ──────────────────────────────────────
  // Meses pasados: lo gastado más un margen (Google se pasó un poco, para ver una alerta real).
  const MARGEN: Record<CanalPauta, number> = { META_ADS: 1.08, TIKTOK_ADS: 1.15, GOOGLE_ADS: 0.97 };
  const POR_DEFECTO: Record<CanalPauta, number> = { META_ADS: 2800, TIKTOK_ADS: 1200, GOOGLE_ADS: 1800 };
  const ACTUAL: Record<CanalPauta, number> = { META_ADS: 3500, TIKTOK_ADS: 1400, GOOGLE_ADS: 2200 };
  const SIGUIENTE: Record<CanalPauta, number> = { META_ADS: 4200, TIKTOK_ADS: 1800, GOOGLE_ADS: 2400 };

  const cur = periodoDe(hoy);
  const budgets: ChannelBudget[] = [];
  const canales: CanalPauta[] = ['META_ADS', 'TIKTOK_ADS', 'GOOGLE_ADS'];
  for (const offset of [-3, -2, -1, 0, 1]) {
    const periodo = sumarMeses(cur, offset);
    for (const canal of canales) {
      let monto: number;
      if (offset === 0) monto = ACTUAL[canal];
      else if (offset > 0) monto = SIGUIENTE[canal];
      else {
        const gastado = sumar(
          metrics.filter((m) => enPeriodo(m.fecha, periodo) && campaigns.find((c) => c.id === m.campaign_id)?.canal === canal),
        ).gasto;
        monto = gastado > 0 ? Math.ceil((gastado * MARGEN[canal]) / 50) * 50 : POR_DEFECTO[canal];
      }
      budgets.push({
        id: `b-${canal}-${periodo}`,
        canal,
        periodo,
        monto,
        actualizado_por: U.ceo,
        actualizado_en: ago(24 * (offset < 0 ? 30 * -offset : 6)),
      });
    }
  }

  // ── Enlaces UTM ───────────────────────────────────────────────────────────
  const tot = (campId: string) => sumar(metrics.filter((m) => m.campaign_id === campId));
  const camp = (id: string) => campaigns.find((c) => c.id === id)!;
  const link = (
    n: number,
    campId: string,
    nombre: string,
    destino: string,
    share: number,
    extra: { content?: string; term?: string },
  ): UtmLink => {
    const c = camp(campId);
    const t = tot(campId);
    const o = UTM_POR_CANAL[c.canal];
    return {
      id: `u-${String(n).padStart(2, '0')}`,
      campaign_id: campId,
      nombre,
      url_destino: destino,
      utm_source: o.source,
      utm_medium: o.medium,
      utm_campaign: c.utm_campaign,
      utm_content: extra.content ?? null,
      utm_term: extra.term ?? null,
      clics: Math.round(t.clics * share),
      leads: Math.round(t.leads * share),
      conversiones: Math.round(t.conversiones * share),
      creado_por: U.mkt,
      creado_en: ago(24 * 10),
    };
  };

  const SITIO = 'https://www.connexoapp.com';
  const utm: UtmLink[] = [
    link(1, 'k-01', 'Reclutamiento · video testimonio', `${SITIO}/red`, 0.6, { content: 'video-testimonio' }),
    link(2, 'k-01', 'Reclutamiento · carrusel de ingresos', `${SITIO}/red`, 0.4, { content: 'carrusel-ingresos' }),
    link(3, 'k-02', 'Card ULTRA · página de planes', `${SITIO}/planes`, 1, { content: 'card-ultra' }),
    link(4, 'k-03', 'TikTok vendedores · Spark Ads', `${SITIO}/red`, 1, { content: 'spark-ads-1' }),
    link(5, 'k-04', 'Búsqueda · tarjeta digital', `${SITIO}/planes`, 0.55, { term: 'tarjeta-digital-negocios' }),
    link(6, 'k-04', 'Búsqueda · perfil restaurante', `${SITIO}/planes`, 0.45, { term: 'perfil-digital-restaurante' }),
    link(7, 'k-05', 'Black Friday · planes anuales', `${SITIO}/planes?oferta=blackfriday`, 1, { content: 'oferta-anual' }),
    link(8, 'k-08', 'Retargeting · visitantes de planes', `${SITIO}/planes`, 1, { content: 'banner-recordatorio' }),
    {
      id: 'u-09',
      campaign_id: null,
      nombre: 'Bio de Instagram (orgánico)',
      url_destino: `${SITIO}/`,
      utm_source: 'instagram',
      utm_medium: 'social',
      utm_campaign: 'bio-instagram',
      utm_content: null,
      utm_term: null,
      clics: 412,
      leads: 31,
      conversiones: 4,
      creado_por: U.mkt,
      creado_en: ago(24 * 60),
    },
  ];

  return { campaigns, metrics, budgets, utm };
}
