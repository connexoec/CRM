import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from 'lucide-react';
import { ChartCard, Funnel, RankedBars } from '@/features/marketing/charts';
import { Kpi } from '@/features/marketing/parts';
import { embudoLeads, periodoAnterior, periodoDe, resumenVendedores, tiempoPrimeraRespuestaHoras, totalesVentas } from '@/lib/crm';
import { fmtInt, fmtPct, fmtUsd } from '@/lib/format';
import { ETAPA_LEAD_LABEL, MOTIVO_PERDIDA_LABEL, ORIGEN_LEAD_LABEL, PLAN_LABEL } from '@/lib/labels';
import { ETAPA_LEAD_COLOR, PLAN_COLOR } from '@/lib/styles';
import { PLANES } from '@/types/domain';
import type { Cliente, CrmConfig, Lead, LeadEvent, MotivoPerdida, Vendedor, Venta } from '@/types/domain';
import type { AlertaCrm, TabCrm } from './alertas';

interface Props {
  leads: Lead[];
  leadEvents: LeadEvent[];
  vendedores: Vendedor[];
  clientes: Cliente[];
  ventas: Venta[];
  config: CrmConfig | undefined;
  alertas: AlertaCrm[];
  onAbrirLead: (id: string) => void;
  onAbrirCliente: (id: string) => void;
  onAbrirVendedor: (id: string) => void;
  onIrA: (tab: TabCrm) => void;
}

const DIA = 86_400_000;
const NEUTRO = 'rgb(var(--c-ink) / 0.42)';
const ETAPA_GANADO = 'rgb(var(--viz-etapa-6))';

const horas1 = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${h.toFixed(1).replace('.', ',')} h`);
const mesCorto = (periodo: string) => {
  const [y, m] = periodo.split('-').map(Number);
  const t = new Date(y, m - 1, 1).toLocaleDateString('es-EC', { month: 'short' }).replace('.', '');
  return `${t.charAt(0).toUpperCase()}${t.slice(1)} ${String(y).slice(2)}`;
};
const variacion = (cur: number, prev: number) => (prev > 0 ? (cur - prev) / prev : null);

export function ResumenTab({ leads, leadEvents, vendedores, ventas, alertas, onAbrirLead, onAbrirCliente, onAbrirVendedor, onIrA }: Props) {
  const hoy = useMemo(() => new Date(), []);
  const periodo = periodoDe(hoy);

  // Los últimos 6 meses (el actual al final): base de las tendencias y de la gráfica de facturación.
  const meses = useMemo(() => {
    const out = [periodo];
    for (let i = 0; i < 5; i++) out.unshift(periodoAnterior(out[0]));
    return out;
  }, [periodo]);

  const porMes = useMemo(
    () =>
      meses.map((p) => ({
        periodo: p,
        t: totalesVentas(ventas.filter((v) => periodoDe(v.creado_en) === p)),
        leads: leads.filter((l) => periodoDe(l.creado_en) === p).length,
      })),
    [meses, ventas, leads],
  );
  const actual = porMes[porMes.length - 1];
  const previo = porMes[porMes.length - 2];

  const k = useMemo(() => {
    const desde = hoy.getTime() - 90 * DIA;
    const cerrados = leads.filter((l) => l.cerrado_en && new Date(l.cerrado_en).getTime() >= desde && l.estado !== 'EN_CURSO');
    const ganados = cerrados.filter((l) => l.estado === 'GANADO').length;
    const recientes = leads.filter((l) => new Date(l.creado_en).getTime() >= desde);
    return {
      resueltos: cerrados.length,
      ganados,
      conversion: cerrados.length > 0 ? ganados / cerrados.length : null,
      respuesta: tiempoPrimeraRespuestaHoras(recientes),
    };
  }, [leads, hoy]);

  const pasos = useMemo(() => embudoLeads(leads, leadEvents), [leads, leadEvents]);
  const nGanados = useMemo(() => leads.filter((l) => l.estado === 'GANADO').length, [leads]);
  const etapasEmbudo = useMemo(
    () => [...pasos.map((p) => ({ nombre: ETAPA_LEAD_LABEL[p.etapa], valor: p.alcanzaron, color: ETAPA_LEAD_COLOR[p.etapa] })), { nombre: 'Ganado', valor: nGanados, color: ETAPA_GANADO }],
    [pasos, nGanados],
  );

  const perdidas = useMemo(() => {
    const m = new Map<MotivoPerdida, number>();
    for (const l of leads) if (l.estado === 'PERDIDO' && l.motivo_perdida) m.set(l.motivo_perdida, (m.get(l.motivo_perdida) ?? 0) + 1);
    return [...m.entries()].map(([motivo, n]) => ({ motivo, n })).sort((a, b) => b.n - a.n);
  }, [leads]);

  const porPlan = useMemo(() => {
    const delMes = ventas.filter((v) => !v.anulada_en && periodoDe(v.creado_en) === periodo);
    return PLANES.map((plan) => {
      const vs = delMes.filter((v) => v.plan === plan);
      return { plan, n: vs.length, monto: vs.reduce((s, v) => s + v.monto, 0) };
    });
  }, [ventas, periodo]);

  const origenes = useMemo(() => {
    const m = new Map<string, { origen: Lead['origen']; utm: string | null; leads: number; ganados: number; perdidos: number; ingresos: number }>();
    const ventaPorId = new Map(ventas.map((v) => [v.id, v]));
    for (const l of leads) {
      const clave = `${l.origen}|${l.utm_campaign ?? ''}`;
      const o = m.get(clave) ?? { origen: l.origen, utm: l.utm_campaign, leads: 0, ganados: 0, perdidos: 0, ingresos: 0 };
      o.leads++;
      if (l.estado === 'GANADO') {
        o.ganados++;
        o.ingresos += l.venta_id ? (ventaPorId.get(l.venta_id)?.monto ?? 0) : 0;
      } else if (l.estado === 'PERDIDO') o.perdidos++;
      m.set(clave, o);
    }
    return [...m.values()].sort((a, b) => b.leads - a.leads).slice(0, 8);
  }, [leads, ventas]);

  const ranking = useMemo(
    () =>
      resumenVendedores(vendedores, ventas, leads, [], periodo, hoy)
        .filter((r) => r.facturadoMes > 0)
        .sort((a, b) => b.facturadoMes - a.facturadoMes)
        .slice(0, 6),
    [vendedores, ventas, leads, periodo, hoy],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi etiqueta="Facturado del mes" valor={fmtUsd(actual.t.facturado)} variacion={variacion(actual.t.facturado, previo.t.facturado)} subeEsBueno tendencia={porMes.map((m) => m.t.facturado)} nota={`${fmtInt(actual.t.anuales)} ${actual.t.anuales === 1 ? 'plan anual' : 'planes anuales'}`} />
        <Kpi etiqueta="Planes vendidos" valor={fmtInt(actual.t.planes)} variacion={variacion(actual.t.planes, previo.t.planes)} subeEsBueno tendencia={porMes.map((m) => m.t.planes)} nota={actual.t.pruebas > 0 ? `y ${actual.t.pruebas} ${actual.t.pruebas === 1 ? 'prueba gratuita' : 'pruebas gratuitas'}` : undefined} />
        <Kpi etiqueta="Prospectos nuevos" valor={fmtInt(actual.leads)} variacion={variacion(actual.leads, previo.leads)} subeEsBueno tendencia={porMes.map((m) => m.leads)} />
        <div className="glass-panel rounded-lg p-4">
          <p className="eyebrow">Conversión (90 días)</p>
          <p className="mt-3 font-sans text-[28px] font-semibold leading-none tracking-tight text-ink-primary">{k.conversion == null ? '—' : fmtPct(k.conversion, 0)}</p>
          <p className="mt-3 text-[11.5px] leading-snug text-ink-muted">{k.resueltos > 0 ? `${k.ganados} ganados de ${k.resueltos} que ya se resolvieron. No cuenta a los que siguen en curso.` : 'Aún no se resuelve ningún prospecto.'}</p>
        </div>
        <div className="glass-panel rounded-lg p-4">
          <p className="eyebrow">Primera respuesta</p>
          <p className="mt-3 font-sans text-[28px] font-semibold leading-none tracking-tight text-ink-primary">{k.respuesta == null ? '—' : horas1(k.respuesta)}</p>
          <p className="mt-3 text-[11.5px] leading-snug text-ink-muted">Promedio entre que llega el prospecto y alguien lo contacta (últimos 90 días).</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          titulo="Embudo de prospectos"
          subtitulo="Cuántos llegaron al menos hasta cada etapa, aunque después se perdieran"
          tabla={{
            columnas: ['Etapa', 'Llegaron', 'De la etapa anterior'],
            filas: [...pasos.map((p) => [ETAPA_LEAD_LABEL[p.etapa], fmtInt(p.alcanzaron), p.conversion == null ? '—' : fmtPct(p.conversion)]), ['Ganado', fmtInt(nGanados), pasos[pasos.length - 1]?.alcanzaron ? fmtPct(nGanados / pasos[pasos.length - 1].alcanzaron) : '—']],
          }}
        >
          {pasos[0]?.alcanzaron ? <Funnel etapas={etapasEmbudo} formato={fmtInt} /> : <p className="py-10 text-center text-sm text-ink-muted">Aún no hay prospectos.</p>}
        </ChartCard>

        <PanelAlertasCrm alertas={alertas} onAbrirLead={onAbrirLead} onAbrirCliente={onAbrirCliente} onIrA={onIrA} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ChartCard
          titulo="Facturado por mes"
          subtitulo="Planes de pago, últimos 6 meses"
          tabla={{ columnas: ['Mes', 'Facturado', 'Planes', 'Anuales'], filas: porMes.map((m) => [mesCorto(m.periodo), fmtUsd(m.t.facturado), fmtInt(m.t.planes), fmtInt(m.t.anuales)]) }}
        >
          <RankedBars etiqueta="Facturado por mes" formato={(n) => fmtUsd(n)} items={porMes.map((m) => ({ id: m.periodo, nombre: mesCorto(m.periodo), valor: m.t.facturado, color: NEUTRO, detalle: `${m.t.planes} planes · ${m.t.anuales} anuales` }))} anchoEtiqueta="w-[5rem] sm:w-[6rem]" />
        </ChartCard>

        <ChartCard
          titulo="Ventas por plan"
          subtitulo="Este mes (las pruebas de CONNECTA no facturan)"
          tabla={{ columnas: ['Plan', 'Ventas', 'Facturado'], filas: porPlan.map((p) => [PLAN_LABEL[p.plan], fmtInt(p.n), fmtUsd(p.monto)]) }}
        >
          {porPlan.every((p) => p.n === 0) ? (
            <p className="py-8 text-center text-sm text-ink-muted">Todavía no hay ventas este mes.</p>
          ) : (
            <RankedBars etiqueta="Ventas por plan" formato={fmtInt} items={porPlan.map((p) => ({ id: p.plan, nombre: PLAN_LABEL[p.plan], valor: p.n, color: PLAN_COLOR[p.plan], detalle: p.monto > 0 ? `${fmtUsd(p.monto)} facturados` : 'Prueba gratuita de 7 días' }))} anchoEtiqueta="w-[6rem] sm:w-[7rem]" />
          )}
        </ChartCard>

        <ChartCard titulo="Por qué se pierden" subtitulo="Prospectos perdidos por motivo" tabla={{ columnas: ['Motivo', 'Prospectos'], filas: perdidas.map((p) => [MOTIVO_PERDIDA_LABEL[p.motivo], fmtInt(p.n)]) }}>
          {perdidas.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-muted">Todavía no se ha perdido ningún prospecto.</p>
          ) : (
            <RankedBars etiqueta="Pérdidas por motivo" formato={fmtInt} items={perdidas.map((p) => ({ id: p.motivo, nombre: MOTIVO_PERDIDA_LABEL[p.motivo], valor: p.n, color: NEUTRO }))} anchoEtiqueta="w-[8rem] sm:w-[11rem]" />
          )}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="glass-panel rounded-lg lg:col-span-2">
          <header className="border-b border-line px-4 py-3">
            <h2 className="card-title">Origen de los prospectos</h2>
            <p className="mt-0.5 text-xs text-ink-muted">Qué canales y campañas traen prospectos que de verdad compran</p>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line-strong">
                  {['Origen', 'Prospectos', 'Ganados', 'Perdidos', 'Conversión', 'Ingresos'].map((h, i) => (
                    <th key={h} scope="col" className={`eyebrow px-4 py-2.5 ${i > 0 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {origenes.map((o) => {
                  const resueltos = o.ganados + o.perdidos;
                  return (
                    <tr key={`${o.origen}|${o.utm ?? ''}`} className="border-t border-line">
                      <td className="px-4 py-3">
                        <span className="block text-[13px] font-medium text-ink-primary">{ORIGEN_LEAD_LABEL[o.origen]}</span>
                        {o.utm && <span className="block max-w-[260px] truncate font-mono text-[11.5px] text-ink-muted">{o.utm}</span>}
                      </td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{fmtInt(o.leads)}</td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{fmtInt(o.ganados)}</td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{fmtInt(o.perdidos)}</td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{resueltos > 0 ? fmtPct(o.ganados / resueltos, 0) : '—'}</td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{o.ingresos > 0 ? fmtUsd(o.ingresos) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {origenes.length === 0 && <p className="px-4 py-10 text-center text-sm text-ink-muted">Aún no hay prospectos.</p>}
          </div>
        </section>

        <ChartCard titulo="Mejores del mes" subtitulo="Vendedores por facturación" tabla={{ columnas: ['Vendedor', 'Facturado', 'Planes'], filas: ranking.map((r) => [r.vendedor.nombre, fmtUsd(r.facturadoMes), fmtInt(r.planesMes)]) }}>
          {ranking.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-muted">Nadie ha facturado todavía este mes.</p>
          ) : (
            <div className="space-y-1">
              <RankedBars etiqueta="Facturación por vendedor" formato={(n) => fmtUsd(n)} items={ranking.map((r) => ({ id: r.vendedor.id, nombre: r.vendedor.nombre, valor: r.facturadoMes, color: NEUTRO, detalle: `${r.planesMes} planes · ${r.anualesMes} anuales` }))} />
              <ul className="flex flex-wrap gap-x-3 gap-y-1 pt-2">
                {ranking.slice(0, 3).map((r) => (
                  <li key={r.vendedor.id}>
                    <button type="button" onClick={() => onAbrirVendedor(r.vendedor.id)} className="text-[12px] font-medium text-accent-text hover:underline">
                      Ver a {r.vendedor.nombre.split(' ')[0]}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </ChartCard>
      </div>
    </div>
  );
}

// ── Panel de atención ───────────────────────────────────────────────────────

const ICONO = { danger: OctagonAlert, warning: AlertTriangle, info: Info } as const;
const TONO = { danger: 'text-danger', warning: 'text-warning', info: 'text-info' } as const;

export function PanelAlertasCrm({ alertas, onAbrirLead, onAbrirCliente, onIrA }: { alertas: AlertaCrm[]; onAbrirLead: (id: string) => void; onAbrirCliente: (id: string) => void; onIrA: (t: TabCrm) => void }) {
  const visibles = alertas.slice(0, 7);
  return (
    <section className="glass-panel flex flex-col rounded-lg">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="card-title">Requiere atención</h2>
        {alertas.length > 0 && <span className="num rounded bg-veil/[0.08] px-1.5 text-[11px] text-ink-muted">{alertas.length}</span>}
      </header>
      {visibles.length === 0 ? (
        <div className="grid flex-1 place-items-center px-4 py-10 text-center">
          <div>
            <CheckCircle2 className="mx-auto h-5 w-5 text-success" />
            <p className="mt-2 text-sm text-ink-secondary">Todo en orden: nadie sin contacto y el puente al día.</p>
          </div>
        </div>
      ) : (
        <ul className="divide-hair">
          {visibles.map((a) => {
            const Icono = ICONO[a.tono];
            return (
              <li key={a.id}>
                <button type="button" onClick={() => (a.leadId ? onAbrirLead(a.leadId) : a.clienteId ? onAbrirCliente(a.clienteId) : a.tab && onIrA(a.tab))} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                  <Icono className={`mt-0.5 h-4 w-4 shrink-0 ${TONO[a.tono]}`} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium leading-snug text-ink-primary">{a.titulo}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ink-muted">{a.detalle}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {alertas.length > visibles.length && <p className="border-t border-line px-4 py-2.5 text-[11.5px] text-ink-muted">y {alertas.length - visibles.length} más…</p>}
    </section>
  );
}
