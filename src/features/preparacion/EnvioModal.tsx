import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { Button, Input, Modal } from '@/components/ui';
import { useEnviarPlan, useProgramarPlan } from '@/hooks/usePlanes';
import { fmtDate, fmtTime, toDateTimeInput } from '@/lib/format';
import { AREA_PLAN_LABEL, textoActividades, validarProgramacion } from '@/lib/planes';
import { notify } from '@/store/uiStore';
import type { CalPlan } from '@/types/domain';

export type ModoEnvio = 'ahora' | 'programar';

interface Props {
  open: boolean;
  modo: ModoEnvio;
  onClose: () => void;
  plan: CalPlan;
  actividades: number;
  /** Cuántas personas activas tiene el área (las que recibirán el aviso). */
  personas: number;
}

/** Mañana a las 8:00, hora local: una fecha de envío razonable para partir. */
function sugerida(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  return toDateTimeInput(d);
}

/** Enviar el calendario ya, o dejarlo programado para que salga solo en la fecha y hora elegidas. */
export function EnvioModal({ open, modo, onClose, plan, actividades, personas }: Props) {
  const enviar = useEnviarPlan();
  const programar = useProgramarPlan();
  const [cuando, setCuando] = useState('');
  const [error, setError] = useState<string>();
  const area = AREA_PLAN_LABEL[plan.area];
  const cambiando = modo === 'programar' && plan.estado === 'PROGRAMADO';

  useEffect(() => {
    if (!open) return;
    setError(undefined);
    setCuando(plan.programado_para && plan.estado === 'PROGRAMADO' ? toDateTimeInput(plan.programado_para) : sugerida());
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan.id]);

  const aviso = personas === 0 ? 'Ahora mismo esa área no tiene personas activas: se cargará en su Calendario, pero no habrá a quién avisar.' : `Se avisará a ${personas} ${personas === 1 ? 'persona' : 'personas'} en su campana.`;

  async function confirmar() {
    try {
      if (modo === 'ahora') {
        const r = await enviar.mutateAsync(plan.id);
        notify(`Calendario enviado a ${area}: ${textoActividades(r.eventos)} cargadas${r.avisados > 0 ? ` y ${r.avisados} ${r.avisados === 1 ? 'persona avisada' : 'personas avisadas'}` : ''}.`, 'success');
      } else {
        const err = validarProgramacion(cuando, new Date());
        if (err) return setError(err);
        const iso = new Date(cuando).toISOString();
        await programar.mutateAsync({ id: plan.id, cuando: iso });
        notify(`Programado: saldrá el ${fmtDate(iso)} a las ${fmtTime(iso)}.`, 'success');
      }
      onClose();
    } catch {
      /* el aviso de error ya lo muestra el hook */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modo === 'ahora' ? `Enviar a ${area}` : cambiando ? 'Cambiar la fecha de envío' : `Programar el envío a ${area}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={enviar.isPending || programar.isPending} onClick={() => void confirmar()}>
            <Send className="h-3.5 w-3.5" /> {modo === 'ahora' ? 'Enviar ahora' : cambiando ? 'Guardar la nueva fecha' : 'Programar envío'}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm leading-relaxed text-ink-secondary">
        <p>
          {modo === 'ahora' ? 'Se cargarán ' : 'Cuando llegue la hora se cargarán '}
          <strong className="font-semibold text-ink-primary">{textoActividades(actividades)}</strong> de «{plan.nombre}» en el Calendario de <strong className="font-semibold text-ink-primary">{area}</strong>, solo para esa área y en solo
          lectura. {aviso}
        </p>
        {modo === 'programar' && (
          <>
            <Input
              id="envio-cuando"
              type="datetime-local"
              label="Fecha y hora del envío"
              value={cuando}
              onChange={(e) => {
                setCuando(e.target.value);
                setError(undefined);
              }}
              error={error}
            />
            <p className="text-xs text-ink-muted">Sale con unos minutos de margen. Hasta entonces el calendario queda bloqueado: para editarlo, quita la programación.</p>
          </>
        )}
        {modo === 'ahora' && <p className="text-xs text-ink-muted">Si algo queda mal, puedes retirarlo del Calendario y volver a dejarlo en espera.</p>}
      </div>
    </Modal>
  );
}
