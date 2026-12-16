/**
 * Audiovisual: los videos (reels, testimonios, historias) de la persona encargada. Lógica pura.
 *
 * Un video es una tarea del tablero (`tasks.area = 'AUDIOVISUAL'`), así que comentarios, avisos, aprobación, fechas de Dirección,
 * calendario y «Preparación» funcionan igual que en Diseño. Lo propio del video vive en `metadata_json.video`.
 *
 * Las reglas del envío a Redes son LAS MISMAS que impone la base (`supabase/migrations/0025_hub_audiovisual.sql`) y las que espeja
 * la demo (`demoRepo.ts`): si cambias una, cámbiala en los tres.
 */
import { enlacesDeDiseno } from '@/lib/disenoEnlaces';
import { safeUrl } from '@/lib/url';
import { ordenarRedes, redesDe } from '@/lib/redes';
import { tieneRol } from '@/lib/permissions';
import { FASES_PREVIAS, TIPOS_RECURSO, TIPOS_VIDEO, VOCES_VIDEO } from '@/types/domain';
import type {
  DatosVideo,
  EnvioARedes,
  EnvioVideo,
  EtapaVideo,
  FasePrevia,
  Profile,
  Recurso,
  SocialPost,
  Task,
  TaskPatch,
  TipoRecurso,
} from '@/types/domain';

export const GUION_MAX = 10_000;
export const RECURSOS_MAX = 20;
export const DURACION_MAX = 40;
export const LUGAR_MAX = 200;
export const NOMBRE_MAX = 120;
export const NOTA_ENVIO_MAX = 1_000;
export const COPY_MAX = 5_000;

/** Lo que casi todo video necesita antes de entregarse (se ofrece con un clic, como en Diseño). */
export const CHECKLIST_VIDEO: readonly string[] = [
  'Guion aprobado',
  'Material grabado y descargado',
  'Audio o voz limpios',
  'Subtítulos revisados',
  'Portada lista',
  'Música con permiso de uso',
  'Exportado en el formato correcto',
];

export const esVideo = (t: Pick<Task, 'area'>): boolean => t.area === 'AUDIOVISUAL';

const texto = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

export function sanearRecursos(raw: unknown): Recurso[] {
  if (!Array.isArray(raw)) return [];
  const out: Recurso[] = [];
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    const url = typeof r.url === 'string' ? safeUrl(r.url) : null;
    if (!url) continue;
    const tipo = (TIPOS_RECURSO as readonly string[]).includes(String(r.tipo)) ? (r.tipo as TipoRecurso) : 'OTRO';
    out.push({ titulo: texto(r.titulo, NOMBRE_MAX) ?? 'Recurso', url, tipo });
    if (out.length >= RECURSOS_MAX) break;
  }
  return out;
}

/** Los datos del video, limpios: lo que venga dañado o fuera de lista se ignora. */
export function videoDe(t: Pick<Task, 'metadata_json'>): DatosVideo {
  const v = t.metadata_json?.video;
  if (!v || typeof v !== 'object') return {};
  const out: DatosVideo = {};
  if ((FASES_PREVIAS as readonly string[]).includes(String(v.fase))) out.fase = v.fase;
  if ((TIPOS_VIDEO as readonly string[]).includes(String(v.tipo))) out.tipo = v.tipo;
  if ((VOCES_VIDEO as readonly string[]).includes(String(v.voz))) out.voz = v.voz;
  const redes = ordenarRedes(Array.isArray(v.redes) ? v.redes : []);
  if (redes.length) out.redes = redes;
  const quien = texto(v.voz_quien, NOMBRE_MAX);
  if (quien) out.voz_quien = quien;
  if (v.voz_lista === true) out.voz_lista = true;
  const duracion = texto(v.duracion, DURACION_MAX);
  if (duracion) out.duracion = duracion;
  const guion = texto(v.guion, GUION_MAX);
  if (guion) out.guion = guion;
  if (typeof v.grabacion_en === 'string' && !Number.isNaN(Date.parse(v.grabacion_en))) out.grabacion_en = v.grabacion_en;
  const lugar = texto(v.grabacion_lugar, LUGAR_MAX);
  if (lugar) out.grabacion_lugar = lugar;
  const persona = texto(v.persona, NOMBRE_MAX);
  if (persona) out.persona = persona;
  if (v.consentimiento === true) out.consentimiento = true;
  const recursos = sanearRecursos(v.recursos);
  if (recursos.length) out.recursos = recursos;
  return out;
}

/** ¿Lleva voz (y por tanto hay que grabarla)? */
export const llevaVozEnOff = (v: DatosVideo): boolean => v.voz === 'VOZ_EN_OFF' || v.voz === 'MIXTA';

export const faseDe = (t: Pick<Task, 'metadata_json'>): FasePrevia => videoDe(t).fase ?? 'GUION';

export const enviadoARedes = (t: Pick<Task, 'metadata_json'>): EnvioARedes | null => t.metadata_json?.enviado_redes ?? null;

/** La etapa del video tal como la ve quien produce. */
export function etapaDe(t: Pick<Task, 'estado' | 'metadata_json'>): EtapaVideo {
  switch (t.estado) {
    case 'PENDIENTE':
      return faseDe(t);
    case 'EN_DISENO':
      return 'EDICION';
    case 'EN_REVISION':
      return 'REVISION';
    case 'AJUSTES':
      return 'AJUSTES';
    case 'APROBADO':
      return enviadoARedes(t) ? 'EN_REDES' : 'APROBADO';
  }
}

/** Una idea guardada para más adelante: no cuenta como trabajo abierto. */
export const esIdea = (t: Pick<Task, 'area' | 'estado' | 'metadata_json'>): boolean => esVideo(t) && t.estado === 'PENDIENTE' && faseDe(t) === 'IDEA';

/** Trabajo de tablero que cuenta: deja fuera las ideas de Audiovisual. */
export const sinIdeas = <T extends Pick<Task, 'area' | 'estado' | 'metadata_json'>>(tareas: readonly T[]): T[] => tareas.filter((t) => !esIdea(t));

const conVideo = (t: Pick<Task, 'metadata_json'>, patch: Partial<DatosVideo>): Task['metadata_json'] => ({
  ...t.metadata_json,
  video: { ...t.metadata_json.video, ...patch },
});

export type CambioEtapa = { ok: true; patch: TaskPatch | null } | { ok: false; error: string };

/**
 * Lo que hay que guardar para pasar un video a una etapa. «En Redes» no se escribe a mano: sale de «Enviar a Redes».
 * `patch: null` = ya está ahí.
 */
export function cambioDeEtapa(t: Pick<Task, 'estado' | 'metadata_json'>, etapa: EtapaVideo): CambioEtapa {
  const actual = etapaDe(t);
  if (actual === etapa) return { ok: true, patch: null };
  switch (etapa) {
    case 'IDEA':
    case 'GUION':
    case 'GRABACION':
      return { ok: true, patch: { estado: 'PENDIENTE', metadata_json: conVideo(t, { fase: etapa }) } };
    case 'EDICION':
      return { ok: true, patch: { estado: 'EN_DISENO' } };
    case 'REVISION':
      return { ok: true, patch: { estado: 'EN_REVISION' } };
    case 'AJUSTES':
      return { ok: true, patch: { estado: 'AJUSTES' } };
    case 'APROBADO':
      // Desde «En Redes» no hay a dónde volver sin quitar la aprobación.
      return actual === 'EN_REDES' ? { ok: false, error: 'Este video ya se envió a Redes.' } : { ok: true, patch: { estado: 'APROBADO' } };
    case 'EN_REDES':
      return { ok: false, error: 'Para pasarlo a Redes usa «Enviar a Redes».' };
  }
}

/** Cosas que conviene revisar antes de aprobar o enviar. No bloquean: recuerdan. */
export function advertencias(t: Pick<Task, 'metadata_json'>): string[] {
  const v = videoDe(t);
  const out: string[] = [];
  if (v.tipo === 'TESTIMONIO' && !v.consentimiento) out.push('Falta confirmar el permiso de imagen de quien da el testimonio.');
  if (llevaVozEnOff(v) && !v.voz_lista) out.push('La voz en off todavía no está marcada como grabada.');
  return out;
}

/** Por qué un video no se puede enviar a Redes, o `null` si se puede. */
export function motivoNoEnviable(t: Pick<Task, 'area' | 'estado' | 'metadata_json'>): string | null {
  if (!esVideo(t)) return 'Solo se envían a Redes los videos de Audiovisual.';
  if (t.estado !== 'APROBADO') return 'Primero Dirección General tiene que aprobar el video.';
  if (enlacesDeDiseno(t.metadata_json).length === 0) return 'Agrega el enlace del material final antes de enviarlo.';
  return null;
}

/** Los recursos que van marcados de salida al enviar: la portada y lo suelto; no el material en bruto ni la música. */
export const vaPorDefecto = (r: Recurso): boolean => r.tipo === 'PORTADA' || r.tipo === 'OTRO';

/** El formato de la publicación según el tipo de video (los nombres son los de Redes). */
export const formatoDePublicacion = (v: DatosVideo): string => (v.tipo === 'HISTORIA' ? 'Story' : 'Reel / Video');

/** A quién de Redes se le deja la publicación nueva: primero quien tiene Redes como área principal. */
export function responsableDeRedes(perfiles: Profile[], siNoHay: string): string {
  const activos = perfiles.filter((p) => p.activo && p.rol_principal !== 'CEO').sort((a, b) => a.creado_en.localeCompare(b.creado_en));
  return (activos.find((p) => p.rol_principal === 'REDES') ?? activos.find((p) => tieneRol(p, 'REDES')))?.id ?? siNoHay;
}

export interface ResultadoEnvio {
  post: SocialPost;
  nuevo: boolean;
  meta: Task['metadata_json'];
}

/**
 * Espejo de `audiovisual_enviar_a_redes`: valida y devuelve la publicación (enlazada o nueva, ya «Programado») y los metadatos de la
 * tarea. Lanza un `Error` con el mensaje que se muestra.
 */
export function prepararEnvio(
  task: Task,
  input: EnvioVideo,
  ctx: { posts: readonly SocialPost[]; perfiles: Profile[]; actor: string; ahora: string; id: () => string },
): ResultadoEnvio {
  const motivo = motivoNoEnviable(task);
  if (motivo) throw new Error(motivo);
  if (enviadoARedes(task)) throw new Error('Este video ya se envió a Redes.');
  const nota = input.nota?.trim() ?? '';
  if (nota.length > NOTA_ENVIO_MAX) throw new Error(`La nota es muy larga (máximo ${NOTA_ENVIO_MAX} caracteres).`);
  const recursos = sanearRecursos(input.recursos);
  const video = videoDe(task);

  let post: SocialPost;
  let nuevo = false;
  if (input.post_id) {
    const actual = ctx.posts.find((p) => p.id === input.post_id);
    if (!actual) throw new Error('Esa publicación ya no existe.');
    if (actual.estado === 'PUBLICADO') throw new Error('Esa publicación ya salió. Elige otra o crea una nueva.');
    post = { ...actual, estado: 'PROGRAMADO' };
  } else {
    const titulo = input.titulo?.trim() ?? '';
    if (!titulo || titulo.length > 160) throw new Error('Ponle un título a la publicación (máximo 160 caracteres).');
    if (!input.fecha_publicacion || Number.isNaN(Date.parse(input.fecha_publicacion))) throw new Error('Elige cuándo se publica.');
    const copy = input.copy?.trim() ?? '';
    if (copy.length > COPY_MAX) throw new Error(`El texto es muy largo (máximo ${COPY_MAX} caracteres).`);
    const redes = redesDe({ redes: input.redes, red_social: input.redes?.[0] ?? 'INSTAGRAM' });
    nuevo = true;
    post = {
      id: ctx.id(),
      task_id_relacionada: null,
      red_social: redes[0],
      redes,
      titulo,
      formato: formatoDePublicacion(video),
      pilar_contenido: null,
      copy,
      fecha_publicacion: new Date(input.fecha_publicacion).toISOString(),
      estado: 'PROGRAMADO',
      responsable_id: responsableDeRedes(ctx.perfiles, ctx.actor),
      creado_en: ctx.ahora,
    };
  }

  const envio: EnvioARedes = { en: ctx.ahora, por: ctx.actor, post_id: post.id };
  if (nota) envio.nota = nota;
  if (recursos.length) envio.recursos = recursos;
  return { post, nuevo, meta: { ...task.metadata_json, social_post_id: post.id, enviado_redes: envio } };
}

/** Los metadatos sin la marca de envío (se usa al quitarle la aprobación a un video ya enviado). */
export function sinEnvio(meta: Task['metadata_json']): Task['metadata_json'] {
  const { enviado_redes: _fuera, ...resto } = meta;
  void _fuera;
  return resto;
}

/** Los videos con fecha de grabación por delante (desde el inicio de hoy), de la más próxima a la más lejana. */
export function proximasGrabaciones<T extends Pick<Task, 'area' | 'estado' | 'metadata_json'>>(tareas: readonly T[], hoy: Date = new Date()): T[] {
  const desde = new Date(hoy);
  desde.setHours(0, 0, 0, 0);
  return tareas
    .filter((t) => esVideo(t) && t.estado !== 'APROBADO' && (Date.parse(videoDe(t).grabacion_en ?? '') || 0) >= desde.getTime())
    .sort((a, b) => Date.parse(videoDe(a).grabacion_en!) - Date.parse(videoDe(b).grabacion_en!));
}

export interface ResumenAudiovisual {
  porEtapa: Record<EtapaVideo, number>;
  /** En guion, grabación, edición, revisión o ajustes. */
  enCurso: number;
  vencidos: number;
  /** Aprobados con su material, que aún no se mandan a Redes. */
  porEnviar: number;
}

export function resumenAudiovisual(tareas: readonly Task[], ahora: number = Date.now()): ResumenAudiovisual {
  const porEtapa: Record<EtapaVideo, number> = { IDEA: 0, GUION: 0, GRABACION: 0, EDICION: 0, REVISION: 0, AJUSTES: 0, APROBADO: 0, EN_REDES: 0 };
  let vencidos = 0;
  for (const t of tareas) {
    if (!esVideo(t)) continue;
    porEtapa[etapaDe(t)] += 1;
    if (t.estado !== 'APROBADO' && !esIdea(t) && t.fecha_limite && Date.parse(t.fecha_limite) < ahora) vencidos += 1;
  }
  return {
    porEtapa,
    enCurso: porEtapa.GUION + porEtapa.GRABACION + porEtapa.EDICION + porEtapa.REVISION + porEtapa.AJUSTES,
    vencidos,
    porEnviar: porEtapa.APROBADO,
  };
}
