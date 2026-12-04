import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { repo, isDemo } from '@/lib/data';
import { useAuth } from '@/hooks/useAuth';
import { qk, useSysApps, useSysErrors } from '@/hooks/useHub';
import { avisosNuevos, contarSinAtender, type AvisoVivo } from '@/lib/sistemas';
import { NIVEL_ERROR_LABEL } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import type { SysApp } from '@/types/domain';

/** Un error abierto que se repite avisa como máximo una vez cada tanto: si no, un fallo en bucle ahoga la pantalla. */
const ENFRIAMIENTO_MS = 5 * 60_000;

// ── Simulación automática (solo demo) ───────────────────────────────────────

const SIM_KEY = 'connexo-hub:sys-sim';
const SIM_EVENT = 'connexo-hub:sys-sim-change';

export const simulacionActiva = (): boolean => localStorage.getItem(SIM_KEY) === '1';

export function setSimulacionActiva(on: boolean) {
  if (on) localStorage.setItem(SIM_KEY, '1');
  else localStorage.removeItem(SIM_KEY);
  window.dispatchEvent(new Event(SIM_EVENT));
}

export function useSimulacion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener(SIM_EVENT, cb);
      window.addEventListener('storage', cb);
      return () => {
        window.removeEventListener(SIM_EVENT, cb);
        window.removeEventListener('storage', cb);
      };
    },
    simulacionActiva,
    () => false,
  );
}

// ── Avisos del navegador ────────────────────────────────────────────────────

export const avisosNavegadorDisponibles = (): boolean => typeof Notification !== 'undefined';

export async function pedirAvisosNavegador(): Promise<NotificationPermission | 'no-disponible'> {
  if (!avisosNavegadorDisponibles()) return 'no-disponible';
  return Notification.requestPermission();
}

function textoAviso(a: AvisoVivo, app: SysApp | undefined): { titulo: string; cuerpo: string } {
  const e = a.error;
  const donde = app?.nombre ?? 'una aplicación';
  const gravedad = NIVEL_ERROR_LABEL[e.nivel].toLowerCase();
  const msg = e.mensaje.length > 110 ? `${e.mensaje.slice(0, 107)}…` : e.mensaje;
  if (a.tipo === 'REABIERTO') return { titulo: `Regresión en ${donde}`, cuerpo: `Volvió a ocurrir (${gravedad}): ${msg}` };
  if (a.tipo === 'RECURRENTE') return { titulo: `Se repite en ${donde}`, cuerpo: `${e.ocurrencias} veces (${gravedad}): ${msg}` };
  return { titulo: `${e.nivel === 'CRITICO' ? 'Error crítico' : 'Error'} en ${donde}`, cuerpo: msg };
}

/**
 * Escucha los cambios de Sistemas (Supabase Realtime en producción; el emisor de la demo en modo demo),
 * relee la lista de errores y avisa de lo que importa: errores nuevos, regresiones y errores que se repiten.
 * Va montado una sola vez en el marco de la aplicación (`<SistemasLive />`), para avisar desde cualquier pantalla.
 */
export function useSistemasLive() {
  const { can, profile } = useAuth();
  const ver = can('SISTEMAS', 'ver');
  const qc = useQueryClient();
  const errores = useSysErrors(ver);
  const apps = useSysApps(ver);
  const previa = useRef<ReturnType<typeof useSysErrors>['data']>(undefined);
  const ultimoAviso = useRef(new Map<string, number>());
  const appsRef = useRef<SysApp[]>([]);
  appsRef.current = apps.data ?? [];

  // Al cambiar de persona (o perder el acceso) no se arrastra la lectura anterior: no se anuncia lo que ya estaba.
  useEffect(() => {
    previa.current = undefined;
    ultimoAviso.current.clear();
  }, [profile?.id, ver]);

  // El canal en tiempo real solo dice «algo cambió»: se vuelve a leer y se compara.
  useEffect(() => {
    if (!ver) return;
    return repo.subscribeSistemas(() => {
      void qc.invalidateQueries({ queryKey: qk.sysErrors });
      void qc.invalidateQueries({ queryKey: qk.sysApps });
    });
  }, [ver, qc]);

  useEffect(() => {
    const siguiente = errores.data;
    if (!siguiente) return;
    const avisos = avisosNuevos(previa.current, siguiente);
    previa.current = siguiente;
    const ahora = Date.now();
    for (const a of avisos) {
      const e = a.error;
      if (e.nivel === 'AVISO') continue; // los avisos informativos no interrumpen: se ven en la lista
      if (a.tipo === 'RECURRENTE') {
        const ultimo = ultimoAviso.current.get(e.id) ?? 0;
        if (ahora - ultimo < ENFRIAMIENTO_MS) continue;
      }
      ultimoAviso.current.set(e.id, ahora);
      const t = textoAviso(a, appsRef.current.find((x) => x.id === e.app_id));
      notify(`${t.titulo}: ${t.cuerpo}`, e.nivel === 'CRITICO' ? 'error' : 'warning');
      // Con otra pestaña al frente el toast no se ve: se avisa también desde el navegador (si la persona lo permitió).
      if (avisosNavegadorDisponibles() && Notification.permission === 'granted' && document.visibilityState === 'hidden') {
        try {
          new Notification(t.titulo, { body: t.cuerpo, tag: e.id });
        } catch {
          /* algunos navegadores móviles no permiten `new Notification` */
        }
      }
    }
  }, [errores.data]);

  // Demo: simulación automática de errores entrantes, para ver el aviso en vivo sin conectar nada.
  const simula = useSimulacion();
  useEffect(() => {
    if (!isDemo || !ver || !simula || !repo.simulateSysError) return;
    let parar = false;
    let t: ReturnType<typeof setTimeout>;
    const siguiente = () => {
      t = setTimeout(
        () => {
          if (parar) return;
          repo.simulateSysError?.().catch(() => undefined);
          siguiente();
        },
        15_000 + Math.random() * 20_000,
      );
    };
    siguiente();
    return () => {
      parar = true;
      clearTimeout(t);
    };
  }, [ver, simula]);
}

/** Errores graves que nadie ha visto: la cifra de la insignia del menú. */
export function useSinAtender(): number {
  const { can } = useAuth();
  const { data } = useSysErrors(can('SISTEMAS', 'ver'));
  return data ? contarSinAtender(data) : 0;
}
