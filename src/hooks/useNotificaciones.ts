import { useEffect, useMemo, useRef } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { repo } from '@/lib/data';
import { notify } from '@/store/uiStore';
import { useAuth } from '@/hooks/useAuth';
import { qk, useProfiles } from '@/hooks/useHub';
import { avisosNuevos, contarSinLeer, textoAviso } from '@/lib/notificaciones';
import type { Notificacion, Profile } from '@/types/domain';

/**
 * La campana. Los avisos los crea la base (triggers de la migración 0009) y cada persona solo ve los suyos; aquí está la
 * lectura, las marcas de «leído» y la escucha en tiempo real. Las reglas de quién recibe qué: `lib/notificaciones.ts`.
 */

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
const onError = (e: unknown) => notify(errMsg(e), 'error');

/** ¿Está aplicada la migración 0009? Si no, no hay campana y nadie queda bloqueado. */
export const useNotificacionesDisponible = () =>
  useQuery({ queryKey: qk.notifOk, queryFn: () => repo.notificacionesDisponible(), staleTime: 5 * 60_000 });

/**
 * Mis avisos. Con `sondear` (por defecto) se vuelve a leer cada minuto con la pestaña visible, como respaldo del tiempo real;
 * quien solo necesita saber si algo está pendiente (un cajón que se abre) pasa `false` para no sumar relojes.
 */
export function useNotificaciones(sondear = true) {
  const { profile } = useAuth();
  const disponibleQ = useNotificacionesDisponible();
  const disponible = disponibleQ.data === true;
  const habilitado = disponible && !!profile;
  // La clave lleva a la persona: al cambiar de usuario (modo demo) no se arrastra la campana de la anterior.
  const q = useQuery({
    queryKey: [...qk.notificaciones, profile?.id ?? '-'],
    queryFn: () => repo.listNotificaciones(),
    enabled: habilitado,
    refetchInterval: habilitado && sondear ? 60_000 : false,
  });
  const avisos = useMemo(() => q.data ?? [], [q.data]);
  const sinLeer = useMemo(() => contarSinLeer(avisos), [avisos]);
  return { disponible, cargando: disponibleQ.isLoading || (habilitado && q.isLoading), avisos, sinLeer, datos: q.data };
}

/** Cambia la caché de la campana al instante (marcar como leído se siente inmediato). */
function parchar(qc: QueryClient, f: (lista: Notificacion[]) => Notificacion[]) {
  qc.setQueriesData<Notificacion[]>({ queryKey: qk.notificaciones }, (old) => (old ? f(old) : old));
}

const releer = (qc: QueryClient) => void qc.invalidateQueries({ queryKey: qk.notificaciones });

export function useMarcarNotificaciones() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, leida }: { ids: string[]; leida: boolean }) => repo.marcarNotificaciones(ids, leida),
    onMutate: ({ ids, leida }) => {
      const ahora = new Date().toISOString();
      parchar(qc, (l) => l.map((n) => (ids.includes(n.id) ? { ...n, leido_en: leida ? (n.leido_en ?? ahora) : null } : n)));
    },
    onError,
    onSettled: () => releer(qc),
  });
}

export function useMarcarTodasLeidas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => repo.marcarTodasLeidas(),
    onMutate: () => {
      const ahora = new Date().toISOString();
      parchar(qc, (l) => l.map((n) => (n.leido_en ? n : { ...n, leido_en: ahora })));
    },
    onError,
    onSettled: () => releer(qc),
  });
}

export function useEliminarNotificacion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.eliminarNotificacion(id),
    onMutate: (id) => parchar(qc, (l) => l.filter((n) => n.id !== id)),
    onError,
    onSettled: () => releer(qc),
  });
}

/**
 * Al abrir una tarea (desde donde sea: el tablero, un enlace, la campana) sus avisos pendientes pasan a leídos, para que
 * la campana no siga diciendo «nuevo» de algo que ya se está viendo. Silencioso.
 */
export function useLeerAvisosDe(entidadId: string | null | undefined) {
  const qc = useQueryClient();
  const { avisos } = useNotificaciones(false);
  const pendiente = !!entidadId && avisos.some((n) => n.entidad_id === entidadId && !n.leido_en);
  const marcar = useMutation({
    mutationFn: (id: string) => repo.marcarNotificacionesDeEntidad(id),
    onMutate: (id) => {
      const ahora = new Date().toISOString();
      parchar(qc, (l) => l.map((n) => (n.entidad_id === id && !n.leido_en ? { ...n, leido_en: ahora } : n)));
    },
    onSettled: () => releer(qc),
  });
  const { mutate } = marcar;
  useEffect(() => {
    if (pendiente && entidadId) mutate(entidadId);
  }, [pendiente, entidadId, mutate]);
}

// ── Avisos del navegador ────────────────────────────────────────────────────

export const avisosNavegadorDisponibles = (): boolean => typeof Notification !== 'undefined';

export async function pedirAvisosNavegador(): Promise<NotificationPermission | 'no-disponible'> {
  if (!avisosNavegadorDisponibles()) return 'no-disponible';
  return Notification.requestPermission();
}

/** Más de esto de golpe se resume en un solo aviso: una ráfaga no debe tapar la pantalla. */
const MAX_AVISOS_A_LA_VEZ = 3;

/**
 * Mantiene viva la campana desde cualquier pantalla: escucha el canal en tiempo real (Supabase Realtime en producción; el
 * emisor local en la demo), vuelve a leer y compara con la lectura anterior. De lo que llegó, avisa con un toast y, si la
 * pestaña está oculta y la persona lo permitió, con una notificación del navegador. También pone la cifra en el título de
 * la pestaña. Va montado una sola vez (`<NotificacionesLive />`).
 */
export function useNotificacionesLive() {
  const { profile } = useAuth();
  const qc = useQueryClient();
  const { disponible, sinLeer, datos } = useNotificaciones();
  const perfilesRef = useRef<Profile[]>([]);
  const previa = useRef<Notificacion[] | undefined>(undefined);

  // Para armar los textos hace falta saber quién es quién (se lee una vez y se comparte con el resto de la app).
  const { data: perfiles } = useProfiles();
  perfilesRef.current = perfiles ?? [];

  // Otra persona: no se arrastra la lectura anterior ni se anuncia lo que ya estaba.
  useEffect(() => {
    previa.current = undefined;
  }, [profile?.id]);

  // El canal solo dice «algo cambió»: se vuelve a leer y se compara.
  useEffect(() => {
    if (!disponible || !profile) return;
    return repo.subscribeNotificaciones(() => releer(qc));
  }, [disponible, profile, qc]);

  useEffect(() => {
    if (!datos) return;
    const nuevos = avisosNuevos(previa.current, datos, Date.now());
    previa.current = datos;
    if (nuevos.length === 0) return;
    // Un calendario recién cargado: lo que ya está abierto en el Calendario se pone al día solo.
    if (nuevos.some((n) => n.tipo === 'CALENDARIO_CARGADO')) {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.access });
    }
    // Dirección movió una fecha: el tablero, el Calendario y «Mi espacio» abiertos la muestran sin recargar.
    if (nuevos.some((n) => n.tipo === 'FECHA_CAMBIADA')) {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: qk.miTareas });
    }
    const ocultaPestana = document.visibilityState === 'hidden';
    const permitido = avisosNavegadorDisponibles() && Notification.permission === 'granted';
    if (nuevos.length > MAX_AVISOS_A_LA_VEZ) {
      notify(`Tienes ${nuevos.length} avisos nuevos. Míralos en la campana.`, 'info');
    } else {
      for (const n of nuevos) {
        const t = textoAviso(n, perfilesRef.current);
        notify(`${t.titulo}: ${t.detalle}`, 'info');
      }
    }
    if (ocultaPestana && permitido) {
      for (const n of nuevos.slice(0, MAX_AVISOS_A_LA_VEZ)) {
        const t = textoAviso(n, perfilesRef.current);
        try {
          const aviso = new Notification(t.titulo, { body: t.extracto ? `${t.detalle} — ${t.extracto}` : t.detalle, tag: n.id });
          aviso.onclick = () => window.focus();
        } catch {
          /* algunos navegadores móviles no permiten `new Notification` */
        }
      }
    }
  }, [datos, qc]);

  // «(3) Connexo Hub»: se ve aunque la pestaña esté al fondo.
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, '');
    document.title = sinLeer > 0 ? `(${sinLeer > 99 ? '99+' : sinLeer}) ${base}` : base;
    return () => {
      document.title = base;
    };
  }, [sinLeer]);
}
