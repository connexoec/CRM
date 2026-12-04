import { fmtMesCorto, fmtUsd, parseDia } from '@/lib/format';
import { CANAL_LABEL } from '@/lib/labels';
import { comprometidoEnMes, mesesDeCampana, nivelPresupuesto, presupuestoEnMes } from '@/lib/marketing';
import { NIVEL_STYLE } from '@/lib/styles';
import type { Campaign, ChannelBudget } from '@/types/domain';
import { Meter } from './charts';

type Borrador = Pick<Campaign, 'canal' | 'fecha_inicio' | 'fecha_fin' | 'presupuesto'>;

interface Props {
  borrador: Borrador;
  campanas: Campaign[];
  presupuestos: ChannelBudget[];
  /** La propia campaña no cuenta dos veces. */
  excluirId?: string;
}

/**
 * «¿Cabe en el presupuesto del canal?»: por cada mes que toca la campaña, el tope asignado, lo ya
 * comprometido por otras campañas aprobadas y lo que sumaría esta. Es el dato que necesita Dirección
 * General para aprobar y que Marketing quiere ver antes de enviar.
 */
export function ImpactoPresupuesto({ borrador, campanas, presupuestos, excluirId }: Props) {
  if (!(borrador.presupuesto > 0) || !borrador.fecha_inicio || !borrador.fecha_fin || borrador.fecha_fin < borrador.fecha_inicio) return null;
  const otras = campanas.filter((c) => c.id !== excluirId);
  const meses = mesesDeCampana(borrador);

  return (
    <div className="rounded-md border border-line bg-surface-base/50">
      <p className="eyebrow px-3.5 pt-3">Impacto en el presupuesto de {CANAL_LABEL[borrador.canal]}</p>
      <ul className="divide-hair mt-2">
        {meses.map((periodo) => {
          const tope = presupuestos.find((b) => b.canal === borrador.canal && b.periodo === periodo)?.monto ?? 0;
          const previo = comprometidoEnMes(otras, borrador.canal, periodo);
          const esta = presupuestoEnMes(borrador, periodo);
          const total = previo + esta;
          const nivel = nivelPresupuesto(total, tope);
          const s = NIVEL_STYLE[nivel];
          return (
            <li key={periodo} className="px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-3 text-[12.5px]">
                <span className="font-medium text-ink-primary">{fmtMesCorto(parseDia(periodo))}</span>
                <span className={`font-medium ${s.text}`}>{tope > 0 ? s.label : 'Sin tope asignado'}</span>
              </div>
              <div className="mt-1.5">
                <Meter ratio={tope > 0 ? total / tope : total > 0 ? 2 : 0} nivel={tope > 0 ? nivel : 'excedido'} alto={6} etiqueta={`Presupuesto de ${CANAL_LABEL[borrador.canal]} en ${periodo}`} />
              </div>
              <p className="mt-1.5 text-[11.5px] text-ink-muted">
                Tope <span className="num text-ink-secondary">{tope > 0 ? fmtUsd(tope) : '—'}</span> · otras campañas <span className="num text-ink-secondary">{fmtUsd(previo)}</span> · esta{' '}
                <span className="num text-ink-primary">{fmtUsd(esta)}</span>
                {tope > 0 && total > tope && (
                  <>
                    {' '}
                    · <span className="font-medium text-danger">excede por {fmtUsd(total - tope)}</span>
                  </>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
