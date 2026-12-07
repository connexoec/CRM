/**
 * Una publicación puede salir en varias redes (migración 0017). `redes` es la lista completa y `red_social` la primera: así siguen
 * valiendo las publicaciones anteriores, que solo tienen `red_social`.
 */
import { RED_LABEL } from '@/lib/labels';
import { REDES_SOCIALES } from '@/types/domain';
import type { RedSocial, SocialPost } from '@/types/domain';

/** Sin repetidas ni valores desconocidos, siempre en el mismo orden. */
export function ordenarRedes(lista: readonly unknown[]): RedSocial[] {
  return REDES_SOCIALES.filter((r) => lista.includes(r));
}

export function redesDe(p: Pick<SocialPost, 'red_social' | 'redes'>): RedSocial[] {
  const lista = ordenarRedes(p.redes ?? []);
  return lista.length ? lista : [p.red_social];
}

/** «Instagram», «Instagram y Facebook», «Instagram, Facebook y TikTok». */
export function nombresDeRedes(redes: readonly RedSocial[]): string {
  const nombres = redes.map((r) => RED_LABEL[r]);
  return nombres.length < 2 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}

/** Para las celdas del calendario: «Instagram +2». */
export function redesEnCorto(redes: readonly RedSocial[]): string {
  return redes.length > 1 ? `${RED_LABEL[redes[0]]} +${redes.length - 1}` : nombresDeRedes(redes);
}
