/**
 * Arma las entradas del buscador global (Ctrl + K) a partir de las listas que ya cargan los módulos.
 *
 * Aquí no se decide quién ve qué: cada lista llega ya filtrada por la base (RLS) y quien llama solo pide las de los módulos
 * donde la persona tiene «ver». Estas funciones solo eligen qué texto se muestra, qué se puede buscar y a dónde lleva.
 * Lógica pura (sin React): `lib/busqueda.ts` hace la búsqueda.
 */
import type { Campaign, Candidate, CalendarEvent, Cliente, Lead, Profile, SeoBloque, SocialPost, SysApp, SysError, Task, UserNote, UserTask, Vendedor } from '@/types/domain';
import { nombreDePagina, tieneContenido, TRABAJO_LABEL } from '@/lib/seo';
import { etapaDe, videoDe } from '@/lib/audiovisual';
import type { EntradaBusqueda } from '@/lib/busqueda';
import { fmtDay } from '@/lib/format';
import {
  CANAL_LABEL,
  CATEGORIA_SISTEMAS_LABEL,
  ENTORNO_LABEL,
  ESTADO_CANDIDATO_LABEL,
  ESTADO_ERROR_LABEL,
  ESTADO_LEAD_LABEL,
  ESTADO_MI_TAREA_LABEL,
  ESTADO_POST_LABEL,
  ESTADO_TAREA_LABEL,
  ESTADO_TAREA_SEO_LABEL,
  ESTADO_TAREA_SISTEMAS_LABEL,
  ESTADO_CAMPANA_LABEL,
  ETAPA_LABEL,
  ETAPA_VIDEO_LABEL,
  TIPO_VIDEO_LABEL,
  ETAPA_LEAD_LABEL,
  NIVEL_ERROR_LABEL,
  PRIORIDAD_LABEL,
  TIPO_ACTIVO_LABEL,
  TIPO_EVENTO_LABEL,
} from '@/lib/labels';
import { nombresDeRedes, redesDe } from '@/lib/redes';
import { cuerpoDeNota, tituloDeNota } from '@/lib/miEspacio';

/** Nombre de una persona por su id (o `null` si no se sabe). */
export type NombreDe = (id: string | null | undefined) => string | null;

export function nombreDePerfiles(perfiles: Profile[]): NombreDe {
  const m = new Map(perfiles.map((p) => [p.id, p.nombre]));
  return (id) => (id ? (m.get(id) ?? null) : null);
}

/** Une los pedazos que existan con « · » (los vacíos se saltan). */
export const unir = (...partes: Array<string | null | undefined | false>): string => partes.filter((p): p is string => !!p).join(' · ');

const recortar = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);

/** El buscador no necesita el texto completo de un documento largo: con las primeras líneas basta y el índice no se infla. */
const MAX_CAMPO = 1500;
const corto = (t: string | null | undefined) => (t ? t.slice(0, MAX_CAMPO) : '');

const clave = (tipo: EntradaBusqueda['tipo'], id: string) => `${tipo}:${id}`;

// ── Diseño ─────────────────────────────────────────────────────────────────

export function entradasRequerimientos(tareas: Task[], nombre: NombreDe): EntradaBusqueda[] {
  return tareas
    .filter((t) => t.area === 'DISENO')
    .map((t) => ({
      clave: clave('REQUERIMIENTO', t.id),
      tipo: 'REQUERIMIENTO',
      titulo: t.titulo,
      detalle: unir(ESTADO_TAREA_LABEL[t.estado], PRIORIDAD_LABEL[t.prioridad], nombre(t.asignado_a) ?? 'Sin asignar'),
      ruta: `/diseno?tarea=${t.id}`,
      campos: [corto(t.descripcion), t.etiquetas.join(' '), t.metadata_json.formato ?? ''],
      reciente: t.actualizado_en,
    }));
}

// ── Audiovisual ────────────────────────────────────────────────────────────

/** Videos e ideas. Se buscan por título, guion, persona del testimonio, lugar de grabación y etiquetas. */
export function entradasVideos(tareas: Task[], nombre: NombreDe): EntradaBusqueda[] {
  return tareas
    .filter((t) => t.area === 'AUDIOVISUAL')
    .map((t) => {
      const v = videoDe(t);
      return {
        clave: clave('VIDEO', t.id),
        tipo: 'VIDEO',
        titulo: t.titulo,
        detalle: unir(ETAPA_VIDEO_LABEL[etapaDe(t)], v.tipo && TIPO_VIDEO_LABEL[v.tipo], nombre(t.asignado_a) ?? 'Sin asignar'),
        ruta: `/audiovisual?tarea=${t.id}`,
        campos: [corto(t.descripcion), corto(v.guion), v.persona ?? '', v.grabacion_lugar ?? '', t.etiquetas.join(' ')],
        reciente: t.actualizado_en,
      };
    });
}

// ── Redes ──────────────────────────────────────────────────────────────────

export function entradasPublicaciones(posts: SocialPost[], nombre: NombreDe): EntradaBusqueda[] {
  return posts.map((p) => ({
    clave: clave('PUBLICACION', p.id),
    tipo: 'PUBLICACION',
    titulo: p.titulo,
    detalle: unir(nombresDeRedes(redesDe(p)), ESTADO_POST_LABEL[p.estado], fmtDay(p.fecha_publicacion)),
    ruta: `/redes?publicacion=${p.id}`,
    campos: [corto(p.copy), p.pilar_contenido ?? '', p.formato ?? '', nombre(p.responsable_id) ?? ''],
    reciente: p.fecha_publicacion,
  }));
}

// ── Calendario ─────────────────────────────────────────────────────────────

export function entradasEventos(eventos: CalendarEvent[]): EntradaBusqueda[] {
  return eventos.map((e) => ({
    clave: clave('EVENTO', e.id),
    tipo: 'EVENTO',
    titulo: e.titulo,
    detalle: unir(TIPO_EVENTO_LABEL[e.tipo_evento], fmtDay(e.fecha_inicio)),
    ruta: `/calendario?evento=${e.id}`,
    campos: [corto(e.descripcion)],
    reciente: e.fecha_inicio,
  }));
}

// ── Marketing ──────────────────────────────────────────────────────────────

export function entradasCampanas(campanas: Campaign[]): EntradaBusqueda[] {
  return campanas.map((c) => ({
    clave: clave('CAMPANA', c.id),
    tipo: 'CAMPANA',
    titulo: c.nombre,
    detalle: unir(CANAL_LABEL[c.canal], ESTADO_CAMPANA_LABEL[c.estado]),
    ruta: `/marketing?tab=campanas&campana=${c.id}`,
    campos: [corto(c.descripcion), c.utm_campaign],
    reciente: c.actualizado_en,
  }));
}

// ── RR.HH. ─────────────────────────────────────────────────────────────────

export function entradasCandidatos(candidatos: Candidate[]): EntradaBusqueda[] {
  return candidatos.map((c) => ({
    clave: clave('CANDIDATO', c.id),
    tipo: 'CANDIDATO',
    titulo: c.nombre,
    detalle: unir(c.estado === 'EN_CURSO' ? ETAPA_LABEL[c.etapa] : ESTADO_CANDIDATO_LABEL[c.estado], c.ciudad),
    ruta: `/rrhh?tab=pipeline&candidato=${c.id}`,
    campos: [c.telefono ?? '', c.email ?? '', c.ruc ?? '', c.utm_campaign ?? '', c.lider ?? ''],
    reciente: c.actualizado_en,
  }));
}

// ── CRM de ventas ──────────────────────────────────────────────────────────

export function entradasProspectos(leads: Lead[], vendedor: NombreDe): EntradaBusqueda[] {
  return leads.map((l) => ({
    clave: clave('PROSPECTO', l.id),
    tipo: 'PROSPECTO',
    titulo: l.nombre,
    detalle: unir(l.estado === 'EN_CURSO' ? ETAPA_LEAD_LABEL[l.etapa] : ESTADO_LEAD_LABEL[l.estado], l.empresa, vendedor(l.vendedor_id)),
    ruta: `/crm?tab=leads&lead=${l.id}`,
    campos: [l.telefono ?? '', l.email ?? '', l.ciudad ?? '', l.utm_campaign ?? '', corto(l.mensaje), corto(l.notas)],
    reciente: l.actualizado_en,
  }));
}

export function entradasClientes(clientes: Cliente[], vendedor: NombreDe): EntradaBusqueda[] {
  return clientes.map((c) => ({
    clave: clave('CLIENTE', c.id),
    tipo: 'CLIENTE',
    titulo: c.nombre,
    detalle: unir(c.empresa, vendedor(c.vendedor_id)),
    ruta: `/crm?tab=clientes&cliente=${c.id}`,
    campos: [c.telefono ?? '', c.email ?? '', corto(c.notas)],
    reciente: c.actualizado_en,
  }));
}

export function entradasVendedores(vendedores: Vendedor[]): EntradaBusqueda[] {
  return vendedores.map((v) => ({
    clave: clave('VENDEDOR', v.id),
    tipo: 'VENDEDOR',
    titulo: v.nombre,
    detalle: unir(v.email, !v.en_sellers && 'Ya no está en Sellers', v.pausado && 'Pausado'),
    ruta: `/crm?tab=vendedores&vendedor=${v.id}`,
    campos: [v.email ?? '', v.ruc ?? ''],
    reciente: v.sync_en,
  }));
}

// ── SEO ────────────────────────────────────────────────────────────────────

export function entradasBloquesWeb(bloques: SeoBloque[]): EntradaBusqueda[] {
  return bloques.map((b) => ({
    clave: clave('BLOQUE_WEB', b.id),
    tipo: 'BLOQUE_WEB',
    titulo: b.nombre,
    detalle: unir('SEO', nombreDePagina(b.pagina), tieneContenido(b) && 'Con cambios'),
    ruta: `/seo?bloque=${b.id}`,
    campos: [
      b.campos
        .map((c) => `${c.donde ?? ''} ${c.actual} ${c.nuevo ?? ''}`)
        .join(' ')
        .slice(0, 1500),
      corto(b.comentario),
      [...b.detalles.trabajos.map((t) => TRABAJO_LABEL[t]), ...b.detalles.palabras, ...b.pasos.map((p) => p.texto)].join(' ').slice(0, 800),
    ],
    reciente: b.actualizado_en,
  }));
}

export function entradasTareasSeo(tareas: Task[], nombre: NombreDe): EntradaBusqueda[] {
  return tareas
    .filter((t) => t.area === 'SEO')
    .map((t) => ({
      clave: clave('TAREA_SEO', t.id),
      tipo: 'TAREA_SEO',
      titulo: t.titulo,
      detalle: unir(ESTADO_TAREA_SEO_LABEL[t.estado], nombre(t.asignado_a) ?? 'Sin asignar'),
      ruta: `/seo?tab=tareas&tarea=${t.id}`,
      campos: [corto(t.descripcion), t.etiquetas.join(' ')],
      reciente: t.actualizado_en,
    }));
}

// ── Sistemas ───────────────────────────────────────────────────────────────

export function entradasTareasSistemas(tareas: Task[], nombre: NombreDe): EntradaBusqueda[] {
  return tareas
    .filter((t) => t.area === 'SISTEMAS')
    .map((t) => ({
      clave: clave('TAREA_SISTEMAS', t.id),
      tipo: 'TAREA_SISTEMAS',
      titulo: t.titulo,
      detalle: unir(ESTADO_TAREA_SISTEMAS_LABEL[t.estado], t.metadata_json.categoria && CATEGORIA_SISTEMAS_LABEL[t.metadata_json.categoria], nombre(t.asignado_a) ?? 'Sin asignar'),
      ruta: `/sistemas?tab=tareas&tarea=${t.id}`,
      campos: [corto(t.descripcion), t.etiquetas.join(' ')],
      reciente: t.actualizado_en,
    }));
}

export function entradasAplicaciones(apps: SysApp[]): EntradaBusqueda[] {
  return apps.map((a) => ({
    clave: clave('APLICACION', a.id),
    tipo: 'APLICACION',
    titulo: a.nombre,
    detalle: unir(TIPO_ACTIVO_LABEL[a.tipo], ENTORNO_LABEL[a.entorno], a.archivada && 'Archivada'),
    ruta: `/sistemas?tab=aplicaciones&app=${a.id}`,
    campos: [corto(a.descripcion), a.url ?? '', a.proveedor ?? '', a.stack ?? ''],
    reciente: a.actualizado_en,
  }));
}

export function entradasErrores(errores: SysError[], apps: SysApp[]): EntradaBusqueda[] {
  const app = new Map(apps.map((a) => [a.id, a.nombre]));
  return errores.map((e) => ({
    clave: clave('ERROR', e.id),
    tipo: 'ERROR',
    titulo: recortar(e.mensaje, 110),
    detalle: unir(app.get(e.app_id), NIVEL_ERROR_LABEL[e.nivel], ESTADO_ERROR_LABEL[e.estado]),
    ruta: `/sistemas?tab=errores&error=${e.id}`,
    campos: [e.mensaje, e.origen ?? '', corto(e.detalle), e.version ?? ''],
    reciente: e.ultima_vez,
  }));
}

// ── Mi espacio (lo propio de cada persona) ─────────────────────────────────

export function entradasMisTareas(tareas: UserTask[], yo: string | null | undefined, nombre: NombreDe): EntradaBusqueda[] {
  return tareas.map((t) => ({
    clave: clave('MI_TAREA', t.id),
    tipo: 'MI_TAREA',
    titulo: t.titulo,
    detalle: unir(
      ESTADO_MI_TAREA_LABEL[t.estado],
      t.asignado_a !== yo ? `Asignada a ${nombre(t.asignado_a) ?? 'otra persona'}` : t.creado_por !== t.asignado_a ? 'Asignada por Dirección' : 'Personal',
      t.fecha_limite && `vence ${fmtDay(`${t.fecha_limite}T12:00:00`)}`,
    ),
    ruta: `/mi-espacio?tarea=${t.id}`,
    campos: [corto(t.descripcion)],
    reciente: t.actualizado_en,
  }));
}

export function entradasMisNotas(notas: UserNote[]): EntradaBusqueda[] {
  return notas.map((n) => ({
    clave: clave('MI_NOTA', n.id),
    tipo: 'MI_NOTA',
    titulo: tituloDeNota(n),
    detalle: cuerpoDeNota(n, 90),
    ruta: `/mi-espacio?tab=notas&nota=${n.id}`,
    campos: [n.titulo, corto(n.contenido)],
    reciente: n.actualizado_en,
  }));
}
