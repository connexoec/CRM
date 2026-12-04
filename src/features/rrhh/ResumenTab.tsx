import { useMemo } from 'react';
import { AlertTriangle, ArrowRight, CalendarPlus, CheckCircle2, Info, OctagonAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ChartCard, Funnel, RankedBars } from '@/features/marketing/charts';
import { fmtDate, fmtInt, fmtPct, fmtTime } from '@/lib/format';
import { ETAPA_CORTA, MOTIVO_SALIDA_LABEL, ORIGEN_LABEL } from '@/lib/labels';
import { embudo, esActivo, enProceso, estaEstancado, medianaHastaActivar, porOrigen, retencion, salidasPorMotivo, tiempoPorEtapa, UMBRAL_ESTANCADO_DIAS } from '@/lib/rrhh';
import { ETAPA_COLOR } from '@/lib/styles';
import { Button } from '@/components/ui';
import type { CalendarEvent, Candidate, CandidateCheck, CandidateEvent, ChecklistItem } from '@/types/domain';
import { calcularAlertasRrhh, type AlertaRrhh, type TabRrhh } from './alertas';
import { KpiRrhh } from './parts';

interface Props {
  candidatos: Candidate[];
  items: ChecklistItem[];
  checks: CandidateCheck[];
  eventos: CandidateEvent[];
  /** Eventos del calendario (se filtran aquí los de capacitación); `null` = sin acceso al Calendario. */
  jornadas: CalendarEvent[] | null;
  puedeProgramar: boolean;
  onAbrirCandidato: (id: string) => void;
  onIrA: (tab: TabRrhh) => void;
  onProgramar: () => void;
}

const dias1 = (n: number) => `${n.toFixed(1).replace('.', ',')} d`;
const NEUTRO = 'rgb(var(--c-ink) / 0.42)';

export function ResumenTab({ candidatos, items, checks, eventos, jornadas, puedeProgramar, onAbrirCandidato, onIrA, onProgramar }: Props) {
  const hoy = useMemo(() => new Date(), []);

  const k = useMemo(() => {
    const enCurso = candidatos.filter(enProceso);
    const activos = candidatos.filter(esActivo);
    const activados = candidatos.filter((c) => c.activado_en);
    const descartados = candidatos.filter((c) => c.estado === 'DESCARTADO' && !c.activado_en);
    const resueltos = activados.length + descartados.length;
    return {
      enCurso: enCurso.length,
      estancados: candidatos.filter((c) => estaEstancado(c, hoy)).length,
      activos: activos.length,
      bajas: candidatos.filter((c) => c.estado === 'BAJA').length,
      conversion: resueltos > 0 ? activados.length / resueltos : null,
      activados: activados.length,
      resueltos,
      mediana: medianaHastaActivar(candidatos),
      r30: retencion(candidatos, 30, hoy),
      r60: retencion(candidatos, 60, hoy),
      r90: retencion(candidatos, 90, hoy),
    };
  }, [candidatos, hoy]);

  const pasos = useMemo(() => embudo(candidatos, eventos), [candidatos, eventos]);
  // «Vendedor activo» no es una etapa que se complete: no tiene duración que medir.
  const tiempos = useMemo(() => tiempoPorEtapa(candidatos, eventos).filter((t) => t.promedio != null && t.etapa !== 'ACTIVO'), [candidatos, eventos]);
  const origenes = useMemo(() => porOrigen(candidatos), [candidatos]);
  const descartes = useMemo(() => salidasPorMotivo(candidatos, 'DESCARTADO'), [candidatos]);
  const bajas = useMemo(() => salidasPorMotivo(candidatos, 'BAJA'), [candidatos]);
  const alertas = useMemo(() => calcularAlertasRrhh({ candidatos, items, checks, hoy }), [candidatos, items, checks, hoy]);

  const proximas = useMemo(
    () =>
      (jornadas ?? [])
        .filter((e) => e.tipo_evento === 'CAPACITACION' && new Date(e.fecha_fin).getTime() >= hoy.getTime())
        .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio))
        .slice(0, 4),
    [jornadas, hoy],
  );

  return (
    <div className="space-y-5">
      {/* Cifras clave: una foto de hoy */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <KpiRrhh etiqueta="En proceso" valor={fmtInt(k.enCurso)} alerta={k.estancados > 0} nota={k.estancados > 0 ? `${k.estancados} ${k.estancados === 1 ? 'estancado' : 'estancados'}: pasaron el tiempo esperado` : 'Ninguno estancado'} />
        <KpiRrhh etiqueta="Vendedores activos" valor={fmtInt(k.activos)} nota={k.bajas > 0 ? `${k.bajas} ${k.bajas === 1 ? 'baja' : 'bajas'} desde el inicio` : 'Sin bajas'} />
        <KpiRrhh etiqueta="Conversión a vendedor" valor={k.conversion == null ? '—' : fmtPct(k.conversion, 0)} nota={k.resueltos > 0 ? `${k.activados} de ${k.resueltos} que ya terminaron el proceso. No cuenta a quienes siguen en curso.` : 'Aún nadie terminó el proceso'} />
        <KpiRrhh etiqueta="Días hasta activarse" valor={k.mediana == null ? '—' : String(Math.round(k.mediana))} nota="Mediana desde que se postula hasta que vende por su cuenta" />
        <KpiRrhh
          etiqueta="Retención a 30 días"
          valor={k.r30.tasa == null ? '—' : fmtPct(k.r30.tasa, 0)}
          nota={k.r30.cohorte > 0 ? `${k.r30.retenidos} de ${k.r30.cohorte} vendedores seguían activos al mes` : 'Aún no hay vendedores con 30 días'}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          titulo="Embudo de vendedores"
          subtitulo="Cuántos postulantes llegaron al menos hasta cada etapa, aunque después salieran"
          tabla={{
            columnas: ['Etapa', 'Llegaron', 'De la etapa anterior'],
            filas: pasos.map((p) => [ETAPA_CORTA[p.etapa], fmtInt(p.alcanzaron), p.conversion == null ? '—' : fmtPct(p.conversion)]),
          }}
        >
          {pasos[0]?.alcanzaron ? (
            <Funnel etapas={pasos.map((p) => ({ nombre: ETAPA_CORTA[p.etapa], valor: p.alcanzaron, color: ETAPA_COLOR[p.etapa] }))} formato={fmtInt} />
          ) : (
            <p className="py-10 text-center text-sm text-ink-muted">Aún no hay postulantes.</p>
          )}
        </ChartCard>

        <PanelAlertas alertas={alertas} onAbrirCandidato={onAbrirCandidato} onIrA={onIrA} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ChartCard
          titulo="Tiempo en cada etapa"
          subtitulo="Días promedio hasta pasar a la siguiente"
          tabla={{
            columnas: ['Etapa', 'Promedio', 'Lo habitual', 'Casos'],
            filas: tiempoPorEtapaFilas(tiempos),
          }}
        >
          {tiempos.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-muted">Todavía no hay etapas completadas.</p>
          ) : (
            <RankedBars
              etiqueta="Días promedio por etapa"
              formato={dias1}
              items={tiempos.map((t) => {
                const u = UMBRAL_ESTANCADO_DIAS[t.etapa];
                return { id: t.etapa, nombre: ETAPA_CORTA[t.etapa], valor: t.promedio as number, color: ETAPA_COLOR[t.etapa], detalle: `${u != null ? `Lo habitual: hasta ${u} d · ` : ''}${t.muestras} ${t.muestras === 1 ? 'caso' : 'casos'}` };
              })}
            />
          )}
        </ChartCard>

        <section className="glass-panel rounded-lg p-4 sm:p-5">
          <header className="mb-4">
            <h2 className="card-title">Retención de vendedores</h2>
            <p className="mt-0.5 text-xs text-ink-muted">Qué parte de cada generación seguía activa al cumplir 30, 60 y 90 días</p>
          </header>
          <ul className="space-y-4">
            {[k.r30, k.r60, k.r90].map((r) => (
              <li key={r.dias}>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-[12.5px] text-ink-secondary">A {r.dias} días</span>
                  <span className="num text-[13px] font-medium text-ink-primary">{r.tasa == null ? '—' : fmtPct(r.tasa, 0)}</span>
                </div>
                <BarraRetencion tasa={r.tasa} etiqueta={`Retención a ${r.dias} días`} />
                <p className="mt-1.5 text-[12px] text-ink-muted">
                  {r.cohorte > 0 ? (
                    <>
                      <span className="num text-ink-secondary">{r.retenidos}</span> de <span className="num">{r.cohorte}</span> vendedores · {nivelRetencion(r.tasa)}
                    </>
                  ) : (
                    'Aún no hay vendedores con tanto tiempo'
                  )}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-5 border-t border-line pt-3 text-[11.5px] leading-snug text-ink-muted">Cuenta solo a quienes ya cumplieron esos días desde que se activaron. Una baja antes de la fecha cuenta como no retenido.</p>
        </section>

        <ChartCard
          titulo="Por qué se pierden"
          subtitulo="Salidas por motivo, descartes y bajas"
          tabla={{
            columnas: ['Tipo', 'Motivo', 'Personas'],
            filas: [...descartes.map((d) => ['Descarte', MOTIVO_SALIDA_LABEL[d.motivo], fmtInt(d.n)]), ...bajas.map((d) => ['Baja', MOTIVO_SALIDA_LABEL[d.motivo], fmtInt(d.n)])],
          }}
        >
          {descartes.length + bajas.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-muted">Nadie ha salido del proceso todavía.</p>
          ) : (
            <div className="space-y-4">
              {descartes.length > 0 && (
                <div>
                  <p className="eyebrow mb-1.5">Descartados antes de activarse</p>
                  <RankedBars etiqueta="Descartes por motivo" anchoEtiqueta="w-[8rem] sm:w-[12rem]" formato={fmtInt} items={descartes.map((d) => ({ id: `d-${d.motivo}`, nombre: MOTIVO_SALIDA_LABEL[d.motivo], valor: d.n, color: NEUTRO }))} />
                </div>
              )}
              {bajas.length > 0 && (
                <div>
                  <p className="eyebrow mb-1.5">Bajas de vendedores</p>
                  <RankedBars etiqueta="Bajas por motivo" anchoEtiqueta="w-[8rem] sm:w-[12rem]" formato={fmtInt} items={bajas.map((d) => ({ id: `b-${d.motivo}`, nombre: MOTIVO_SALIDA_LABEL[d.motivo], valor: d.n, color: NEUTRO }))} />
                </div>
              )}
            </div>
          )}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="glass-panel rounded-lg lg:col-span-2">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div>
              <h2 className="card-title">Origen de los postulantes</h2>
              <p className="mt-0.5 text-xs text-ink-muted">Qué canales traen vendedores que de verdad se activan</p>
            </div>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line-strong">
                  {['Origen', 'Postulantes', 'En proceso', 'Activados', 'Conversión'].map((h, i) => (
                    <th key={h} scope="col" className={`eyebrow px-4 py-2.5 ${i > 0 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {origenes.map((o) => {
                  // Conversión entre quienes ya terminaron el proceso (se activaron o se descartaron).
                  const resueltos = o.activados + o.descartados;
                  const conv = resueltos > 0 ? o.activados / resueltos : null;
                  return (
                    <tr key={o.clave} className="border-t border-line">
                      <td className="px-4 py-3">
                        <span className="block text-[13px] font-medium text-ink-primary">{ORIGEN_LABEL[o.origen]}</span>
                        {o.utm && <span className="block max-w-[260px] truncate font-mono text-[11.5px] text-ink-muted">{o.utm}</span>}
                      </td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{fmtInt(o.total)}</td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{fmtInt(o.enProceso)}</td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{fmtInt(o.activados)}</td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{conv == null ? '—' : fmtPct(conv, 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {origenes.length === 0 && <p className="px-4 py-10 text-center text-sm text-ink-muted">Aún no hay postulantes.</p>}
          </div>
        </section>

        <section className="glass-panel flex flex-col rounded-lg">
          <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="card-title">Próximas jornadas</h2>
            {jornadas && (
              <Link to="/calendario" className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline">
                Calendario <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </header>
          {jornadas == null ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">Las jornadas de onboarding se programan en el Calendario, al que no tienes acceso.</p>
          ) : proximas.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">No hay jornadas de capacitación programadas.</p>
          ) : (
            <ul className="divide-hair flex-1">
              {proximas.map((e) => (
                <li key={e.id} className="px-4 py-3">
                  <p className="text-[13px] font-medium leading-snug text-ink-primary">{e.titulo}</p>
                  <p className="mt-0.5 text-[12px] text-ink-muted">
                    {fmtDate(e.fecha_inicio)} · <span className="num">{fmtTime(e.fecha_inicio)}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
          {jornadas && puedeProgramar && (
            <div className="border-t border-line p-3">
              <Button variant="secondary" size="sm" className="w-full" onClick={onProgramar}>
                <CalendarPlus className="h-3.5 w-3.5" /> Programar jornada
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function tiempoPorEtapaFilas(tiempos: ReturnType<typeof tiempoPorEtapa>) {
  return tiempos.map((t) => {
    const u = UMBRAL_ESTANCADO_DIAS[t.etapa];
    return [ETAPA_CORTA[t.etapa], dias1(t.promedio as number), u != null ? `${u} d` : '—', fmtInt(t.muestras)];
  });
}

// ── Retención ───────────────────────────────────────────────────────────────

/** ≥ 80 % bien · 60–80 % atención · < 60 % baja. El texto acompaña siempre al color. */
function nivelRetencion(tasa: number | null): string {
  if (tasa == null) return '';
  if (tasa >= 0.8) return 'buena';
  if (tasa >= 0.6) return 'a vigilar';
  return 'baja';
}

function BarraRetencion({ tasa, etiqueta }: { tasa: number | null; etiqueta: string }) {
  const relleno = tasa == null ? 'bg-ink-muted/50' : tasa >= 0.8 ? 'bg-success' : tasa >= 0.6 ? 'bg-warning' : 'bg-danger';
  const pista = tasa == null ? 'bg-veil/[0.08]' : tasa >= 0.8 ? 'bg-success/15' : tasa >= 0.6 ? 'bg-warning/15' : 'bg-danger/15';
  return (
    <div role="meter" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={100} aria-valuenow={tasa == null ? undefined : Math.round(tasa * 100)} aria-valuetext={tasa == null ? 'Sin datos' : `${fmtPct(tasa, 0)} — ${nivelRetencion(tasa)}`} className={`relative h-2 w-full overflow-hidden rounded-full ${pista}`}>
      <div className={`h-full rounded-full ${relleno}`} style={{ width: `${(tasa ?? 0) * 100}%` }} />
    </div>
  );
}

// ── Panel de atención ───────────────────────────────────────────────────────

const ICONO = { danger: OctagonAlert, warning: AlertTriangle, info: Info } as const;
const TONO = { danger: 'text-danger', warning: 'text-warning', info: 'text-info' } as const;

export function PanelAlertasRrhh(props: { alertas: AlertaRrhh[]; onAbrirCandidato: (id: string) => void; onIrA: (t: TabRrhh) => void }) {
  return <PanelAlertas {...props} />;
}

function PanelAlertas({ alertas, onAbrirCandidato, onIrA }: { alertas: AlertaRrhh[]; onAbrirCandidato: (id: string) => void; onIrA: (t: TabRrhh) => void }) {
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
            <p className="mt-2 text-sm text-ink-secondary">Todo en orden: nadie estancado ni sin responsable.</p>
          </div>
        </div>
      ) : (
        <ul className="divide-hair">
          {visibles.map((a) => {
            const Icono = ICONO[a.tono];
            return (
              <li key={a.id}>
                <button type="button" onClick={() => (a.candidatoId ? onAbrirCandidato(a.candidatoId) : a.tab && onIrA(a.tab))} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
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
