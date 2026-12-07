import { Modal } from './Modal';
import { Button } from './Button';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  /** `primary` para confirmar algo que no destruye nada (p. ej. enviar). */
  variant?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Confirmación de acciones que no tienen vuelta atrás, con el mismo lenguaje del resto de modales. */
export function ConfirmModal({ open, title, message, confirmLabel = 'Eliminar', variant = 'danger', loading, onConfirm, onClose }: ConfirmModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant={variant} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink-secondary">{message}</p>
    </Modal>
  );
}
