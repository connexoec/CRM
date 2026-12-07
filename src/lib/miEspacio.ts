import { parseDia, startOfDay } from '@/lib/format';
import { PRIORIDAD_PESO } from '@/lib/labels';
import { isCeo } from '@/lib/permissions';
import type { NewUserTask, Profile, UserNote, UserTask, UserTaskPatch } from '@/types/domain';

/**
 * Lógica pura de «Mi espacio» (tareas de cada persona y notas privadas). Las reglas son LAS MISMAS que impone la base
 * (`supabase/migrations/0008_hub_mi_espacio.sql`: políticas RLS + `trg_user_tasks_guard`) y las que espeja la demo
 * (`demoRepo.ts`). Si cambias una, cámbiala en los tres sitios.
 *
 *  · PERSONAL (`creado_por === asignado_a`): solo la ve esa persona; ni Dirección General.
 *  · ASIGNADA (`creado_por !== asignado_a`): solo la crea Dirección General. La ven quien la asignó, quien la recibió y
 *    la Dirección. Quien la recibe solo cambia su estado (y la comenta).
 */

export const TITULO_MAX = 200;
export const DETALLE_MAX = 4000;
export const COMENTARIO_MAX = 2000;
export const NOTA_TITULO_MAX = 200;
export const NOTA_MAX = 20000;

const DIA = 86_400_000;
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Texto opcional: vacío = nulo (igual que el trigger). */
const limpio = (v: string | null | undefined) => (v?.trim() ? v.trim() : null);

// ── Quién es quién ──────────────────────────────────────────────────────────

type Duenos = Pick<UserTask, 'creado_por' | 'asignado_a'>;

export const esPersonal = (t: Duenos) => t.creado_por === t.asignado_a;
export const esAsignada = (t: Duenos) => t.creado_por !== t.asignado_a;
export const estaAbierta = (t: Pick<UserTask, 'estado'>) => t.estado !== 'HECHA';

/** Espejo de la política `user_tasks_select`. */
export function puedeVerTarea(t: Duenos, p: Profile | null | undefined): boolean {
  if (!p || !p.activo) return false;
  return t.asignado_a === p.id || t.creado_por === p.id || (isCeo(p) && esAsignada(t));
}

/** Quien administra la tarea: la creó, o es Dirección General. Edita todo, reasigna y (si la creó) borra. */
export function esGestor(t: Duenos, p: Profile | null | undefined): boolean {
  if (!p || !p.activo) return false;
  return t.creado_por === p.id || isCeo(p);
}

export function puedeEditarTarea(t: Duenos, p: Profile | null | undefined): boolean {
  return puedeVerTarea(t, p) && esGestor(t, p);
}

/** Cambiar el estado: quien la recibió o quien la administra. */
export function puedeCambiarEstado(t: Duenos, p: Profile | null | undefined): boolean {
  return puedeVerTarea(t, p) && (t.asignado_a === p?.id || esGestor(t, p));
}

/** Espejo de la política `user_tasks_delete`: quien la creó; la Dirección también las asignadas (nunca las personales). */
export function puedeEliminarTarea(t: Duenos, p: Profile | null | undefined): boolean {
  if (!p || !p.activo) return false;
  return t.creado_por === p.id || (isCeo(p) && esAsignada(t));
}

/** Solo Dirección General asigna tareas a otras personas. */
export const puedeAsignarAOtros = (p: Profile | null | undefined) => isCeo(p);

/** Los comentarios existen solo en las tareas asignadas. */
export const puedeComentar = (t: Duenos, p: Profile | null | undefined) => esAsignada(t) && puedeVerTarea(t, p);

/** «Nueva» en el menú: me la asignaron, sigue abierta y todavía no la abrí. */
export const esNuevaParaMi = (t: UserTask, yo: string | null | undefined) =>
  !!yo && t.asignado_a === yo && esAsignada(t) && !t.visto_en && estaAbierta(t);

// ── Validación y cambios (espejo del trigger) ───────────────────────────────

export function validarTitulo(titulo: string): string | null {
  const t = titulo.trim();
  if (!t) return 'La tarea necesita un título.';
  if (t.length > TITULO_MAX) return `El título es demasiado largo (máximo ${TITULO_MAX} caracteres).`;
  return null;
}

export function validarTarea(v: { titulo: string; descripcion?: string | null; fecha_limite?: string | null }): string | null {
  const t = validarTitulo(v.titulo);
  if (t) return t;
  if ((v.descripcion?.length ?? 0) > DETALLE_MAX) return `El detalle es demasiado largo (máximo ${DETALLE_MAX} caracteres).`;
  if (v.fecha_limite && !FECHA_RE.test(v.fecha_limite)) return 'La fecha límite no es válida.';
  return null;
}

export type ResultadoTarea = { valor: UserTask } | { error: string };

const CUENTA_INACTIVA = 'Esa persona no tiene la cuenta activa.';
const SOLO_DIRECCION = 'Solo Dirección General asigna tareas a otras personas.';
const SOLO_ESTADO = 'Esta tarea te la asignaron: solo puedes cambiar su estado y comentarla.';
const INFORME_SIN_REASIGNAR = 'Un informe no se reasigna: elimínalo y pídelo a otra persona.';
const INFORME_SE_ENVIA = 'El informe se marca como hecho al enviarlo y se reabre cuando Dirección lo devuelve.';

/** Lo que hace `trg_user_tasks_guard` + las políticas al INSERT. */
export function crearTarea(input: NewUserTask, actor: Profile, perfiles: Profile[], id: string, ahora: Date): ResultadoTarea {
  const error = validarTarea(input);
  if (error) return { error };
  const asignado = input.asignado_a ?? actor.id;
  if (asignado !== actor.id && !isCeo(actor)) return { error: SOLO_DIRECCION };
  if (!perfiles.some((p) => p.id === asignado && p.activo)) return { error: CUENTA_INACTIVA };
  const iso = ahora.toISOString();
  const estado = input.estado ?? 'PENDIENTE';
  return {
    valor: {
      id,
      titulo: input.titulo.trim(),
      descripcion: limpio(input.descripcion),
      estado,
      prioridad: input.prioridad ?? 'MEDIA',
      fecha_limite: input.fecha_limite || null,
      creado_por: actor.id,
      asignado_a: asignado,
      visto_en: asignado === actor.id ? iso : null,
      completada_en: estado === 'HECHA' ? iso : null,
      creado_en: iso,
      actualizado_en: iso,
    },
  };
}

/** Lo que hacen las políticas y `trg_user_tasks_guard` al UPDATE. */
export function aplicarCambioTarea(actual: UserTask, patch: UserTaskPatch, actor: Profile, perfiles: Profile[], ahora: Date): ResultadoTarea {
  if (!puedeVerTarea(actual, actor)) return { error: 'No tienes permiso para hacer esto, o la tarea ya no existe.' };
  const iso = ahora.toISOString();
  const valor: UserTask = { ...actual };

  if (patch.titulo !== undefined) valor.titulo = patch.titulo.trim();
  if (patch.descripcion !== undefined) valor.descripcion = limpio(patch.descripcion);
  if (patch.prioridad !== undefined) valor.prioridad = patch.prioridad;
  if (patch.fecha_limite !== undefined) valor.fecha_limite = patch.fecha_limite || null;
  if (patch.estado !== undefined) valor.estado = patch.estado;
  if (patch.asignado_a !== undefined) valor.asignado_a = patch.asignado_a;

  if (!esGestor(actual, actor)) {
    if (
      valor.titulo !== actual.titulo ||
      valor.descripcion !== actual.descripcion ||
      valor.prioridad !== actual.prioridad ||
      valor.fecha_limite !== actual.fecha_limite ||
      valor.asignado_a !== actual.asignado_a
    ) {
      return { error: SOLO_ESTADO };
    }
  }

  const error = validarTarea(valor);
  if (error) return { error };

  // Los informes (0016): se marcan como hechos al enviarlos (`lib/pedidos.ts`) y no cambian de manos.
  if (actual.tipo === 'INFORME') {
    if (valor.asignado_a !== actual.asignado_a) return { error: INFORME_SIN_REASIGNAR };
    if (valor.estado !== actual.estado && (actual.estado === 'HECHA' || valor.estado === 'HECHA')) return { error: INFORME_SE_ENVIA };
    if (!valor.fecha_limite) return { error: 'Un informe necesita su fecha de entrega.' };
  }

  if (valor.asignado_a !== actual.asignado_a) {
    if (valor.asignado_a !== actor.id && !isCeo(actor)) return { error: SOLO_DIRECCION };
    if (!perfiles.some((p) => p.id === valor.asignado_a && p.activo)) return { error: CUENTA_INACTIVA };
    valor.visto_en = valor.asignado_a === valor.creado_por ? iso : null;
    // Si tras el cambio ya no la vería quien la edita, la base lo rechaza (la política exige que siga visible).
    if (!puedeVerTarea(valor, actor)) return { error: 'No tienes permiso para hacer esto.' };
  }

  if (valor.estado === 'HECHA') valor.completada_en = actual.estado === 'HECHA' ? actual.completada_en : iso;
  else valor.completada_en = null;

  valor.actualizado_en = iso;
  return { valor };
}

/** Marca la tarea como vista la primera vez; una vez vista, queda vista. */
export function marcarVista(t: UserTask, ahora: Date): UserTask {
  return t.visto_en ? t : { ...t, visto_en: ahora.toISOString() };
}

// ── Plazos y orden ──────────────────────────────────────────────────────────

/** `YYYY-MM-DD` en hora local. */
export function hoyDia(hoy: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${hoy.getFullYear()}-${p(hoy.getMonth() + 1)}-${p(hoy.getDate())}`;
}

/** Días de calendario desde hoy hasta la fecha (negativo = ya pasó). */
export function diasHasta(fecha: string, hoy: Date = new Date()): number {
  return Math.round((parseDia(fecha).getTime() - startOfDay(hoy).getTime()) / DIA);
}

/** Una fecha límite en forma de ISO local, para los componentes que lo piden (`DeadlineChip`). */
export const fechaComoIso = (fecha: string | null): string | null => (fecha ? parseDia(fecha).toISOString() : null);

export type Plazo = 'VENCIDA' | 'HOY' | 'SEMANA' | 'DESPUES' | 'SIN_FECHA';
export const PLAZOS: Plazo[] = ['VENCIDA', 'HOY', 'SEMANA', 'DESPUES', 'SIN_FECHA'];
export const PLAZO_LABEL: Record<Plazo, string> = {
  VENCIDA: 'Vencidas',
  HOY: 'Para hoy',
  SEMANA: 'Esta semana',
  DESPUES: 'Más adelante',
  SIN_FECHA: 'Sin fecha',
};

export function plazoDe(t: Pick<UserTask, 'fecha_limite'>, hoy: Date = new Date()): Plazo {
  if (!t.fecha_limite) return 'SIN_FECHA';
  const d = diasHasta(t.fecha_limite, hoy);
  if (d < 0) return 'VENCIDA';
  if (d === 0) return 'HOY';
  if (d <= 7) return 'SEMANA';
  return 'DESPUES';
}

export const estaVencida = (t: UserTask, hoy: Date = new Date()) => estaAbierta(t) && plazoDe(t, hoy) === 'VENCIDA';

/** Lo más urgente primero: prioridad, luego la fecha más cercana (sin fecha al final), luego la más antigua. */
export function ordenarTareas(ts: UserTask[]): UserTask[] {
  return [...ts].sort(
    (a, b) =>
      PRIORIDAD_PESO[b.prioridad] - PRIORIDAD_PESO[a.prioridad] ||
      (a.fecha_limite ?? '9999').localeCompare(b.fecha_limite ?? '9999') ||
      a.creado_en.localeCompare(b.creado_en),
  );
}

/** Las tareas abiertas en grupos por plazo (vencidas → hoy → semana → después → sin fecha); omite los grupos vacíos. */
export function agruparPorPlazo(ts: UserTask[], hoy: Date = new Date()): { plazo: Plazo; tareas: UserTask[] }[] {
  const abiertas = ts.filter(estaAbierta);
  const grupos = PLAZOS.map((plazo) => ({
    plazo,
    // Dentro de «vencidas», la que lleva más tiempo vencida primero.
    tareas:
      plazo === 'VENCIDA'
        ? abiertas.filter((t) => plazoDe(t, hoy) === plazo).sort((a, b) => (a.fecha_limite ?? '').localeCompare(b.fecha_limite ?? '') || PRIORIDAD_PESO[b.prioridad] - PRIORIDAD_PESO[a.prioridad])
        : ordenarTareas(abiertas.filter((t) => plazoDe(t, hoy) === plazo)),
  }));
  return grupos.filter((g) => g.tareas.length > 0);
}

/** Las hechas, la más reciente primero. */
export const hechasRecientes = (ts: UserTask[]) =>
  ts.filter((t) => !estaAbierta(t)).sort((a, b) => (b.completada_en ?? b.actualizado_en).localeCompare(a.completada_en ?? a.actualizado_en));

// ── Resúmenes ───────────────────────────────────────────────────────────────

/** Lo que es mío: las que me asignaron y las que me puse yo (no las que asigné a otra persona). */
export const misTareas = (ts: UserTask[], yo: string | null | undefined) => ts.filter((t) => !!yo && t.asignado_a === yo);

export interface ResumenMiDia {
  abiertas: number;
  vencidas: number;
  hoy: number;
  nuevas: number;
  /** Lo que conviene mirar ahora: vencidas, de hoy y de esta semana, lo más urgente primero. */
  proximas: UserTask[];
}

export function resumenMiDia(ts: UserTask[], yo: string | null | undefined, hoy: Date = new Date()): ResumenMiDia {
  const mias = misTareas(ts, yo).filter(estaAbierta);
  const grupos = agruparPorPlazo(mias, hoy);
  const proximas = grupos.filter((g) => g.plazo === 'VENCIDA' || g.plazo === 'HOY' || g.plazo === 'SEMANA').flatMap((g) => g.tareas);
  // Si no hay nada con fecha cercana, se muestran las más urgentes sin fecha o lejanas.
  const resto = grupos.filter((g) => g.plazo === 'DESPUES' || g.plazo === 'SIN_FECHA').flatMap((g) => g.tareas);
  return {
    abiertas: mias.length,
    vencidas: mias.filter((t) => plazoDe(t, hoy) === 'VENCIDA').length,
    hoy: mias.filter((t) => plazoDe(t, hoy) === 'HOY').length,
    nuevas: mias.filter((t) => esNuevaParaMi(t, yo)).length,
    proximas: [...proximas, ...resto],
  };
}

export interface ResumenPersona {
  persona: Profile;
  /** Asignadas a esta persona, en cualquier estado. */
  todas: UserTask[];
  abiertas: UserTask[];
  vencidas: number;
  hechas: number;
  /** Aún sin abrir por la persona. */
  nuevas: number;
}

/**
 * Vista de Dirección General: cada persona activa (menos quien mira) con lo que se le asignó. Las personas con más
 * vencidas, y luego con más abiertas, primero. Las tareas personales de otras personas no llegan aquí (la base no las entrega).
 */
export function resumenEquipo(ts: UserTask[], perfiles: Profile[], yo: string | null | undefined, hoy: Date = new Date()): ResumenPersona[] {
  const asignadas = ts.filter(esAsignada);
  return perfiles
    .filter((p) => p.activo && p.id !== yo)
    .map((persona) => {
      const todas = asignadas.filter((t) => t.asignado_a === persona.id);
      const abiertas = ordenarTareas(todas.filter(estaAbierta));
      return {
        persona,
        todas,
        abiertas,
        vencidas: abiertas.filter((t) => plazoDe(t, hoy) === 'VENCIDA').length,
        hechas: todas.filter((t) => !estaAbierta(t)).length,
        nuevas: abiertas.filter((t) => !t.visto_en).length,
      };
    })
    .sort((a, b) => b.vencidas - a.vencidas || b.abiertas.length - a.abiertas.length || a.persona.nombre.localeCompare(b.persona.nombre, 'es'));
}

// ── Notas ───────────────────────────────────────────────────────────────────

/** Sin acentos ni mayúsculas, para buscar. */
const plano = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Fijadas primero; dentro de cada grupo, la editada más recientemente. */
export function ordenarNotas(ns: UserNote[]): UserNote[] {
  return [...ns].sort((a, b) => Number(b.fijada) - Number(a.fijada) || b.actualizado_en.localeCompare(a.actualizado_en));
}

export function filtrarNotas(ns: UserNote[], consulta: string): UserNote[] {
  const q = plano(consulta.trim());
  if (!q) return ns;
  return ns.filter((n) => plano(`${n.titulo}\n${n.contenido}`).includes(q));
}

const recortar = (t: string, max: number) => (t.length > max ? `${t.slice(0, max).trimEnd()}…` : t);
/** Cuántos caracteres de la primera línea se usan como título cuando la nota no tiene uno. */
const TITULO_NOTA_VISIBLE = 60;

/** Quita la sintaxis de Markdown y junta todo en una línea. */
function sinMarkdown(s: string): string {
  return s
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/\[( |x|X)\]\s*/g, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** La primera línea con algo escrito (con su Markdown), y el resto del texto que viene después. */
function partirPrimeraLinea(contenido: string): { primera: string; resto: string } {
  const lineas = contenido.split('\n');
  for (let i = 0; i < lineas.length; i++) {
    if (sinMarkdown(lineas[i])) return { primera: lineas[i], resto: lineas.slice(i + 1).join('\n') };
  }
  return { primera: '', resto: '' };
}

/** El texto de una nota sin la sintaxis de Markdown, en una línea, para la tarjeta. */
export function vistaPrevia(n: Pick<UserNote, 'contenido'>, max = 180): string {
  return recortar(sinMarkdown(n.contenido), max);
}

/** Título a mostrar: el que se escribió, o la primera línea del texto, o «Sin título». */
export function tituloDeNota(n: Pick<UserNote, 'titulo' | 'contenido'>): string {
  if (n.titulo.trim()) return n.titulo.trim();
  return recortar(sinMarkdown(partirPrimeraLinea(n.contenido).primera), TITULO_NOTA_VISIBLE) || 'Sin título';
}

/** Lo que va bajo el título en la tarjeta: si el título salió de la primera línea, esa línea no se repite. */
export function cuerpoDeNota(n: Pick<UserNote, 'titulo' | 'contenido'>, max = 180): string {
  if (n.titulo.trim()) return vistaPrevia(n, max);
  const { primera, resto } = partirPrimeraLinea(n.contenido);
  // Si el título quedó recortado (línea larga), el texto completo sigue abajo para no perder nada.
  return vistaPrevia({ contenido: sinMarkdown(primera).length > TITULO_NOTA_VISIBLE ? n.contenido : resto }, max);
}

export const notaVacia = (n: Pick<UserNote, 'titulo' | 'contenido'>) => !n.titulo.trim() && !n.contenido.trim();
