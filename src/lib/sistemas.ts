import { NIVELES_ERROR } from '@/types/domain';
import type {
  EstadoError,
  NewSysApp,
  NewSysErrorReport,
  NivelError,
  SysApp,
  SysAppPatch,
  SysError,
  SysErrorPatch,
  Task,
} from '@/types/domain';
import { parseDia, startOfDay } from '@/lib/format';
import { ESTADO_ERROR_LABEL } from '@/lib/labels';

/**
 * Reglas de Sistemas. Las que tocan al registro de errores (huella, agrupación, reapertura) y a sus estados
 * son las MISMAS que aplican las funciones y triggers de Postgres (supabase/migrations/0005_hub_sistemas.sql):
 * aquí sirven para pintar la interfaz y emular la base en modo demo; la barrera real es la base de datos.
 */

const DIA = 86_400_000;
const HORA = 3_600_000;

/** Texto opcional: vacío = nulo (como la normalización de los triggers). */
const limpio = (v: string | null | undefined): string | null => (v?.trim() ? v.trim() : null);

// ── Niveles y estados del error ─────────────────────────────────────────────

export const RANGO_NIVEL: Record<NivelError, number> = { AVISO: 0, ERROR: 1, CRITICO: 2 };

export const mayorNivel = (a: NivelError, b: NivelError): NivelError => (RANGO_NIVEL[b] > RANGO_NIVEL[a] ? b : a);

/** Sigue pendiente de resolver (alguien debe verlo o ya lo está atendiendo). */
export const esAbierto = (e: Pick<SysError, 'estado'>): boolean => e.estado === 'NUEVO' || e.estado === 'RECONOCIDO';

/** Error o crítico: lo que justifica avisar (un «aviso» es solo información). */
export const esGrave = (e: Pick<SysError, 'nivel'>): boolean => e.nivel !== 'AVISO';

/** Grave y nadie lo ha visto: lo que cuenta la insignia del menú. */
export const sinAtender = (e: Pick<SysError, 'nivel' | 'estado'>): boolean => e.estado === 'NUEVO' && esGrave(e);

export const contarSinAtender = (errores: Pick<SysError, 'nivel' | 'estado'>[]): number => errores.filter(sinAtender).length;

/** Un error que lleva más de este tiempo sin repetirse deja de contar para la salud de su aplicación. */
export const VENTANA_SALUD_HORAS = 24;

// ── Huella (agrupación) ─────────────────────────────────────────────────────

const RE_UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/**
 * Mensaje sin lo que cambia de una ocurrencia a otra (ids, números, direcciones hexadecimales): así
 * «No se pudo cargar el cliente 4821» y «…el cliente 77» son el mismo fallo. Espejo de `sys__normalizar`.
 */
export function normalizarMensaje(m: string): string {
  return m
    .toLowerCase()
    .replace(RE_UUID, '#')
    .replace(/0x[0-9a-f]+/g, '#')
    .replace(/[0-9]+/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

/** Hash de 53 bits (cyrb53): suficiente para agrupar en la demo. En Postgres la huella es un md5. */
function hash53(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

/** Identifica el fallo: aplicación + mensaje normalizado + origen. Espejo de `sys__huella`. */
export const huellaError = (appId: string, mensaje: string, origen?: string | null): string =>
  hash53(`${appId}|${normalizarMensaje(mensaje)}|${(origen ?? '').trim().toLowerCase()}`);

export const MAX_MENSAJE = 500;
export const MAX_DETALLE = 8000;
const MAX_CONTEXTO = 8000;

export function validarReporte(r: Pick<NewSysErrorReport, 'app_id' | 'mensaje' | 'nivel'>): string | null {
  if (!r.app_id) return 'Elige la aplicación donde ocurrió el error.';
  if (!r.mensaje?.trim()) return 'Describe el error en una línea.';
  if (!NIVELES_ERROR.includes(r.nivel)) return 'Elige la gravedad del error.';
  return null;
}

export interface ResultadoOcurrencia {
  error: SysError;
  /** Primera vez que se ve este fallo. */
  creado: boolean;
  /** Estaba resuelto y volvió a aparecer (regresión). */
  reabierto: boolean;
}

/**
 * Registra UNA ocurrencia: si ya existe un error con la misma huella suma una ocurrencia a esa fila (y, si
 * estaba resuelto, lo reabre como regresión); si no, crea la fila. Un error ignorado sigue ignorado. Nunca
 * rechaza por longitud: recorta, porque reportar un error no debe fallar. Espejo de `sys__registrar`.
 */
export function registrarOcurrencia(existentes: SysError[], r: NewSysErrorReport, ahora: Date, nuevoId: () => string): ResultadoOcurrencia {
  const mensaje = r.mensaje.trim().slice(0, MAX_MENSAJE);
  const origen = limpio(r.origen);
  const huella = huellaError(r.app_id, mensaje, origen);
  const iso = ahora.toISOString();
  const nivel: NivelError = NIVELES_ERROR.includes(r.nivel) ? r.nivel : 'ERROR';
  const detalle = limpio(r.detalle)?.slice(0, MAX_DETALLE) ?? null;
  const version = limpio(r.version);
  const contexto = r.contexto && JSON.stringify(r.contexto).length <= MAX_CONTEXTO ? r.contexto : {};

  const previo = existentes.find((e) => e.app_id === r.app_id && e.fingerprint === huella);
  if (!previo) {
    return {
      creado: true,
      reabierto: false,
      error: {
        id: nuevoId(),
        app_id: r.app_id,
        fingerprint: huella,
        nivel,
        mensaje,
        detalle,
        origen,
        version,
        contexto,
        ocurrencias: 1,
        regresiones: 0,
        primera_vez: iso,
        ultima_vez: iso,
        estado: 'NUEVO',
        atendido_por: null,
        atendido_en: null,
        nota_resolucion: null,
        task_id: null,
        creado_en: iso,
      },
    };
  }

  const reabre = previo.estado === 'RESUELTO';
  const error: SysError = {
    ...previo,
    nivel: mayorNivel(previo.nivel, nivel),
    detalle: detalle ?? previo.detalle,
    version: version ?? previo.version,
    contexto: Object.keys(contexto).length ? contexto : previo.contexto,
    ocurrencias: previo.ocurrencias + 1,
    ultima_vez: iso,
  };
  if (reabre) {
    error.estado = 'NUEVO';
    error.regresiones = previo.regresiones + 1;
    error.atendido_por = null;
    error.atendido_en = null;
    error.nota_resolucion = null;
  }
  return { error, creado: false, reabierto: reabre };
}

// ── Cambios de estado hechos por una persona ────────────────────────────────

/** Quién puede pasar a qué: resuelto e ignorado solo se reabren (vuelven a «Nuevo»). */
export const TRANSICIONES_ERROR: Record<EstadoError, EstadoError[]> = {
  NUEVO: ['RECONOCIDO', 'RESUELTO', 'IGNORADO'],
  RECONOCIDO: ['NUEVO', 'RESUELTO', 'IGNORADO'],
  RESUELTO: ['NUEVO'],
  IGNORADO: ['NUEVO'],
};

export type ResultadoCambioError = { error: string } | { error?: undefined; valor: SysError };

/**
 * Cambio que hace una persona sobre un error (espejo de `trg_sys_errors_guard`): solo `estado`,
 * `nota_resolucion` y `task_id`. Ignorar exige decir por qué es ruido; salir de «Nuevo» deja constancia de
 * quién lo atendió; volver a «Nuevo» limpia esa constancia y la nota.
 */
export function aplicarCambioError(actual: SysError, patch: SysErrorPatch, por: string, ahora: Date): ResultadoCambioError {
  const valor: SysError = { ...actual };
  const iso = ahora.toISOString();
  const nota = 'nota_resolucion' in patch ? limpio(patch.nota_resolucion) : undefined;

  if ('task_id' in patch) valor.task_id = patch.task_id ?? null;

  if (patch.estado && patch.estado !== actual.estado) {
    if (!TRANSICIONES_ERROR[actual.estado].includes(patch.estado)) {
      const cerrado = actual.estado === 'RESUELTO' || actual.estado === 'IGNORADO';
      return { error: `No se puede pasar de «${ESTADO_ERROR_LABEL[actual.estado]}» a «${ESTADO_ERROR_LABEL[patch.estado]}»${cerrado ? ': reábrelo primero' : ''}.` };
    }
    if (patch.estado === 'IGNORADO' && !(nota ?? limpio(actual.nota_resolucion))) {
      return { error: 'Para ignorar un error cuenta por qué es ruido: así nadie lo vuelve a investigar de cero.' };
    }
    valor.estado = patch.estado;
    if (patch.estado === 'NUEVO') {
      valor.atendido_por = null;
      valor.atendido_en = null;
      valor.nota_resolucion = null;
    } else {
      valor.atendido_por = por;
      valor.atendido_en = iso;
      if (nota !== undefined) valor.nota_resolucion = nota;
    }
  } else if (nota !== undefined) {
    if (actual.estado !== 'RESUELTO' && actual.estado !== 'IGNORADO') return { error: 'La nota de cierre se escribe al resolver o ignorar el error.' };
    if (actual.estado === 'IGNORADO' && !nota) return { error: 'Un error ignorado necesita su motivo.' };
    valor.nota_resolucion = nota;
  }
  return { valor };
}

// ── Aplicaciones y servicios ────────────────────────────────────────────────

const RE_URL = /^https?:\/\/[^\s]+$/i;
const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;

export function validarActivo(a: Partial<Pick<NewSysApp, 'nombre' | 'url' | 'vence_en'>>): string | null {
  if (!a.nombre?.trim()) return 'Ponle un nombre: es como lo vas a reconocer en alertas y calendario.';
  if (a.nombre.trim().length > 120) return 'El nombre es demasiado largo (máximo 120 caracteres).';
  const url = a.url?.trim();
  if (url && !RE_URL.test(url)) return 'La dirección debe empezar por http:// o https://.';
  if (a.vence_en && (!RE_DIA.test(a.vence_en) || Number.isNaN(Date.parse(a.vence_en)))) return 'La fecha de vencimiento no es válida.';
  return null;
}

/**
 * Aplica un cambio a una aplicación (espejo de `trg_sys_apps_guard`): textos vacíos → nulos; `estado_desde` lo
 * fija el servidor al cambiar de estado; volver a «Operativo» limpia el motivo.
 */
export function aplicarCambioActivo(actual: SysApp, patch: SysAppPatch, ahora: Date): SysApp {
  const iso = ahora.toISOString();
  const next: SysApp = { ...actual, ...patch };
  for (const k of ['descripcion', 'url', 'estado_nota', 'proveedor', 'stack', 'version', 'nota'] as const) {
    if (k in patch) next[k] = limpio(patch[k]);
  }
  if ('nombre' in patch && patch.nombre) next.nombre = patch.nombre.trim();
  if ('vence_en' in patch) next.vence_en = patch.vence_en || null;
  if ('responsable_id' in patch) next.responsable_id = patch.responsable_id || null;
  if (patch.estado && patch.estado !== actual.estado) {
    next.estado_desde = iso;
    if (patch.estado === 'OPERATIVO') next.estado_nota = null;
  }
  next.actualizado_en = iso;
  return next;
}

// ── Salud ───────────────────────────────────────────────────────────────────

export type NivelSalud = 'ok' | 'aviso' | 'falla' | 'mantenimiento';

export interface Salud {
  nivel: NivelSalud;
  etiqueta: string;
  /** Por qué: nota del estado o los errores recientes que lo explican. */
  motivo: string | null;
  /** Errores graves abiertos que se repitieron en la última ventana. */
  graves: number;
  criticos: number;
}

/** Errores abiertos y graves de una aplicación que ocurrieron hace poco. */
export function erroresRecientes(appId: string, errores: SysError[], ahora: Date = new Date()): SysError[] {
  const desde = ahora.getTime() - VENTANA_SALUD_HORAS * HORA;
  return errores.filter((e) => e.app_id === appId && esAbierto(e) && esGrave(e) && new Date(e.ultima_vez).getTime() >= desde);
}

/**
 * Salud de una aplicación: el estado que fijó Sistemas, endurecido por los errores graves abiertos de las
 * últimas 24 h. Una aplicación «operativa» con errores críticos recientes figura como con fallas.
 */
export function saludActivo(a: Pick<SysApp, 'id' | 'estado' | 'estado_nota'>, errores: SysError[], ahora: Date = new Date()): Salud {
  const rec = erroresRecientes(a.id, errores, ahora);
  const criticos = rec.filter((e) => e.nivel === 'CRITICO').length;
  const base = { graves: rec.length, criticos };
  if (a.estado === 'CAIDO') return { ...base, nivel: 'falla', etiqueta: 'Caído', motivo: a.estado_nota };
  if (a.estado === 'MANTENIMIENTO') return { ...base, nivel: 'mantenimiento', etiqueta: 'En mantenimiento', motivo: a.estado_nota };
  if (criticos > 0) return { ...base, nivel: 'falla', etiqueta: 'Con fallas', motivo: `${criticos} ${criticos === 1 ? 'error crítico abierto' : 'errores críticos abiertos'} en las últimas 24 h` };
  if (a.estado === 'DEGRADADO') return { ...base, nivel: 'aviso', etiqueta: 'Degradado', motivo: a.estado_nota };
  if (rec.length > 0) return { ...base, nivel: 'aviso', etiqueta: 'Con errores', motivo: `${rec.length} ${rec.length === 1 ? 'error abierto' : 'errores abiertos'} en las últimas 24 h` };
  return { ...base, nivel: 'ok', etiqueta: 'Operativo', motivo: null };
}

export const ORDEN_SALUD: Record<NivelSalud, number> = { falla: 0, aviso: 1, mantenimiento: 2, ok: 3 };

// ── Vencimientos ────────────────────────────────────────────────────────────

export const VENCE_URGENTE_DIAS = 7;
export const VENCE_AVISO_DIAS = 30;

/** Días hasta el vencimiento (negativo = ya venció). `null` si no hay fecha. */
export function diasParaVencer(vence: string | null | undefined, hoy: Date = new Date()): number | null {
  if (!vence) return null;
  return Math.round((parseDia(vence).getTime() - startOfDay(hoy).getTime()) / DIA);
}

export type NivelVencimiento = 'vencido' | 'urgente' | 'proximo' | 'ok';

export function nivelVencimiento(dias: number | null): NivelVencimiento | null {
  if (dias === null) return null;
  if (dias < 0) return 'vencido';
  if (dias <= VENCE_URGENTE_DIAS) return 'urgente';
  if (dias <= VENCE_AVISO_DIAS) return 'proximo';
  return 'ok';
}

export function textoVencimiento(dias: number | null): string {
  if (dias === null) return 'Sin vencimiento';
  if (dias < 0) return dias === -1 ? 'Venció ayer' : `Venció hace ${-dias} días`;
  if (dias === 0) return 'Vence hoy';
  if (dias === 1) return 'Vence mañana';
  return `Vence en ${dias} días`;
}

// ── Tareas de Sistemas ──────────────────────────────────────────────────────

export const tareaHecha = (t: Pick<Task, 'estado'>): boolean => t.estado === 'APROBADO';
export const tareaBloqueada = (t: Pick<Task, 'estado'>): boolean => t.estado === 'AJUSTES';

export function tareaVencida(t: Pick<Task, 'estado' | 'fecha_limite'>, ahora: Date = new Date()): boolean {
  return !tareaHecha(t) && !!t.fecha_limite && new Date(t.fecha_limite).getTime() < ahora.getTime();
}

// ── Avisos en vivo ──────────────────────────────────────────────────────────

export interface AvisoVivo {
  id: string;
  tipo: 'NUEVO' | 'REABIERTO' | 'RECURRENTE';
  error: SysError;
}

/**
 * Qué cambió entre dos lecturas de la lista de errores y merece avisar a Sistemas: un fallo nuevo, un fallo
 * que ya estaba resuelto y volvió, o uno abierto que se repite. Los ignorados nunca avisan. Con `prev`
 * indefinido (primera lectura) no avisa de nada: no se anuncia lo que ya estaba. Comparar listas (en vez de
 * escuchar cada evento) hace que sirva igual con Supabase Realtime, con la demo y con el sondeo de respaldo.
 */
export function avisosNuevos(prev: SysError[] | undefined, next: SysError[]): AvisoVivo[] {
  if (!prev) return [];
  const antes = new Map(prev.map((e) => [e.id, e]));
  const out: AvisoVivo[] = [];
  for (const e of next) {
    if (e.estado === 'IGNORADO') continue;
    const p = antes.get(e.id);
    if (!p) {
      out.push({ id: e.id, tipo: 'NUEVO', error: e });
    } else if (e.ocurrencias > p.ocurrencias) {
      if (p.estado === 'RESUELTO' && e.estado === 'NUEVO') out.push({ id: e.id, tipo: 'REABIERTO', error: e });
      else if (esAbierto(e)) out.push({ id: e.id, tipo: 'RECURRENTE', error: e });
    }
  }
  return out;
}

// ── Snippet de integración ──────────────────────────────────────────────────

/**
 * Código que una aplicación de Connexo pega para reportar errores al Hub. Usa la función `sys_reportar_error`
 * (se llama con la clave pública `anon` + el token propio de la aplicación; sin token válido no entra nada).
 */
export function snippetReporte(supabaseUrl: string, token: string): string {
  return `// Reporta un error al Hub de Connexo (área Sistemas). Pégalo una vez y llámalo desde los catch.
const HUB_URL = '${supabaseUrl}';
const HUB_KEY = '<ANON_KEY>'; // la misma clave pública (anon) del proyecto
const HUB_TOKEN = '${token}';

export async function reportarError(error, origen, nivel = 'ERROR') {
  try {
    await fetch(\`\${HUB_URL}/rest/v1/rpc/sys_reportar_error\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: HUB_KEY, Authorization: \`Bearer \${HUB_KEY}\` },
      body: JSON.stringify({
        p_token: HUB_TOKEN,
        p_nivel: nivel, // AVISO | ERROR | CRITICO
        p_mensaje: String(error?.message ?? error),
        p_detalle: error?.stack ?? null,
        p_origen: origen ?? null, // p. ej. 'POST /api/ventas'
        p_version: '1.0.0',
      }),
    });
  } catch {
    /* reportar un error nunca debe romper la aplicación */
  }
}`;
}
