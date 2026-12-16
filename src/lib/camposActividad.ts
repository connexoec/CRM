/**
 * Las opciones propias de cada área en una actividad de un calendario en preparación. Un solo catálogo para tres cosas: lo que pide
 * el modal, lo que se guarda (`detalles`) y lo que ve el área en su Calendario.
 *
 * Los campos son los del formulario de alta del área (requerimiento de Diseño, publicación, campaña, tarea de Sistemas). RR. HH. y
 * Ventas no llevan opciones (decisión del CEO): su actividad es título, detalle, inicio y fin. En Diseño y Sistemas, una actividad
 * marcada como tarea se lleva estas opciones al tablero (ver `tareasDelPlan` en `lib/planes.ts`); en las demás áreas son solo datos:
 * no crean publicaciones, campañas ni tareas.
 */
import { CANAL_LABEL, CATEGORIA_SISTEMAS_LABEL, FORMATOS_PIEZA, FORMATOS_VIDEO, OBJETIVO_LABEL, PILARES, PRIORIDAD_LABEL, RED_LABEL, TIPO_VIDEO_LABEL, VOZ_VIDEO_LABEL } from '@/lib/labels';
import { fmtDay, fmtTime } from '@/lib/format';
import { safeUrl } from '@/lib/url';
import { AREAS_PLAN, CANALES_PAUTA, CATEGORIAS_SISTEMAS, OBJETIVOS_CAMPANA, PRIORIDADES, REDES_SOCIALES, TIPOS_VIDEO, VOCES_VIDEO } from '@/types/domain';
import type { AreaPlan, DetallesActividad, Entregable } from '@/types/domain';

export const TEXTO_CAMPO_MAX = 200;
export const ETIQUETAS_MAX = 10;
export const ETIQUETA_MAX = 30;
export const ENLACES_MAX = 10;
export const ENLACE_URL_MAX = 500;
export const PRESUPUESTO_MAX = 1_000_000;

export type ClaveDetalle = keyof DetallesActividad;

export interface Opcion {
  valor: string;
  etiqueta: string;
}

export type CampoActividad = { clave: ClaveDetalle; etiqueta: string; placeholder?: string } & (
  | { tipo: 'opciones'; opciones: Opcion[]; vacio?: string; inicial?: string }
  | { tipo: 'varias'; opciones: Opcion[]; inicial?: string }
  | { tipo: 'texto'; sugerencias?: string[]; codigo?: boolean }
  | { tipo: 'dinero'; max: number }
  | { tipo: 'persona' }
  | { tipo: 'app'; vacio: string }
  | { tipo: 'etiquetas' }
  | { tipo: 'enlaces'; ayuda: string }
  /** Día y hora (se guarda como instante ISO). */
  | { tipo: 'fechahora' }
);

export interface FormularioArea {
  tituloPlaceholder: string;
  /** Cómo se llama el texto largo (`descripcion`) en esta área. */
  detalleEtiqueta: string;
  detallePlaceholder: string;
  /** Aviso sobre lo que estos datos NO hacen. */
  aviso?: string;
  campos: CampoActividad[];
}

const opciones = <T extends string>(codigos: readonly T[], etiquetas: Record<T, string>): Opcion[] => codigos.map((c) => ({ valor: c, etiqueta: etiquetas[c] }));

const PRIORIDAD: CampoActividad = { clave: 'prioridad', etiqueta: 'Prioridad', tipo: 'opciones', opciones: opciones(PRIORIDADES, PRIORIDAD_LABEL), inicial: 'MEDIA' };
const ETIQUETAS: CampoActividad = { clave: 'etiquetas', etiqueta: 'Etiquetas', tipo: 'etiquetas', placeholder: 'carrusel, producto, urgente-web' };
const responsable = (etiqueta: string): CampoActividad => ({ clave: 'responsable_id', etiqueta, tipo: 'persona' });

/** Las áreas que no están aquí (RR. HH. y Ventas) usan la actividad básica. */
export const FORMULARIO_POR_AREA: Partial<Record<AreaPlan, FormularioArea>> = {
  DISENO: {
    tituloPlaceholder: 'Ej.: Carrusel «Seis negocios, un solo enlace»',
    detalleEtiqueta: 'Brief técnico',
    detallePlaceholder: 'Qué se necesita, referencias, textos, restricciones de marca…',
    campos: [
      PRIORIDAD,
      responsable('Diseñador responsable'),
      {
        clave: 'formato',
        etiqueta: 'Dimensiones / formato',
        tipo: 'texto',
        sugerencias: [...new Set(FORMATOS_PIEZA.map((f) => f.dimension))],
        placeholder: '1080×1350, Reel 9:16…',
      },
      ETIQUETAS,
      { clave: 'enlaces', etiqueta: 'Enlaces de referencia o entregables', tipo: 'enlaces', ayuda: 'Pega aquí los enlaces de Figma, Drive o almacenamiento.' },
    ],
  },
  AUDIOVISUAL: {
    tituloPlaceholder: 'Ej.: Reel «Seis negocios, un solo enlace»',
    detalleEtiqueta: 'Idea / brief',
    detallePlaceholder: 'De qué trata, qué debe quedar claro, referencias, tono…',
    campos: [
      { clave: 'tipo_video', etiqueta: 'Tipo de video', tipo: 'opciones', opciones: opciones(TIPOS_VIDEO, TIPO_VIDEO_LABEL), inicial: 'REEL' },
      { clave: 'voz', etiqueta: 'Voz', tipo: 'opciones', opciones: opciones(VOCES_VIDEO, VOZ_VIDEO_LABEL), vacio: 'Sin definir' },
      PRIORIDAD,
      responsable('Responsable'),
      { clave: 'formato', etiqueta: 'Formato', tipo: 'texto', sugerencias: FORMATOS_VIDEO, placeholder: '9:16 · 1080×1920' },
      { clave: 'duracion', etiqueta: 'Duración', tipo: 'texto', sugerencias: ['15 s', '30 s', '60 s', '90 s'], placeholder: '30 s' },
      { clave: 'red_social', etiqueta: 'Se publica en', tipo: 'varias', opciones: opciones(REDES_SOCIALES, RED_LABEL), inicial: 'INSTAGRAM' },
      { clave: 'grabacion_en', etiqueta: 'Fecha de grabación', tipo: 'fechahora' },
      { clave: 'persona', etiqueta: 'Testimonio de', tipo: 'texto', placeholder: 'Nombre de quien da el testimonio' },
      ETIQUETAS,
      { clave: 'enlaces', etiqueta: 'Enlaces de referencia y recursos', tipo: 'enlaces', ayuda: 'Referencias, carpeta de Drive, guion… El material final se pega después, en la tarea.' },
    ],
  },
  REDES: {
    tituloPlaceholder: 'Ej.: Seis negocios, un solo enlace',
    detalleEtiqueta: 'Copy / guion',
    detallePlaceholder: 'Texto de la publicación o guion técnico de grabación',
    campos: [
      { clave: 'red_social', etiqueta: 'Red social', tipo: 'varias', opciones: opciones(REDES_SOCIALES, RED_LABEL), inicial: 'INSTAGRAM' },
      responsable('Responsable'),
      { clave: 'formato', etiqueta: 'Formato', tipo: 'texto', sugerencias: FORMATOS_PIEZA.map((f) => f.formato), placeholder: 'Carrusel, Reel, Story…' },
      { clave: 'pilar', etiqueta: 'Pilar de contenido', tipo: 'texto', sugerencias: PILARES, placeholder: 'Producto, Educación…' },
    ],
  },
  MARKETING: {
    tituloPlaceholder: 'Ej.: Reclutamiento de vendedores · Meta',
    detalleEtiqueta: 'Descripción',
    detallePlaceholder: 'Público objetivo, mensaje principal, qué se espera lograr',
    aviso: 'Son datos de la actividad: la campaña y su presupuesto se siguen creando y aprobando en Marketing.',
    campos: [
      { clave: 'canal', etiqueta: 'Canal de pauta', tipo: 'opciones', opciones: opciones(CANALES_PAUTA, CANAL_LABEL), vacio: 'Sin pauta' },
      { clave: 'objetivo', etiqueta: 'Objetivo', tipo: 'opciones', opciones: opciones(OBJETIVOS_CAMPANA, OBJETIVO_LABEL), vacio: 'Sin definir' },
      { clave: 'presupuesto', etiqueta: 'Presupuesto (USD)', tipo: 'dinero', max: PRESUPUESTO_MAX, placeholder: '2500' },
      { clave: 'utm_campaign', etiqueta: 'Código UTM (utm_campaign)', tipo: 'texto', codigo: true, placeholder: 'reclutamiento-vendedores-2026-12' },
      responsable('Responsable'),
    ],
  },
  SISTEMAS: {
    tituloPlaceholder: 'Ej.: Rotar el token de WhatsApp Business API',
    detalleEtiqueta: 'Detalle',
    detallePlaceholder: 'Qué hay que hacer, cómo saber que quedó listo, enlaces útiles…',
    campos: [
      { clave: 'categoria', etiqueta: 'Tipo de trabajo', tipo: 'opciones', opciones: opciones(CATEGORIAS_SISTEMAS, CATEGORIA_SISTEMAS_LABEL), inicial: 'MANTENIMIENTO' },
      PRIORIDAD,
      responsable('Responsable'),
      { clave: 'activo_id', etiqueta: 'Aplicación o servicio', tipo: 'app', vacio: 'Ninguno en particular' },
      { ...ETIQUETAS, placeholder: 'backup, producción, seguridad' },
    ],
  },
  SEO: {
    tituloPlaceholder: 'Ej.: Reescribir los textos de la portada',
    detalleEtiqueta: 'Detalle',
    detallePlaceholder: 'Qué hay que investigar o escribir, palabras clave, páginas…',
    campos: [PRIORIDAD, responsable('Responsable'), { ...ETIQUETAS, placeholder: 'palabras clave, portada, google' }],
  },
};

export const camposDe = (area: AreaPlan): CampoActividad[] => FORMULARIO_POR_AREA[area]?.campos ?? [];

export const esAreaPlan = (v: string): v is AreaPlan => (AREAS_PLAN as readonly string[]).includes(v);

/** Con qué arranca una actividad nueva: lo mismo que preseleccionan los formularios del área. */
export function detallesIniciales(area: AreaPlan): DetallesActividad {
  const d: Record<string, unknown> = {};
  for (const c of camposDe(area)) {
    if (c.tipo === 'opciones' && c.inicial) d[c.clave] = c.inicial;
    if (c.tipo === 'varias' && c.inicial) d[c.clave] = [c.inicial];
  }
  return d as DetallesActividad;
}

const texto = (v: unknown, max = TEXTO_CAMPO_MAX): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/** «Carrusel, producto , carrusel» → ['carrusel', 'producto']. */
export function partirEtiquetas(v: string): string[] {
  return [...new Set(v.split(',').map((s) => s.trim().toLowerCase().slice(0, ETIQUETA_MAX)).filter(Boolean))].slice(0, ETIQUETAS_MAX);
}

function limpiarEnlaces(v: unknown): Entregable[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: Entregable[] = [];
  for (const e of v) {
    const url = safeUrl(String((e as Entregable | null)?.url ?? ''));
    if (url && url.length <= ENLACE_URL_MAX) out.push({ titulo: texto((e as Entregable).titulo, 80) ?? 'Enlace', url });
    if (out.length === ENLACES_MAX) break;
  }
  return out.length ? out : undefined;
}

/**
 * Deja solo lo que corresponde a esa área y con valores válidos; lo vacío no se guarda. Sirve también para leer: lo que venga de la
 * base con otra forma se ignora en vez de romper la pantalla.
 */
export function sanearDetalles(area: AreaPlan, entrada: DetallesActividad | null | undefined): DetallesActividad {
  const src = (entrada && typeof entrada === 'object' ? entrada : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const c of camposDe(area)) {
    const v = src[c.clave];
    switch (c.tipo) {
      case 'opciones':
        if (c.opciones.some((o) => o.valor === v)) out[c.clave] = v;
        break;
      case 'varias': {
        const lista: unknown[] = Array.isArray(v) ? v : [v];
        const marcadas = c.opciones.filter((o) => lista.includes(o.valor)).map((o) => o.valor);
        if (marcadas.length) out[c.clave] = marcadas;
        break;
      }
      case 'texto': {
        const t = texto(v);
        if (t) out[c.clave] = t;
        break;
      }
      case 'dinero':
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= c.max) out[c.clave] = Math.round(v * 100) / 100;
        break;
      case 'persona':
        if (texto(v, 64)) out[c.clave] = texto(v, 64);
        break;
      case 'app': {
        const id = texto(v, 64);
        if (!id) break;
        out[c.clave] = id;
        const nombre = texto(src.activo_nombre);
        if (nombre) out.activo_nombre = nombre;
        break;
      }
      case 'etiquetas': {
        const et = Array.isArray(v) ? partirEtiquetas(v.filter((x) => typeof x === 'string').join(',')) : [];
        if (et.length) out[c.clave] = et;
        break;
      }
      case 'enlaces': {
        const en = limpiarEnlaces(v);
        if (en) out[c.clave] = en;
        break;
      }
      case 'fechahora':
        if (typeof v === 'string' && !Number.isNaN(Date.parse(v))) out[c.clave] = new Date(v).toISOString();
        break;
    }
  }
  return out as DetallesActividad;
}

/** Lo que conviene decirle a la persona antes de guardar (en vez de descartarlo en silencio). */
export function validarDetalles(area: AreaPlan, d: DetallesActividad): string | null {
  const src = d as Record<string, unknown>;
  for (const c of camposDe(area)) {
    const v = src[c.clave];
    if (c.tipo === 'dinero' && v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > c.max)) {
      return `«${c.etiqueta}» debe ser un número entre 0 y ${c.max.toLocaleString('es-EC')}.`;
    }
    if (c.tipo === 'enlaces' && Array.isArray(v)) {
      const llenos = (v as Entregable[]).filter((e) => e.url.trim() || e.titulo.trim());
      if (llenos.length > ENLACES_MAX) return `Hasta ${ENLACES_MAX} enlaces por actividad.`;
      if (llenos.some((e) => !safeUrl(e.url) || e.url.trim().length > ENLACE_URL_MAX)) return 'Revisa los enlaces: cada uno necesita una dirección web (http o https).';
    }
  }
  return null;
}

// ── El borrador del formulario ──────────────────────────────────────────────

/** Mientras se teclea, todo es texto (así «12.» o una etiqueta a medias no se pierden). */
export interface BorradorDetalles {
  valores: Record<string, string>;
  enlaces: Entregable[];
}

export function borradorDe(area: AreaPlan, detalles: DetallesActividad): BorradorDetalles {
  const d = detalles as Record<string, unknown>;
  const valores: Record<string, string> = {};
  for (const c of camposDe(area)) {
    const v = d[c.clave];
    if (c.tipo === 'enlaces' || v === undefined || v === null) continue;
    valores[c.clave] = Array.isArray(v) ? v.join(', ') : String(v);
  }
  if (detalles.activo_nombre) valores.activo_nombre = detalles.activo_nombre;
  return { valores, enlaces: (detalles.enlaces ?? []).map((e) => ({ ...e })) };
}

/** Lo tecleado, tal cual (sin limpiar), para poder avisar de lo que está mal antes de `sanearDetalles`. */
export function detallesDeBorrador(area: AreaPlan, b: BorradorDetalles): DetallesActividad {
  const out: Record<string, unknown> = {};
  for (const c of camposDe(area)) {
    if (c.tipo === 'enlaces') {
      const llenos = b.enlaces.filter((e) => e.url.trim() || e.titulo.trim());
      if (llenos.length) out[c.clave] = llenos;
      continue;
    }
    const v = (b.valores[c.clave] ?? '').trim();
    if (!v) continue;
    if (c.tipo === 'dinero') out[c.clave] = Number(v.replace(',', '.'));
    else if (c.tipo === 'etiquetas') out[c.clave] = partirEtiquetas(v);
    else if (c.tipo === 'varias') out[c.clave] = v.split(',').map((s) => s.trim()).filter(Boolean);
    else out[c.clave] = v;
    if (c.tipo === 'app' && b.valores.activo_nombre) out.activo_nombre = b.valores.activo_nombre;
  }
  return out as DetallesActividad;
}

// ── Lo que se lee ───────────────────────────────────────────────────────────

export interface FilaDetalle {
  clave: ClaveDetalle;
  etiqueta: string;
  texto?: string;
  enlaces?: Entregable[];
}

/** Lo que ve el área: solo lo que se llenó, en el orden del formulario y en palabras. */
export function filasDeDetalles(area: AreaPlan, detalles: DetallesActividad | null | undefined, nombreDePersona: (id: string) => string | undefined): FilaDetalle[] {
  const d = sanearDetalles(area, detalles) as Record<string, unknown>;
  const filas: FilaDetalle[] = [];
  for (const c of camposDe(area)) {
    const v = d[c.clave];
    if (v === undefined) continue;
    const fila: FilaDetalle = { clave: c.clave, etiqueta: c.etiqueta };
    if (c.tipo === 'opciones') fila.texto = c.opciones.find((o) => o.valor === v)?.etiqueta;
    else if (c.tipo === 'varias') fila.texto = c.opciones.filter((o) => (v as string[]).includes(o.valor)).map((o) => o.etiqueta).join(', ');
    else if (c.tipo === 'persona') fila.texto = nombreDePersona(v as string) ?? 'Persona que ya no está en el equipo';
    else if (c.tipo === 'app') fila.texto = (d.activo_nombre as string | undefined) ?? 'Aplicación sin nombre';
    else if (c.tipo === 'etiquetas') fila.texto = (v as string[]).join(', ');
    else if (c.tipo === 'enlaces') fila.enlaces = v as Entregable[];
    else if (c.tipo === 'dinero') fila.texto = `USD ${(v as number).toLocaleString('es-EC')}`;
    else if (c.tipo === 'fechahora') fila.texto = `${fmtDay(v as string)} · ${fmtTime(v as string)}`;
    else fila.texto = String(v);
    filas.push(fila);
  }
  return filas;
}
