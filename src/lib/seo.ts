/**
 * Área SEO: el plan de trabajo. Lógica pura, espejo de las migraciones 0022 y 0023 (`seo_bloques`, `seo_enviar`, `seo_retirar`,
 * `seo_publicar`, `seo_disponibilidad`): si cambias una regla, cámbiala también allí y en `demoRepo.ts`.
 *
 * Cada fila de `seo_bloques` es un trabajo que anotó el equipo (`origen` PLAN) o una sección de la web con sus textos de hoy (`WEB`),
 * que entra en el plan en cuanto se le propone algo.
 */
import { turnoDe, type EstadoDisponible, type Turno } from '@/lib/disponibilidad';
import { parseDia, toDateInput } from '@/lib/format';
import { fechaLocal, localAUtc, ZONA_ECUADOR } from '@/lib/jornada';
import { canDo, tieneRol } from '@/lib/permissions';
import { safeUrl } from '@/lib/url';
import { SEO_TRABAJOS } from '@/types/domain';
import type {
  ModulePermission,
  Profile,
  Prioridad,
  SeoBloque,
  SeoCampo,
  SeoDetalles,
  SeoDisponibilidad,
  SeoPersona,
  SeoRol,
  SeoTrabajo,
  Task,
  WorkSchedule,
} from '@/types/domain';

// ── Páginas ─────────────────────────────────────────────────────────────────

export const PAGINAS_WEB: { ruta: string; nombre: string }[] = [
  { ruta: '/', nombre: 'Inicio' },
  { ruta: '/red', nombre: 'RED Connexo' },
  { ruta: '/trabaja', nombre: 'Trabaja con nosotros' },
];

export const WEB_PUBLICA = 'https://connexoapp.com';

export const nombreDePagina = (ruta: string): string => PAGINAS_WEB.find((p) => p.ruta === ruta)?.nombre ?? ruta;

const RUTA = /^\/[a-z0-9/_-]*$/;
export const rutaValida = (ruta: string): boolean => RUTA.test(ruta) && ruta.length <= 120;

/** Las páginas conocidas y, además, cualquier otra que ya tenga trabajos. */
export function paginasDe(bloques: Pick<SeoBloque, 'pagina'>[]): { ruta: string; nombre: string }[] {
  const extra = [...new Set(bloques.map((b) => b.pagina))].filter((r) => !PAGINAS_WEB.some((p) => p.ruta === r)).sort();
  return [...PAGINAS_WEB, ...extra.map((ruta) => ({ ruta, nombre: ruta }))];
}

export const bloquesDePagina = (bloques: SeoBloque[], pagina: string): SeoBloque[] =>
  bloques.filter((b) => b.pagina === pagina).sort((a, b) => a.orden - b.orden || a.creado_en.localeCompare(b.creado_en));

/** Un trabajo nuevo va al final de su página. */
export const siguienteOrden = (bloques: Pick<SeoBloque, 'pagina' | 'orden'>[], pagina: string): number =>
  Math.max(0, ...bloques.filter((b) => b.pagina === pagina).map((b) => b.orden)) + 10;

// ── Lo que se puede anotar ──────────────────────────────────────────────────

export const TRABAJO_LABEL: Record<SeoTrabajo, string> = {
  TEXTOS: 'Textos',
  GOOGLE: 'Cómo sale en Google',
  PALABRAS: 'Palabras clave',
  IMAGENES: 'Imágenes',
  ENLACES: 'Enlaces',
  TECNICO: 'Técnico',
  CONTENIDO: 'Contenido nuevo',
  OTRO: 'Otro',
};

export const ROL_CAMPO_LABEL: Record<SeoRol, string> = {
  ETIQUETA: 'Etiqueta',
  TITULO: 'Título',
  SUBTITULO: 'Subtítulo',
  PARRAFO: 'Párrafo',
  BOTON: 'Botón',
  ITEM: 'Elemento de lista',
  TARJETA_TITULO: 'Título de tarjeta',
  TARJETA_TEXTO: 'Texto de tarjeta',
  META_TITULO: 'Título en Google',
  META_DESCRIPCION: 'Descripción en Google',
  ENLACE: 'Enlace',
  ALT: 'Texto de imagen (alt)',
  URL: 'Dirección (URL)',
};

export const LIMITE_TEXTO = 2000;
export const LIMITE_COMENTARIO = 20_000;
export const LIMITE_CAMPOS = 150;
export const LIMITE_DONDE = 120;
export const LIMITE_PALABRAS = 60;
export const LIMITE_PALABRA = 80;
export const LIMITE_ENLACES = 30;
export const LIMITE_PASOS = 80;
export const LIMITE_PASO = 200;
/** Donde Google suele cortar. */
export const META_TITULO_MAX = 60;
export const META_DESCRIPCION_MAX = 160;

export const limiteDeGoogle = (rol: SeoRol): number | null =>
  rol === 'META_TITULO' ? META_TITULO_MAX : rol === 'META_DESCRIPCION' ? META_DESCRIPCION_MAX : null;

export const DETALLES_VACIOS: SeoDetalles = { trabajos: [], palabras: [], enlaces: [] };

/** Lo que llega de la base puede venir incompleto (`{}` en filas antiguas). */
export function normalizarBloque(b: SeoBloque): SeoBloque {
  return {
    ...b,
    origen: b.origen ?? 'WEB',
    detalles: { ...DETALLES_VACIOS, ...(b.detalles ?? {}) },
    pasos: Array.isArray(b.pasos) ? b.pasos : [],
  };
}

/** Un identificador que no choque con los que ya hay. */
export function nuevoCampoId(campos: Pick<SeoCampo, 'id'>[]): string {
  const usados = new Set(campos.map((c) => c.id));
  let n = campos.length + 1;
  while (usados.has(`c${n}`)) n += 1;
  return `c${n}`;
}

const HUECOS_POR_TRABAJO: Partial<Record<SeoTrabajo, SeoRol[]>> = {
  TEXTOS: ['TITULO', 'PARRAFO'],
  GOOGLE: ['META_TITULO', 'META_DESCRIPCION'],
  IMAGENES: ['ALT'],
  ENLACES: ['URL'],
};

/** Los huecos con los que arranca un trabajo nuevo, según de qué sea. */
export function camposIniciales(trabajos: SeoTrabajo[]): SeoCampo[] {
  const roles = [...new Set(SEO_TRABAJOS.filter((t) => trabajos.includes(t)).flatMap((t) => HUECOS_POR_TRABAJO[t] ?? []))];
  return roles.map((rol, i) => ({ id: `c${i + 1}`, rol, actual: '', nuevo: null }));
}

/** Añade palabras clave (una o varias separadas por comas o líneas) sin repetir. */
export function agregarPalabras(actuales: string[], entrada: string): string[] {
  const out = [...actuales];
  const vistas = new Set(out.map((p) => p.toLowerCase()));
  for (const cruda of entrada.split(/[,;\n]+/)) {
    const palabra = cruda.trim().replace(/\s+/g, ' ').slice(0, LIMITE_PALABRA);
    if (!palabra || vistas.has(palabra.toLowerCase()) || out.length >= LIMITE_PALABRAS) continue;
    vistas.add(palabra.toLowerCase());
    out.push(palabra);
  }
  return out;
}

// ── Cambios de texto y contenido ────────────────────────────────────────────

export const cambia = (c: Pick<SeoCampo, 'actual' | 'nuevo'>): boolean => c.nuevo != null && c.nuevo !== c.actual;

export const camposCambiados = (b: Pick<SeoBloque, 'campos'>): SeoCampo[] => b.campos.filter(cambia);

/** ¿Hay algo escrito que valga la pena enviar o marcar como hecho? */
export const tieneContenido = (b: Pick<SeoBloque, 'campos' | 'comentario' | 'detalles' | 'pasos'>): boolean =>
  b.comentario.trim() !== '' || b.campos.some(cambia) || b.detalles.palabras.length > 0 || b.detalles.enlaces.length > 0 || b.pasos.length > 0;

/**
 * Antes de guardar: un «nuevo» vacío o igual al actual es «no cambia». Las filas vacías se conservan (nacen como huecos para ir
 * llenándolos); quien no las quiera las quita con su botón.
 */
export function sanearCampos(campos: SeoCampo[]): SeoCampo[] {
  return campos.map(({ donde, ...c }) => {
    const actual = c.actual.trim();
    const nuevo = c.nuevo?.trim() ?? '';
    const lugar = donde?.trim();
    return { ...c, ...(lugar ? { donde: lugar } : {}), actual, nuevo: nuevo && nuevo !== actual ? nuevo : null };
  });
}

/** Ordena los tipos de trabajo, quita repetidos y filas de enlaces en blanco, y completa el «https://». */
export function sanearDetalles(d: SeoDetalles): SeoDetalles {
  return {
    trabajos: SEO_TRABAJOS.filter((t) => d.trabajos.includes(t)),
    palabras: agregarPalabras([], d.palabras.join('\n')),
    enlaces: d.enlaces
      .map((e) => ({ titulo: e.titulo.trim(), url: e.url.trim() }))
      .filter((e) => e.titulo || e.url)
      .map((e) => ({ titulo: e.titulo, url: safeUrl(e.url) ?? e.url })),
  };
}

export function validarBloque(b: Pick<SeoBloque, 'pagina' | 'nombre' | 'campos' | 'comentario' | 'detalles' | 'pasos'>): string | null {
  if (!b.nombre.trim()) return 'Ponle un título al trabajo.';
  if (b.nombre.trim().length > 120) return 'El título es muy largo (máximo 120 caracteres).';
  if (!rutaValida(b.pagina)) return 'La ruta de la página debe empezar con «/» y usar solo minúsculas, números y guiones.';
  if (b.campos.length > LIMITE_CAMPOS) return `Un trabajo admite hasta ${LIMITE_CAMPOS} textos.`;
  if (b.campos.some((c) => c.actual.length > LIMITE_TEXTO || (c.nuevo?.length ?? 0) > LIMITE_TEXTO)) {
    return `Cada texto admite hasta ${LIMITE_TEXTO} caracteres.`;
  }
  if (b.campos.some((c) => (c.donde?.length ?? 0) > LIMITE_DONDE)) return `«En qué parte va» admite hasta ${LIMITE_DONDE} caracteres.`;
  if (b.comentario.length > LIMITE_COMENTARIO) return `La explicación admite hasta ${LIMITE_COMENTARIO} caracteres.`;
  if (b.detalles.palabras.length > LIMITE_PALABRAS) return `Hasta ${LIMITE_PALABRAS} palabras clave.`;
  if (b.detalles.enlaces.length > LIMITE_ENLACES) return `Hasta ${LIMITE_ENLACES} enlaces.`;
  for (const e of b.detalles.enlaces) {
    if (!e.url.trim()) return `Falta la dirección del enlace «${e.titulo}».`;
    if (!safeUrl(e.url) || e.url.length > 600 || e.titulo.length > 120) return `El enlace «${e.titulo || e.url}» no es una dirección web válida.`;
  }
  if (b.pasos.length > LIMITE_PASOS) return `Hasta ${LIMITE_PASOS} pasos.`;
  return null;
}

// ── Estado ──────────────────────────────────────────────────────────────────

export type EstadoBloque = 'SIN_CAMBIOS' | 'BORRADOR' | 'ENVIADO' | 'EN_CURSO' | 'APLICADO' | 'HECHO';

export const ESTADO_BLOQUE_LABEL: Record<EstadoBloque, string> = {
  SIN_CAMBIOS: 'Por completar',
  BORRADOR: 'Sin enviar',
  ENVIADO: 'Enviado a Sistemas',
  EN_CURSO: 'Sistemas lo está haciendo',
  APLICADO: 'Aplicado, por revisar',
  HECHO: 'Hecho',
};

type ParaEstado = Pick<SeoBloque, 'task_id' | 'campos' | 'comentario' | 'detalles' | 'pasos' | 'origen' | 'publicado_en'>;

/** `tarea` es la de `task_id`; si no se ha podido leer, se da por enviada. */
export function estadoDelBloque(b: ParaEstado, tarea?: Pick<Task, 'estado'> | null): EstadoBloque {
  if (b.task_id) {
    if (tarea?.estado === 'APROBADO') return 'APLICADO';
    return tarea && tarea.estado !== 'PENDIENTE' ? 'EN_CURSO' : 'ENVIADO';
  }
  // Un trabajo del plan ya hecho queda como historial, con todo lo que se escribió.
  if (b.origen === 'PLAN' && b.publicado_en) return 'HECHO';
  if (tieneContenido(b)) return 'BORRADOR';
  return b.publicado_en ? 'HECHO' : 'SIN_CAMBIOS';
}

/** Lo que aparece en la lista del plan: todo lo anotado por el equipo y las secciones de la web con algo propuesto. */
export const enElPlan = (b: Pick<SeoBloque, 'origen'>, estado: EstadoBloque): boolean => b.origen === 'PLAN' || estado !== 'SIN_CAMBIOS';

/** Mientras la tarea de Sistemas está abierta, lo enviado no se toca. */
export const tareaAbierta = (tarea: Pick<Task, 'estado'> | null | undefined): boolean => !!tarea && tarea.estado !== 'APROBADO';

export const bloqueCongelado = (b: Pick<SeoBloque, 'task_id'>, tarea?: Pick<Task, 'estado'> | null): boolean =>
  !!b.task_id && (tarea ? tarea.estado !== 'APROBADO' : true);

/** Retirar un envío: solo si Sistemas no ha empezado ni se ha comentado. */
export function puedeRetirar(tarea: Pick<Task, 'estado'> | null | undefined, comentarios: number): string | null {
  if (!tarea) return 'Este trabajo no está enviado.';
  if (tarea.estado === 'APROBADO') return 'Sistemas ya lo aplicó: márcalo como hecho.';
  if (tarea.estado !== 'PENDIENTE' || comentarios > 0) {
    return 'Sistemas ya empezó o hay comentarios en la tarea: coméntalo ahí en lugar de retirarlo.';
  }
  return null;
}

/** Lo nuevo pasa a ser lo actual: al publicar una sección de la web o al copiar algo ya hecho para seguir sobre ello. */
export const camposPublicados = (campos: SeoCampo[]): SeoCampo[] =>
  campos.map((c) => (c.nuevo != null ? { ...c, actual: c.nuevo, nuevo: null } : c));

// ── La tarea que recibe Sistemas ────────────────────────────────────────────

export const tituloDeEnvio = (b: Pick<SeoBloque, 'nombre' | 'pagina'>): string =>
  `SEO · ${b.nombre} (${nombreDePagina(b.pagina)})`.slice(0, 200);

export function descripcionDeEnvio(b: Pick<SeoBloque, 'nombre' | 'pagina' | 'campos' | 'comentario' | 'detalles' | 'pasos'>, nota: string): string {
  const d = b.detalles;
  const cambios = camposCambiados(b)
    .map((c) => `• ${c.donde?.trim() ? `${c.donde.trim()} · ` : ''}${ROL_CAMPO_LABEL[c.rol]}:\n   Antes: ${c.actual || '(vacío)'}\n   Ahora: ${c.nuevo || '(quitar)'}`)
    .join('\n\n');
  const texto = [
    `Cambios SEO en la web: ${nombreDePagina(b.pagina)} (${b.pagina}), «${b.nombre}».`,
    nota.trim() ? `Nota: ${nota.trim()}` : null,
    d.trabajos.length ? `Tipo de trabajo: ${d.trabajos.map((t) => TRABAJO_LABEL[t]).join(', ')}` : null,
    cambios || null,
    b.comentario.trim() ? `Explicación:\n${b.comentario.trim()}` : null,
    d.palabras.length ? `Palabras clave: ${d.palabras.join(', ')}` : null,
    b.pasos.length ? `Pasos:\n${b.pasos.map((p) => `- [${p.hecho ? 'x' : ' '}] ${p.texto}`).join('\n')}` : null,
    d.enlaces.length ? `Enlaces:\n${d.enlaces.map((e) => `- ${e.titulo ? `${e.titulo}: ` : ''}${e.url}`).join('\n')}` : null,
  ]
    .filter((x): x is string => x !== null)
    .join('\n\n');
  return texto.length > 20_000 ? `${texto.slice(0, 19_900)}\n\n… (sigue: ábrelo en el área SEO para verlo completo)` : texto;
}

/** Los mismos rechazos que `seo_enviar`, para la demo y para avisar antes de enviar. */
export function validarEnvio(
  b: Pick<SeoBloque, 'campos' | 'comentario' | 'detalles' | 'pasos'>,
  tarea: Pick<Task, 'estado'> | null | undefined,
  envio: { responsable_id: string | null; fecha_limite: string; prioridad: Prioridad; nota: string },
  aCargo: string[],
  ahora = new Date(),
): string | null {
  if (tareaAbierta(tarea)) return 'Este trabajo ya está enviado a Sistemas.';
  if (!tieneContenido(b)) return 'Escribe qué se va a hacer (textos, explicación, palabras clave, pasos o enlaces) antes de enviarlo.';
  if (envio.responsable_id && !aCargo.includes(envio.responsable_id)) return 'Esa persona no está a cargo de Sistemas.';
  const limite = new Date(envio.fecha_limite);
  if (Number.isNaN(limite.getTime())) return 'Elige la fecha de entrega.';
  if (fechaLocal(limite.getTime(), ZONA_ECUADOR) < fechaLocal(ahora.getTime(), ZONA_ECUADOR)) return 'La fecha de entrega ya pasó.';
  if (limite.getTime() > ahora.getTime() + 366 * 86_400_000) return 'La fecha de entrega está a más de un año.';
  if (envio.nota.trim().length > 2000) return 'La nota es muy larga (máximo 2000 caracteres).';
  return null;
}

// ── Quién de Sistemas está libre ────────────────────────────────────────────

/** A cargo de Sistemas: cuentas activas (sin Dirección) con el rol Sistemas o permiso de editar ese módulo. */
export function esDeSistemas(p: Profile, perms: ModulePermission[]): boolean {
  if (!p.activo || p.rol_principal === 'CEO') return false;
  return tieneRol(p, 'SISTEMAS') || canDo(p, perms, 'SISTEMAS', 'editar');
}

const comoHorarios = (p: SeoPersona): WorkSchedule[] =>
  p.horarios.map((h) => ({ ...h, area: h.area ?? 'SISTEMAS', id: `${h.user_id}:${h.periodo}`, cambios: 0, creado_en: '', actualizado_en: '' }));

/** Solo cuentan las horas de Sistemas: quien lleva otra área además tiene allí otras horas, ocupadas con otro trabajo. */
export const turnoDePersona = (p: SeoPersona, fecha: string): Turno => turnoDe(comoHorarios(p), p.id, fecha, 'SISTEMAS');

export const cargaDe = (d: SeoDisponibilidad, userId: string, fecha: string): number =>
  d.cargas.find((c) => c.user_id === userId && c.fecha === fecha)?.n ?? 0;

export interface PersonaDelDia {
  id: string;
  nombre: string;
  turno: Turno;
  /** Tareas de Sistemas que ya le vencen ese día. */
  carga: number;
}

export interface DiaDeEntrega {
  fecha: string;
  pasado: boolean;
  /** `TRABAJA` si alguien (o la persona elegida) trabaja; `LIBRE` si nadie; `SIN_HORARIO` si no se sabe. */
  estado: EstadoDisponible;
  personas: PersonaDelDia[];
}

export function diaDeEntrega(d: SeoDisponibilidad, fecha: string, hoy: string, responsableId: string | null): DiaDeEntrega {
  const personas = d.personas.map((p) => ({ id: p.id, nombre: p.nombre, turno: turnoDePersona(p, fecha), carga: cargaDe(d, p.id, fecha) }));
  const miradas = responsableId ? personas.filter((p) => p.id === responsableId) : personas;
  const estado: EstadoDisponible = miradas.some((p) => p.turno.estado === 'TRABAJA')
    ? 'TRABAJA'
    : miradas.length === 0 || miradas.some((p) => p.turno.estado === 'SIN_HORARIO')
      ? 'SIN_HORARIO'
      : 'LIBRE';
  return { fecha, pasado: fecha < hoy, estado, personas };
}

/** Los días que se pueden elegir: ni pasados ni en los que nadie trabaja. */
export const diaElegible = (d: DiaDeEntrega): boolean => !d.pasado && d.estado !== 'LIBRE';

/**
 * La hora de entrega: el final de la jornada de quien la recibe (o el más tarde de quienes trabajan ese día); si no se sabe,
 * las 18:00 de Ecuador.
 */
export function instanteDeEntrega(dia: DiaDeEntrega, responsableId: string | null, ahora = new Date()): string {
  const finales = dia.personas
    .filter((p) => (!responsableId || p.id === responsableId) && p.turno.estado === 'TRABAJA')
    .map((p) => p.turno.hasta);
  const porDefecto = localAUtc(dia.fecha, '18:00', ZONA_ECUADOR);
  const fin = finales.length ? Math.max(...finales) : porDefecto;
  // Si por la diferencia de zona la jornada ya cayó en un día anterior de Ecuador, la base lo rechazaría.
  const hoy = fechaLocal(ahora.getTime(), ZONA_ECUADOR);
  return new Date(fechaLocal(fin, ZONA_ECUADOR) < hoy ? porDefecto : fin).toISOString();
}

/** Semanas de lunes a domingo a partir de la semana de `desde`. */
export function semanasDesde(desde: string, cuantas: number): string[][] {
  const inicio = parseDia(desde);
  inicio.setDate(inicio.getDate() - ((inicio.getDay() + 6) % 7));
  return Array.from({ length: cuantas }, (_, s) =>
    Array.from({ length: 7 }, (_, i) => {
      const dia = new Date(inicio);
      dia.setDate(inicio.getDate() + s * 7 + i);
      return toDateInput(dia);
    }),
  );
}
