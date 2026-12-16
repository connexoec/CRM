/**
 * Lista de verificación de un requerimiento de Diseño. Lógica pura.
 *
 * Vive dentro de `tasks.metadata_json.checklist` (ya es JSON libre), así que no hace falta migración ni permisos nuevos: quien puede
 * editar el requerimiento puede marcar la lista. Es una **guía**, no una barrera: no bloquea pasar de estado ni aprobar con la lista
 * incompleta (la persona sabe lo que hace; la lista solo le recuerda qué revisar y le da a Dirección un avance de un vistazo).
 *
 * Como `metadata_json` se guarda entero, dos personas editando la lista a la vez pueden pisarse (gana el último guardado).
 */
import type { ItemChecklist, Task } from '@/types/domain';

export const CHECKLIST_MAX_ITEMS = 20;
export const CHECKLIST_TEXTO_MAX = 120;

/** Lo que casi toda pieza necesita revisar antes de entregarse. Se ofrece con un clic y luego se edita a gusto. */
export const CHECKLIST_ESTANDAR: readonly string[] = [
  'Brief y formato confirmados',
  'Textos revisados (ortografía y datos)',
  'Colores y tipografías de la marca',
  'Exportado en el formato pedido',
  'Entregable subido y enlazado',
];

let contador = 0;
/** Id local y único dentro de la lista (no necesita ser global: solo distingue filas). */
export function nuevoIdItem(): string {
  contador += 1;
  return `i${Date.now().toString(36)}${contador.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Lo que llegue del servidor puede estar incompleto o dañado: se queda solo con lo utilizable y respeta los topes. */
export function sanearChecklist(raw: unknown): ItemChecklist[] {
  if (!Array.isArray(raw)) return [];
  const vistos = new Set<string>();
  const out: ItemChecklist[] = [];
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue;
    const { id, texto, hecho } = x as Record<string, unknown>;
    if (typeof texto !== 'string') continue;
    const t = texto.trim().slice(0, CHECKLIST_TEXTO_MAX);
    if (!t) continue;
    let ident = typeof id === 'string' && id ? id : nuevoIdItem();
    if (vistos.has(ident)) ident = nuevoIdItem();
    vistos.add(ident);
    out.push({ id: ident, texto: t, hecho: hecho === true });
    if (out.length >= CHECKLIST_MAX_ITEMS) break;
  }
  return out;
}

export const checklistDe = (t: Pick<Task, 'metadata_json'>): ItemChecklist[] => sanearChecklist(t.metadata_json?.checklist);

export interface ProgresoChecklist {
  hechos: number;
  total: number;
  /** 0–1 (0 si la lista está vacía). */
  ratio: number;
  completa: boolean;
}

export function progresoChecklist(items: readonly Pick<ItemChecklist, 'hecho'>[]): ProgresoChecklist {
  const total = items.length;
  const hechos = items.filter((i) => i.hecho).length;
  return { hechos, total, ratio: total === 0 ? 0 : hechos / total, completa: total > 0 && hechos === total };
}

/** Agrega un elemento al final. Devuelve la misma lista si el texto está vacío, ya existe igual o se llegó al tope. */
export function agregarItem(items: ItemChecklist[], texto: string, maxItems = CHECKLIST_MAX_ITEMS, maxTexto = CHECKLIST_TEXTO_MAX): ItemChecklist[] {
  const t = texto.trim().replace(/\s+/g, ' ').slice(0, maxTexto);
  if (!t || items.length >= maxItems) return items;
  if (items.some((i) => i.texto.toLowerCase() === t.toLowerCase())) return items;
  return [...items, { id: nuevoIdItem(), texto: t, hecho: false }];
}

export function alternarItem(items: ItemChecklist[], id: string): ItemChecklist[] {
  return items.map((i) => (i.id === id ? { ...i, hecho: !i.hecho } : i));
}

export function quitarItem(items: ItemChecklist[], id: string): ItemChecklist[] {
  return items.filter((i) => i.id !== id);
}

/** Añade una lista estándar (la de Diseño si no se dice otra) sin repetir lo que ya hay y sin pasar el tope. */
export function conListaEstandar(items: ItemChecklist[], lista: readonly string[] = CHECKLIST_ESTANDAR): ItemChecklist[] {
  return lista.reduce<ItemChecklist[]>((acc, t) => agregarItem(acc, t), items);
}

/** Pone la lista dentro de `metadata_json`; una lista vacía quita la clave (no deja `[]` suelto). */
export function conChecklist(meta: Task['metadata_json'], items: ItemChecklist[]): Task['metadata_json'] {
  const { checklist: _viejo, ...resto } = meta ?? {};
  void _viejo;
  return items.length > 0 ? { ...resto, checklist: items } : resto;
}
