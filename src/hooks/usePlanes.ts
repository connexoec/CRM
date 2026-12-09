import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { repo } from '@/lib/data';
import { notify } from '@/store/uiStore';
import { useAuth } from '@/hooks/useAuth';
import { qk } from '@/hooks/useHub';
import type { CalPlanItemPatch, CalPlanPatch, NewCalPlan, NewCalPlanItem } from '@/types/domain';

/**
 * Calendarios en preparación (migración 0011; «Mi espacio → Preparación», solo Dirección General). Las reglas viven en la base
 * (`trg_cal_planes_guard`, `trg_cal_plan_items_guard` y las funciones `plan_*`) y en `lib/planes.ts`; aquí solo las consultas y
 * las mutaciones.
 */

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
const onError = (e: unknown) => notify(errMsg(e), 'error');

/** Mientras haya uno programado se vuelve a leer cada 30 s: así se ve el paso a «Enviado» cuando sale (cron o demo) sin recargar. */
const SONDEO_PROGRAMADOS_MS = 30_000;

/** ¿Está aplicada la 0011? Si no, la pestaña explica qué falta en vez de fallar. */
export const usePlanesDisponible = (enabled = true) =>
  useQuery({ queryKey: qk.planesOk, queryFn: () => repo.planesDisponible(), staleTime: 5 * 60_000, enabled });

/** ¿Está la 0013? Sin ella no hay «Tarea o solo fecha»: todo llega al Calendario como antes. */
export const usePlanesCreanTareas = (enabled = true) =>
  useQuery({ queryKey: qk.planesTareas, queryFn: () => repo.planesCreanTareas(), staleTime: 5 * 60_000, enabled });

/** ¿Está la 0020? Sin ella, una actividad de Redes llega como evento y no hay «Publicación o solo fecha». */
export const usePlanesCreanPublicaciones = (enabled = true) =>
  useQuery({ queryKey: qk.planesPublicaciones, queryFn: () => repo.planesCreanPublicaciones(), staleTime: 5 * 60_000, enabled });

export function usePlanes(enabled = true) {
  const { profile } = useAuth();
  return useQuery({
    queryKey: [...qk.planes, profile?.id],
    queryFn: () => repo.listPlanes(),
    enabled: enabled && !!profile,
    refetchInterval: (q) => (q.state.data?.some((p) => p.estado === 'PROGRAMADO') && document.visibilityState === 'visible' ? SONDEO_PROGRAMADOS_MS : false),
  });
}

export function usePlanItems(enabled = true) {
  const { profile } = useAuth();
  return useQuery({ queryKey: [...qk.planItems, profile?.id], queryFn: () => repo.listPlanItems(), enabled: enabled && !!profile });
}

function useRefrescarPlanes() {
  const qc = useQueryClient();
  return (conCalendario = false) => {
    void qc.invalidateQueries({ queryKey: qk.planes });
    void qc.invalidateQueries({ queryKey: qk.planItems });
    if (conCalendario) {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: qk.posts });
      void qc.invalidateQueries({ queryKey: qk.access });
      void qc.invalidateQueries({ queryKey: qk.notificaciones });
    }
  };
}

export function useCrearPlan() {
  const refrescar = useRefrescarPlanes();
  return useMutation({ mutationFn: (input: NewCalPlan) => repo.createPlan(input), onError, onSuccess: () => refrescar() });
}

export function useActualizarPlan() {
  const refrescar = useRefrescarPlanes();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: CalPlanPatch }) => repo.updatePlan(id, patch),
    onError,
    onSuccess: () => refrescar(),
  });
}

export function useBorrarPlan() {
  const refrescar = useRefrescarPlanes();
  return useMutation({ mutationFn: (id: string) => repo.deletePlan(id), onError, onSuccess: () => refrescar() });
}

export function useCrearActividad() {
  const refrescar = useRefrescarPlanes();
  return useMutation({ mutationFn: (input: NewCalPlanItem) => repo.createPlanItem(input), onError, onSuccess: () => refrescar() });
}

export function useActualizarActividad() {
  const refrescar = useRefrescarPlanes();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: CalPlanItemPatch }) => repo.updatePlanItem(id, patch),
    onError,
    onSuccess: () => refrescar(),
  });
}

export function useBorrarActividad() {
  const refrescar = useRefrescarPlanes();
  return useMutation({ mutationFn: (id: string) => repo.deletePlanItem(id), onError, onSuccess: () => refrescar() });
}

export function useEnviarPlan() {
  const refrescar = useRefrescarPlanes();
  return useMutation({ mutationFn: (id: string) => repo.enviarPlan(id), onError, onSuccess: () => refrescar(true) });
}

export function useProgramarPlan() {
  const refrescar = useRefrescarPlanes();
  return useMutation({
    mutationFn: ({ id, cuando }: { id: string; cuando: string }) => repo.programarPlan(id, cuando),
    onError,
    onSuccess: () => refrescar(),
  });
}

export function useQuitarProgramacion() {
  const refrescar = useRefrescarPlanes();
  return useMutation({ mutationFn: (id: string) => repo.quitarProgramacionPlan(id), onError, onSuccess: () => refrescar() });
}

export function useRetirarPlan() {
  const refrescar = useRefrescarPlanes();
  return useMutation({ mutationFn: (id: string) => repo.retirarPlan(id), onError, onSuccess: () => refrescar(true) });
}
