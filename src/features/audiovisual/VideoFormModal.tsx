import { useEffect, useState } from 'react';
import { Button, Modal } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useProfiles } from '@/hooks/useHub';
import { isCeo, tieneRol } from '@/lib/permissions';
import type { NewTask } from '@/types/domain';
import { valuesToVideoTask, VIDEO_VACIO, VideoFields, type VideoFormValues } from './VideoForm';

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (task: NewTask) => Promise<unknown>;
}

/** Un video nuevo. Quien produce queda como responsable de salida. */
export function VideoFormModal({ open, onClose, onSubmit }: Props) {
  const { profile } = useAuth();
  const { data: profiles = [] } = useProfiles();
  const inicial = (): VideoFormValues => ({
    ...VIDEO_VACIO,
    asignado_a: profile && !isCeo(profile) && tieneRol(profile, 'AUDIOVISUAL') ? profile.id : '',
  });
  const [values, setValues] = useState<VideoFormValues>(inicial);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (open) {
      setValues(inicial());
      setError(undefined);
    }
    // Se prepara solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function submit() {
    if (!values.titulo.trim()) {
      setError('Escribe un título para el video.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(valuesToVideoTask(values));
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
      title="Nuevo video"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={submitting} onClick={() => void submit()}>
            Crear video
          </Button>
        </>
      }
    >
      <VideoFields
        values={values}
        onChange={(patch) => {
          setValues((v) => ({ ...v, ...patch }));
          if (patch.titulo !== undefined) setError(undefined);
        }}
        profiles={profiles}
        puedeAprobar={isCeo(profile)}
        errors={{ titulo: error }}
      />
    </Modal>
  );
}
