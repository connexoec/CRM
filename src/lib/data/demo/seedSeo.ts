import { patronLaboral, periodoActualEn, ZONA_ECUADOR } from '@/lib/jornada';
import { PERMISOS_POR_ROL } from '@/lib/permissions';
import { PRIVACIDAD_VERSION } from '@/lib/privacidad';
import { siguienteOrden } from '@/lib/seo';
import { BLOQUES_WEB, camposDeBase } from '@/lib/seoWeb';
import type { ModulePermission, PrivacyAcceptance, Profile, SeoBloque, Task, WikiDoc, WorkSchedule } from '@/types/domain';

/** Lo que `ensureSeo` necesita de la base de la demo (sin importar `DemoDB`, para no crear un ciclo). */
export interface BaseConSeo {
  profiles: Profile[];
  permissions: ModulePermission[];
  tasks: Task[];
  wiki: WikiDoc[];
  seoBloques?: SeoBloque[];
  aceptaciones?: PrivacyAcceptance[];
  horarios?: WorkSchedule[];
}

const HORA = 3_600_000;

export const GUIA_SEO = `# Cómo trabaja SEO en el Hub

1. **Mapa de la web**: cada tarjeta es una zona real de connexoapp.com. Ábrela y escribe el texto nuevo debajo del actual; la vista previa te enseña cómo quedaría.
2. **Enviar a Sistemas**: elige el día de entrega viendo quién está disponible. Llega una tarea con el antes y el después de cada texto y aparece en el Calendario.
3. Mientras Sistemas trabaja, el bloque queda bloqueado. Si todavía no empezaron, puedes **retirarlo** y corregirlo.
4. Cuando Sistemas lo marque como hecho, revisa la web y pulsa **Marcar como publicado**: el texto nuevo pasa a ser el actual.

## Reglas rápidas de SEO

- **Título en Google**: hasta 60 caracteres, con la palabra clave al principio.
- **Descripción en Google**: hasta 160 caracteres, con una invitación a entrar.
- Un solo título principal por página, y que diga qué es Connexo.
- Escribe como habla tu cliente: «cobrar con QR», «menú digital», «tarjeta NFC».
`;

/**
 * Añade el área SEO a una base de la demo ya guardada (sin subir `DEMO_VERSION`): su persona de ejemplo, los permisos, el mapa de la
 * web, unas tareas y la guía. Devuelve `true` si cambió algo.
 */
export function ensureSeo(db: BaseConSeo): boolean {
  if (db.seoBloques) return false;
  const ahora = Date.now();
  const hace = (horas: number) => new Date(ahora - horas * HORA).toISOString();
  const dia = (d: number, h: number) => {
    const x = new Date();
    x.setDate(x.getDate() + d);
    x.setHours(h, 0, 0, 0);
    return x.toISOString();
  };

  if (!db.profiles.some((p) => p.rol_principal === 'SEO')) {
    db.profiles.push({
      id: 'u-seo',
      nombre: 'Paula Benítez',
      email: 'paula@connexo.demo',
      rol_principal: 'SEO',
      activo: true,
      creado_en: hace(24 * 30),
    });
  }
  // Como el relleno de la migración: Dirección y las personas que ya existían reciben lo suyo sobre SEO (y la nueva, todo lo de su rol).
  for (const p of db.profiles) {
    const porRol = PERMISOS_POR_ROL[p.rol_principal];
    const modulos = p.rol_principal === 'SEO' ? (Object.keys(porRol) as (keyof typeof porRol)[]) : (['SEO'] as const);
    for (const modulo of modulos) {
      const f = porRol[modulo];
      if (!f || db.permissions.some((x) => x.user_id === p.id && x.modulo === modulo)) continue;
      db.permissions.push({ id: `perm-${p.id}-${modulo}`, user_id: p.id, modulo, ...f });
    }
  }

  // La persona de ejemplo entra sin pasar por el primer ingreso (como el resto del equipo de la demo).
  if (db.profiles.some((p) => p.id === 'u-seo')) {
    const periodo = periodoActualEn(ahora, ZONA_ECUADOR);
    if (db.aceptaciones && !db.aceptaciones.some((a) => a.user_id === 'u-seo')) {
      db.aceptaciones.push({ id: 'pa-u-seo', user_id: 'u-seo', version: PRIVACIDAD_VERSION, aceptada_en: hace(24 * 20) });
    }
    if (db.horarios && !db.horarios.some((h) => h.user_id === 'u-seo')) {
      db.horarios.push({
        id: `hs-u-seo-${periodo}`,
        user_id: 'u-seo',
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
  }

  const ceo = db.profiles.find((p) => p.rol_principal === 'CEO' && p.activo)?.id ?? 'u-ceo';
  const seo = db.profiles.find((p) => p.rol_principal === 'SEO' && p.activo)?.id ?? ceo;

  const bloques: SeoBloque[] = [];
  for (const base of BLOQUES_WEB) {
    bloques.push({
      id: `seo-${String(bloques.length + 1).padStart(2, '0')}`,
      pagina: base.pagina,
      nombre: base.nombre,
      tipo: base.tipo,
      orden: siguienteOrden(bloques, base.pagina),
      campos: camposDeBase(base),
      comentario: '',
      task_id: null,
      publicado_en: null,
      publicado_por: null,
      creado_por: ceo,
      creado_en: hace(24 * 5),
      actualizado_por: null,
      actualizado_en: hace(24 * 5),
    });
  }
  // Dos borradores de ejemplo, para ver cómo se ve un cambio propuesto.
  const proponer = (pagina: string, nombre: string, rol: string, nuevo: string, comentario = '') => {
    const b = bloques.find((x) => x.pagina === pagina && x.nombre.startsWith(nombre));
    const c = b?.campos.find((x) => x.rol === rol);
    if (!b || !c) return;
    c.nuevo = nuevo;
    b.comentario = comentario;
    b.actualizado_por = seo;
    b.actualizado_en = hace(3);
  };
  proponer('/', 'Portada', 'TITULO', 'Tu negocio en un solo enlace: cobra, atiende y vende', 'La palabra «enlace» es la que más se busca junto a «cobrar».');
  proponer('/', 'Google', 'META_DESCRIPCION', 'Connexo: tu menú digital, cobros con QR y tarjeta NFC en un solo enlace. Crea tu página y empieza a vender hoy.');
  db.seoBloques = bloques;

  const tarea = (id: string, titulo: string, descripcion: string, estado: Task['estado'], prioridad: Task['prioridad'], limite: string): Task => ({
    id,
    area: 'SEO',
    titulo,
    descripcion,
    estado,
    prioridad,
    creado_por: ceo,
    asignado_a: seo,
    fecha_inicio: null,
    fecha_limite: limite,
    etiquetas: ['seo'],
    metadata_json: {},
    creado_en: hace(24 * 4),
    actualizado_en: hace(5),
    completada_en: estado === 'APROBADO' ? hace(5) : null,
    fecha_de_direccion: true,
  });
  db.tasks.push(
    tarea('t-seo-1', 'Lista de palabras clave para la portada', 'Qué buscan los dueños de negocio: cobrar con QR, menú digital, tarjeta NFC.', 'EN_DISENO', 'ALTA', dia(2, 18)),
    tarea('t-seo-2', 'Revisar títulos y descripciones que muestra Google', 'Una fila por página, con lo que sale hoy y lo que debería salir.', 'PENDIENTE', 'MEDIA', dia(6, 18)),
    tarea('t-seo-3', 'Diagnóstico inicial de posicionamiento', 'En qué puesto salimos hoy para las búsquedas principales.', 'APROBADO', 'MEDIA', dia(-2, 18)),
  );

  if (!db.wiki.some((w) => w.area === 'SEO')) {
    db.wiki.push({ id: 'w-seo-1', area: 'SEO', titulo: 'Guía del área SEO', contenido_markdown: GUIA_SEO, actualizado_por: ceo, actualizado_en: hace(24) });
  }
  return true;
}
