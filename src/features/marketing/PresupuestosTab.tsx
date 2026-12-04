import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Lock } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { useSetBudget } from '@/hooks/useHub';
import { fmtMes, fmtPct, fmtUsd, parseDia, fmtDay } from '@/lib/format';
import { CANAL_LABEL } from '@/lib/labels';
import { comprometidoEnMes, enPeriodo, ESTADOS_COMPROMETIDOS, nivelPresupuesto, periodoDe, presupuestoEnMes, sumarMeses } from '@/lib/marketing';
import { NIVEL_STYLE } from '@/lib/styles';
import { notify } from '@/store/uiStore';
import { CANALES_PAUTA } from '@/types/domain';
import type { Campaign, CanalPauta, ChannelBudget, MarketingMetric } from '@/types/domain';
import { Meter } from './charts';
import { CanalChip, EstadoCampanaBadge } from './parts';

interface Props {
  campanas: Campaign[];
  metricas: MarketingMetric[];
  presupuestos: ChannelBudget[];
  esCeo: boolean;
  onAbrirCampana: (id: string) => void;
}

const num = (s: string) => Number(s.replace(',', '.'));

export function PresupuestosTab({ campanas, metricas, presupuestos, esCeo, onAbrirCampana }: Props) {
  const hoyPeriodo = periodoDe(new Date());
  const [periodo, setPeriodo] = useState(hoyPeriodo);
  const [borradores, setBorradores] = useState<Partial<Record<CanalPauta, string>>>({});
  const setBudget = useSetBudget();
  const [guardando, setGuardando] = useState<CanalPauta | 'copiar' | null>(null);

  const canalDe = useMemo(() => new Map(campanas.map((c) => [c.id, c.canal])), [campanas]);
  const filas = useMemo(
    () =>
      CANALES_PAUTA.map((canal) => {
        const tope = presupuestos.find((b) => b.canal === canal && enPeriodo(b.periodo, periodo))?.monto ?? 0;
        const gastado = metricas.filter((m) => canalDe.get(m.campaign_id) === canal && enPeriodo(m.fecha, periodo)).reduce((s, m) => s + m.gasto, 0);
        const comprometido = comprometidoEnMes(campanas, canal, periodo, ESTADOS_COMPROMETIDOS);
        const porAprobar = comprometidoEnMes(campanas, canal, periodo, ['PENDIENTE_APROBACION']);
        return { canal, tope, gastado, comprometido, porAprobar };
      }),
    [campanas, metricas, presupuestos, periodo, canalDe],
  );
  const total = filas.reduce((a, f) => ({ tope: a.tope + f.tope, gastado: a.gastado + f.gastado, comprometido: a.comprometido + f.comprometido, porAprobar: a.porAprobar + f.porAprobar }), { tope: 0, gastado: 0, comprometido: 0, porAprobar: 0 });

  const delMes = useMemo(
    () =>
      campanas
        .map((c) => ({ c, parte: presupuestoEnMes(c, periodo) }))
        .filter((x) => x.parte > 0 && x.c.estado !== 'BORRADOR' && x.c.estado !== 'RECHAZADA')
        .sort((a, b) => b.parte - a.parte),
    [campanas, periodo],
  );

  const anterior = sumarMeses(periodo, -1);
  const hayAnterior = presupuestos.some((b) => enPeriodo(b.periodo, anterior));

  async function guardar(canal: CanalPauta) {
    const raw = borradores[canal];
    if (raw == null) return;
    const monto = num(raw);
    if (!Number.isFinite(monto) || monto < 0) return notify('Escribe un monto válido (0 o más).', 'warning');
    setGuardando(canal);
    try {
      await setBudget.mutateAsync({ canal, periodo, monto });
      setBorradores((b) => {
        const n = { ...b };
        delete n[canal];
        return n;
      });
      notify(`Tope de ${CANAL_LABEL[canal]} guardado.`, 'success');
    } catch {
      /* aviso en la mutación */
    } finally {
      setGuardando(null);
    }
  }

  async function copiarAnterior() {
    setGuardando('copiar');
    try {
      for (const canal of CANALES_PAUTA) {
        const prev = presupuestos.find((b) => b.canal === canal && enPeriodo(b.periodo, anterior))?.monto;
        if (prev != null) await setBudget.mutateAsync({ canal, periodo, monto: prev });
      }
      setBorradores({});
      notify(`Topes de ${fmtMes(parseDia(anterior)).toLowerCase()} copiados a ${fmtMes(parseDia(periodo)).toLowerCase()}.`, 'success');
    } catch {
      /* aviso en la mutación */
    } finally {
      setGuardando(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center rounded-md border border-line bg-surface-base/70 p-0.5">
          <button type="button" aria-label="Mes anterior" onClick={() => setPeriodo(sumarMeses(periodo, -1))} className="grid h-8 w-8 place-items-center rounded-[7px] text-ink-secondary hover:bg-veil/[0.06] hover:text-ink-primary">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[10.5rem] px-2 text-center font-heading text-[14px] font-semibold text-ink-primary">
            {fmtMes(parseDia(periodo))} {parseDia(periodo).getFullYear()}
          </span>
          <button type="button" aria-label="Mes siguiente" onClick={() => setPeriodo(sumarMeses(periodo, 1))} className="grid h-8 w-8 place-items-center rounded-[7px] text-ink-secondary hover:bg-veil/[0.06] hover:text-ink-primary">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {periodo !== hoyPeriodo && (
          <Button variant="ghost" size="sm" onClick={() => setPeriodo(hoyPeriodo)}>
            Ir al mes actual
          </Button>
        )}
        <div className="ml-auto flex items-center gap-2">
          {esCeo && hayAnterior && (
            <Button variant="secondary" size="sm" loading={guardando === 'copiar'} onClick={() => void copiarAnterior()}>
              <Copy className="h-3.5 w-3.5" /> Copiar topes de {fmtMes(parseDia(anterior)).toLowerCase()}
            </Button>
          )}
        </div>
      </div>

      {!esCeo && (
        <p className="flex items-center gap-2 rounded-md border border-line bg-surface-base/50 px-3.5 py-2.5 text-[12.5px] text-ink-secondary">
          <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" /> Solo Dirección General asigna los topes mensuales por canal. Aquí puedes ver cuánto queda para proponer campañas.
        </p>
      )}

      <section className="glass-panel overflow-x-auto rounded-lg">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line-strong">
              {['Canal', 'Tope del mes', 'Comprometido', 'Por aprobar', 'Gastado', 'Disponible', 'Uso'].map((h, i) => (
                <th key={h} className={`eyebrow px-4 py-3 ${i > 0 && i < 6 ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const nivel = nivelPresupuesto(f.gastado, f.tope);
              const s = NIVEL_STYLE[nivel];
              const disponible = f.tope - f.comprometido - f.porAprobar;
              const draft = borradores[f.canal];
              const cambiado = draft != null && num(draft) !== f.tope;
              return (
                <tr key={f.canal} className="border-t border-line align-middle first:border-t-0">
                  <td className="px-4 py-4">
                    <CanalChip canal={f.canal} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {esCeo ? (
                      <div className="ml-auto flex w-[170px] items-center justify-end gap-1.5">
                        <Input
                          aria-label={`Tope de ${CANAL_LABEL[f.canal]}`}
                          inputMode="decimal"
                          value={draft ?? (f.tope > 0 ? String(f.tope) : '')}
                          placeholder="0"
                          onChange={(e) => setBorradores((b) => ({ ...b, [f.canal]: e.target.value.replace(/[^0-9.,]/g, '') }))}
                          onKeyDown={(e) => e.key === 'Enter' && void guardar(f.canal)}
                          className="num !h-9 text-right"
                          icon={<span className="text-[13px]">$</span>}
                        />
                        {cambiado && (
                          <Button size="sm" loading={guardando === f.canal} onClick={() => void guardar(f.canal)}>
                            Guardar
                          </Button>
                        )}
                      </div>
                    ) : (
                      <span className="num text-[13px] text-ink-primary">{f.tope > 0 ? fmtUsd(f.tope) : <span className="text-ink-muted">Sin asignar</span>}</span>
                    )}
                  </td>
                  <td className="num px-4 py-4 text-right text-[13px] text-ink-primary">{fmtUsd(f.comprometido)}</td>
                  <td className="num px-4 py-4 text-right text-[13px] text-ink-secondary">{f.porAprobar > 0 ? fmtUsd(f.porAprobar) : '—'}</td>
                  <td className="num px-4 py-4 text-right text-[13px] text-ink-primary">{fmtUsd(f.gastado)}</td>
                  <td className={`num px-4 py-4 text-right text-[13px] ${disponible < 0 ? 'font-medium text-danger' : 'text-ink-primary'}`}>
                    {f.tope > 0 || f.comprometido > 0 ? (disponible < 0 ? `−${fmtUsd(-disponible)}` : fmtUsd(disponible)) : '—'}
                  </td>
                  <td className="w-[190px] px-4 py-4">
                    <Meter ratio={f.tope > 0 ? f.gastado / f.tope : f.gastado > 0 ? 2 : 0} nivel={nivel} etiqueta={`Uso del presupuesto de ${CANAL_LABEL[f.canal]}`} />
                    <p className={`mt-1.5 text-[11.5px] ${s.text}`}>
                      {f.tope > 0 ? `${fmtPct(f.gastado / f.tope, 0)} · ${s.label}` : f.gastado > 0 ? 'Gasto sin tope asignado' : 'Sin tope'}
                    </p>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-line-strong bg-veil/[0.03]">
              <td className="px-4 py-3 text-[12.5px] font-semibold text-ink-primary">Total</td>
              <td className="num px-4 py-3 text-right text-[13px] font-medium text-ink-primary">{fmtUsd(total.tope)}</td>
              <td className="num px-4 py-3 text-right text-[13px] font-medium text-ink-primary">{fmtUsd(total.comprometido)}</td>
              <td className="num px-4 py-3 text-right text-[13px] text-ink-secondary">{total.porAprobar > 0 ? fmtUsd(total.porAprobar) : '—'}</td>
              <td className="num px-4 py-3 text-right text-[13px] font-medium text-ink-primary">{fmtUsd(total.gastado)}</td>
              <td className="num px-4 py-3 text-right text-[13px] font-medium text-ink-primary">{fmtUsd(total.tope - total.comprometido - total.porAprobar)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </section>

      <p className="text-[12px] leading-relaxed text-ink-muted">
        <strong className="font-medium text-ink-secondary">Comprometido</strong> es la parte del presupuesto de las campañas aprobadas, activas, pausadas o finalizadas que cae en este mes (repartido por días).{' '}
        <strong className="font-medium text-ink-secondary">Por aprobar</strong> suma las propuestas que aún esperan decisión. <strong className="font-medium text-ink-secondary">Disponible</strong> = tope − comprometido − por aprobar.
      </p>

      <section className="glass-panel rounded-lg">
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="card-title">Campañas en {fmtMes(parseDia(periodo)).toLowerCase()}</h2>
          <span className="num rounded bg-veil/[0.08] px-1.5 text-[11px] text-ink-muted">{delMes.length}</span>
        </header>
        {delMes.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-ink-muted">Ninguna campaña enviada toca este mes.</p>
        ) : (
          <ul className="divide-hair">
            {delMes.map(({ c, parte }) => (
              <li key={c.id}>
                <button type="button" onClick={() => onAbrirCampana(c.id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04] sm:grid-cols-[1fr_9rem_8rem_7rem]">
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-medium text-ink-primary">{c.nombre}</span>
                    <span className="mt-0.5 block text-[11.5px] text-ink-muted">
                      {fmtDay(parseDia(c.fecha_inicio))} → {fmtDay(parseDia(c.fecha_fin))} · {fmtUsd(c.presupuesto)} en total
                    </span>
                  </span>
                  <span className="hidden sm:block">
                    <CanalChip canal={c.canal} />
                  </span>
                  <span className="hidden sm:block">
                    <EstadoCampanaBadge estado={c.estado} />
                  </span>
                  <span className="num text-right text-[13px] text-ink-primary">{fmtUsd(parte)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
