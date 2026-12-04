import { useEffect, useState, type ReactNode } from 'react';
import { Button, Modal } from '@/components/ui';
import { useProfiles } from '@/hooks/useHub';
import type { NewTask } from '@/types/domain';
import { EMPTY_TASK_VALUES, TaskFields, valuesToNewTask, type TaskFormValues } from './TaskForm';

interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  submitLabel?: string;
  /** Valores de partida (p. ej. precargados desde una publicación de Redes). */
  initial?: Partial<TaskFormValues>;
  hint?: ReactNode;
  onSubmit: (task: NewTask) => Promise<unknown>;
}

/** Modal de creación de requerimientos a Diseño (brief, dimensiones, límite y enlaces). */
export function TaskFormModal({ open, onClose, title, submitLabel = 'Crear requerimiento', initial, hint, onSubmit }: TaskFormModalProps) {
  const { data: profiles = [] } = useProfiles();
  const [values, setValues] = useState<TaskFormValues>({ ...EMPTY_TASK_VALUES, ...initial });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (open) {
      setValues({ ...EMPTY_TASK_VALUES, ...initial });
      setError(undefined);
    }
    // `initial` se lee solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function submit() {
    if (!values.titulo.trim()) {
      setError('Escribe un título para el requerimiento.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(valuesToNewTask(values));
      onClose();
    } catch {
      /* el aviso de error ya lo muestra la mutación */
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={submitting} onClick={() => void submit()}>
            {submitLabel}
          </Button>
        </>
      }
    >
      {hint && <div className="mb-4 rounded-md border border-accent/25 bg-accent/[0.06] px-3.5 py-2.5 text-[12.5px] text-ink-secondary">{hint}</div>}
      <TaskFields
        values={values}
        onChange={(patch) => {
          setValues((v) => ({ ...v, ...patch }));
          if (patch.titulo !== undefined) setError(undefined);
        }}
        profiles={profiles}
        errors={{ titulo: error }}
      />
    </Modal>
  );
}
