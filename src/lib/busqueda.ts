/**
 * Buscador global (Ctrl + K): lógica pura, sin React ni acceso a datos.
 *
 * Qué hace: recibe un índice de entradas (lo arman `lib/busquedaIndice.ts` y `features/busqueda/paginas.ts` con lo que la
 * persona YA puede ver) y una consulta, y devuelve resultados ordenados por relevancia, agrupados por tipo.
 *
 * Reglas de la búsqueda:
 *  - No distingue mayúsculas ni acentos («diseno» encuentra «Diseño»).
 *  - Todas las palabras de la consulta tienen que aparecer (en el título o en el resto de campos), en cualquier orden.
 *  - Pesa más una coincidencia en el título que en otros campos, y más al inicio de una palabra que a mitad de ella.
 *  - A igual relevancia, lo más reciente primero.
 *
 * Privacidad: este módulo no lee nada por su cuenta. Lo que no esté en el índice no se puede encontrar, y el índice se arma
 * solo con listas que la base ya filtró por permisos (RLS) y con lo propio de la persona (Mi espacio).
 */

export type TipoBusqueda =
  | 'PAGINA'
  | 'MI_TAREA'
  | 'MI_NOTA'
  | 'REQUERIMIENTO'
  | 'VIDEO'
  | 'PUBLICACION'
  | 'EVENTO'
  | 'CAMPANA'
  | 'CANDIDATO'
  | 'PROSPECTO'
  | 'CLIENTE'
  | 'VENDEDOR'
  | 'BLOQUE_WEB'
  | 'TAREA_SEO'
  | 'TAREA_SISTEMAS'
  | 'APLICACION'
  | 'ERROR';

/** Orden de los grupos cuando varios tienen la misma relevancia (y en la lista de «recientes»). */
export const TIPOS_BUSQUEDA: TipoBusqueda[] = [
  'PAGINA',
  'MI_TAREA',
  'MI_NOTA',
  'REQUERIMIENTO',
  'VIDEO',
  'PUBLICACION',
  'EVENTO',
  'CAMPANA',
  'CANDIDATO',
  'PROSPECTO',
  'CLIENTE',
  'VENDEDOR',
  'BLOQUE_WEB',
  'TAREA_SEO',
  'TAREA_SISTEMAS',
  'APLICACION',
  'ERROR',
];

/** Título del grupo de resultados. */
export const TIPO_BUSQUEDA_GRUPO: Record<TipoBusqueda, string> = {
  PAGINA: 'Ir a',
  MI_TAREA: 'Mis tareas',
  MI_NOTA: 'Mis notas',
  REQUERIMIENTO: 'Requerimientos de Diseño',
  VIDEO: 'Videos',
  PUBLICACION: 'Publicaciones',
  EVENTO: 'Eventos',
  CAMPANA: 'Campañas',
  CANDIDATO: 'Candidatos',
  PROSPECTO: 'Prospectos',
  CLIENTE: 'Clientes',
  VENDEDOR: 'Vendedores',
  BLOQUE_WEB: 'Textos de la web',
  TAREA_SEO: 'Tareas de SEO',
  TAREA_SISTEMAS: 'Tareas de Sistemas',
  APLICACION: 'Aplicaciones',
  ERROR: 'Errores',
};

/** Nombre en singular, para la etiqueta corta de cada resultado. */
export const TIPO_BUSQUEDA_SINGULAR: Record<TipoBusqueda, string> = {
  PAGINA: 'Página',
  MI_TAREA: 'Mi tarea',
  MI_NOTA: 'Mi nota',
  REQUERIMIENTO: 'Requerimiento',
  VIDEO: 'Video',
  PUBLICACION: 'Publicación',
  EVENTO: 'Evento',
  CAMPANA: 'Campaña',
  CANDIDATO: 'Candidato',
  PROSPECTO: 'Prospecto',
  CLIENTE: 'Cliente',
  VENDEDOR: 'Vendedor',
  BLOQUE_WEB: 'Bloque web',
  TAREA_SEO: 'Tarea de SEO',
  TAREA_SISTEMAS: 'Tarea de Sistemas',
  APLICACION: 'Aplicación',
  ERROR: 'Error',
};

/** Lo que cada tipo de dato aporta al índice. */
export interface EntradaBusqueda {
  /** Única en todo el índice: `tipo:id`. */
  clave: string;
  tipo: TipoBusqueda;
  titulo: string;
  /** Segunda línea del resultado (estado, responsable, fecha…). También se busca en ella. */
  detalle: string;
  /** Adónde lleva: un enlace profundo que abre la ficha. */
  ruta: string;
  /** Texto que se puede buscar pero no se muestra (descripción, teléfono, correo, etiquetas…). */
  campos: string[];
  /** ISO. Desempata: lo más reciente primero. */
  reciente?: string | null;
}

/** Entrada con el texto ya normalizado: así cada pulsación solo compara cadenas. */
export interface EntradaIndexada extends EntradaBusqueda {
  _titulo: string;
  _resto: string;
}

export interface Resultado {
  entrada: EntradaIndexada;
  puntos: number;
}

export interface GrupoResultados {
  tipo: TipoBusqueda;
  resultados: Resultado[];
}

// ── Normalización ──────────────────────────────────────────────────────────

const MARCAS = /[̀-ͯ]/g;

/**
 * Minúsculas y sin acentos, carácter por carácter: la cadena resultante mide lo mismo que el texto (en NFC), así los
 * índices de una coincidencia sirven para resaltar el original. («ñ» pasa a «n»: «espanol» encuentra «español».)
 */
export function normalizar(texto: string): string {
  const base = texto.normalize('NFC');
  let salida = '';
  for (let i = 0; i < base.length; i++) {
    const n = base[i].normalize('NFD').replace(MARCAS, '').toLowerCase();
    salida += n.length === 1 ? n : n.charAt(0) || base[i];
  }
  return salida;
}

export const MAX_TERMINOS = 6;

/** Las palabras de la consulta, normalizadas y sin repetir. */
export function terminos(consulta: string): string[] {
  const t = normalizar(consulta).trim().split(/\s+/).filter(Boolean);
  return [...new Set(t)].slice(0, MAX_TERMINOS);
}

export function indexar(entradas: EntradaBusqueda[]): EntradaIndexada[] {
  return entradas.map((e) => ({
    ...e,
    _titulo: normalizar(e.titulo),
    _resto: normalizar([e.detalle, ...e.campos].filter(Boolean).join(' · ')),
  }));
}

// ── Puntuación ─────────────────────────────────────────────────────────────

const esLetraONumero = (c: string | undefined) => !!c && /[a-z0-9]/.test(c);

/** Mejor puesto de `termino` en `texto`: 3 = al inicio del texto, 2 = al inicio de una palabra, 1 = a mitad, 0 = no está. */
function mejorPuesto(texto: string, termino: string): 0 | 1 | 2 | 3 {
  let mejor: 0 | 1 | 2 | 3 = 0;
  let desde = 0;
  for (let n = 0; n < 40; n++) {
    const i = texto.indexOf(termino, desde);
    if (i < 0) break;
    if (i === 0) return 3;
    if (!esLetraONumero(texto[i - 1])) mejor = 2;
    else if (mejor === 0) mejor = 1;
    desde = i + 1;
  }
  return mejor;
}

const PUNTOS_TITULO: Record<1 | 2 | 3, number> = { 3: 100, 2: 70, 1: 40 };
const PUNTOS_RESTO: Record<1 | 2 | 3, number> = { 3: 22, 2: 20, 1: 10 };

/** 0 = no coincide. Todas las palabras tienen que estar; cada una suma según dónde aparece. */
export function puntuar(entrada: Pick<EntradaIndexada, '_titulo' | '_resto'>, palabras: string[]): number {
  if (palabras.length === 0) return 0;
  let total = 0;
  for (const p of palabras) {
    const enTitulo = mejorPuesto(entrada._titulo, p);
    if (enTitulo !== 0) {
      total += PUNTOS_TITULO[enTitulo];
      continue;
    }
    const enResto = mejorPuesto(entrada._resto, p);
    if (enResto === 0) return 0;
    total += PUNTOS_RESTO[enResto];
  }
  // Frase completa: pesa más que las palabras sueltas.
  if (palabras.length > 1) {
    const frase = palabras.join(' ');
    if (entrada._titulo.startsWith(frase)) total += 60;
    else if (entrada._titulo.includes(frase)) total += 30;
  } else if (entrada._titulo === palabras[0]) {
    total += 50;
  }
  return total;
}

export interface OpcionesBusqueda {
  /** Tope de resultados en total. */
  limite?: number;
  /** Tope por tipo, para que un tipo muy numeroso (clientes) no tape a los demás. */
  porTipo?: number;
}

const LIMITE = 40;
const POR_TIPO = 6;

/** Resultados ordenados por relevancia (y, a igual puntaje, lo más reciente). Con la consulta vacía no devuelve nada. */
export function buscar(indice: EntradaIndexada[], consulta: string, opciones: OpcionesBusqueda = {}): Resultado[] {
  const palabras = terminos(consulta);
  if (palabras.length === 0) return [];
  const limite = opciones.limite ?? LIMITE;
  const porTipo = opciones.porTipo ?? POR_TIPO;

  const coincidencias: Resultado[] = [];
  for (const entrada of indice) {
    const puntos = puntuar(entrada, palabras);
    if (puntos > 0) coincidencias.push({ entrada, puntos });
  }
  coincidencias.sort((a, b) => {
    if (b.puntos !== a.puntos) return b.puntos - a.puntos;
    const ra = a.entrada.reciente ?? '';
    const rb = b.entrada.reciente ?? '';
    if (ra !== rb) return rb.localeCompare(ra);
    return a.entrada.titulo.localeCompare(b.entrada.titulo, 'es');
  });

  const cuenta = new Map<TipoBusqueda, number>();
  const salida: Resultado[] = [];
  for (const r of coincidencias) {
    const n = cuenta.get(r.entrada.tipo) ?? 0;
    if (n >= porTipo) continue;
    cuenta.set(r.entrada.tipo, n + 1);
    salida.push(r);
    if (salida.length >= limite) break;
  }
  return salida;
}

/**
 * Agrupa por tipo. Los grupos van del que tiene el mejor resultado al que menos (a igualdad, el orden de `TIPOS_BUSQUEDA`),
 * y dentro de cada grupo se conserva el orden de relevancia.
 */
export function agrupar(resultados: Resultado[]): GrupoResultados[] {
  const m = new Map<TipoBusqueda, Resultado[]>();
  for (const r of resultados) {
    const g = m.get(r.entrada.tipo);
    if (g) g.push(r);
    else m.set(r.entrada.tipo, [r]);
  }
  return [...m.entries()]
    .map(([tipo, lista]) => ({ tipo, resultados: lista }))
    .sort((a, b) => {
      const d = b.resultados[0].puntos - a.resultados[0].puntos;
      return d !== 0 ? d : TIPOS_BUSQUEDA.indexOf(a.tipo) - TIPOS_BUSQUEDA.indexOf(b.tipo);
    });
}

// ── Resaltado ──────────────────────────────────────────────────────────────

export interface Tramo {
  texto: string;
  coincide: boolean;
}

/** Parte `texto` en tramos para resaltar lo que coincide con la consulta (sin acentos ni mayúsculas). */
export function partirCoincidencias(texto: string, consulta: string): Tramo[] {
  const base = texto.normalize('NFC');
  const palabras = terminos(consulta);
  const n = normalizar(base);
  if (palabras.length === 0 || n.length !== base.length) return [{ texto: base, coincide: false }];

  const marcado = new Array<boolean>(base.length).fill(false);
  for (const p of palabras) {
    let desde = 0;
    for (let veces = 0; veces < 40; veces++) {
      const i = n.indexOf(p, desde);
      if (i < 0) break;
      for (let k = i; k < i + p.length; k++) marcado[k] = true;
      desde = i + p.length;
    }
  }

  const tramos: Tramo[] = [];
  let inicio = 0;
  for (let i = 1; i <= base.length; i++) {
    if (i === base.length || marcado[i] !== marcado[inicio]) {
      tramos.push({ texto: base.slice(inicio, i), coincide: marcado[inicio] });
      inicio = i;
    }
  }
  return tramos.length > 0 ? tramos : [{ texto: base, coincide: false }];
}

// ── Recientes ──────────────────────────────────────────────────────────────

/** Lo que se recuerda de un resultado que la persona abrió (lo justo para volver a pintarlo y abrirlo). */
export interface Reciente {
  clave: string;
  tipo: TipoBusqueda;
  titulo: string;
  detalle: string;
  ruta: string;
}

export const MAX_RECIENTES = 6;

export const comoReciente = (e: Pick<EntradaBusqueda, 'clave' | 'tipo' | 'titulo' | 'detalle' | 'ruta'>): Reciente => ({
  clave: e.clave,
  tipo: e.tipo,
  titulo: e.titulo,
  detalle: e.detalle,
  ruta: e.ruta,
});

/** Pone `nuevo` al frente, sin repetirlo, y recorta la lista. */
export function agregarReciente(lista: Reciente[], nuevo: Reciente, max = MAX_RECIENTES): Reciente[] {
  return [nuevo, ...lista.filter((r) => r.clave !== nuevo.clave)].slice(0, max);
}

/**
 * Lee lo guardado con cuidado: cualquier cosa que no tenga la forma esperada se descarta (los datos viven en el
 * navegador y pueden venir de una versión anterior o estar dañados).
 */
export function leerRecientes(crudo: unknown, max = MAX_RECIENTES): Reciente[] {
  if (!Array.isArray(crudo)) return [];
  const salida: Reciente[] = [];
  for (const r of crudo) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (typeof o.clave !== 'string' || typeof o.titulo !== 'string' || typeof o.ruta !== 'string') continue;
    if (!TIPOS_BUSQUEDA.includes(o.tipo as TipoBusqueda)) continue;
    // Solo rutas internas: un enlace guardado no puede sacar a la persona del Hub.
    if (!o.ruta.startsWith('/') || o.ruta.startsWith('//')) continue;
    if (salida.some((s) => s.clave === o.clave)) continue;
    salida.push({
      clave: o.clave,
      tipo: o.tipo as TipoBusqueda,
      titulo: o.titulo.slice(0, 200),
      detalle: typeof o.detalle === 'string' ? o.detalle.slice(0, 200) : '',
      ruta: o.ruta.slice(0, 300),
    });
    if (salida.length >= max) break;
  }
  return salida;
}
