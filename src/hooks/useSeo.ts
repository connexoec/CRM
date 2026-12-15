import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { repo } from '@/lib/data';
import { notify } from '@/store/uiStore';
import type { ItemChecklist, NewSeoBloque, SeoBloque, SeoBloquePatch, SeoEnvio } from '@/types/domain';

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
const onError = (e: unknown) => notify(errMsg(e), 'error');

export const seoKeys = {
  disponible: ['seo-ok'] as const,
  bloques: ['seo-bloques'] as const,
  disponibilidad: (desde: string, hasta: string) => ['seo-disponibilidad', desde, hasta] as const,
};

export const useSeoDisponible = (enabled = true) =>
  useQuery({ queryKey: seoKeys.disponible, queryFn: () => repo.seoDisponible(), staleTime: 5 * 60_000, enabled });

export const useSeoBloques = (enabled = true) => useQuery({ queryKey: seoKeys.bloques, queryFn: () => repo.listSeoBloques(), enabled });

export const useSeoDisponibilidad = (desde: string, hasta: string, enabled: boolean) =>
  useQuery({ queryKey: seoKeys.disponibilidad(desde, hasta), queryFn: () => repo.seoDisponibilidad(desde, hasta), enabled });

/** Cambia el plan: relee los trabajos y, si tocó Sistemas, las tareas. */
function useCambioSeo<A, R>(fn: (args: A) => Promise<R>, tareas = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onError,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: seoKeys.bloques });
      if (tareas) {
        void qc.invalidateQueries({ queryKey: ['tasks'] });
        void qc.invalidateQueries({ queryKey: ['seo-disponibilidad'] });
      }
    },
  });
}

export const useCrearSeoBloque = () => useCambioSeo((input: NewSeoBloque) => repo.createSeoBloque(input));
export const useActualizarSeoBloque = () => useCambioSeo(({ id, patch }: { id: string; patch: SeoBloquePatch }) => repo.updateSeoBloque(id, patch));
/** Marcar o anotar un paso se ve al instante y se guarda solo. */
export function useGuardarPasos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, pasos }: { id: string; pasos: ItemChecklist[] }) => repo.updateSeoBloque(id, { pasos }),
    onMutate: async ({ id, pasos }) => {
      await qc.cancelQueries({ queryKey: seoKeys.bloques });
      const previo = qc.getQueryData<SeoBloque[]>(seoKeys.bloques);
      qc.setQueryData<SeoBloque[]>(seoKeys.bloques, (v) => v?.map((b) => (b.id === id ? { ...b, pasos } : b)));
      return { previo };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.previo) qc.setQueryData(seoKeys.bloques, ctx.previo);
      onError(e);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: seoKeys.bloques }),
  });
}

export const useBorrarSeoBloque = () => useCambioSeo((id: string) => repo.deleteSeoBloque(id), true);
export const useEnviarSeo = () => useCambioSeo(({ id, envio }: { id: string; envio: SeoEnvio }) => repo.enviarSeoBloque(id, envio), true);
export const useRetirarSeo = () => useCambioSeo((id: string) => repo.retirarSeoBloque(id), true);
export const usePublicarSeo = () => useCambioSeo((id: string) => repo.publicarSeoBloque(id), true);
