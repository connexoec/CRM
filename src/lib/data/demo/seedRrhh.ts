import { ETAPAS_VENDEDOR } from '@/types/domain';
import type {
  Candidate,
  CandidateCheck,
  CandidateEvent,
  CandidatoEstado,
  ChecklistItem,
  EtapaVendedor,
  MotivoSalida,
  OrigenCandidato,
} from '@/types/domain';
import { ITEMS_SEMILLA } from './seedRrhhItems';

/**
 * Semilla de RR.HH. para el modo demo. Todo es relativo a «hoy», de modo que siempre hay gente
 * estancada, retención que calcular y cohortes de distinto tamaño. Los nombres y teléfonos son ficticios.
 *
 * Cada candidato se define por la etapa en la que está (o estaba al salir) y los días que lleva en
 * ella: de ahí se reconstruye hacia atrás todo su recorrido (bitácora y marcas del checklist).
 */

const DIA = 86_400_000;

/** Generador pseudoaleatorio determinista (mulberry32): la demo es siempre igual. */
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

/** Cédula/RUC de ejemplo con dígito verificador correcto (mismo algoritmo que lib/rrhh.ts). */
function rucDe(provincia: string, r: () => number): string {
  const tercero = Math.floor(r() * 6); // 0–5: persona natural
  let base = provincia + String(tercero);
  while (base.length < 9) base += String(Math.floor(r() * 10));
  const coef = [2, 1, 2, 1, 2, 1, 2, 1, 2];
  let suma = 0;
  for (let i = 0; i < 9; i++) {
    let p = Number(base[i]) * coef[i];
    if (p >= 10) p -= 9;
    suma += p;
  }
  return base + String((10 - (suma % 10)) % 10) + '001';
}

const PROVINCIA: Record<string, string> = {
  Quito: '17',
  Guayaquil: '09',
  Cuenca: '01',
  Ambato: '18',
  Manta: '13',
  Loja: '11',
  Riobamba: '06',
  Ibarra: '10',
  'Santo Domingo': '23',
  Machala: '07',
};

/** Días típicos que tarda cada etapa (mín., máx.) antes de pasar a la siguiente. */
const DURACION_TIPICA: Record<EtapaVendedor, [number, number]> = {
  POSTULANTE: [1, 3],
  VALIDACION_DOCS: [3, 6],
  CAPACITACION: [6, 12],
  PRACTICA: [8, 16],
  PRIMERA_VENTA: [3, 9],
  ACTIVO: [0, 0],
};

const LIDERES = ['Marco Intriago', 'Paola Zambrano', 'Esteban Loor'];

interface Def {
  nombre: string;
  ciudad: string;
  origen: OrigenCandidato;
  /** Índice dentro de los códigos UTM de campañas de captación de vendedores. */
  utm?: number;
  etapa: EtapaVendedor;
  /** Días en `etapa` (hasta hoy, o hasta que salió). */
  dur: number;
  estado?: Exclude<CandidatoEstado, 'EN_CURSO'>;
  /** Días desde que salió. */
  hace?: number;
  motivo?: MotivoSalida;
  detalle?: string;
  sinResponsable?: boolean;
  /** Tiene RUC aunque aún esté en Validación. */
  ruc?: boolean;
  /** Todo lo obligatorio de su etapa ya está marcado: listo para avanzar. */
  listo?: boolean;
  /** Fracción de lo obligatorio ya marcado en la etapa actual. */
  avance?: number;
  notas?: { hace: number; texto: string }[];
}

const DEFS: Def[] = [
  // Postulantes
  { nombre: 'Kevin Mendoza', ciudad: 'Guayaquil', origen: 'CAMPANA', utm: 0, etapa: 'POSTULANTE', dur: 0, avance: 0 },
  { nombre: 'Daniela Quishpe', ciudad: 'Quito', origen: 'REDES', etapa: 'POSTULANTE', dur: 1, avance: 0.34 },
  { nombre: 'Ricardo Pazmiño', ciudad: 'Ambato', origen: 'REFERIDO', etapa: 'POSTULANTE', dur: 2, avance: 0.67, sinResponsable: true },
  { nombre: 'Tatiana Villacís', ciudad: 'Quito', origen: 'CAMPANA', utm: 0, etapa: 'POSTULANTE', dur: 5, avance: 0, notas: [{ hace: 3, texto: 'Llamé dos veces, no contesta. Probar por WhatsApp.' }] },
  { nombre: 'Fabián Cedeño', ciudad: 'Manta', origen: 'CAMPANA', utm: 1, etapa: 'POSTULANTE', dur: 6, avance: 0.34, notas: [{ hace: 4, texto: 'Pidió que lo llamen después del feriado.' }] },
  { nombre: 'Lorena Chamba', ciudad: 'Loja', origen: 'EVENTO', etapa: 'POSTULANTE', dur: 1, listo: true },
  // Documentación y RUC
  { nombre: 'Andrés Toapanta', ciudad: 'Ambato', origen: 'CAMPANA', utm: 0, etapa: 'VALIDACION_DOCS', dur: 2, ruc: true, avance: 0.5 },
  { nombre: 'Mayra Intriago', ciudad: 'Guayaquil', origen: 'CAMPANA', utm: 1, etapa: 'VALIDACION_DOCS', dur: 4, avance: 0.25 },
  { nombre: 'Jonathan Salazar', ciudad: 'Quito', origen: 'REFERIDO', etapa: 'VALIDACION_DOCS', dur: 6, ruc: true, listo: true },
  { nombre: 'Gabriela Anchundia', ciudad: 'Manta', origen: 'CAMPANA', utm: 0, etapa: 'VALIDACION_DOCS', dur: 9, avance: 0.5, notas: [{ hace: 5, texto: 'Falta la cédula por el lado posterior.' }] },
  { nombre: 'Cristian Burbano', ciudad: 'Ibarra', origen: 'REDES', etapa: 'VALIDACION_DOCS', dur: 13, ruc: true, avance: 0.25 },
  // Capacitación
  { nombre: 'Paola Guerrero', ciudad: 'Cuenca', origen: 'CAMPANA', utm: 1, etapa: 'CAPACITACION', dur: 3, avance: 0.17 },
  { nombre: 'Marco Tipán', ciudad: 'Quito', origen: 'CAMPANA', utm: 0, etapa: 'CAPACITACION', dur: 7, avance: 0.6 },
  { nombre: 'Estefanía Ochoa', ciudad: 'Riobamba', origen: 'REFERIDO', etapa: 'CAPACITACION', dur: 12, listo: true },
  { nombre: 'Wilson Pilco', ciudad: 'Santo Domingo', origen: 'CAMPANA', utm: 0, etapa: 'CAPACITACION', dur: 18, avance: 0.3, notas: [{ hace: 6, texto: 'Dice que no ha podido conectarse a la capacitación en línea.' }] },
  // Práctica
  { nombre: 'Nathaly Cañar', ciudad: 'Guayaquil', origen: 'CAMPANA', utm: 1, etapa: 'PRACTICA', dur: 5, avance: 0.4 },
  { nombre: 'Henry Vera', ciudad: 'Machala', origen: 'EVENTO', etapa: 'PRACTICA', dur: 13, avance: 0.75, sinResponsable: true },
  { nombre: 'Silvia Maldonado', ciudad: 'Quito', origen: 'CAMPANA', utm: 0, etapa: 'PRACTICA', dur: 24, avance: 0.5, notas: [{ hace: 2, texto: 'Su líder pide cambiar el horario del acompañamiento.' }] },
  // Primera venta
  { nombre: 'Darwin Zambrano', ciudad: 'Manta', origen: 'CAMPANA', utm: 0, etapa: 'PRIMERA_VENTA', dur: 5, avance: 0.67 },
  { nombre: 'Karina Loor', ciudad: 'Guayaquil', origen: 'REFERIDO', etapa: 'PRIMERA_VENTA', dur: 9, listo: true },
  // Vendedores activos (dur = días desde que se activaron)
  { nombre: 'Byron Aguirre', ciudad: 'Quito', origen: 'CAMPANA', utm: 2, etapa: 'ACTIVO', dur: 110 },
  { nombre: 'Verónica Cabezas', ciudad: 'Cuenca', origen: 'REFERIDO', etapa: 'ACTIVO', dur: 82 },
  { nombre: 'Luis Alarcón', ciudad: 'Guayaquil', origen: 'CAMPANA', utm: 0, etapa: 'ACTIVO', dur: 64 },
  { nombre: 'Johana Carrión', ciudad: 'Ambato', origen: 'CAMPANA', utm: 1, etapa: 'ACTIVO', dur: 47 },
  { nombre: 'Santiago Rea', ciudad: 'Quito', origen: 'REDES', etapa: 'ACTIVO', dur: 36 },
  { nombre: 'Mónica Játiva', ciudad: 'Manta', origen: 'CAMPANA', utm: 0, etapa: 'ACTIVO', dur: 21 },
  { nombre: 'Pablo Yánez', ciudad: 'Loja', origen: 'EVENTO', etapa: 'ACTIVO', dur: 6 },
  // Descartados (dur = días que estuvo en la etapa antes de salir)
  { nombre: 'Elvis Macías', ciudad: 'Guayaquil', origen: 'CAMPANA', utm: 1, etapa: 'POSTULANTE', dur: 4, estado: 'DESCARTADO', hace: 9, motivo: 'NO_RESPONDE' },
  { nombre: 'Rosa Taipe', ciudad: 'Quito', origen: 'REDES', etapa: 'POSTULANTE', dur: 2, estado: 'DESCARTADO', hace: 14, motivo: 'NO_INTERESADO' },
  { nombre: 'Jorge Haro', ciudad: 'Ambato', origen: 'CAMPANA', utm: 0, etapa: 'VALIDACION_DOCS', dur: 8, estado: 'DESCARTADO', hace: 20, motivo: 'DOCUMENTOS', detalle: 'El RUC está suspendido en el SRI.' },
  { nombre: 'Alexandra Pozo', ciudad: 'Cuenca', origen: 'REFERIDO', etapa: 'CAPACITACION', dur: 10, estado: 'DESCARTADO', hace: 25, motivo: 'TIEMPO' },
  { nombre: 'Fernando Olmedo', ciudad: 'Quito', origen: 'CAMPANA', utm: 1, etapa: 'PRACTICA', dur: 15, estado: 'DESCARTADO', hace: 12, motivo: 'PERFIL', detalle: 'No logra presentar el producto con claridad.' },
  // Bajas (dur = días que vendió antes de irse)
  { nombre: 'Cecilia Moreira', ciudad: 'Guayaquil', origen: 'CAMPANA', utm: 0, etapa: 'ACTIVO', dur: 22, estado: 'BAJA', hace: 40, motivo: 'BAJA_ACTIVIDAD' },
  { nombre: 'Teófilo Reyes', ciudad: 'Quito', origen: 'REFERIDO', etapa: 'ACTIVO', dur: 55, estado: 'BAJA', hace: 30, motivo: 'OTRO', detalle: 'Aceptó un empleo de tiempo completo.' },
];

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '');

export interface RrhhSeed {
  candidates: Candidate[];
  checklist: ChecklistItem[];
  checks: CandidateCheck[];
  candEvents: CandidateEvent[];
}

export function buildRrhhSeed(U: { ceo: string; rrhh: string }, utmCodes: string[]): RrhhSeed {
  const ahora = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();

  const checklist: ChecklistItem[] = [];
  const ordenEtapa: Record<string, number> = {};
  ITEMS_SEMILLA.forEach((it, i) => {
    ordenEtapa[it.etapa] = (ordenEtapa[it.etapa] ?? 0) + 1;
    checklist.push({
      id: `hi-${pad(i + 1)}`,
      etapa: it.etapa,
      tipo: it.tipo,
      titulo: it.titulo,
      descripcion: it.descripcion,
      url: it.url,
      formato: it.formato,
      duracion_min: it.duracion_min,
      obligatorio: it.obligatorio,
      orden: ordenEtapa[it.etapa],
      activo: true,
      creado_por: U.ceo,
      creado_en: iso(ahora - 120 * DIA),
    });
  });

  const candidates: Candidate[] = [];
  const checks: CandidateCheck[] = [];
  const candEvents: CandidateEvent[] = [];
  let evN = 0;
  const evento = (e: Omit<CandidateEvent, 'id'>) => candEvents.push({ id: `hv-${pad(++evN, 3)}`, ...e });

  DEFS.forEach((d, i) => {
    const n = i + 1;
    const r = rng(7000 + n * 131);
    const k = ETAPAS_VENDEDOR.indexOf(d.etapa);
    const cerrado = !!d.estado;

    // Línea de tiempo hacia atrás: cuándo entró a la etapa actual y a cada etapa anterior.
    const finEtapaMs = cerrado ? ahora - (d.hace ?? 0) * DIA : ahora;
    const entrada: number[] = new Array(k + 1);
    entrada[k] = finEtapaMs - d.dur * DIA - Math.floor(r() * 5) * 3_600_000;
    for (let j = k - 1; j >= 0; j--) {
      const [mn, mx] = DURACION_TIPICA[ETAPAS_VENDEDOR[j]];
      entrada[j] = entrada[j + 1] - (mn + Math.floor(r() * (mx - mn + 1))) * DIA - Math.floor(r() * 6) * 3_600_000;
    }
    const creadoMs = entrada[0];

    const tieneRuc = k >= 2 || !!d.ruc;
    const prov = PROVINCIA[d.ciudad] ?? '17';
    const id = `h-${pad(n)}`;
    const tel = `09${Math.floor(r() * 90_000_000 + 10_000_000)}`;
    const salidaMs = cerrado ? finEtapaMs : null;

    candidates.push({
      id,
      nombre: d.nombre,
      telefono: tel,
      email: r() < 0.55 ? `${slug(d.nombre)}@example.com` : null,
      ciudad: d.ciudad,
      ruc: tieneRuc ? rucDe(prov, r) : null,
      origen: d.origen,
      utm_campaign: d.origen === 'CAMPANA' && d.utm !== undefined ? (utmCodes[d.utm % Math.max(utmCodes.length, 1)] ?? null) : null,
      lider: k >= 3 ? LIDERES[n % LIDERES.length] : null,
      responsable_id: d.sinResponsable ? null : U.rrhh,
      etapa: d.etapa,
      estado: d.estado ?? 'EN_CURSO',
      motivo_salida: d.motivo ?? null,
      detalle_salida: d.detalle ?? null,
      etapa_desde: iso(entrada[k]),
      activado_en: k === 5 ? iso(entrada[5]) : null,
      salida_en: salidaMs ? iso(salidaMs) : null,
      creado_por: U.rrhh,
      creado_en: iso(creadoMs),
      actualizado_en: iso(salidaMs ?? entrada[k]),
    });

    // Bitácora: una entrada por etapa recorrida y, si salió, la salida.
    for (let j = 0; j <= k; j++) {
      evento({ candidate_id: id, tipo: 'ETAPA', etapa: ETAPAS_VENDEDOR[j], estado: 'EN_CURSO', motivo: null, contenido: null, por: U.rrhh, creado_en: iso(entrada[j]) });
    }
    if (cerrado && salidaMs) {
      evento({ candidate_id: id, tipo: 'ETAPA', etapa: d.etapa, estado: d.estado as CandidatoEstado, motivo: d.motivo ?? null, contenido: d.detalle ?? null, por: U.rrhh, creado_en: iso(salidaMs) });
    }
    for (const nota of d.notas ?? []) {
      evento({ candidate_id: id, tipo: 'NOTA', etapa: null, estado: null, motivo: null, contenido: nota.texto, por: U.rrhh, creado_en: iso(ahora - nota.hace * DIA) });
    }

    // Checklist: las etapas ya superadas, completas (y algo de lo opcional); la actual, según el avance.
    for (let j = 0; j <= k; j++) {
      const etapa = ETAPAS_VENDEDOR[j];
      const items = checklist.filter((it) => it.etapa === etapa);
      const inicio = entrada[j];
      const fin = j < k ? entrada[j + 1] : cerrado && salidaMs ? salidaMs : ahora;
      const obligatorios = items.filter((it) => it.obligatorio);
      const opcionales = items.filter((it) => !it.obligatorio);
      let hechos: ChecklistItem[];
      if (j < k) {
        hechos = [...obligatorios, ...opcionales.filter(() => r() < 0.5)];
      } else if (etapa === 'ACTIVO') {
        hechos = d.dur >= 30 ? opcionales : [];
      } else if (d.listo) {
        hechos = obligatorios;
      } else {
        const cuantos = Math.floor(obligatorios.length * (d.avance ?? 0.4));
        hechos = obligatorios.slice(0, cuantos);
      }
      for (const it of hechos) {
        checks.push({ candidate_id: id, item_id: it.id, hecho_por: U.rrhh, hecho_en: iso(inicio + (fin - inicio) * (0.15 + r() * 0.8)) });
      }
    }
  });

  return { candidates: candidates.sort((a, b) => b.creado_en.localeCompare(a.creado_en)), checklist, checks, candEvents };
}
