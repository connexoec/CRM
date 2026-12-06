import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Info, OctagonAlert } from 'lucide-react';
import { Select } from '@/components/ui';
import { addDays, fmtDay, fmtInt, fmtMes, fmtPct, fmtUsd, fmtX, parseDia, startOfDay, toDateInput } from '@/lib/format';
import { CANAL_LABEL, ETAPAS_EMBUDO, OBJETIVO_LABEL } from '@/lib/labels';
import {
  diasDeRango,
  enPeriodo,
  nivelPresupuesto,
  periodoDe,
  ratios,
  sumar,
  variacion,
  type Totales,
} from '@/lib/marketing';
import { CANAL_COLOR, EMBUDO_PASOS, NIVEL_STYLE } from '@/lib/styles';
import { CANALES_PAUTA, OBJETIVOS_CAMPANA } from '@/types/domain';
import type { Campaign, CanalPauta, ChannelBudget, MarketingMetric, ObjetivoCampana } from '@/types/domain';
import { calcularAlertas, type Alerta, type TabMarketing } from './alertas';
import { ChartCard, Funnel, Meter, RankedBars, TimeSeries, type SerieTiempo } from './charts';
import { BarraFiltros, CanalChip, Kpi, Pastilla } from './parts';

interface Props {
  campanas: Campaign[];
  metricas: MarketingMetric[];
  presupuestos: ChannelBudget[];
  esCeo: boolean;
  puedeEditar: boolean;
  onAbrirCampana: (id: string) => void;
  onIrA: (tab: TabMarketing) => void;
  /** Abre el registro de resultados de una campaña en un día (el recordatorio «falta cargar»). */
  onRegistrarDia?: (campanaId: string, fecha: string) => void;
}

const RANGOS = [
  { id: '7', label: '7 días' },
  { id: '30', label: '30 días' },
  { id: '90', label: '90 días' },
  { id: 'mes', label: 'Este mes' },
] as const;
type RangoId = (typeof RANGOS)[number]['id'];

type MedidaId = 'gasto' | 'clics' | 'leads' | 'conversiones' | 'ingresos';

const usd = (n: number | null, centavos = true) => (n == null ? '—' : fmtUsd(n, centavos));

export function ResumenTab({ campanas, metricas, presupuestos, esCeo, puedeEditar, onAbrirCampana, onIrA, onRegistrarDia }: Props) {
  const [rango, setRango] = useState<RangoId>('30');
  const [canal, setCanal] = useState<'todos' | CanalPauta>('todos');
  const [objetivo, setObjetivo] = useState<'todos' | ObjetivoCampana>('todos');
  const [medida, setMedida] = useState<MedidaId>('gasto');

  const hoy = useMemo(() => new Date(), []);

  // ── Periodo y periodo anterior de igual duración ──────────────────────────
  const { desde, hasta, prevDesde, prevHasta, dias } = useMemo(() => {
    const fin = startOfDay(hoy);
    const ini = rango === 'mes' ? new Date(fin.getFullYear(), fin.getMonth(), 1) : addDays(fin, -(Number(rango) - 1));
    const n = Math.round((fin.getTime() - ini.getTime()) / 86_400_000) + 1;
    return {
      desde: toDateInput(ini),
      hasta: toDateInput(fin),
      prevDesde: toDateInput(addDays(ini, -n)),
      prevHasta: toDateInput(addDays(ini, -1)),
      dias: diasDeRango(toDateInput(ini), toDateInput(fin)),
    };
  }, [rango, hoy]);

  // ── Datos filtrados (los filtros acotan todo lo que hay debajo) ───────────
  const filtradas = useMemo(
    () => campanas.filter((c) => (canal === 'todos' || c.canal === canal) && (objetivo === 'todos' || c.objetivo === objetivo)),
    [campanas, canal, objetivo],
  );
  const infoCampana = useMemo(() => new Map(filtradas.map((c) => [c.id, c])), [filtradas]);
  const mFiltradas = useMemo(() => metricas.filter((m) => infoCampana.has(m.campaign_id)), [metricas, infoCampana]);
  const enRango = useMemo(() => mFiltradas.filter((m) => m.fecha >= desde && m.fecha <= hasta), [mFiltradas, desde, hasta]);
  const enPrevio = useMemo(() => mFiltradas.filter((m) => m.fecha >= prevDesde && m.fecha <= prevHasta), [mFiltradas, prevDesde, prevHasta]);

  const tot = useMemo(() => sumar(enRango), [enRango]);
  const prev = useMemo(() => sumar(enPrevio), [enPrevio]);
  const r = ratios(tot);
  const rPrev = ratios(prev);

  // Tendencia en miniatura: hasta 12 tramos del periodo.
  const tramos = useMemo(() => {
    const tam = Math.max(1, Math.ceil(dias.length / 12));
    const porDia = new Map<string, MarketingMetric[]>();
    for (const m of enRango) {
      const lista = porDia.get(m.fecha);
      if (lista) lista.push(m);
      else porDia.set(m.fecha, [m]);
    }
    const out: Totales[] = [];
    for (let i = 0; i < dias.length; i += tam) {
      out.push(sumar(dias.slice(i, i + tam).flatMap((d) => porDia.get(d) ?? [])));
    }
    return out;
  }, [dias, enRango]);

  const unSoloObjetivo = objetivo !== 'todos' ? objetivo : null;
  const etLeads = unSoloObjetivo ? ETAPAS_EMBUDO[unSoloObjetivo].leads : 'Leads';
  const etConv = unSoloObjetivo ? ETAPAS_EMBUDO[unSoloObjetivo].conversiones : 'Adquisiciones';

  // ── Serie temporal por canal ──────────────────────────────────────────────
  const canalesVisibles = CANALES_PAUTA.filter((c) => filtradas.some((x) => x.canal === c));
  const etiquetaMedida: Record<MedidaId, string> = { gasto: 'Gasto', clics: 'Clics', leads: etLeads, conversiones: etConv, ingresos: 'Ingresos atribuidos' };
  const esDinero = medida === 'gasto' || medida === 'ingresos';
  const fmtMedida = (n: number) => (esDinero ? fmtUsd(n, n < 100) : fmtInt(n));

  const series: SerieTiempo[] = useMemo(() => {
    const acum = new Map<string, number>();
    for (const m of enRango) {
      const c = infoCampana.get(m.campaign_id);
      if (!c) continue;
      const k = `${c.canal}|${m.fecha}`;
      acum.set(k, (acum.get(k) ?? 0) + m[medida]);
    }
    // Los días posteriores al último registrado de ese canal aún no se cargan: sin dato, no «cero».
    // (Se mide por canal: que Meta ya tenga hoy no vuelve «cero» a los que todavía no cargan.)
    const ultimaPorCanal = new Map<CanalPauta, string>();
    for (const m of enRango) {
      const c = infoCampana.get(m.campaign_id)?.canal;
      if (c && m.fecha > (ultimaPorCanal.get(c) ?? '')) ultimaPorCanal.set(c, m.fecha);
    }
    return canalesVisibles.map((c) => {
      const ultima = ultimaPorCanal.get(c) ?? '';
      return {
        id: c,
        nombre: CANAL_LABEL[c],
        color: CANAL_COLOR[c],
        valores: dias.map((d) => (d > ultima ? null : acum.get(`${c}|${d}`) ?? 0)),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enRango, infoCampana, medida, dias, canalesVisibles.join('|')]);

  // ── Rendimiento por canal ─────────────────────────────────────────────────
  const porCanal = useMemo(
    () =>
      canalesVisibles.map((c) => {
        const t = sumar(enRango.filter((m) => infoCampana.get(m.campaign_id)?.canal === c));
        return { canal: c, t, r: ratios(t) };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enRango, infoCampana, canalesVisibles.join('|')],
  );

  // ── Embudos (uno por objetivo con campañas en el filtro) ──────────────────
  const objetivosVisibles = OBJETIVOS_CAMPANA.filter((o) => filtradas.some((c) => c.objetivo === o));

  // ── Presupuesto del mes en curso (no depende de los filtros) ──────────────
  const periodo = periodoDe(hoy);
  const gastoMes = useMemo(() => {
    const canalDe = new Map(campanas.map((c) => [c.id, c.canal]));
    const out = new Map<CanalPauta, number>();
    for (const m of metricas) {
      if (!enPeriodo(m.fecha, periodo)) continue;
      const c = canalDe.get(m.campaign_id);
      if (c) out.set(c, (out.get(c) ?? 0) + m.gasto);
    }
    return out;
  }, [campanas, metricas, periodo]);

  const alertas = useMemo(
    () => calcularAlertas({ campanas, metricas, presupuestos, esCeo, puedeEditar, hoy }),
    [campanas, metricas, presupuestos, esCeo, puedeEditar, hoy],
  );

  return (
    <div className="space-y-5">
      {/* Filtros: una sola fila, arriba de todo lo que acotan */}
      <BarraFiltros>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Rango de fechas">
          {RANGOS.map((o) => (
            <Pastilla key={o.id} activa={rango === o.id} onClick={() => setRango(o.id)}>
              {o.label}
            </Pastilla>
          ))}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          <div className="w-full min-[420px]:w-40">
            <Select aria-label="Filtrar por canal" value={canal} onChange={(e) => setCanal(e.target.value as 'todos' | CanalPauta)} className="!h-9">
              <option value="todos">Todos los canales</option>
              {CANALES_PAUTA.map((c) => (
                <option key={c} value={c}>
                  {CANAL_LABEL[c]}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-full min-[420px]:w-48">
            <Select aria-label="Filtrar por objetivo" value={objetivo} onChange={(e) => setObjetivo(e.target.value as 'todos' | ObjetivoCampana)} className="!h-9">
              <option value="todos">Vendedores y prospectos</option>
              {OBJETIVOS_CAMPANA.map((o) => (
                <option key={o} value={o}>
                  {OBJETIVO_LABEL[o]}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </BarraFiltros>

      {/* Cifras clave frente al periodo anterior */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi etiqueta="Gasto" valor={fmtUsd(tot.gasto)} variacion={variacion(tot.gasto, prev.gasto)} subeEsBueno={null} tendencia={tramos.map((t) => t.gasto)} />
        <Kpi
          etiqueta={etLeads}
          valor={fmtInt(tot.leads)}
          variacion={variacion(tot.leads, prev.leads)}
          subeEsBueno
          tendencia={tramos.map((t) => t.leads)}
          nota={unSoloObjetivo ? undefined : 'Postulantes + prospectos'}
        />
        <Kpi
          etiqueta={etConv}
          valor={fmtInt(tot.conversiones)}
          variacion={variacion(tot.conversiones, prev.conversiones)}
          subeEsBueno
          tendencia={tramos.map((t) => t.conversiones)}
          nota={unSoloObjetivo ? undefined : 'Vendedores activados + clientes'}
        />
        <Kpi etiqueta="Costo por adquisición" valor={usd(r.cpa)} variacion={variacion(r.cpa, rPrev.cpa)} subeEsBueno={false} tendencia={tramos.map((t) => ratios(t).cpa)} nota="CPA = gasto ÷ adquisiciones" />
        <Kpi
          etiqueta="Retorno del gasto"
          valor={r.roas == null ? '—' : fmtX(r.roas)}
          variacion={variacion(r.roas, rPrev.roas)}
          subeEsBueno
          tendencia={tramos.map((t) => ratios(t).roas)}
          nota="ROAS = ingresos ÷ gasto"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          titulo={`${etiquetaMedida[medida]} por día`}
          subtitulo={canal === 'todos' ? 'Por canal de pauta' : CANAL_LABEL[canal]}
          acciones={
            <div className="w-40">
              <Select aria-label="Medida del gráfico" value={medida} onChange={(e) => setMedida(e.target.value as MedidaId)} className="!h-8 !text-[12.5px]">
                {(Object.keys(etiquetaMedida) as MedidaId[]).map((k) => (
                  <option key={k} value={k}>
                    {etiquetaMedida[k]}
                  </option>
                ))}
              </Select>
            </div>
          }
          tabla={{
            columnas: ['Día', ...series.map((s) => s.nombre)],
            filas: dias.map((d, i) => [fmtDiaTabla(d), ...series.map((s) => (s.valores[i] == null ? '—' : fmtMedida(s.valores[i] as number)))]),
          }}
        >
          {series.length === 0 ? (
            <p className="py-16 text-center text-sm text-ink-muted">No hay campañas con estos filtros.</p>
          ) : (
            <TimeSeries dias={dias} series={series} formato={fmtMedida} formatoEje={esDinero ? (n) => fmtUsd(n) : undefined} etiqueta={`${etiquetaMedida[medida]} por día`} />
          )}
        </ChartCard>

        <PanelAlertas alertas={alertas} onAbrirCampana={onAbrirCampana} onIrA={onIrA} onRegistrarDia={onRegistrarDia} />
      </div>

      {/* Embudos de adquisición */}
      <div className={`grid gap-5 ${objetivosVisibles.length > 1 ? 'lg:grid-cols-2' : ''}`}>
        {objetivosVisibles.length === 0 && (
          <p className="glass-panel rounded-lg px-4 py-10 text-center text-sm text-ink-muted">No hay campañas con estos filtros.</p>
        )}
        {objetivosVisibles.map((o) => {
          const t = sumar(enRango.filter((m) => infoCampana.get(m.campaign_id)?.objetivo === o));
          const et = ETAPAS_EMBUDO[o];
          const etapas = [
            { nombre: 'Clics', valor: t.clics, color: EMBUDO_PASOS[0] },
            { nombre: et.leads, valor: t.leads, color: EMBUDO_PASOS[1] },
            { nombre: et.conversiones, valor: t.conversiones, color: EMBUDO_PASOS[2] },
          ];
          const rr = ratios(t);
          return (
            <ChartCard
              key={o}
              titulo={`Embudo · ${OBJETIVO_LABEL[o]}`}
              subtitulo={`${fmtInt(t.impresiones)} impresiones · CTR ${rr.ctr == null ? '—' : fmtPct(rr.ctr)}`}
              tabla={{
                columnas: ['Etapa', 'Cantidad', 'De la etapa anterior'],
                filas: [
                  ['Impresiones', fmtInt(t.impresiones), '—'],
                  ['Clics', fmtInt(t.clics), rr.ctr == null ? '—' : fmtPct(rr.ctr)],
                  [et.leads, fmtInt(t.leads), rr.clicALead == null ? '—' : fmtPct(rr.clicALead)],
                  [et.conversiones, fmtInt(t.conversiones), rr.leadAConversion == null ? '—' : fmtPct(rr.leadAConversion)],
                ],
              }}
            >
              {t.clics === 0 ? <p className="py-10 text-center text-sm text-ink-muted">Sin resultados en este periodo.</p> : <Funnel etapas={etapas} formato={fmtInt} />}
              <p className="mt-4 border-t border-line pt-3 text-[12px] text-ink-muted">
                Costo por {et.leads.toLowerCase().replace(/s$/, '')}: <strong className="num font-medium text-ink-primary">{usd(rr.cpl)}</strong> · costo por {o === 'VENDEDORES' ? 'vendedor activado' : 'cliente'}:{' '}
                <strong className="num font-medium text-ink-primary">{usd(rr.cpa)}</strong>
              </p>
            </ChartCard>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="glass-panel rounded-lg p-4 sm:p-5">
          <header className="mb-4">
            <h2 className="card-title">Presupuesto de {fmtMes(parseDia(periodo)).toLowerCase()}</h2>
            <p className="mt-0.5 text-xs text-ink-muted">Gasto frente al tope de cada canal · no depende de los filtros</p>
          </header>
          <ul className="space-y-4">
            {CANALES_PAUTA.map((c) => {
              const asignado = presupuestos.find((b) => b.canal === c && enPeriodo(b.periodo, periodo))?.monto ?? 0;
              const gastado = gastoMes.get(c) ?? 0;
              const nivel = nivelPresupuesto(gastado, asignado);
              const s = NIVEL_STYLE[nivel];
              return (
                <li key={c}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <CanalChip canal={c} />
                    <span className={`text-[11.5px] font-medium ${s.text}`}>{s.label}</span>
                  </div>
                  <Meter ratio={asignado > 0 ? gastado / asignado : gastado > 0 ? 2 : 0} nivel={nivel} etiqueta={`Presupuesto de ${CANAL_LABEL[c]}`} />
                  <p className="mt-1.5 text-[12px] text-ink-muted">
                    <span className="num text-ink-primary">{fmtUsd(gastado)}</span> de <span className="num">{asignado > 0 ? fmtUsd(asignado) : 'sin asignar'}</span>
                    {asignado > 0 && <span className="num"> · {fmtPct(gastado / asignado, 0)}</span>}
                  </p>
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => onIrA('presupuestos')} className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-accent-text hover:underline">
            Ver presupuestos <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>

        <ChartCard
          titulo="Costo por adquisición"
          subtitulo="Menor es mejor · por canal"
          tabla={{
            columnas: ['Canal', 'Gasto', 'Adquisiciones', 'CPA'],
            filas: porCanal.map((p) => [CANAL_LABEL[p.canal], fmtUsd(p.t.gasto), fmtInt(p.t.conversiones), usd(p.r.cpa)]),
          }}
        >
          <RankedBars
            etiqueta="Costo por adquisición por canal"
            formato={(n) => fmtUsd(n, true)}
            items={porCanal
              .filter((p) => p.r.cpa != null)
              .sort((a, b) => (a.r.cpa as number) - (b.r.cpa as number))
              .map((p) => ({ id: p.canal, nombre: CANAL_LABEL[p.canal], valor: p.r.cpa as number, color: CANAL_COLOR[p.canal], detalle: `${fmtUsd(p.t.gasto)} gastados · ${fmtInt(p.t.conversiones)} adquisiciones` }))}
          />
          {porCanal.every((p) => p.r.cpa == null) && <p className="py-8 text-center text-sm text-ink-muted">Aún no hay adquisiciones en este periodo.</p>}
        </ChartCard>

        <ChartCard
          titulo="Retorno del gasto (ROAS)"
          subtitulo="Mayor es mejor · por canal"
          tabla={{
            columnas: ['Canal', 'Gasto', 'Ingresos', 'ROAS'],
            filas: porCanal.map((p) => [CANAL_LABEL[p.canal], fmtUsd(p.t.gasto), fmtUsd(p.t.ingresos), p.r.roas == null ? '—' : fmtX(p.r.roas)]),
          }}
        >
          <RankedBars
            etiqueta="Retorno del gasto por canal"
            formato={fmtX}
            items={porCanal
              .filter((p) => p.r.roas != null)
              .sort((a, b) => (b.r.roas as number) - (a.r.roas as number))
              .map((p) => ({ id: p.canal, nombre: CANAL_LABEL[p.canal], valor: p.r.roas as number, color: CANAL_COLOR[p.canal], detalle: `${fmtUsd(p.t.ingresos)} de ingresos · ${fmtUsd(p.t.gasto)} gastados` }))}
          />
          {porCanal.every((p) => p.r.roas == null) && <p className="py-8 text-center text-sm text-ink-muted">Aún no hay ingresos atribuidos en este periodo.</p>}
        </ChartCard>
      </div>

      {/* Tabla de rendimiento: todas las razones, una fila por canal */}
      <section className="glass-panel rounded-lg">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="card-title">Rendimiento por canal</h2>
          <p className="text-xs text-ink-muted">
            {desde === hasta ? fmtDay(parseDia(hasta)) : `${fmtDay(parseDia(desde))} → ${fmtDay(parseDia(hasta))}`} · {objetivo === 'todos' ? 'ambos objetivos' : OBJETIVO_LABEL[objetivo].toLowerCase()}
          </p>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line-strong">
                {['Canal', 'Gasto', 'Clics', 'CTR', 'CPC', etLeads, 'Costo/lead', etConv, 'CPA', 'Ingresos', 'ROAS'].map((h, i) => (
                  <th key={h} className={`eyebrow px-4 py-2.5 ${i > 0 ? 'text-right' : ''}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {porCanal.map((p) => (
                <FilaRendimiento key={p.canal} nombre={<CanalChip canal={p.canal} />} t={p.t} />
              ))}
              {porCanal.length > 1 && <FilaRendimiento nombre={<span className="text-[12.5px] font-semibold text-ink-primary">Total</span>} t={tot} total />}
            </tbody>
          </table>
          {porCanal.length === 0 && <p className="px-4 py-10 text-center text-sm text-ink-muted">No hay campañas con estos filtros.</p>}
        </div>
      </section>
    </div>
  );
}

function fmtDiaTabla(d: string) {
  const [, m, dd] = d.split('-');
  return `${dd}/${m}`;
}

function FilaRendimiento({ nombre, t, total }: { nombre: React.ReactNode; t: Totales; total?: boolean }) {
  const r = ratios(t);
  const celda = 'num px-4 py-3 text-right text-[13px] text-ink-primary';
  return (
    <tr className={`border-t border-line ${total ? 'bg-veil/[0.03] font-medium' : ''}`}>
      <td className="px-4 py-3">{nombre}</td>
      <td className={celda}>{fmtUsd(t.gasto)}</td>
      <td className={celda}>{fmtInt(t.clics)}</td>
      <td className={celda}>{r.ctr == null ? '—' : fmtPct(r.ctr)}</td>
      <td className={celda}>{usd(r.cpc)}</td>
      <td className={celda}>{fmtInt(t.leads)}</td>
      <td className={celda}>{usd(r.cpl)}</td>
      <td className={celda}>{fmtInt(t.conversiones)}</td>
      <td className={celda}>{usd(r.cpa)}</td>
      <td className={celda}>{fmtUsd(t.ingresos)}</td>
      <td className={celda}>{r.roas == null ? '—' : fmtX(r.roas)}</td>
    </tr>
  );
}

// ── Panel de atención ───────────────────────────────────────────────────────

const ICONO = { danger: OctagonAlert, warning: AlertTriangle, info: Info } as const;
const TONO = { danger: 'text-danger', warning: 'text-warning', info: 'text-info' } as const;

function PanelAlertas({ alertas, onAbrirCampana, onIrA, onRegistrarDia }: { alertas: Alerta[]; onAbrirCampana: (id: string) => void; onIrA: (t: TabMarketing) => void; onRegistrarDia?: (campanaId: string, fecha: string) => void }) {
  const visibles = alertas.slice(0, 6);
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
            <p className="mt-2 text-sm text-ink-secondary">Todo en orden: sin presupuestos en riesgo ni aprobaciones pendientes.</p>
          </div>
        </div>
      ) : (
        <ul className="divide-hair">
          {visibles.map((a) => {
            const Icono = ICONO[a.tono];
            return (
              <li key={a.id} className="flex items-start transition-colors hover:bg-veil/[0.04]">
                <button type="button" onClick={() => (a.campanaId ? onAbrirCampana(a.campanaId) : a.tab && onIrA(a.tab))} className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left">
                  <Icono className={`mt-0.5 h-4 w-4 shrink-0 ${TONO[a.tono]}`} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium leading-snug text-ink-primary">{a.titulo}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ink-muted">{a.detalle}</span>
                  </span>
                </button>
                {a.campanaId && a.registrarDia && onRegistrarDia && (
                  <button
                    type="button"
                    onClick={() => onRegistrarDia(a.campanaId as string, a.registrarDia as string)}
                    className="mr-3 mt-2.5 shrink-0 rounded-md border border-line-strong px-2.5 py-1 text-[12px] font-medium text-ink-secondary transition-colors hover:border-accent/45 hover:text-ink-primary"
                  >
                    Cargar
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {alertas.length > visibles.length && <p className="border-t border-line px-4 py-2.5 text-[11.5px] text-ink-muted">y {alertas.length - visibles.length} más…</p>}
    </section>
  );
}

