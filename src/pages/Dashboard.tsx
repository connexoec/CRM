import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, CalendarDays, CheckCircle2, Inbox, Info, OctagonAlert } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useBudgets, useCampaigns, useCandidateChecks, useCandidates, useChecklistItems, useCrmClientes, useCrmConfig, useCrmVentas, useEvents, useLeads, useMetrics, usePosts, useSyncRuns, useTasks, useVendedores } from '@/hooks/useHub';
import { Badge, Spinner } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { DeadlineChip, Panel, PrioridadBadge, RedChip, Stat } from '@/components/shared';
import { fmtDay, fmtMes, fmtPct, fmtTime, fmtUsd, fmtWeekdayLong, parseDia, startOfDay } from '@/lib/format';
import { ESTADO_POST_LABEL, ESTADO_TAREA_LABEL, TIPO_EVENTO_LABEL } from '@/lib/labels';
import { ESTADO_POST_BADGE, ESTADO_TAREA_STYLE, PRIORIDAD_BAR, TIPO_EVENTO_STYLE } from '@/lib/styles';
import { enPeriodo, nivelPresupuesto, periodoDe } from '@/lib/marketing';
import { NIVEL_STYLE } from '@/lib/styles';
import { ESTADOS_TAREA } from '@/types/domain';
import { calcularAlertas } from '@/features/marketing/alertas';
import { Meter } from '@/features/marketing/charts';
import { calcularAlertasRrhh } from '@/features/rrhh/alertas';
import { enProceso, esActivo, estaEstancado } from '@/lib/rrhh';
import { PanelMisTareasSistemas, PanelSistemas, StatSistemas } from '@/features/sistemas/DashboardPanel';
import { PanelMiDia, StatMisTareas } from '@/features/miEspacio/MiDiaPanel';
import { calcularAlertasCrm } from '@/features/crm/alertas';
import { horasSinContacto, periodoDe as periodoCrm, totalesVentas } from '@/lib/crm';

function saludo(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

const DIA = 86_400_000;

export default function Dashboard() {
  const { profile, can, isCeo } = useAuth();
  const navigate = useNavigate();
  const verDiseno = can('DISENO', 'ver');
  const verRedes = can('REDES_SOCIALES', 'ver');
  const verCal = can('CALENDARIO', 'ver');
  const verMkt = can('MARKETING', 'ver');
  const verRrhh = can('RRHH', 'ver');
  const verVentas = can('VENTAS', 'ver');
  const verSis = can('SISTEMAS', 'ver');

  const tasksQ = useTasks('DISENO', verDiseno);
  const postsQ = usePosts(verRedes);
  const eventsQ = useEvents(verCal);
  const campanasQ = useCampaigns(verMkt);
  const metricasQ = useMetrics(verMkt);
  const presupuestosQ = useBudgets(verMkt);
  const candidatosQ = useCandidates(verRrhh);
  const itemsQ = useChecklistItems(verRrhh);
  const checksQ = useCandidateChecks(verRrhh);
  const leadsQ = useLeads(verVentas);
  const vendedoresQ = useVendedores(verVentas);
  const clientesCrmQ = useCrmClientes(verVentas);
  const ventasQ = useCrmVentas(verVentas);
  const configCrmQ = useCrmConfig(verVentas);
  const runsQ = useSyncRuns(verVentas);

  const d = useMemo(() => {
    const now = Date.now();
    const today = startOfDay(new Date()).getTime();
    const tasks = tasksQ.data ?? [];
    const posts = postsQ.data ?? [];
    const events = eventsQ.data ?? [];

    const activas = tasks.filter((t) => t.estado !== 'APROBADO');
    const vencenSemana = activas.filter((t) => t.fecha_limite && new Date(t.fecha_limite).getTime() < today + 7 * DIA);
    const mias = activas
      .filter((t) => t.asignado_a === profile?.id)
      .sort((a, b) => (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9'));
    const porEstado = ESTADOS_TAREA.map((e) => ({ estado: e, n: tasks.filter((t) => t.estado === e).length }));

    const proxPosts = posts
      .filter((p) => p.estado !== 'PUBLICADO')
      .sort((a, b) => a.fecha_publicacion.localeCompare(b.fecha_publicacion));
    const postsSemana = proxPosts.filter((p) => new Date(p.fecha_publicacion).getTime() < today + 7 * DIA);

    const proxEventos = events
      .filter((e) => new Date(e.fecha_fin).getTime() >= now)
      .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));
    const eventosSemana = proxEventos.filter((e) => new Date(e.fecha_inicio).getTime() < today + 7 * DIA);

    return { tasks, activas, vencenSemana, mias, porEstado, proxPosts, postsSemana, proxEventos, eventosSemana };
  }, [tasksQ.data, postsQ.data, eventsQ.data, profile?.id]);

  // Marketing: gasto del mes frente al tope total y lo que necesita atención.
  const mkt = useMemo(() => {
    const campanas = campanasQ.data ?? [];
    const metricas = metricasQ.data ?? [];
    const presupuestos = presupuestosQ.data ?? [];
    const periodo = periodoDe(new Date());
    const canalDe = new Map(campanas.map((c) => [c.id, c.canal]));
    const gastado = metricas.filter((m) => canalDe.has(m.campaign_id) && enPeriodo(m.fecha, periodo)).reduce((s, m) => s + m.gasto, 0);
    const tope = presupuestos.filter((b) => enPeriodo(b.periodo, periodo)).reduce((s, b) => s + b.monto, 0);
    const alertas = calcularAlertas({ campanas, metricas, presupuestos, esCeo: isCeo, puedeEditar: can('MARKETING', 'editar') });
    const activas = campanas.filter((c) => c.estado === 'ACTIVA').length;
    return { periodo, gastado, tope, alertas, activas };
  }, [campanasQ.data, metricasQ.data, presupuestosQ.data, isCeo, can]);

  // RR.HH.: cuántos están en proceso, cuántos venden y a quién hay que moverle la ficha.
  const rrhh = useMemo(() => {
    const candidatos = candidatosQ.data ?? [];
    const alertas = calcularAlertasRrhh({ candidatos, items: itemsQ.data ?? [], checks: checksQ.data ?? [] });
    return {
      enProceso: candidatos.filter(enProceso).length,
      activos: candidatos.filter(esActivo).length,
      estancados: candidatos.filter((c) => estaEstancado(c)).length,
      alertas,
    };
  }, [candidatosQ.data, itemsQ.data, checksQ.data]);

  // CRM de ventas: lo facturado del mes, los prospectos que esperan y lo que pide atención.
  const crm = useMemo(() => {
    const leads = leadsQ.data ?? [];
    const ventas = ventasQ.data ?? [];
    const config = configCrmQ.data;
    const ahora = new Date();
    const periodo = periodoCrm(ahora);
    const alertas = calcularAlertasCrm({ leads, vendedores: vendedoresQ.data ?? [], clientes: clientesCrmQ.data ?? [], ventas, config, runs: runsQ.data ?? [], hoy: ahora });
    const sla = config?.sla_contacto_horas ?? 24;
    return {
      facturado: totalesVentas(ventas.filter((v) => periodoCrm(v.creado_en) === periodo)).facturado,
      abiertos: leads.filter((l) => l.estado === 'EN_CURSO').length,
      sinContacto: leads.filter((l) => {
        const h = horasSinContacto(l, ahora);
        return h != null && h > sla;
      }).length,
      alertas,
    };
  }, [leadsQ.data, ventasQ.data, vendedoresQ.data, clientesCrmQ.data, configCrmQ.data, runsQ.data]);

  const loading =
    (verRrhh && (candidatosQ.isLoading || itemsQ.isLoading || checksQ.isLoading)) ||
    (verVentas && (leadsQ.isLoading || ventasQ.isLoading)) ||
    (verDiseno && tasksQ.isLoading) || (verRedes && postsQ.isLoading) || (verCal && eventsQ.isLoading) || (verMkt && (campanasQ.isLoading || metricasQ.isLoading || presupuestosQ.isLoading));
  const nombre = profile?.nombre.split(' ')[0] ?? '';

  return (
    <div>
      <PageHeader eyebrow={fmtWeekdayLong(new Date())} title={`${saludo()}, ${nombre}`} description="Esto es lo que está en movimiento en Connexo hoy." />

      {loading ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Resumen */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatMisTareas />
            {verDiseno && (
              <>
                <Stat label="Piezas en curso" value={d.activas.length} hint="Requerimientos abiertos en Diseño" ember />
                <Stat label="Vencen esta semana" value={d.vencenSemana.length} hint="Incluye las ya vencidas" />
              </>
            )}
            {verRedes && <Stat label="Publicaciones · 7 días" value={d.postsSemana.length} hint="Programadas o por cerrar" />}
            {verCal && <Stat label="Eventos · 7 días" value={d.eventosSemana.length} hint="Los que tienes permitido ver" />}
            {verMkt && <Stat label="Campañas activas" value={mkt.activas} hint="Con pauta en curso" />}
            {verRrhh && <Stat label="Candidatos en proceso" value={rrhh.enProceso} hint={rrhh.estancados > 0 ? `${rrhh.estancados} estancados` : 'Ninguno estancado'} />}
            {verVentas && <Stat label="Prospectos abiertos" value={crm.abiertos} hint={crm.sinContacto > 0 ? `${crm.sinContacto} sin contacto a tiempo` : 'Todos atendidos a tiempo'} />}
            {verSis && <StatSistemas />}
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            {/* Columna principal */}
            <div className="space-y-6">
              <PanelMiDia />

              {verMkt && (
                <Panel
                  title="Marketing"
                  ember={isCeo && mkt.alertas.some((a) => a.id === 'por-aprobar')}
                  action={
                    <Link to="/marketing" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
                      Abrir Marketing <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  }
                >
                  <div className="border-b border-line px-4 py-4">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="eyebrow">Gasto de {fmtMes(parseDia(mkt.periodo)).toLowerCase()}</p>
                        <p className="mt-1.5 font-sans text-[26px] font-semibold leading-none tracking-tight text-ink-primary">{fmtUsd(mkt.gastado)}</p>
                      </div>
                      <p className="text-right text-[12.5px] text-ink-muted">
                        {mkt.tope > 0 ? (
                          <>
                            de <span className="num text-ink-secondary">{fmtUsd(mkt.tope)}</span> · <span className="num text-ink-secondary">{fmtPct(mkt.gastado / mkt.tope, 0)}</span>
                          </>
                        ) : (
                          'Sin tope asignado'
                        )}
                      </p>
                    </div>
                    <div className="mt-3">
                      <Meter ratio={mkt.tope > 0 ? mkt.gastado / mkt.tope : 0} nivel={nivelPresupuesto(mkt.gastado, mkt.tope)} etiqueta="Gasto del mes frente al tope total" />
                    </div>
                    <p className={`mt-1.5 text-[11.5px] font-medium ${NIVEL_STYLE[nivelPresupuesto(mkt.gastado, mkt.tope)].text}`}>{NIVEL_STYLE[nivelPresupuesto(mkt.gastado, mkt.tope)].label}</p>
                  </div>
                  {mkt.alertas.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 px-4 py-7 text-sm text-ink-muted">
                      <CheckCircle2 className="h-4 w-4 text-success" /> Nada pendiente en Marketing.
                    </div>
                  ) : (
                    <ul className="divide-hair">
                      {mkt.alertas.slice(0, 4).map((a) => {
                        const Icono = a.tono === 'danger' ? OctagonAlert : a.tono === 'warning' ? AlertTriangle : Info;
                        const color = a.tono === 'danger' ? 'text-danger' : a.tono === 'warning' ? 'text-warning' : 'text-info';
                        return (
                          <li key={a.id}>
                            <button
                              onClick={() => navigate(a.campanaId ? `/marketing?tab=campanas&campana=${a.campanaId}` : `/marketing?tab=${a.tab ?? 'campanas'}`)}
                              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]"
                            >
                              <Icono className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden />
                              <span className="min-w-0">
                                <span className="block text-[13px] font-medium leading-snug text-ink-primary">{a.titulo}</span>
                                <span className="mt-0.5 block truncate text-[12px] text-ink-muted">{a.detalle}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Panel>
              )}

              {verVentas && (
                <Panel
                  title="CRM de ventas"
                  ember={crm.alertas.some((a) => a.tono === 'danger')}
                  action={
                    <Link to="/crm" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
                      Abrir CRM <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  }
                >
                  <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
                    {[
                      { etiqueta: 'Facturado del mes', valor: fmtUsd(crm.facturado) },
                      { etiqueta: 'Prospectos abiertos', valor: String(crm.abiertos) },
                      { etiqueta: 'Sin contacto', valor: String(crm.sinContacto) },
                    ].map((k) => (
                      <div key={k.etiqueta} className="px-4 py-4">
                        <p className="eyebrow">{k.etiqueta}</p>
                        <p className="num mt-1.5 text-[26px] font-medium leading-none text-ink-primary">{k.valor}</p>
                      </div>
                    ))}
                  </div>
                  {crm.alertas.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 px-4 py-7 text-sm text-ink-muted">
                      <CheckCircle2 className="h-4 w-4 text-success" /> Todo en orden en el CRM.
                    </div>
                  ) : (
                    <ul className="divide-hair">
                      {crm.alertas.slice(0, 4).map((a) => {
                        const Icono = a.tono === 'danger' ? OctagonAlert : a.tono === 'warning' ? AlertTriangle : Info;
                        const color = a.tono === 'danger' ? 'text-danger' : a.tono === 'warning' ? 'text-warning' : 'text-info';
                        const destino = a.leadId ? `/crm?tab=leads&lead=${a.leadId}` : a.clienteId ? `/crm?tab=clientes&cliente=${a.clienteId}` : `/crm?tab=${a.tab ?? 'leads'}`;
                        return (
                          <li key={a.id}>
                            <button onClick={() => navigate(destino)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                              <Icono className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden />
                              <span className="min-w-0">
                                <span className="block text-[13px] font-medium leading-snug text-ink-primary">{a.titulo}</span>
                                <span className="mt-0.5 block truncate text-[12px] text-ink-muted">{a.detalle}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Panel>
              )}

              {verRrhh && (
                <Panel
                  title="RR.HH."
                  action={
                    <Link to="/rrhh" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
                      Abrir RR.HH. <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  }
                >
                  <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
                    {[
                      { etiqueta: 'En proceso', valor: rrhh.enProceso },
                      { etiqueta: 'Vendedores activos', valor: rrhh.activos },
                      { etiqueta: 'Estancados', valor: rrhh.estancados },
                    ].map((k) => (
                      <div key={k.etiqueta} className="px-4 py-4">
                        <p className="eyebrow">{k.etiqueta}</p>
                        <p className="num mt-1.5 text-[26px] font-medium leading-none text-ink-primary">{k.valor}</p>
                      </div>
                    ))}
                  </div>
                  {rrhh.alertas.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 px-4 py-7 text-sm text-ink-muted">
                      <CheckCircle2 className="h-4 w-4 text-success" /> Nadie estancado en el pipeline.
                    </div>
                  ) : (
                    <ul className="divide-hair">
                      {rrhh.alertas.slice(0, 4).map((a) => {
                        const Icono = a.tono === 'danger' ? OctagonAlert : a.tono === 'warning' ? AlertTriangle : Info;
                        const color = a.tono === 'danger' ? 'text-danger' : a.tono === 'warning' ? 'text-warning' : 'text-info';
                        return (
                          <li key={a.id}>
                            <button
                              onClick={() => navigate(a.candidatoId ? `/rrhh?tab=pipeline&candidato=${a.candidatoId}` : `/rrhh?tab=${a.tab ?? 'pipeline'}`)}
                              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]"
                            >
                              <Icono className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden />
                              <span className="min-w-0">
                                <span className="block text-[13px] font-medium leading-snug text-ink-primary">{a.titulo}</span>
                                <span className="mt-0.5 block truncate text-[12px] text-ink-muted">{a.detalle}</span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Panel>
              )}

              {verSis && <PanelSistemas />}
              {verSis && <PanelMisTareasSistemas />}

              {verDiseno && (
                <Panel
                  title="Mis requerimientos"
                  action={
                    <Link to="/diseno" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
                      Abrir tablero <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  }
                >
                  {d.mias.length === 0 ? (
                    <Vacio texto="No tienes requerimientos asignados." />
                  ) : (
                    <ul className="divide-hair">
                      {d.mias.slice(0, 6).map((t) => (
                        <li key={t.id}>
                          <button
                            onClick={() => navigate(`/diseno?tarea=${t.id}`)}
                            className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]"
                          >
                            <span className={`h-9 w-[3px] shrink-0 rounded-full ${PRIORIDAD_BAR[t.prioridad]}`} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13.5px] font-medium text-ink-primary">{t.titulo}</span>
                              <span className="mt-1 flex items-center gap-3">
                                <DeadlineChip iso={t.fecha_limite} />
                                <span className={`text-[11.5px] ${ESTADO_TAREA_STYLE[t.estado].text}`}>{ESTADO_TAREA_LABEL[t.estado]}</span>
                              </span>
                            </span>
                            <PrioridadBadge prioridad={t.prioridad} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              )}

              {verDiseno && (
                <Panel title="Estado del tablero de Diseño">
                  <div className="px-4 py-4">
                    {d.tasks.length === 0 ? (
                      <Vacio texto="Aún no hay requerimientos." />
                    ) : (
                      <>
                        <div className="flex h-2 overflow-hidden rounded-full bg-surface-elevated">
                          {d.porEstado.map(({ estado, n }) =>
                            n > 0 ? (
                              <span
                                key={estado}
                                className={ESTADO_TAREA_STYLE[estado].bar}
                                style={{ width: `${(n / d.tasks.length) * 100}%` }}
                                title={`${ESTADO_TAREA_LABEL[estado]}: ${n}`}
                              />
                            ) : null,
                          )}
                        </div>
                        <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3">
                          {d.porEstado.map(({ estado, n }) => (
                            <li key={estado} className="flex items-center gap-2 text-[12.5px] text-ink-secondary">
                              <span className={`h-2 w-2 rounded-full ${ESTADO_TAREA_STYLE[estado].dot}`} />
                              <span className="flex-1 truncate">{ESTADO_TAREA_LABEL[estado]}</span>
                              <span className="num text-ink-primary">{n}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                </Panel>
              )}

              {!verDiseno && !verRedes && !verCal && !verMkt && !verRrhh && !verVentas && !verSis && <Vacio texto="Tu rol aún no tiene módulos activos. Pídele a Dirección General que active tus permisos." boxed />}
            </div>

            {/* Columna lateral */}
            <div className="space-y-6">
              {verCal && (
                <Panel
                  title="Próximos eventos"
                  action={
                    <Link to="/calendario" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
                      Calendario <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  }
                >
                  {d.proxEventos.length === 0 ? (
                    <Vacio texto="No hay eventos próximos." icon={<CalendarDays className="h-4 w-4" />} />
                  ) : (
                    <ul className="divide-hair">
                      {d.proxEventos.slice(0, 5).map((e) => {
                        const s = TIPO_EVENTO_STYLE[e.tipo_evento];
                        const ini = new Date(e.fecha_inicio);
                        return (
                          <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                            <span className="w-11 shrink-0 rounded-md border border-line bg-surface-elevated py-1 text-center">
                              <span className="num block text-[15px] leading-tight text-ink-primary">{ini.getDate()}</span>
                              <span className="eyebrow block !text-[9px]">{fmtDay(ini).split(' ')[1]}</span>
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-medium text-ink-primary">{e.titulo}</span>
                              <span className="mt-0.5 flex items-center gap-2 text-[11.5px] text-ink-muted">
                                <span className="num">{fmtTime(e.fecha_inicio)}</span>
                                <span className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-px text-[10.5px] ${s.chip}`}>
                                  {TIPO_EVENTO_LABEL[e.tipo_evento]}
                                </span>
                              </span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Panel>
              )}

              {verRedes && (
                <Panel
                  title="Publicaciones próximas"
                  action={
                    <Link to="/redes" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
                      Ver parrilla <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  }
                >
                  {d.proxPosts.length === 0 ? (
                    <Vacio texto="No hay publicaciones pendientes." />
                  ) : (
                    <ul className="divide-hair">
                      {d.proxPosts.slice(0, 5).map((p) => (
                        <li key={p.id} className="px-4 py-3">
                          <div className="flex items-center justify-between gap-2">
                            <RedChip red={p.red_social} />
                            <Badge variant={ESTADO_POST_BADGE[p.estado]}>{ESTADO_POST_LABEL[p.estado]}</Badge>
                          </div>
                          <p className="mt-1.5 truncate text-[13px] text-ink-primary">{p.titulo}</p>
                          <p className="num mt-0.5 text-[11.5px] text-ink-muted">
                            {fmtDay(p.fecha_publicacion)} · {fmtTime(p.fecha_publicacion)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Vacio({ texto, icon, boxed }: { texto: string; icon?: React.ReactNode; boxed?: boolean }) {
  return (
    <div className={`flex items-center justify-center gap-2 px-4 py-9 text-sm text-ink-muted ${boxed ? 'glass-panel rounded-lg' : ''}`}>
      {icon ?? <Inbox className="h-4 w-4" />}
      {texto}
    </div>
  );
}
