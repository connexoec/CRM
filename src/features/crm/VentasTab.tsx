import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Receipt } from 'lucide-react';
import { Badge, Button, Select } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { Pastilla } from '@/features/marketing/parts';
import { etiquetaPeriodo, periodoAnterior, periodoDe, periodoSiguiente, totalesVentas } from '@/lib/crm';
import { fmtDate, fmtInt, fmtUsd } from '@/lib/format';
import { PLAN_LABEL } from '@/lib/labels';
import { PLANES } from '@/types/domain';
import type { Cliente, Lead, PlanCrm, Vendedor, Venta } from '@/types/domain';
import { descargarCsv } from './csv';
import { KpiCrm, PlanBadge } from './parts';

interface Props {
  ventas: Venta[];
  clientes: Cliente[];
  vendedores: Vendedor[];
  leads: Lead[];
  /** Solo Dirección General descarga datos. */
  esCeo: boolean;
  onAbrirCliente: (id: string) => void;
  onAbrirVendedor: (id: string) => void;
  onAbrirLead: (id: string) => void;
}

/** Los filtros guardables de Ventas, sin filtrar. El mes no se guarda: una vista siempre abre el mes en curso. */
const VISTA_BASE = { vendedor: 'todos', plan: 'todos' };

export function VentasTab({ ventas, clientes, vendedores, leads, esCeo, onAbrirCliente, onAbrirVendedor, onAbrirLead }: Props) {
  const hoy = useMemo(() => new Date(), []);
  const actual = periodoDe(hoy);
  const [periodo, setPeriodo] = useState(actual);
  const [vendedor, setVendedor] = useState<'todos' | string>('todos');
  const [plan, setPlan] = useState<'todos' | PlanCrm>('todos');
  const [conAnuladas, setConAnuladas] = useState(false);

  const clienteDe = useMemo(() => new Map(clientes.map((c) => [c.id, c])), [clientes]);
  const vendedorDe = useMemo(() => new Map(vendedores.map((v) => [v.id, v])), [vendedores]);
  const leadDeVenta = useMemo(() => new Map(leads.filter((l) => l.venta_id).map((l) => [l.venta_id as string, l])), [leads]);

  const delPeriodo = useMemo(() => ventas.filter((v) => periodoDe(v.creado_en) === periodo), [ventas, periodo]);
  const filtradas = useMemo(
    () =>
      delPeriodo
        .filter((v) => (vendedor === 'todos' || v.vendedor_id === vendedor) && (plan === 'todos' || v.plan === plan) && (conAnuladas || !v.anulada_en))
        .sort((a, b) => b.creado_en.localeCompare(a.creado_en)),
    [delPeriodo, vendedor, plan, conAnuladas],
  );
  const t = useMemo(() => totalesVentas(filtradas), [filtradas]);
  const nAnuladas = delPeriodo.filter((v) => v.anulada_en).length;
  const vendedoresDelMes = useMemo(() => vendedores.filter((v) => delPeriodo.some((x) => x.vendedor_id === v.id)), [vendedores, delPeriodo]);

  function exportar() {
    descargarCsv(
      `ventas-${periodo}.csv`,
      ['Fecha', 'Cliente', 'Teléfono', 'Correo', 'Plan', 'Frecuencia', 'Monto', 'Comisión', 'Vendedor', 'Estado'],
      filtradas.map((v) => [fmtDate(v.creado_en), v.cliente_nombre, v.cliente_telefono, v.cliente_email, v.plan, v.frecuencia, v.monto, v.comision, vendedorDe.get(v.vendedor_id)?.nombre ?? '', v.anulada_en ? 'Anulada' : 'Vigente']),
    );
  }

  if (ventas.length === 0) {
    return <EmptyState icon={<Receipt className="h-5 w-5" />} title="Todavía no hay ventas" hint="Las ventas se registran en Connexo Sellers y llegan aquí solas con cada sincronización (pestaña Puente)." />;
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
        {periodo !== actual && (
          <Button size="sm" variant="ghost" onClick={() => setPeriodo(actual)}>
            Este mes
          </Button>
        )}
        <div className="w-full min-[420px]:w-44">
          <Select aria-label="Filtrar por vendedor" value={vendedor} onChange={(e) => setVendedor(e.target.value)} className="!h-9">
            <option value="todos">Todos los vendedores</option>
            {vendedoresDelMes.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-full min-[420px]:w-36">
          <Select aria-label="Filtrar por plan" value={plan} onChange={(e) => setPlan(e.target.value as 'todos' | PlanCrm)} className="!h-9">
            <option value="todos">Todos los planes</option>
            {PLANES.map((p) => (
              <option key={p} value={p}>
                {PLAN_LABEL[p]}
              </option>
            ))}
          </Select>
        </div>
        <VistasGuardadas
          clave="crm-ventas"
          actuales={{ vendedor, plan }}
          porDefecto={VISTA_BASE}
          opciones={{ vendedor: ['todos', ...vendedoresDelMes.map((v) => v.id)], plan: ['todos', ...PLANES] }}
          onAplicar={(v) => {
            setVendedor(v.vendedor);
            setPlan(v.plan as 'todos' | PlanCrm);
          }}
        />
        {nAnuladas > 0 && (
          <Pastilla activa={conAnuladas} onClick={() => setConAnuladas((v) => !v)} conteo={nAnuladas}>
            Ver anuladas
          </Pastilla>
        )}
        {esCeo && (
          <Button size="sm" variant="secondary" className="sm:ml-auto" onClick={exportar} disabled={filtradas.length === 0}>
            <Download className="h-3.5 w-3.5" /> Descargar
          </Button>
        )}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCrm etiqueta="Facturado" valor={fmtUsd(t.facturado)} nota="Planes de pago vigentes" />
        <KpiCrm etiqueta="Planes vendidos" valor={fmtInt(t.planes)} nota={`${fmtInt(t.anuales)} ${t.anuales === 1 ? 'anual' : 'anuales'}`} />
        <KpiCrm etiqueta="Comisiones" valor={fmtUsd(t.comisiones)} nota="Directas, según Sellers" />
        <KpiCrm etiqueta="Pruebas CONNECTA" valor={fmtInt(t.pruebas)} nota="7 días gratis" />
        <KpiCrm etiqueta="Ticket promedio" valor={t.planes > 0 ? fmtUsd(t.facturado / t.planes) : '—'} nota="Facturado ÷ planes" />
      </div>

      {filtradas.length === 0 ? (
        <p className="glass-panel rounded-lg px-4 py-10 text-center text-sm text-ink-muted">No hay ventas en {etiquetaPeriodo(periodo)} con estos filtros.</p>
      ) : (
        <section className="glass-panel overflow-hidden rounded-lg">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line-strong">
                  {['Fecha', 'Cliente', 'Plan', 'Monto', 'Comisión', 'Vendedor', 'Prospecto'].map((h, i) => (
                    <th key={h} scope="col" className={`eyebrow px-4 py-2.5 ${i === 3 || i === 4 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtradas.map((v) => {
                  const cliente = v.cliente_id ? clienteDe.get(v.cliente_id) : undefined;
                  const vend = vendedorDe.get(v.vendedor_id);
                  const lead = leadDeVenta.get(v.id);
                  return (
                    <tr key={v.id} className={`border-t border-line ${v.anulada_en ? 'opacity-60' : ''}`}>
                      <td className="num whitespace-nowrap px-4 py-3 text-[12.5px] text-ink-secondary">{fmtDate(v.creado_en)}</td>
                      <td className="px-4 py-3">
                        {cliente ? (
                          <button type="button" onClick={() => onAbrirCliente(cliente.id)} className="block max-w-[220px] truncate text-left text-[13px] font-medium text-ink-primary hover:text-accent-text focus-visible:outline-none focus-visible:underline">
                            {cliente.nombre}
                          </button>
                        ) : (
                          <span className="block max-w-[220px] truncate text-[13px] font-medium text-ink-primary">{v.cliente_nombre ?? 'Sin nombre'}</span>
                        )}
                        <span className="block max-w-[220px] truncate text-[11.5px] text-ink-muted">{v.cliente_telefono ?? v.cliente_email ?? ''}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <PlanBadge plan={v.plan} frecuencia={v.frecuencia} />
                          {v.anulada_en && <Badge variant="error">Anulada</Badge>}
                        </span>
                      </td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{v.monto > 0 ? fmtUsd(v.monto, true) : 'Gratis'}</td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-secondary">{v.monto > 0 ? fmtUsd(v.comision, true) : '—'}</td>
                      <td className="px-4 py-3 text-[12.5px]">
                        {vend ? (
                          <button type="button" onClick={() => onAbrirVendedor(vend.id)} className="text-ink-secondary hover:text-accent-text focus-visible:outline-none focus-visible:underline">
                            {vend.nombre}
                          </button>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[12.5px]">
                        {lead ? (
                          <button type="button" onClick={() => onAbrirLead(lead.id)} className="font-medium text-accent-text hover:underline">
                            Ganó a {lead.nombre.split(' ')[0]}
                          </button>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className="mt-2 text-[11.5px] text-ink-muted">Las ventas se registran, corrigen o anulan en Connexo Sellers; aquí se ven en modo lectura y se refrescan con cada sincronización.</p>
    </div>
  );
}
