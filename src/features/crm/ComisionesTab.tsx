import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Send, Wallet } from 'lucide-react';
import { Badge, Button, Modal } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { useEnqueuePayout } from '@/hooks/useHub';
import { etiquetaPeriodo, liquidacionDelPeriodo, periodoAnterior, periodoDe, periodoSiguiente, type FilaLiquidacion } from '@/lib/crm';
import { fmtDate, fmtUsd } from '@/lib/format';
import { CONCEPTO_PAGO_LABEL, ESTADO_PAGO_LABEL } from '@/lib/labels';
import { ESTADO_PAGO_BADGE } from '@/lib/styles';
import { notify } from '@/store/uiStore';
import type { ConceptoPago, CrmConfig, Pago, Vendedor, Venta } from '@/types/domain';
import { descargarCsv } from './csv';
import { Aviso, KpiCrm } from './parts';

interface Props {
  vendedores: Vendedor[];
  ventas: Venta[];
  pagos: Pago[];
  config: CrmConfig | undefined;
  /** Solo el CEO pide crear pagos en Sellers y descarga datos. */
  esCeo: boolean;
  onAbrirVendedor: (id: string) => void;
  onIrAPuente: () => void;
}

/** Qué concepto lleva lo que falta por registrar: comisiones, bono o ambos. */
function conceptoDe(f: FilaLiquidacion): ConceptoPago {
  const comisiones = f.directa + f.override;
  if (f.bono > 0 && comisiones > 0) return 'COMISIONES_BONO';
  if (f.bono > 0) return 'BONO';
  return 'COMISIONES';
}

export function ComisionesTab({ vendedores, ventas, pagos, config, esCeo, onAbrirVendedor, onIrAPuente }: Props) {
  const enqueue = useEnqueuePayout();
  const hoy = useMemo(() => new Date(), []);
  const actual = periodoDe(hoy);
  const [periodo, setPeriodo] = useState(periodoAnterior(actual));
  const [pedir, setPedir] = useState<FilaLiquidacion | null>(null);

  const filas = useMemo(() => liquidacionDelPeriodo(periodo, vendedores, ventas, pagos), [periodo, vendedores, ventas, pagos]);
  const t = useMemo(
    () => ({
      total: filas.reduce((s, f) => s + f.total, 0),
      registrado: filas.reduce((s, f) => s + f.registrado, 0),
      pagado: filas.reduce((s, f) => s + f.pagado, 0),
      porLiquidar: filas.reduce((s, f) => s + f.porLiquidar, 0),
    }),
    [filas],
  );
  const bidireccional = config?.modo_puente === 'BIDIRECCIONAL';
  const enCurso = periodo >= actual;

  async function confirmar() {
    if (!pedir) return;
    try {
      await enqueue.mutateAsync({ vendedorId: pedir.vendedor.id, periodo, concepto: conceptoDe(pedir), monto: pedir.porLiquidar });
      notify(`Pago de ${pedir.vendedor.nombre} en cola: Sellers lo creará como pendiente en la próxima sincronización.`, 'success');
      setPedir(null);
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  function exportar() {
    descargarCsv(
      `comisiones-${periodo}.csv`,
      ['Vendedor', 'Nivel', 'Planes', 'Anuales', 'Comisión directa', 'Comisión de red (est.)', 'Bono (est.)', 'Total', 'Registrado en Sellers', 'Pagado', 'Por registrar'],
      filas.map((f) => [f.vendedor.nombre, f.nivel?.label ?? 'Sin certificar', f.planes, f.anuales, f.directa, f.override, f.bono, f.total, f.registrado, f.pagado, f.porLiquidar]),
    );
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center rounded-md border border-line bg-surface-base/70 p-0.5" role="group" aria-label="Mes">
          <button type="button" onClick={() => setPeriodo(periodoAnterior(periodo))} aria-label="Mes anterior" className="grid h-8 w-8 place-items-center rounded-[7px] text-ink-secondary hover:bg-veil/[0.06] hover:text-ink-primary">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[8.5rem] px-2 text-center text-[13px] font-medium capitalize text-ink-primary" aria-live="polite">
            {etiquetaPeriodo(periodo)}
          </span>
          <button type="button" onClick={() => setPeriodo(periodoSiguiente(periodo))} disabled={periodo >= actual} aria-label="Mes siguiente" className="grid h-8 w-8 place-items-center rounded-[7px] text-ink-secondary hover:bg-veil/[0.06] hover:text-ink-primary disabled:opacity-40 disabled:hover:bg-transparent">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {periodo !== periodoAnterior(actual) && (
          <Button size="sm" variant="ghost" onClick={() => setPeriodo(periodoAnterior(actual))}>
            Mes pasado
          </Button>
        )}
        {esCeo && (
          <Button size="sm" variant="secondary" className="sm:ml-auto" onClick={exportar} disabled={filas.length === 0}>
            <Download className="h-3.5 w-3.5" /> Descargar
          </Button>
        )}
      </div>

      {enCurso && <div className="mb-5"><Aviso tono="info">{etiquetaPeriodo(periodo)} sigue en curso: las cifras crecen con cada venta y todavía no se liquida.</Aviso></div>}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCrm etiqueta="Total a liquidar" valor={fmtUsd(t.total)} nota="Comisiones directas, de red y bonos" />
        <KpiCrm etiqueta="Registrado en Sellers" valor={fmtUsd(t.registrado)} nota="Pagos ya creados por el área de pagos" />
        <KpiCrm etiqueta="Pagado" valor={fmtUsd(t.pagado)} nota="Facturas ya canceladas" />
        <KpiCrm etiqueta="Falta registrar" valor={fmtUsd(t.porLiquidar)} nota={t.porLiquidar > 0 ? 'Aún no tiene pago creado en Sellers' : 'Todo está registrado'} alerta={t.porLiquidar > 0 && !enCurso} />
      </div>

      {filas.length === 0 ? (
        <EmptyState icon={<Wallet className="h-5 w-5" />} title={`Sin comisiones en ${etiquetaPeriodo(periodo)}`} hint="Ningún vendedor tuvo ventas de pago ni pagos registrados ese mes." />
      ) : (
        <section className="glass-panel overflow-hidden rounded-lg">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line-strong">
                  {['Vendedor', 'Planes', 'Directa', 'Red (est.)', 'Bono (est.)', 'Total', 'En Sellers', ''].map((h, i) => (
                    <th key={h || 'acc'} scope="col" className={`eyebrow px-4 py-2.5 ${i >= 1 && i <= 5 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.vendedor.id} className="border-t border-line align-top">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => onAbrirVendedor(f.vendedor.id)} className="block max-w-[220px] truncate text-left text-[13px] font-medium text-ink-primary hover:text-accent-text focus-visible:outline-none focus-visible:underline">
                        {f.vendedor.nombre}
                      </button>
                      <span className="block text-[11.5px] text-ink-muted">{f.nivel ? f.nivel.label : 'Sin certificar'}</span>
                    </td>
                    <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">
                      {f.planes}
                      <span className="block text-[11.5px] text-ink-muted">{f.anuales} anuales</span>
                    </td>
                    <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{fmtUsd(f.directa, true)}</td>
                    <td className="num px-4 py-3 text-right text-[13px] text-ink-secondary">{f.override > 0 ? fmtUsd(f.override, true) : '—'}</td>
                    <td className="num px-4 py-3 text-right text-[13px] text-ink-secondary">
                      {f.bono > 0 ? fmtUsd(f.bono, true) : '—'}
                      {f.nivel && <span className="block text-[11.5px] text-ink-muted">{f.metaCumplida ? 'meta cumplida' : `meta ${f.nivel.meta} anuales`}</span>}
                    </td>
                    <td className="num px-4 py-3 text-right text-[13px] font-medium text-ink-primary">{fmtUsd(f.total, true)}</td>
                    <td className="px-4 py-3">
                      {f.pagos.length === 0 ? (
                        <span className="text-[12px] text-ink-muted">Sin pago creado</span>
                      ) : (
                        <ul className="space-y-1">
                          {f.pagos.map((p) => (
                            <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
                              <Badge variant={ESTADO_PAGO_BADGE[p.estado]}>{ESTADO_PAGO_LABEL[p.estado]}</Badge>
                              <span className="num text-ink-primary">{fmtUsd(p.monto, true)}</span>
                              <span className="text-ink-muted">
                                {CONCEPTO_PAGO_LABEL[p.concepto]}
                                {p.pagado_en ? ` · ${fmtDate(p.pagado_en)}` : ''}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {f.porLiquidar > 0 && !enCurso && <span className="num mt-1 block text-[11.5px] font-medium text-warning">Faltan {fmtUsd(f.porLiquidar, true)}</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {esCeo && f.porLiquidar > 0 && !enCurso && (
                        <Button size="sm" variant="secondary" disabled={!bidireccional} onClick={() => setPedir(f)} title={bidireccional ? 'Pide a Sellers crear el pago pendiente' : 'Activa «Lectura y avisos» en el Puente para poder pedirlo'}>
                          <Send className="h-3.5 w-3.5" /> Pedir pago
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p className="mt-2 text-[11.5px] leading-snug text-ink-muted">
        La comisión directa viene tal cual de Connexo Sellers. La comisión de red de los distribuidores y el bono por meta se estiman con la tabla de niveles vigente, así que pueden diferir del cierre oficial.
        {esCeo && !bidireccional && (
          <>
            {' '}
            Para pedir pagos desde aquí activa el modo «Lectura y avisos» en el{' '}
            <button type="button" onClick={onIrAPuente} className="font-medium text-accent-text hover:underline">
              Puente
            </button>
            .
          </>
        )}
      </p>

      <Modal
        open={!!pedir}
        onClose={() => setPedir(null)}
        title="Pedir pago a Sellers"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPedir(null)}>
              Cancelar
            </Button>
            <Button loading={enqueue.isPending} onClick={() => void confirmar()}>
              Poner en cola
            </Button>
          </>
        }
      >
        {pedir && (
          <div className="space-y-3 text-sm leading-relaxed text-ink-secondary">
            <p>
              Se pedirá crear en Connexo Sellers un pago <strong className="font-medium text-ink-primary">pendiente</strong> de <strong className="num font-medium text-ink-primary">{fmtUsd(pedir.porLiquidar, true)}</strong> para <strong className="font-medium text-ink-primary">{pedir.vendedor.nombre}</strong> por {CONCEPTO_PAGO_LABEL[conceptoDe(pedir)].toLowerCase()} de {etiquetaPeriodo(periodo)}.
            </p>
            <p className="text-[12.5px] text-ink-muted">Sale en la próxima sincronización. El pago nace esperando factura: el vendedor la sube y el área de pagos la cancela como siempre. Puedes cancelarlo desde la cola del Puente mientras no se envíe.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
