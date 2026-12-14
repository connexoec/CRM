/**
 * Área SEO: el «Mapa de la web». Lógica pura, espejo de la migración 0022 (`seo_bloques`, `seo_enviar`, `seo_retirar`,
 * `seo_publicar`, `seo_disponibilidad`): si cambias una regla, cámbiala también allí y en `demoRepo.ts`.
 */
import { turnoDe, type EstadoDisponible, type Turno } from '@/lib/disponibilidad';
import { parseDia, toDateInput } from '@/lib/format';
import { fechaLocal, localAUtc, ZONA_ECUADOR } from '@/lib/jornada';
import { canDo } from '@/lib/permissions';
import type {
  ModulePermission,
  Profile,
  Prioridad,
  SeoBloque,
  SeoCampo,
  SeoDisponibilidad,
  SeoPersona,
  SeoRol,
  SeoTipoBloque,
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

/** Las páginas conocidas y, además, cualquier otra que ya tenga bloques. */
export function paginasDe(bloques: Pick<SeoBloque, 'pagina'>[]): { ruta: string; nombre: string }[] {
  const extra = [...new Set(bloques.map((b) => b.pagina))].filter((r) => !PAGINAS_WEB.some((p) => p.ruta === r)).sort();
  return [...PAGINAS_WEB, ...extra.map((ruta) => ({ ruta, nombre: ruta }))];
}

export const bloquesDePagina = (bloques: SeoBloque[], pagina: string): SeoBloque[] =>
  bloques.filter((b) => b.pagina === pagina).sort((a, b) => a.orden - b.orden || a.creado_en.localeCompare(b.creado_en));

/** Un bloque nuevo va al final de su página. */
export const siguienteOrden = (bloques: Pick<SeoBloque, 'pagina' | 'orden'>[], pagina: string): number =>
  Math.max(0, ...bloques.filter((b) => b.pagina === pagina).map((b) => b.orden)) + 10;

// ── Campos y cambios ────────────────────────────────────────────────────────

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
};

export const TIPO_BLOQUE_LABEL: Record<SeoTipoBloque, string> = {
  PORTADA: 'Portada',
  TEXTO: 'Texto',
  TARJETAS: 'Tarjetas',
  LISTA: 'Lista',
  BANDA: 'Banda con botón',
  PIE: 'Pie de página',
  GOOGLE: 'Resultado en Google',
};

/** Los campos con los que arranca un bloque creado desde cero, según su tipo. */
export const PLANTILLA_BLOQUE: Record<SeoTipoBloque, SeoRol[]> = {
  PORTADA: ['ETIQUETA', 'TITULO', 'PARRAFO', 'BOTON'],
  TEXTO: ['TITULO', 'PARRAFO'],
  TARJETAS: ['TITULO', 'TARJETA_TITULO', 'TARJETA_TEXTO', 'TARJETA_TITULO', 'TARJETA_TEXTO'],
  LISTA: ['TITULO', 'ITEM', 'ITEM', 'ITEM'],
  BANDA: ['TITULO', 'PARRAFO', 'BOTON'],
  PIE: ['PARRAFO', 'ENLACE', 'ENLACE'],
  GOOGLE: ['META_TITULO', 'META_DESCRIPCION'],
};

export function camposDePlantilla(tipo: SeoTipoBloque): SeoCampo[] {
  let grupo = 0;
  return PLANTILLA_BLOQUE[tipo].map((rol, i) => {
    if (rol === 'TARJETA_TITULO') grupo += 1;
    const deTarjeta = rol === 'TARJETA_TITULO' || rol === 'TARJETA_TEXTO';
    return { id: `c${i + 1}`, rol, actual: '', nuevo: null, ...(deTarjeta ? { grupo } : {}) };
  });
}

/** Un identificador que no choque con los que ya tiene el bloque. */
export function nuevoCampoId(campos: Pick<SeoCampo, 'id'>[]): string {
  const usados = new Set(campos.map((c) => c.id));
  let n = campos.length + 1;
  while (usados.has(`c${n}`)) n += 1;
  return `c${n}`;
}

export const LIMITE_TEXTO = 2000;
export const LIMITE_COMENTARIO = 4000;
export const LIMITE_CAMPOS = 60;
/** Donde Google suele cortar. */
export const META_TITULO_MAX = 60;
export const META_DESCRIPCION_MAX = 160;

export const limiteDeGoogle = (rol: SeoRol): number | null =>
  rol === 'META_TITULO' ? META_TITULO_MAX : rol === 'META_DESCRIPCION' ? META_DESCRIPCION_MAX : null;

export const cambia = (c: Pick<SeoCampo, 'actual' | 'nuevo'>): boolean => c.nuevo != null && c.nuevo !== c.actual;

export const camposCambiados = (b: Pick<SeoBloque, 'campos'>): SeoCampo[] => b.campos.filter(cambia);

export const tieneCambios = (b: Pick<SeoBloque, 'campos' | 'comentario'>): boolean => b.comentario.trim() !== '' || b.campos.some(cambia);

/** El texto que se vería en la web con los cambios puestos. */
export const textoFinal = (c: Pick<SeoCampo, 'actual' | 'nuevo'>): string => c.nuevo ?? c.actual;

/**
 * Antes de guardar: un «nuevo» vacío o igual al actual es «no cambia». Las filas vacías se conservan (una sección nueva nace con
 * sus huecos para ir llenándolos); quien no las quiera las quita con su botón.
 */
export function sanearCampos(campos: SeoCampo[]): SeoCampo[] {
  return campos.map((c) => {
    const actual = c.actual.trim();
    const nuevo = c.nuevo?.trim() ?? '';
    return { ...c, actual, nuevo: nuevo && nuevo !== actual ? nuevo : null };
  });
}

export function validarBloque(b: { pagina: string; nombre: string; campos: SeoCampo[]; comentario: string }): string | null {
  if (!b.nombre.trim()) return 'Ponle un nombre al bloque.';
  if (b.nombre.trim().length > 120) return 'El nombre es muy largo (máximo 120 caracteres).';
  if (!rutaValida(b.pagina)) return 'La ruta de la página debe empezar con «/» y usar solo minúsculas, números y guiones.';
  if (b.campos.length > LIMITE_CAMPOS) return `Un bloque admite hasta ${LIMITE_CAMPOS} textos.`;
  if (b.campos.some((c) => c.actual.length > LIMITE_TEXTO || (c.nuevo?.length ?? 0) > LIMITE_TEXTO)) {
    return `Cada texto admite hasta ${LIMITE_TEXTO} caracteres.`;
  }
  if (b.comentario.length > LIMITE_COMENTARIO) return `El comentario admite hasta ${LIMITE_COMENTARIO} caracteres.`;
  return null;
}

// ── Estado de un bloque ─────────────────────────────────────────────────────

export type EstadoBloque = 'SIN_CAMBIOS' | 'BORRADOR' | 'ENVIADO' | 'EN_CURSO' | 'APLICADO';

export const ESTADO_BLOQUE_LABEL: Record<EstadoBloque, string> = {
  SIN_CAMBIOS: 'Sin cambios',
  BORRADOR: 'Cambios sin enviar',
  ENVIADO: 'Enviado a Sistemas',
  EN_CURSO: 'Sistemas lo está haciendo',
  APLICADO: 'Aplicado, por publicar',
};

/** `tarea` es la de `task_id`; si no se ha podido leer, se da por enviada. */
export function estadoDelBloque(b: Pick<SeoBloque, 'task_id' | 'campos' | 'comentario'>, tarea?: Pick<Task, 'estado'> | null): EstadoBloque {
  if (b.task_id) {
    if (tarea?.estado === 'APROBADO') return 'APLICADO';
    return tarea && tarea.estado !== 'PENDIENTE' ? 'EN_CURSO' : 'ENVIADO';
  }
  return tieneCambios(b) ? 'BORRADOR' : 'SIN_CAMBIOS';
}

/** Mientras la tarea de Sistemas está abierta, los textos no se tocan. */
export const tareaAbierta = (tarea: Pick<Task, 'estado'> | null | undefined): boolean => !!tarea && tarea.estado !== 'APROBADO';

export const bloqueCongelado = (b: Pick<SeoBloque, 'task_id'>, tarea?: Pick<Task, 'estado'> | null): boolean =>
  !!b.task_id && (tarea ? tarea.estado !== 'APROBADO' : true);

/** Retirar un envío: solo si Sistemas no ha empezado ni se ha comentado. */
export function puedeRetirar(tarea: Pick<Task, 'estado'> | null | undefined, comentarios: number): string | null {
  if (!tarea) return 'Ese bloque no está enviado.';
  if (tarea.estado === 'APROBADO') return 'Sistemas ya lo aplicó: márcalo como publicado.';
  if (tarea.estado !== 'PENDIENTE' || comentarios > 0) {
    return 'Sistemas ya empezó o hay comentarios en la tarea: coméntalo ahí en lugar de retirarlo.';
  }
  return null;
}

/** Al publicar, lo nuevo pasa a ser lo actual. */
export const camposPublicados = (campos: SeoCampo[]): SeoCampo[] =>
  campos.map((c) => (c.nuevo != null ? { ...c, actual: c.nuevo, nuevo: null } : c));

// ── La tarea que recibe Sistemas ────────────────────────────────────────────

export const tituloDeEnvio = (b: Pick<SeoBloque, 'nombre' | 'pagina'>): string =>
  `SEO · ${b.nombre} (${nombreDePagina(b.pagina)})`.slice(0, 200);

export function descripcionDeEnvio(b: Pick<SeoBloque, 'nombre' | 'pagina' | 'campos' | 'comentario'>, nota: string): string {
  const cambios = camposCambiados(b)
    .map((c) => `• ${ROL_CAMPO_LABEL[c.rol]}:\n   Antes: ${c.actual || '(vacío)'}\n   Ahora: ${c.nuevo || '(quitar)'}`)
    .join('\n\n');
  return [
    `Cambios de texto en la web: ${nombreDePagina(b.pagina)} (${b.pagina}), bloque «${b.nombre}».`,
    cambios || null,
    b.comentario.trim() ? `Comentario: ${b.comentario.trim()}` : null,
    nota.trim() ? `Nota: ${nota.trim()}` : null,
  ]
    .filter((x): x is string => x !== null)
    .join('\n\n')
    .slice(0, 20_000);
}

/** Los mismos rechazos que `seo_enviar`, para la demo y para avisar antes de enviar. */
export function validarEnvio(
  b: Pick<SeoBloque, 'campos' | 'comentario'>,
  tarea: Pick<Task, 'estado'> | null | undefined,
  envio: { responsable_id: string | null; fecha_limite: string; prioridad: Prioridad; nota: string },
  aCargo: string[],
  ahora = new Date(),
): string | null {
  if (tareaAbierta(tarea)) return 'Este bloque ya está enviado a Sistemas.';
  if (!tieneCambios(b)) return 'Escribe qué textos van a cambiar (o un comentario) antes de enviarlo.';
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
  return p.rol_principal === 'SISTEMAS' || canDo(p, perms, 'SISTEMAS', 'editar');
}

const comoHorarios = (p: SeoPersona): WorkSchedule[] =>
  p.horarios.map((h) => ({ ...h, id: `${h.user_id}:${h.periodo}`, cambios: 0, creado_en: '', actualizado_en: '' }));

export const turnoDePersona = (p: SeoPersona, fecha: string): Turno => turnoDe(comoHorarios(p), p.id, fecha);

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
