/**
 * Vistas guardadas: una combinación de filtros de una pantalla («Solo lo mío», «Urgentes sin asignar») que cada persona
 * guarda con un nombre para volver a ella con un clic. Lógica pura; el almacenamiento está en `hooks/useVistas.ts`.
 *
 * Qué se guarda: solo filtros estructurados (listas desplegables y botones de estado), nunca el texto de la búsqueda
 * libre, que casi siempre es de un momento. Cada valor es una cadena, igual que lo que guardan los controles.
 *
 * Una vista nombra los filtros por clave (`quien`, `prio`…). Si al aplicarla una opción ya no existe (la persona que
 * estaba elegida se fue, un estado se renombró), ese filtro vuelve a su valor por defecto en vez de dejar la pantalla vacía.
 */

export type ValoresVista = Record<string, string>;

export interface VistaGuardada {
  id: string;
  nombre: string;
  valores: ValoresVista;
  /** Se aplica sola al entrar en la pantalla. A lo sumo una por pantalla. */
  predeterminada: boolean;
  creada_en: string;
}

export const MAX_VISTAS = 12;
export const NOMBRE_VISTA_MAX = 40;
const VALOR_MAX = 200;

const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** `null` si el nombre sirve; si no, qué corregir. */
export function validarNombreVista(nombre: string, existentes: VistaGuardada[]): string | null {
  const n = nombre.trim();
  if (!n) return 'Ponle un nombre a la vista.';
  if (n.length > NOMBRE_VISTA_MAX) return `El nombre admite hasta ${NOMBRE_VISTA_MAX} caracteres.`;
  if (existentes.some((v) => igual(v.nombre, n))) return 'Ya tienes una vista con ese nombre.';
  return null;
}

/**
 * Solo quedan las claves que la pantalla conoce (`porDefecto`), y un valor que no esté entre las opciones válidas
 * (`opciones[clave]`, si se dan) vuelve al de por defecto.
 */
export function sanearValores(valores: unknown, porDefecto: ValoresVista, opciones?: Record<string, readonly string[]>): ValoresVista {
  const origen = valores && typeof valores === 'object' ? (valores as Record<string, unknown>) : {};
  const salida: ValoresVista = {};
  for (const clave of Object.keys(porDefecto)) {
    const v = origen[clave];
    let valor = typeof v === 'string' && v.length <= VALOR_MAX ? v : porDefecto[clave];
    const validos = opciones?.[clave];
    if (validos && !validos.includes(valor)) valor = porDefecto[clave];
    salida[clave] = valor;
  }
  return salida;
}

/** ¿Estos dos juegos de filtros son lo mismo? Una clave que falta cuenta como su valor por defecto. */
export function mismosValores(a: ValoresVista, b: ValoresVista, porDefecto: ValoresVista): boolean {
  return Object.keys(porDefecto).every((k) => (a[k] ?? porDefecto[k]) === (b[k] ?? porDefecto[k]));
}

/** ¿Hay algún filtro puesto? Con todo en su valor por defecto no hay nada que guardar. */
export const hayFiltros = (actuales: ValoresVista, porDefecto: ValoresVista): boolean => !mismosValores(actuales, porDefecto, porDefecto);

export type ResultadoVistas = { lista: VistaGuardada[]; error?: undefined } | { lista: VistaGuardada[]; error: string };

/** Agrega una vista (con las reglas de nombre y tope). No toca la lista si no se puede. */
export function agregarVista(lista: VistaGuardada[], nombre: string, valores: ValoresVista, porDefecto: ValoresVista, id: string, ahora: Date): ResultadoVistas {
  const error = validarNombreVista(nombre, lista);
  if (error) return { lista, error };
  if (lista.length >= MAX_VISTAS) return { lista, error: `Puedes guardar hasta ${MAX_VISTAS} vistas por pantalla. Borra alguna para crear otra.` };
  if (!hayFiltros(valores, porDefecto)) return { lista, error: 'Elige algún filtro antes de guardar la vista.' };
  const vista: VistaGuardada = { id, nombre: nombre.trim(), valores: sanearValores(valores, porDefecto), predeterminada: false, creada_en: ahora.toISOString() };
  return { lista: [...lista, vista] };
}

export const quitarVista = (lista: VistaGuardada[], id: string): VistaGuardada[] => lista.filter((v) => v.id !== id);

/** Marca `id` como la predeterminada (y desmarca las demás); con `null` o con la que ya lo era, no queda ninguna. */
export function marcarPredeterminada(lista: VistaGuardada[], id: string | null): VistaGuardada[] {
  const yaEra = lista.find((v) => v.id === id)?.predeterminada === true;
  return lista.map((v) => ({ ...v, predeterminada: !yaEra && v.id === id }));
}

export const vistaPredeterminada = (lista: VistaGuardada[]): VistaGuardada | null => lista.find((v) => v.predeterminada) ?? null;

/** La vista que coincide con los filtros actuales, si hay una. */
export const vistaActiva = (lista: VistaGuardada[], actuales: ValoresVista, porDefecto: ValoresVista): VistaGuardada | null =>
  lista.find((v) => mismosValores(v.valores, actuales, porDefecto)) ?? null;

/**
 * Lee lo guardado con cuidado: los datos viven en el navegador y pueden venir de una versión anterior o estar dañados.
 * Lo que no tenga la forma esperada se descarta; se respeta el tope y que solo una sea predeterminada.
 */
export function leerVistas(crudo: unknown, porDefecto: ValoresVista): VistaGuardada[] {
  if (!Array.isArray(crudo)) return [];
  const salida: VistaGuardada[] = [];
  let hayPredeterminada = false;
  for (const r of crudo) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.nombre !== 'string') continue;
    const nombre = o.nombre.trim().slice(0, NOMBRE_VISTA_MAX);
    if (!nombre || salida.some((v) => v.id === o.id || igual(v.nombre, nombre))) continue;
    const predeterminada = o.predeterminada === true && !hayPredeterminada;
    if (predeterminada) hayPredeterminada = true;
    salida.push({
      id: o.id,
      nombre,
      valores: sanearValores(o.valores, porDefecto),
      predeterminada,
      creada_en: typeof o.creada_en === 'string' ? o.creada_en : '',
    });
    if (salida.length >= MAX_VISTAS) break;
  }
  return salida;
}
