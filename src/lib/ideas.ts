/**
 * Banco de ideas de Redes. Lógica pura: las mismas reglas que `social_ideas` en la migración 0010 (trigger
 * `trg_social_ideas_guard`) para pintar la pantalla y emular la base en modo demo.
 *
 * Una idea nace ABIERTA. Puede DESCARTARSE y volver a abrirse. Se marca USADA solo cuando se convirtió en una publicación (queda
 * enlazada) y desde entonces es historial: ya no se edita ni se reabre.
 */
import { ESTADOS_IDEA } from '@/types/domain';
import type { EstadoIdea, NewPost, NewSocialIdea, RedSocial, SocialIdea, SocialIdeaPatch } from '@/types/domain';

export const IDEA_TITULO_MAX = 160;
export const IDEA_NOTA_MAX = 2000;
export const IDEA_FORMATO_MAX = 80;

export const ESTADO_IDEA_LABEL: Record<EstadoIdea, string> = { ABIERTA: 'Abierta', USADA: 'Usada', DESCARTADA: 'Descartada' };

/** Texto opcional: en blanco = nulo (como los triggers de Postgres). */
const limpio = (v: string | null | undefined) => (v?.trim() ? v.trim() : null);

export function validarIdea(i: { titulo?: string; nota?: string | null; formato?: string | null }): string | null {
  const t = (i.titulo ?? '').trim();
  if (!t) return 'Escribe el título de la idea.';
  if (t.length > IDEA_TITULO_MAX) return `El título admite hasta ${IDEA_TITULO_MAX} caracteres.`;
  if ((i.nota ?? '').trim().length > IDEA_NOTA_MAX) return `La nota admite hasta ${IDEA_NOTA_MAX} caracteres.`;
  if ((i.formato ?? '').trim().length > IDEA_FORMATO_MAX) return `El formato admite hasta ${IDEA_FORMATO_MAX} caracteres.`;
  return null;
}

/** Espejo de la parte de INSERT del guard: toda idea nace abierta y sin publicación. */
export function nuevaIdea(input: NewSocialIdea, autor: string, id: string, ahora: string): SocialIdea {
  return {
    id,
    titulo: input.titulo.trim(),
    nota: limpio(input.nota),
    red_social: input.red_social ?? null,
    formato: limpio(input.formato),
    estado: 'ABIERTA',
    post_id: null,
    creado_por: autor,
    creado_en: ahora,
    actualizado_en: ahora,
  };
}

export type CambioIdea = { ok: true; idea: SocialIdea } | { ok: false; error: string };

/** Espejo de la parte de UPDATE del guard. */
export function aplicarCambioIdea(previa: SocialIdea, patch: SocialIdeaPatch, ahora: string): CambioIdea {
  if (previa.estado === 'USADA') return { ok: false, error: 'Una idea ya usada no se edita: se conserva como historial.' };
  const next: SocialIdea = {
    ...previa,
    ...patch,
    titulo: patch.titulo !== undefined ? patch.titulo.trim() : previa.titulo,
    nota: patch.nota !== undefined ? limpio(patch.nota) : previa.nota,
    formato: patch.formato !== undefined ? limpio(patch.formato) : previa.formato,
  };
  const err = validarIdea(next);
  if (err) return { ok: false, error: err };
  if (!ESTADOS_IDEA.includes(next.estado)) return { ok: false, error: 'El estado no es válido.' };
  if (next.estado === 'USADA' && !next.post_id) return { ok: false, error: 'Para marcar la idea como usada hay que vincular la publicación.' };
  if (next.estado !== 'USADA') next.post_id = null;
  next.actualizado_en = ahora;
  return { ok: true, idea: next };
}

/** Las abiertas primero (lo más reciente arriba), luego las usadas y las descartadas. */
const PESO: Record<EstadoIdea, number> = { ABIERTA: 0, USADA: 1, DESCARTADA: 2 };
export function ordenarIdeas(ideas: SocialIdea[]): SocialIdea[] {
  return [...ideas].sort((a, b) => PESO[a.estado] - PESO[b.estado] || b.creado_en.localeCompare(a.creado_en));
}

/** Búsqueda sin acentos ni mayúsculas en título, nota y formato. */
const plano = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function filtrarIdeas(ideas: SocialIdea[], texto: string, red: RedSocial | 'todas', estado: EstadoIdea | 'todas'): SocialIdea[] {
  const q = plano(texto.trim());
  return ideas.filter((i) => {
    if (estado !== 'todas' && i.estado !== estado) return false;
    if (red !== 'todas' && i.red_social !== red) return false;
    return !q || plano(`${i.titulo} ${i.nota ?? ''} ${i.formato ?? ''}`).includes(q);
  });
}

/**
 * Lo que se pre-llena al convertir la idea en publicación: el título y el formato son los de la idea, la nota pasa a ser el borrador
 * del texto y la fecha se propone para dentro de una semana a media mañana. La persona lo ajusta antes de crearla.
 */
export function postDesdeIdea(idea: SocialIdea, responsable: string, ahora: Date = new Date()): NewPost {
  const fecha = new Date(ahora);
  fecha.setDate(fecha.getDate() + 7);
  fecha.setHours(10, 0, 0, 0);
  return {
    red_social: idea.red_social ?? 'INSTAGRAM',
    titulo: idea.titulo,
    formato: idea.formato,
    copy: idea.nota ?? '',
    fecha_publicacion: fecha.toISOString(),
    estado: 'IDEA',
    responsable_id: responsable,
  };
}
