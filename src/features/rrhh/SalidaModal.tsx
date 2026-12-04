import { useEffect, useState } from 'react';
import { Button, Modal, Select, Textarea } from '@/components/ui';
import { useUpdateCandidate } from '@/hooks/useHub';
import { ETAPA_LABEL, MOTIVO_SALIDA_LABEL, MOTIVOS_BAJA, MOTIVOS_DESCARTE } from '@/lib/labels';
import { validarSalida } from '@/lib/rrhh';
import { notify } from '@/store/uiStore';
import type { Candidate, MotivoSalida } from '@/types/domain';

interface Props {
  candidato: Candidate | null;
  onClose: () => void;
}

/**
 * Registra la salida de un candidato. Antes de activarse se «descarta»; un vendedor activo se «da de baja».
 * El motivo es obligatorio: alimenta los indicadores de retención y de por qué se pierden postulantes.
 */
export function SalidaModal({ candidato, onClose }: Props) {
  const update = useUpdateCandidate();
  const [motivo, setMotivo] = useState<MotivoSalida | ''>('');
  const [detalle, setDetalle] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    setMotivo('');
    setDetalle('');
    setError(undefined);
  }, [candidato?.id]);

  if (!candidato) return null;
  const esBaja = candidato.etapa === 'ACTIVO';
  const estado = esBaja ? 'BAJA' : 'DESCARTADO';
  const motivos = esBaja ? MOTIVOS_BAJA : MOTIVOS_DESCARTE;

  async function confirmar() {
    const c = candidato as Candidate;
    const err = validarSalida(c, estado, motivo || null, detalle);
    if (err) return setError(err);
    try {
      await update.mutateAsync({ id: c.id, patch: { estado, motivo_salida: motivo as MotivoSalida, detalle_salida: detalle.trim() || null } });
      notify(esBaja ? `${c.nombre} quedó dado de baja.` : `${c.nombre} fue descartado. Puedes reabrirlo cuando quieras.`, 'success');
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={esBaja ? 'Dar de baja al vendedor' : 'Descartar candidato'}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" loading={update.isPending} onClick={() => void confirmar()}>
            {esBaja ? 'Dar de baja' : 'Descartar'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-ink-secondary">
          <strong className="font-medium text-ink-primary">{candidato.nombre}</strong> está en «{ETAPA_LABEL[candidato.etapa]}».{' '}
          {esBaja ? 'La baja cuenta en los indicadores de retención.' : 'Queda fuera del tablero, pero su historial se conserva y se puede reabrir.'}
        </p>
        <Select
          id="s-motivo"
          label="Motivo"
          value={motivo}
          onChange={(e) => {
            setMotivo(e.target.value as MotivoSalida | '');
            setError(undefined);
          }}
        >
          <option value="">Elige un motivo…</option>
          {motivos.map((m) => (
            <option key={m} value={m}>
              {MOTIVO_SALIDA_LABEL[m]}
            </option>
          ))}
        </Select>
        <Textarea
          id="s-detalle"
          label={motivo === 'OTRO' ? 'Cuéntanos el motivo' : 'Detalle (opcional)'}
          value={detalle}
          onChange={(e) => {
            setDetalle(e.target.value);
            setError(undefined);
          }}
          rows={3}
          placeholder="Qué pasó, para que el equipo lo entienda después"
        />
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
