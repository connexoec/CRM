import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { repo } from '@/lib/data';
import { useAuth } from '@/hooks/useAuth';
import { avisosNavegadorDisponibles } from '@/hooks/useSistemasLive';
import { qk, useActividad, useHorarios, useOnboarding, useProfiles, useSesiones } from '@/hooks/useHub';
import { ROL_CORTO } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import {
  IDLE_MS,
  LATIDO_MS,
  ZONA_ECUADOR,
  areaDeAhora,
  areaEnCurso,
  avisosDeJornada,
  ciudadDeZona,
  fechaLocal,
  fmtHoraEn,
  horarioDePersona,
  periodoDeFecha,
  planDelDiaDePersona,
  registraJornada,
  sumarDias,
  zonaDePersona,
  type AvisoJornada,
  type DiaPlan,
  type HorarioDePersona,
  type HorarioEfectivo,
} from '@/lib/jornada';
import { rolesDe } from '@/lib/permissions';
import type { EstadoActividad, Profile, Rol, WorkSchedule, WorkSession } from '@/types/domain';

// ── Reloj ───────────────────────────────────────────────────────────────────

/** Un «ahora» que se renueva cada `cadaMs`: lo que depende de la hora (la jornada, el estado de hoy) se redibuja solo. */
export function useAhora(cadaMs = 30_000): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), cadaMs);
    return () => clearInterval(t);
  }, [cadaMs]);
  return ahora;
}

/** Instantes ISO que cubren de sobra los tramos de actividad de las jornadas cuyo día local cae entre `desde` y `hasta`. */
export function ventanaActividad(desde: string, hasta: string): { desde: string; hasta: string } {
  return {
    desde: new Date(Date.parse(`${sumarDias(desde, -1)}T00:00:00Z`)).toISOString(),
    hasta: new Date(Date.parse(`${sumarDias(hasta, 2)}T00:00:00Z`)).toISOString(),
  };
}

// ── Qué hace la persona con el Hub (para «activo» / «inactivo») ──────────────

const INTERACCION_KEY = 'connexo-hub:interaccion';
let ultimaInteraccion = Date.now();
let ultimaEscritura = 0;

/** Última vez que alguien tocó el Hub en cualquier pestaña (se comparte por `localStorage`). */
export function ultimaInteraccionMs(): number {
  let compartida = 0;
  try {
    compartida = Number(localStorage.getItem(INTERACCION_KEY)) || 0;
  } catch {
    /* almacenamiento bloqueado */
  }
  return Math.max(ultimaInteraccion, compartida);
}

function marcarInteraccion() {
  const t = Date.now();
  ultimaInteraccion = t;
  if (t - ultimaEscritura < 5_000) return; // no se escribe en cada movimiento del ratón
  ultimaEscritura = t;
  try {
    localStorage.setItem(INTERACCION_KEY, String(t));
  } catch {
    /* almacenamiento bloqueado */
  }
}

export const estadoActual = (ahora = Date.now()): EstadoActividad => (ahora - ultimaInteraccionMs() < IDLE_MS ? 'ACTIVO' : 'INACTIVO');

// ── La jornada de quien usa el Hub ──────────────────────────────────────────

export interface MiJornada {
  /** Esta cuenta marca jornada (no es Dirección General) y la función está disponible. */
  registra: boolean;
  listo: boolean;
  zona: string;
  hoy: string;
  ahora: number;
  /** El horario del mes de su área principal (o, si esa aún no tiene, el de la primera que tenga). */
  efectivo: HorarioEfectivo | null;
  /** El horario del mes de cada una de sus áreas (migración 0024). */
  horario: HorarioDePersona | null;
  /** Sus horarios guardados, de todas sus áreas. */
  horarios: WorkSchedule[];
  /** Lo que le toca hoy según su horario, sumando todas sus áreas (nulo si aún no tiene horario). */
  plan: DiaPlan | null;
  /** Las áreas que lleva: la principal primero. */
  areas: Rol[];
  /** En qué área toca trabajar ahora según su horario (la principal si no hay más). */
  areaAhora: Rol;
  /** El área cuyo tramo de horario está en curso ahora mismo (nulo si ahora no toca ninguna o solo lleva una). */
  areaEnCurso: Rol | null;
  /** En qué área está trabajando la jornada abierta (nulo si no hay una abierta). */
  areaAbierta: Rol | null;
  /** Jornada abierta ahora (de cualquier día: la vencida se cierra con el siguiente latido). */
  abierta: WorkSession | null;
  /** Jornadas de hoy, de la primera a la última. */
  sesionesHoy: WorkSession[];
  /** Cerró a mano hoy: no se vuelve a abrir sola. */
  cerroHoy: boolean;
}

export function useMiJornada(): MiJornada {
  const { profile } = useAuth();
  const ob = useOnboarding(profile?.id);
  const registra = registraJornada(profile) && ob.data?.disponible === true;
  const ahora = useAhora(30_000);
  const horarios = useHorarios(registra);
  const todos = horarios.data;
  const mios = useMemo(() => (todos ?? []).filter((h) => h.user_id === profile?.id), [todos, profile?.id]);
  const zona = profile && mios.length > 0 ? zonaDePersona(mios, profile) : ZONA_ECUADOR;
  const hoy = fechaLocal(ahora, zona);
  const desde = sumarDias(hoy, -2);
  const hasta = sumarDias(hoy, 1);
  const ses = useSesiones(desde, hasta, registra);

  const horario = useMemo(() => (profile ? horarioDePersona(mios, profile, periodoDeFecha(hoy)) : null), [mios, profile, hoy]);
  const efectivo = horario?.areas[0]?.horario ?? null;
  const plan = useMemo(() => (horario ? planDelDiaDePersona(horario, hoy) : null), [horario, hoy]);
  const areas = useMemo(() => rolesDe(profile), [profile]);
  const principal = profile?.rol_principal ?? 'SISTEMAS';
  // Se recalcula con cada «ahora» (cada 30 s): es lo que dice qué área le toca en este momento.
  const areaAhora = useMemo(() => areaDeAhora(horario, ahora, principal), [horario, ahora, principal]);
  const enCurso = useMemo(() => areaEnCurso(horario, ahora), [horario, ahora]);
  const suyas = useMemo(() => (ses.data ?? []).filter((s) => s.user_id === profile?.id), [ses.data, profile?.id]);
  const abierta = suyas.find((s) => !s.salida) ?? null;
  const sesionesHoy = useMemo(() => suyas.filter((s) => s.dia === hoy).sort((a, b) => a.entrada.localeCompare(b.entrada)), [suyas, hoy]);

  return {
    registra,
    listo: registra && horarios.isSuccess && ses.isSuccess,
    zona,
    hoy,
    ahora,
    efectivo,
    horario,
    horarios: mios,
    plan,
    areas,
    areaAhora,
    areaEnCurso: enCurso,
    areaAbierta: abierta ? (abierta.area ?? principal) : null,
    abierta,
    sesionesHoy,
    cerroHoy: sesionesHoy.some((s) => s.salida_origen === 'MANUAL'),
  };
}

/**
 * El motor de la jornada, montado una sola vez en el marco de la aplicación (`<JornadaRuntime />`):
 *  · la primera vez que se entra cada día de trabajo abre la jornada sola (entrada «AUTO»);
 *  · mientras está abierta manda un latido cada minuto diciendo si la persona usa el Hub (activo) o no (inactivo);
 *  · si el servidor cerró una jornada vencida (otro día, o 3 h sin señal) abre la de hoy.
 * En un día libre no abre nada sola: el botón de la barra permite abrirla a mano.
 */
export function useJornadaRuntime() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const mi = useMiJornada();
  const { registra, listo, zona, hoy, plan, abierta, areaAhora, areas } = mi;
  const intentado = useRef('');
  const planRef = useRef(plan);
  planRef.current = plan;
  const zonaRef = useRef(zona);
  zonaRef.current = zona;
  // Solo quien lleva varias áreas elige en cuál abre (el resto abre en la suya, como siempre).
  const areaRef = useRef<Rol | undefined>(undefined);
  areaRef.current = areas.length > 1 ? areaAhora : undefined;
  const hayAbierta = !!abierta;

  const refrescar = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['work-sessions'] });
    void qc.invalidateQueries({ queryKey: ['work-activity'] });
  }, [qc]);

  // Seguimiento de la actividad: cualquier gesto cuenta; sin gestos durante `IDLE_MS` la persona figura inactiva.
  useEffect(() => {
    if (!registra) return;
    marcarInteraccion();
    const eventos: (keyof WindowEventMap)[] = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll', 'focus'];
    for (const e of eventos) window.addEventListener(e, marcarInteraccion, { passive: true, capture: true });
    return () => {
      for (const e of eventos) window.removeEventListener(e, marcarInteraccion, { capture: true });
    };
  }, [registra]);

  // Primer ingreso del día → entrada automática (el servidor decide si corresponde: no reabre lo que la persona cerró).
  useEffect(() => {
    if (!listo || !profile) return;
    const clave = `${profile.id}|${hoy}`;
    if (intentado.current === clave) return;
    intentado.current = clave;
    if (hayAbierta || !plan?.trabaja) return; // ya hay una jornada, o hoy no toca
    repo
      .abrirJornada(zona, 'AUTO', areaRef.current)
      .then(refrescar)
      .catch(() => {
        intentado.current = ''; // sin red: se reintenta con el siguiente refresco
      });
  }, [listo, profile, hoy, hayAbierta, plan?.trabaja, zona, refrescar]);

  // Latidos mientras la jornada está abierta.
  const ultimoLatido = useRef<{ t: number; estado: EstadoActividad } | null>(null);
  useEffect(() => {
    if (!registra || !hayAbierta) {
      ultimoLatido.current = null;
      return;
    }
    let vivo = true;
    const enviar = async () => {
      const ahora = Date.now();
      const estado = estadoActual(ahora);
      ultimoLatido.current = { t: ahora, estado };
      try {
        const r = await repo.latido(estado);
        if (!vivo || r === 'OK') return;
        refrescar();
        // La jornada vencida se cerró en el servidor: si hoy toca trabajar, se abre la de hoy.
        if ((r === 'CERRADA_DIA' || r === 'CERRADA_SIN_SENAL') && planRef.current?.trabaja) {
          await repo.abrirJornada(zonaRef.current, 'AUTO', areaRef.current);
          refrescar();
        }
      } catch {
        /* sin red: el siguiente latido lo intenta de nuevo */
      }
    };
    void enviar();
    // Se revisa cada 15 s: se manda ya si cambió el estado, y si no, cada minuto.
    const t = setInterval(() => {
      const u = ultimoLatido.current;
      const ahora = Date.now();
      if (!u || estadoActual(ahora) !== u.estado || ahora - u.t >= LATIDO_MS - 5_000) void enviar();
    }, 15_000);
    // Al volver a la pestaña (o despertar el equipo) se avisa enseguida: así el hueco sin señal es lo más corto posible.
    const alVolver = () => {
      if (document.visibilityState === 'visible') void enviar();
    };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('online', alVolver);
    return () => {
      vivo = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('online', alVolver);
    };
  }, [registra, hayAbierta, refrescar]);
}

// ── Lo que ve Dirección General ─────────────────────────────────────────────

/** Jornadas y actividad de los últimos días (con margen por las zonas horarias): lo que alimenta «En vivo» y los avisos. */
export function useJornadasRecientes(enabled: boolean) {
  const ahora = useAhora(60_000);
  const hoy = fechaLocal(ahora, ZONA_ECUADOR);
  const desde = sumarDias(hoy, -2);
  const hasta = sumarDias(hoy, 1);
  const v = ventanaActividad(desde, hasta);
  const sesiones = useSesiones(desde, hasta, enabled, true);
  const actividad = useActividad(v.desde, v.hasta, enabled, true);
  return { sesiones, actividad, hoy, desde, hasta };
}

function textoAviso(a: AvisoJornada, p: Profile | undefined): { titulo: string; cuerpo: string; tipo: 'success' | 'info' | 'warning' } {
  const s = a.sesion;
  const nombre = p?.nombre ?? 'Alguien';
  const hora = (iso: string) => {
    const local = fmtHoraEn(iso, s.zona_horaria);
    if (s.zona_horaria === ZONA_ECUADOR) return local;
    return `${local} en ${ciudadDeZona(s.zona_horaria)} (${fmtHoraEn(iso, ZONA_ECUADOR)} en Ecuador)`;
  };
  if (a.tipo === 'CAMBIO_AREA') return { titulo: `${nombre} cambió de área`, cuerpo: `Ahora trabaja en ${s.area ? ROL_CORTO[s.area] : 'otra de sus áreas'} (a las ${hora(s.entrada)}).`, tipo: 'info' };
  if (a.tipo === 'ENTRADA') return { titulo: `${nombre} entró`, cuerpo: `Abrió su jornada a las ${hora(s.entrada)}.`, tipo: 'success' };
  if (a.tipo === 'SALIDA') {
    const nota = s.nota_cierre ? ` «${s.nota_cierre.length > 80 ? `${s.nota_cierre.slice(0, 77)}…` : s.nota_cierre}»` : '';
    return { titulo: `${nombre} cerró su jornada`, cuerpo: `Salió a las ${hora(s.salida!)}.${nota}`, tipo: 'info' };
  }
  return { titulo: `${nombre} se desconectó`, cuerpo: `Su jornada quedó cerrada sin avisar; la última señal fue a las ${hora(s.salida!)}.`, tipo: 'warning' };
}

/**
 * Escucha las jornadas del equipo (Supabase Realtime en producción; el emisor de la demo en modo demo), relee y
 * avisa a Dirección General de cada entrada y cada salida: aviso en pantalla y, con la pestaña oculta y el permiso
 * dado, del navegador. Solo corre con la cuenta del CEO.
 */
export function useJornadasLive() {
  const qc = useQueryClient();
  const { isCeo, profile } = useAuth();
  const perfiles = useProfiles();
  const { sesiones } = useJornadasRecientes(isCeo);
  const previa = useRef<WorkSession[] | undefined>(undefined);
  const perfilesRef = useRef<Profile[]>([]);
  perfilesRef.current = perfiles.data ?? [];

  useEffect(() => {
    previa.current = undefined;
  }, [profile?.id]);

  useEffect(() => {
    if (!isCeo) return;
    return repo.subscribeJornadas(() => {
      void qc.invalidateQueries({ queryKey: ['work-sessions'] });
      void qc.invalidateQueries({ queryKey: ['work-activity'] });
      void qc.invalidateQueries({ queryKey: qk.horarios });
    });
  }, [isCeo, qc]);

  useEffect(() => {
    const siguiente = sesiones.data;
    if (!siguiente || !isCeo) return;
    const avisos = avisosDeJornada(previa.current, siguiente, Date.now());
    previa.current = siguiente;
    for (const a of avisos) {
      const t = textoAviso(a, perfilesRef.current.find((p) => p.id === a.sesion.user_id));
      notify(`${t.titulo}. ${t.cuerpo}`, t.tipo);
      if (avisosNavegadorDisponibles() && Notification.permission === 'granted' && document.visibilityState === 'hidden') {
        try {
          new Notification(t.titulo, { body: t.cuerpo, tag: `${a.tipo}-${a.sesion.id}` });
        } catch {
          /* algunos navegadores móviles no permiten `new Notification` */
        }
      }
    }
  }, [sesiones.data, isCeo]);
}
