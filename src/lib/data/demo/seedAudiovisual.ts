import { patronLaboral, periodoActualEn, ZONA_ECUADOR } from '@/lib/jornada';
import { PERMISOS_POR_ROL } from '@/lib/permissions';
import { PRIVACIDAD_VERSION } from '@/lib/privacidad';
import type { ModulePermission, PrivacyAcceptance, Profile, SocialPost, Task, TaskComment, TaskMeta, WikiDoc, WorkSchedule } from '@/types/domain';
import { GUIA_AUDIOVISUAL } from './seedWikiAudiovisual';

/** Lo que `ensureAudiovisual` necesita de la base de la demo (sin importar `DemoDB`, para no crear un ciclo). */
export interface BaseConAudiovisual {
  profiles: Profile[];
  permissions: ModulePermission[];
  tasks: Task[];
  comments: TaskComment[];
  posts: SocialPost[];
  wiki: WikiDoc[];
  aceptaciones?: PrivacyAcceptance[];
  horarios?: WorkSchedule[];
}

const HORA = 3_600_000;
const AV = 'u-av';

/**
 * Añade el área Audiovisual a una base de la demo ya guardada (sin subir `DEMO_VERSION`): su persona de ejemplo, los permisos, un
 * video en cada etapa, uno ya enviado a Redes y la guía. Devuelve `true` si cambió algo.
 */
export function ensureAudiovisual(db: BaseConAudiovisual): boolean {
  if (db.profiles.some((p) => p.id === AV)) return false;
  const ahora = Date.now();
  const hace = (horas: number) => new Date(ahora - horas * HORA).toISOString();
  const dia = (d: number, h: number) => {
    const x = new Date();
    x.setDate(x.getDate() + d);
    x.setHours(h, 0, 0, 0);
    return x.toISOString();
  };

  db.profiles.push({
    id: AV,
    nombre: 'Nicolás Vaca',
    email: 'nicolas@connexo.demo',
    rol_principal: 'AUDIOVISUAL',
    roles_extra: [],
    activo: true,
    creado_en: hace(24 * 30),
  });
  // Como el relleno de la migración: lo suyo sobre Audiovisual para quien ya estaba, y todo lo de su rol para la persona nueva.
  for (const p of db.profiles) {
    const roles = [p.rol_principal, ...(p.roles_extra ?? [])];
    const modulos = p.id === AV ? (Object.keys(PERMISOS_POR_ROL.AUDIOVISUAL) as (keyof (typeof PERMISOS_POR_ROL)['AUDIOVISUAL'])[]) : (['AUDIOVISUAL'] as const);
    for (const modulo of modulos) {
      const f = roles.map((r) => PERMISOS_POR_ROL[r][modulo]).find(Boolean);
      if (!f || db.permissions.some((x) => x.user_id === p.id && x.modulo === modulo)) continue;
      db.permissions.push({ id: `perm-${p.id}-${modulo}`, user_id: p.id, modulo, ...f });
    }
  }

  // Entra sin pasar por el primer ingreso, como el resto del equipo de la demo.
  const periodo = periodoActualEn(ahora, ZONA_ECUADOR);
  if (db.aceptaciones) db.aceptaciones.push({ id: `pa-${AV}`, user_id: AV, version: PRIVACIDAD_VERSION, aceptada_en: hace(24 * 20) });
  if (db.horarios) {
    db.horarios.push({
      id: `hs-${AV}-${periodo}`,
      user_id: AV,
      area: 'AUDIOVISUAL',
      periodo,
      zona_horaria: ZONA_ECUADOR,
      patron: patronLaboral(),
      excepciones: [],
      desde: periodo,
      cambios: 0,
      creado_en: hace(24 * 20),
      actualizado_en: hace(24 * 20),
    });
  }

  const ceo = db.profiles.find((p) => p.rol_principal === 'CEO' && p.activo)?.id ?? 'u-ceo';
  const redes = db.profiles.find((p) => p.rol_principal === 'REDES' && p.activo)?.id ?? ceo;

  const video = (
    n: number,
    titulo: string,
    estado: Task['estado'],
    prioridad: Task['prioridad'],
    limite: string | null,
    meta: TaskMeta,
    extra: Partial<Task> = {},
  ): Task => ({
    id: `t-av-${String(n).padStart(2, '0')}`,
    area: 'AUDIOVISUAL',
    titulo,
    descripcion: null,
    estado,
    prioridad,
    creado_por: ceo,
    asignado_a: AV,
    fecha_inicio: null,
    fecha_limite: limite,
    etiquetas: [],
    metadata_json: meta,
    creado_en: hace(24 * 6 - n),
    actualizado_en: hace(30 - n),
    completada_en: estado === 'APROBADO' ? hace(30 - n) : null,
    fecha_de_direccion: !!limite,
    ...extra,
  });

  const publicacion: SocialPost = {
    id: 'sp-av-01',
    task_id_relacionada: null,
    red_social: 'INSTAGRAM',
    redes: ['INSTAGRAM', 'TIKTOK'],
    titulo: 'Testimonio · La barbería que ya no pierde citas',
    formato: 'Reel / Video',
    pilar_contenido: null,
    copy: 'Lo cuenta su dueño: agenda, clientes y cobros en un solo enlace.',
    fecha_publicacion: dia(2, 12),
    estado: 'PROGRAMADO',
    responsable_id: redes,
    creado_en: hace(26),
  };
  db.posts.unshift(publicacion);

  db.tasks.push(
    video(1, 'Idea · «Un día con un negocio Connexo»', 'PENDIENTE', 'BAJA', null, { video: { fase: 'IDEA', tipo: 'VIDEO' } }, { creado_por: AV }),
    video(2, 'Idea · Reel con preguntas frecuentes sobre la tarjeta NFC', 'PENDIENTE', 'BAJA', null, { video: { fase: 'IDEA', tipo: 'REEL', voz: 'VOZ_EN_OFF' } }, { creado_por: AV }),
    video(3, 'Reel · Cómo pedir desde el menú digital', 'PENDIENTE', 'MEDIA', dia(9, 18), {
      video: {
        fase: 'GUION',
        tipo: 'REEL',
        voz: 'VOZ_EN_OFF',
        duracion: '30 s',
        redes: ['INSTAGRAM', 'TIKTOK'],
        guion: 'Gancho: «¿Todavía tomas pedidos a mano?»\n1. Acercas la tarjeta.\n2. Eliges del menú.\n3. El pedido llega al teléfono del negocio.\nCierre: «Pruébalo gratis».',
      },
      formato: '9:16 · 1080×1920',
    }),
    video(4, 'Testimonio · Restaurante La Esquina', 'PENDIENTE', 'ALTA', dia(8, 18), {
      video: {
        fase: 'GRABACION',
        tipo: 'TESTIMONIO',
        voz: 'EN_CAMARA',
        duracion: '60 s',
        grabacion_en: dia(3, 10),
        grabacion_lugar: 'Local del cliente, Av. República',
        persona: 'Marta Alvear',
        redes: ['INSTAGRAM', 'FACEBOOK'],
      },
      formato: '9:16 · 1080×1920',
      checklist: [
        { id: 'c1', texto: 'Guion aprobado', hecho: true },
        { id: 'c2', texto: 'Material grabado y descargado', hecho: false },
        { id: 'c3', texto: 'Portada lista', hecho: false },
      ],
    }),
    video(5, 'Video · Recorrido por el panel del negocio', 'EN_DISENO', 'ALTA', dia(4, 18), {
      video: {
        tipo: 'VIDEO',
        voz: 'VOZ_EN_OFF',
        voz_quien: 'Nicolás',
        voz_lista: true,
        duracion: '90 s',
        recursos: [
          { titulo: 'Grabación de pantalla', url: 'https://drive.google.com/drive/folders/demo-panel-bruto', tipo: 'BRUTO' },
          { titulo: 'Música libre de derechos', url: 'https://drive.google.com/file/d/demo-musica/view', tipo: 'MUSICA' },
        ],
      },
      formato: '16:9 · 1920×1080',
    }),
    video(6, 'Reel · Sellos de cliente frecuente', 'EN_REVISION', 'MEDIA', dia(2, 18), {
      video: { tipo: 'REEL', voz: 'VOZ_EN_OFF', voz_lista: true, duracion: '20 s', redes: ['INSTAGRAM'] },
      formato: '9:16 · 1080×1920',
      entregables: [{ titulo: 'Video final', url: 'https://drive.google.com/file/d/demo-sellos-final/view' }],
    }),
    video(7, 'Historia · Oferta de fundadores', 'AJUSTES', 'URGENTE', dia(1, 17), {
      video: { tipo: 'HISTORIA', voz: 'SIN_VOZ', duracion: '15 s', redes: ['INSTAGRAM'] },
      formato: '9:16 · 1080×1920',
      entregables: [{ titulo: 'Versión 1', url: 'https://drive.google.com/file/d/demo-fundadores-v1/view' }],
    }),
    video(8, 'Reel · Cobra sin salir del perfil', 'APROBADO', 'ALTA', dia(1, 18), {
      video: {
        tipo: 'REEL',
        voz: 'MIXTA',
        voz_lista: true,
        duracion: '30 s',
        redes: ['INSTAGRAM', 'TIKTOK'],
        recursos: [
          { titulo: 'Portada', url: 'https://drive.google.com/file/d/demo-cobra-portada/view', tipo: 'PORTADA' },
          { titulo: 'Grabación en bruto', url: 'https://drive.google.com/drive/folders/demo-cobra-bruto', tipo: 'BRUTO' },
        ],
      },
      formato: '9:16 · 1080×1920',
      entregables: [{ titulo: 'Video final', url: 'https://drive.google.com/file/d/demo-cobra-final/view' }],
    }),
    video(9, 'Testimonio · La barbería que ya no pierde citas', 'APROBADO', 'MEDIA', dia(-1, 18), {
      video: { tipo: 'TESTIMONIO', voz: 'EN_CAMARA', duracion: '45 s', persona: 'Kevin Lara', consentimiento: true, redes: ['INSTAGRAM', 'TIKTOK'] },
      formato: '9:16 · 1080×1920',
      entregables: [{ titulo: 'Video final', url: 'https://drive.google.com/file/d/demo-barberia-final/view' }],
      social_post_id: publicacion.id,
      enviado_redes: {
        en: hace(26),
        por: AV,
        post_id: publicacion.id,
        nota: 'La portada es el primer cuadro. Etiquetar a la barbería.',
        recursos: [{ titulo: 'Portada', url: 'https://drive.google.com/file/d/demo-barberia-portada/view', tipo: 'PORTADA' }],
      },
    }),
  );
  db.comments.push({
    id: 'c-av-01',
    task_id: 't-av-07',
    user_id: ceo,
    contenido: 'Ajustes pedidos: el precio no se lee en los primeros dos segundos.',
    creado_en: hace(4),
  });

  if (!db.wiki.some((w) => w.area === 'AUDIOVISUAL')) {
    db.wiki.push({ id: 'w-av-01', area: 'AUDIOVISUAL', titulo: 'Guía del área Audiovisual', contenido_markdown: GUIA_AUDIOVISUAL, actualizado_por: ceo, actualizado_en: hace(24 * 6) });
  }
  return true;
}
