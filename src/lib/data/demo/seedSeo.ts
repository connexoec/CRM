import { patronLaboral, periodoActualEn, ZONA_ECUADOR } from '@/lib/jornada';
import { PERMISOS_POR_ROL } from '@/lib/permissions';
import { PRIVACIDAD_VERSION } from '@/lib/privacidad';
import { DETALLES_VACIOS, siguienteOrden } from '@/lib/seo';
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

1. **Plan de trabajo**: anota ahí todo lo que vas a hacer con «Nuevo trabajo»: de qué tipo es, la explicación, los textos (lo que hay y cómo debe quedar), las palabras clave, los pasos y los enlaces de apoyo.
2. Abajo están las **secciones de la web** con los textos que tiene hoy. Para cambiar uno, ábrela y escribe el nuevo.
3. **Enviar a Sistemas**: elige el día viendo quién está disponible. Les llega todo lo que anotaste y aparece en el Calendario.
4. Mientras Sistemas trabaja, el trabajo queda bloqueado (los pasos sí se pueden marcar). Si todavía no empezaron, puedes **retirarlo**.
5. Cuando Sistemas lo marque como hecho, revisa la web y pulsa **Marcar como hecho**. Lo que no necesita a Sistemas también se marca así.

## Antes de escribir

- El **título en Google** se corta hacia los 60 caracteres y la **descripción** hacia los 160.
- Una sola idea principal por título, con la palabra que la gente buscaría.
- No prometas lo que el producto no hace.
`;

/**
 * Añade el área SEO a una base de la demo ya guardada (sin subir `DEMO_VERSION`): su persona de ejemplo, los permisos, las secciones
 * de la web, unos trabajos del plan, unas tareas y la guía. Devuelve `true` si cambió algo.
 */
export function ensureSeo(db: BaseConSeo): boolean {
  if (db.seoBloques) return alPlanDeTrabajo(db);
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
        area: 'SEO',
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
      origen: 'WEB',
      detalles: { ...DETALLES_VACIOS },
      pasos: [],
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
  db.seoBloques = [...bloques, ...trabajosDeEjemplo(ceo, seo)];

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

/** Una demo guardada con el «mapa de la web» pasa al plan de trabajo sin perder lo escrito. */
function alPlanDeTrabajo(db: BaseConSeo): boolean {
  const bloques = db.seoBloques ?? [];
  if (bloques.every((b) => b.origen)) return false;
  db.seoBloques = bloques.map((b) => ({ ...b, origen: 'WEB', detalles: { ...DETALLES_VACIOS }, pasos: [] }));
  const ceo = db.profiles.find((p) => p.rol_principal === 'CEO' && p.activo)?.id ?? 'u-ceo';
  const seo = db.profiles.find((p) => p.rol_principal === 'SEO' && p.activo)?.id ?? ceo;
  db.seoBloques.push(...trabajosDeEjemplo(ceo, seo));
  const guia = db.wiki.find((w) => w.id === 'w-seo-1');
  if (guia) guia.contenido_markdown = GUIA_SEO;
  return true;
}

/** Unos trabajos ya anotados, para ver cómo se usa el plan. */
function trabajosDeEjemplo(ceo: string, seo: string): SeoBloque[] {
  const ahora = Date.now();
  const hace = (horas: number) => new Date(ahora - horas * HORA).toISOString();
  const base = (n: number, horas: number, datos: Pick<SeoBloque, 'pagina' | 'nombre' | 'comentario' | 'campos' | 'detalles' | 'pasos'>): SeoBloque => ({
    id: `seo-plan-${n}`,
    tipo: 'TEXTO',
    origen: 'PLAN',
    orden: 1000 + n,
    task_id: null,
    publicado_en: null,
    publicado_por: null,
    creado_por: seo,
    creado_en: hace(horas + 2),
    actualizado_por: seo,
    actualizado_en: hace(horas),
    ...datos,
  });
  const paso = (i: number, texto: string, hecho = false) => ({ id: `p${i}`, texto, hecho });
  return [
    base(1, 2, {
      pagina: '/',
      nombre: 'Aparecer cuando buscan «menú digital»',
      comentario:
        'Hoy la portada habla de «identidad digital», que casi nadie busca. La gente escribe «menú digital para restaurante» o «cobrar con QR».\n\n1. Cambiar el título y la descripción que muestra Google.\n2. Añadir una sección corta para restaurantes, con fotos reales.\n3. Pedir a dos clientes que enlacen su perfil desde sus redes.',
      campos: [
        { id: 'c1', rol: 'META_TITULO', donde: 'Lo que sale en Google', actual: 'Connexo · Tu identidad digital como motor de ventas', nuevo: 'Menú digital y cobros con QR para tu negocio · Connexo' },
        { id: 'c2', rol: 'SUBTITULO', donde: 'Sección nueva para restaurantes', actual: '', nuevo: 'Tu carta en un QR, siempre al día' },
      ],
      detalles: {
        trabajos: ['TEXTOS', 'GOOGLE', 'PALABRAS', 'CONTENIDO'],
        palabras: ['menú digital', 'menú QR para restaurante', 'cobrar con QR'],
        enlaces: [{ titulo: 'Búsquedas y competencia (hoja de cálculo)', url: 'https://docs.google.com/spreadsheets/d/ejemplo-connexo' }],
      },
      pasos: [paso(1, 'Revisar qué buscan los dueños de restaurantes', true), paso(2, 'Escribir los textos nuevos', true), paso(3, 'Pedir fotos a Diseño'), paso(4, 'Enviar a Sistemas')],
    }),
    base(2, 20, {
      pagina: '/',
      nombre: 'Describir las imágenes de la portada',
      comentario: 'Las fotos no tienen texto alternativo: Google no sabe qué muestran.',
      campos: [
        { id: 'c1', rol: 'ALT', donde: 'Foto principal', actual: '', nuevo: 'Cliente pagando con QR en una cafetería' },
        { id: 'c2', rol: 'ALT', donde: 'Tarjeta NFC', actual: '', nuevo: 'Tarjeta NFC de Connexo junto a un celular' },
      ],
      detalles: { trabajos: ['IMAGENES'], palabras: [], enlaces: [] },
      pasos: [paso(1, 'Listar las imágenes sin descripción', true), paso(2, 'Escribir las descripciones')],
    }),
    base(3, 30, {
      pagina: '/preguntas',
      nombre: 'Crear la página de preguntas frecuentes',
      comentario: 'Una página nueva con las preguntas que repiten los clientes. Cada pregunta como título para que Google la muestre directamente.',
      campos: [],
      detalles: { trabajos: ['CONTENIDO', 'TECNICO'], palabras: ['qué es una tarjeta NFC', 'cómo cobrar con QR en Ecuador'], enlaces: [] },
      pasos: [paso(1, 'Juntar las preguntas con Ventas'), paso(2, 'Escribir las respuestas'), paso(3, 'Sistemas publica la página')],
    }),
    {
      ...base(4, 50, {
        pagina: '/',
        nombre: 'Registrar la web en Google Search Console',
        comentario: 'Sirve para ver por qué palabras nos encuentran.',
        campos: [],
        detalles: { trabajos: ['TECNICO'], palabras: [], enlaces: [] },
        pasos: [paso(1, 'Verificar el dominio', true), paso(2, 'Enviar el mapa del sitio', true)],
      }),
      publicado_en: hace(48),
      publicado_por: seo,
      creado_por: ceo,
    },
  ];
}
