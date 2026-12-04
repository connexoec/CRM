import { useEffect, useState } from 'react';
import { Button, Modal, Textarea } from '@/components/ui';
import { useUpdateCampaign } from '@/hooks/useHub';
import { fmtDate, fmtUsd, parseDia } from '@/lib/format';
import { CANAL_LABEL, OBJETIVO_LABEL } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import type { Campaign, ChannelBudget } from '@/types/domain';
import { ImpactoPresupuesto } from './ImpactoPresupuesto';

interface Props {
  open: boolean;
  campana: Campaign | null;
  modo: 'APROBADA' | 'RECHAZADA';
  campanas: Campaign[];
  presupuestos: ChannelBudget[];
  onClose: () => void;
}

/** Decisión ejecutiva sobre un presupuesto: aprobar (con nota opcional) o rechazar (motivo obligatorio). */
export function DecisionModal({ open, campana, modo, campanas, presupuestos, onClose }: Props) {
  const update = useUpdateCampaign();
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (open) {
      setNota('');
      setError(undefined);
    }
  }, [open, campana?.id, modo]);

  if (!campana) return null;
  const aprobar = modo === 'APROBADA';

  async function confirmar() {
    if (!campana) return;
    if (!aprobar && !nota.trim()) return setError('Explica el motivo para que Marketing pueda corregir la propuesta.');
    try {
      await update.mutateAsync({ id: campana.id, patch: { estado: modo, nota_decision: nota.trim() || null } });
      notify(aprobar ? 'Presupuesto aprobado. Marketing ya puede lanzar la campaña.' : 'Campaña rechazada; Marketing verá tu nota.', aprobar ? 'success' : 'info');
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={aprobar ? 'Aprobar presupuesto' : 'Rechazar campaña'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant={aprobar ? 'primary' : 'danger'} loading={update.isPending} onClick={() => void confirmar()}>
            {aprobar ? 'Aprobar' : 'Rechazar'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-md border border-line bg-surface-base/50 px-3.5 py-3">
          <p className="text-[14px] font-medium text-ink-primary">{campana.nombre}</p>
          <p className="mt-1 text-[12.5px] text-ink-muted">
            {CANAL_LABEL[campana.canal]} · {OBJETIVO_LABEL[campana.objetivo].toLowerCase()} · {fmtDate(parseDia(campana.fecha_inicio))} → {fmtDate(parseDia(campana.fecha_fin))}
          </p>
          <p className="mt-2 text-[12.5px] text-ink-secondary">
            Presupuesto solicitado <strong className="num text-[15px] font-semibold text-ink-primary">{fmtUsd(campana.presupuesto)}</strong>
          </p>
        </div>

        {aprobar && <ImpactoPresupuesto borrador={campana} campanas={campanas} presupuestos={presupuestos} excluirId={campana.id} />}

        <Textarea
          id="decision-nota"
          label={aprobar ? 'Nota para Marketing (opcional)' : 'Motivo del rechazo'}
          value={nota}
          onChange={(e) => {
            setNota(e.target.value);
            setError(undefined);
          }}
          rows={3}
          placeholder={aprobar ? 'Condiciones, tope de CPA, qué vigilar…' : 'Qué cambiar para que se pueda aprobar'}
          error={error}
        />
        {aprobar && <p className="text-[12px] text-ink-muted">Al aprobar queda registrado quién y cuándo. Marketing podrá lanzar la campaña y registrar su gasto; el presupuesto ya no lo cambia nadie más que tú.</p>}
      </div>
    </Modal>
  );
}
