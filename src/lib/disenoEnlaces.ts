import { fmtDay } from '@/lib/format';
import { nombresDeRedes, redesDe } from '@/lib/redes';
import { safeUrl } from '@/lib/url';
import type { SocialPost, Task, TaskMeta } from '@/types/domain';

/**
 * Los enlaces del diseño de un requerimiento son sus «Enlaces de entregables» (`metadata_json.entregables`): quien diseña pega ahí el de
 * Drive de ESTA tarea. La publicación de Redes enlazada a la tarea los lee de aquí, así que no hay un campo aparte que mantener.
 *
 * Una tarea y una publicación se enlazan de dos maneras, y Redes lee las dos:
 *  - Redes la pidió con «Generar solicitud a Diseño»: la publicación guarda `task_id_relacionada` y la tarea guarda `social_post_id`.
 *  - Quien diseña elige la publicación en la tarea (la tarea nació en Diseño o en un calendario, no en Redes): solo la tarea guarda
 *    `social_post_id`. Una publicación puede tener varias tareas (las piezas de un carrusel).
 */
export interface EnlaceDiseno {
  titulo: string;
  url: string;
}

const claveDe = (url: string) => url.replace(/\/+$/, '');

/** Los enlaces válidos (solo http/https), sin repetir y en el orden en que los dejó quien diseña. Un dato dañado se ignora. */
export function enlacesDeDiseno(meta: TaskMeta): EnlaceDiseno[] {
  const vistos = new Set<string>();
  const lista: EnlaceDiseno[] = [];
  for (const e of Array.isArray(meta.entregables) ? meta.entregables : []) {
    const url = typeof e?.url === 'string' ? safeUrl(e.url) : null;
    if (!url || vistos.has(claveDe(url))) continue;
    vistos.add(claveDe(url));
    lista.push({ titulo: (typeof e.titulo === 'string' && e.titulo.trim()) || 'Entregable', url });
  }
  return lista;
}

/**
 * El material de una publicación: la pieza que pidió Redes (si la hay) primero y luego lo que Diseño o Audiovisual le enlazaron, de lo
 * más antiguo a lo más nuevo. Sin repetir. Recibe las tareas que la persona puede ver (si no ve un área, la lista llega sin ellas).
 */
export function tareasDeLaPublicacion(post: Pick<SocialPost, 'id' | 'task_id_relacionada'>, tareas: readonly Task[]): Task[] {
  const delDiseno = tareas.filter(
    (t) => (t.area === 'DISENO' || t.area === 'AUDIOVISUAL') && (t.id === post.task_id_relacionada || t.metadata_json.social_post_id === post.id),
  );
  return [...delDiseno].sort((a, b) => {
    const aPedida = a.id === post.task_id_relacionada ? 0 : 1;
    const bPedida = b.id === post.task_id_relacionada ? 0 : 1;
    return aPedida - bPedida || a.creado_en.localeCompare(b.creado_en) || a.id.localeCompare(b.id);
  });
}

export interface OpcionPublicacion {
  id: string;
  etiqueta: string;
}

const PUBLICACION_BORRADA = 'Publicación que ya no existe';

/**
 * Las publicaciones entre las que quien diseña elige («Publicación de Redes»): las que todavía no salieron, de la más próxima a la más lejana.
 * La que la tarea ya tiene enlazada siempre figura (aunque ya se publicó o se haya borrado) para que el selector no quede en blanco.
 */
export function opcionesDePublicacion(posts: readonly SocialPost[], actualId?: string | null): OpcionPublicacion[] {
  const etiqueta = (p: SocialPost) =>
    `${p.titulo} · ${nombresDeRedes(redesDe(p))} · ${fmtDay(p.fecha_publicacion)}${p.estado === 'PUBLICADO' ? ' · ya publicada' : ''}`;
  const lista = posts
    .filter((p) => p.estado !== 'PUBLICADO' || p.id === actualId)
    .sort((a, b) => a.fecha_publicacion.localeCompare(b.fecha_publicacion))
    .map((p) => ({ id: p.id, etiqueta: etiqueta(p) }));
  if (actualId && !lista.some((o) => o.id === actualId)) lista.push({ id: actualId, etiqueta: PUBLICACION_BORRADA });
  return lista;
}
