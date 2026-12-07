import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { repo } from '@/lib/data';
import { qk } from '@/hooks/useHub';
import { notify } from '@/store/uiStore';
import type { ContenidoInforme, NuevoPedido } from '@/types/domain';

/**
 * Pedidos de Dirección (órdenes e informes a las áreas). Las reglas viven en la base (migración 0016) y se espejan en
 * `lib/pedidos.ts`; aquí solo está la lectura y las mutaciones. Las tareas de cada pedido son las de «Mi espacio».
 */

const onError = (e: unknown) => notify(e instanceof Error ? e.message : 'Algo salió mal. Inténtalo de nuevo.', 'error');

/** ¿Está aplicada la 0016? Sin ella no se puede pedir nada y la pantalla lo explica. */
export const usePedidosDisponibles = (enabled = true) =>
  useQuery({ queryKey: qk.pedidosOk, queryFn: () => repo.pedidosDisponibles(), staleTime: 5 * 60_000, enabled });

export const usePedidosProgramados = (enabled = true) => useQuery({ queryKey: qk.pedidos, queryFn: () => repo.listPedidosProgramados(), enabled });

/**
 * Lo escrito que puedo ver. Se relee cada minuto para que una entrega aparezca sin recargar. Con `alDia` además se relee al montar: lo usa
 * el formulario, que no debe arrancar con una copia vieja del borrador (la pisaría al guardar).
 */
export const useInformesEscritos = (enabled = true, alDia = false) =>
  useQuery({
    queryKey: qk.informes,
    queryFn: () => repo.listInformes(),
    enabled,
    refetchInterval: enabled ? 60_000 : false,
    refetchOnMount: alDia ? 'always' : true,
  });

/** Relee todo lo que un pedido puede haber cambiado. */
function useReleer() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: qk.miTareas });
    // `all`: el borrador se guarda también al cerrar la ventana, cuando ya nadie está leyendo esta lista.
    void qc.invalidateQueries({ queryKey: qk.informes, refetchType: 'all' });
    void qc.invalidateQueries({ queryKey: qk.pedidos });
    void qc.invalidateQueries({ queryKey: ['mi-tarea-comentarios'] });
  };
}

export function useEnviarPedido() {
  const releer = useReleer();
  return useMutation({ mutationFn: (pedido: NuevoPedido) => repo.enviarPedido(pedido), onError, onSettled: releer });
}

export function useEliminarPedido() {
  const releer = useReleer();
  return useMutation({ mutationFn: (loteId: string) => repo.eliminarPedido(loteId), onError, onSettled: releer });
}

export function useCambiarPedidoProgramado() {
  const releer = useReleer();
  return useMutation({ mutationFn: ({ id, activo }: { id: string; activo: boolean }) => repo.cambiarPedidoProgramado(id, activo), onError, onSettled: releer });
}

export function useEliminarPedidoProgramado() {
  const releer = useReleer();
  return useMutation({ mutationFn: (id: string) => repo.eliminarPedidoProgramado(id), onError, onSettled: releer });
}

export function useGuardarInforme() {
  const releer = useReleer();
  return useMutation({
    mutationFn: ({ taskId, contenido, enviar }: { taskId: string; contenido: ContenidoInforme; enviar: boolean }) => repo.guardarInforme(taskId, contenido, enviar),
    onError,
    onSettled: releer,
  });
}

export function useRevisarInforme() {
  const releer = useReleer();
  return useMutation({
    mutationFn: ({ taskId, aprobar, nota }: { taskId: string; aprobar: boolean; nota: string | null }) => repo.revisarInforme(taskId, aprobar, nota),
    onError,
    onSettled: releer,
  });
}
