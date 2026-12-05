import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { repo } from '@/lib/data';
import { notify } from '@/store/uiStore';
import { useAuth } from '@/hooks/useAuth';
import { qk } from '@/hooks/useHub';
import { esNuevaParaMi } from '@/lib/miEspacio';
import type { NewUserNote, NewUserTask, UserNote, UserNotePatch, UserTask, UserTaskPatch } from '@/types/domain';

/**
 * Mi espacio: tareas de cada persona y notas privadas. Las reglas viven en la base (migración 0008) y se espejan en
 * `lib/miEspacio.ts`; aquí solo está la lectura y las mutaciones.
 */

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
const onError = (e: unknown) => notify(errMsg(e), 'error');

/** ¿Está aplicada la migración 0008? Si no, el Inicio y el menú no muestran nada y la pantalla lo explica. */
export const useMiEspacioDisponible = () =>
  useQuery({ queryKey: qk.miEspacioOk, queryFn: () => repo.miEspacioDisponible(), staleTime: 5 * 60_000 });

/**
 * Las tareas que esta persona puede ver, con refresco cada minuto (con la pestaña visible): así una tarea que le
 * asigna Dirección General aparece sin recargar. Se comparte entre el menú, el Inicio y la pantalla.
 */
export function useMiEspacio() {
  const { profile } = useAuth();
  const disponibleQ = useMiEspacioDisponible();
  const disponible = disponibleQ.data === true;
  const habilitado = disponible && !!profile;
  const tareasQ = useQuery({
    queryKey: qk.miTareas,
    queryFn: () => repo.listMisTareas(),
    enabled: habilitado,
    refetchInterval: habilitado ? 60_000 : false,
  });
  const tareas = useMemo(() => tareasQ.data ?? [], [tareasQ.data]);
  return {
    yo: profile?.id ?? null,
    /** Falso hasta saber que la migración está aplicada. */
    disponible,
    /** Aún no sabemos si está disponible, o las tareas están cargando por primera vez. */
    cargando: disponibleQ.isLoading || (habilitado && tareasQ.isLoading),
    /** Ya se sabe que la migración NO está aplicada. */
    faltaMigracion: disponibleQ.data === false,
    tareas,
  };
}

/** Cuántas tareas asignadas a mí todavía no abrí (insignia del menú). */
export function useTareasNuevas(): number {
  const { yo, tareas } = useMiEspacio();
  return useMemo(() => tareas.filter((t) => esNuevaParaMi(t, yo)).length, [tareas, yo]);
}

// ── Tareas ──────────────────────────────────────────────────────────────────

export function useCreateMiTarea() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewUserTask) => repo.createMiTarea(input),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.miTareas }),
  });
}

/** Cambio optimista (marcar «hecha» se siente al instante); revierte si el servidor lo rechaza. */
export function useUpdateMiTarea() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UserTaskPatch }) => repo.updateMiTarea(id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: qk.miTareas });
      const anterior = qc.getQueryData<UserTask[]>(qk.miTareas);
      if (anterior) {
        const ahora = new Date().toISOString();
        qc.setQueryData<UserTask[]>(
          qk.miTareas,
          anterior.map((t) =>
            t.id === id
              ? {
                  ...t,
                  ...patch,
                  ...(patch.estado ? { completada_en: patch.estado === 'HECHA' ? (t.completada_en ?? ahora) : null } : {}),
                }
              : t,
          ),
        );
      }
      return { anterior };
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.anterior) qc.setQueryData(qk.miTareas, ctx.anterior);
      onError(e);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.miTareas }),
  });
}

export function useDeleteMiTarea() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteMiTarea(id),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.miTareas }),
  });
}

/** Marca la tarea como vista (quita el «nueva» del menú). Silencioso: no avisa ni muestra errores. */
export function useVerMiTarea() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.verMiTarea(id),
    onMutate: (id) => {
      const ahora = new Date().toISOString();
      qc.setQueryData<UserTask[]>(qk.miTareas, (old) => old?.map((t) => (t.id === id && !t.visto_en ? { ...t, visto_en: ahora } : t)));
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.miTareas }),
  });
}

export const useMiTareaComentarios = (taskId: string | null, enabled = true) =>
  useQuery({
    queryKey: qk.miTareaComentarios(taskId ?? '-'),
    queryFn: () => repo.listMiTareaComentarios(taskId!),
    enabled: enabled && !!taskId,
  });

export function useAddMiTareaComentario(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (contenido: string) => repo.addMiTareaComentario(taskId, contenido),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.miTareaComentarios(taskId) }),
  });
}

// ── Notas ───────────────────────────────────────────────────────────────────

export function useMisNotas(enabled = true) {
  return useQuery({ queryKey: qk.misNotas, queryFn: () => repo.listMisNotas(), enabled });
}

export function useCreateMiNota() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewUserNote) => repo.createMiNota(input),
    onError,
    onSuccess: (nota) => {
      qc.setQueryData<UserNote[]>(qk.misNotas, (old) => [nota, ...(old ?? [])]);
    },
  });
}

export function useDeleteMiNota() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteMiNota(id),
    onError,
    onSuccess: (_r, id) => {
      qc.setQueryData<UserNote[]>(qk.misNotas, (old) => old?.filter((n) => n.id !== id));
    },
  });
}

/**
 * Guardado de una nota mientras se escribe. No es una mutación de TanStack a propósito: el editor la llama también al
 * cerrarse (cuando ya no hay componente que observe) y necesita la promesa. Pone la nota guardada en la caché sin
 * volver a leer la lista, para que lo que se está tecleando no se pise.
 */
export function useGuardarNota() {
  const qc = useQueryClient();
  return useCallback(
    async (id: string, patch: UserNotePatch): Promise<UserNote> => {
      const nota = await repo.updateMiNota(id, patch);
      qc.setQueryData<UserNote[]>(qk.misNotas, (old) => old?.map((n) => (n.id === id ? nota : n)));
      return nota;
    },
    [qc],
  );
}
