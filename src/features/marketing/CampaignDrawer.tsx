import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Link2, Pause, Pencil, Play, Plus, Rocket, Send, Square, Trash2, Undo2, X } from 'lucide-react';
import { Button, ConfirmModal, Drawer } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useCandidates, useCrmVentas, useDeleteCampaign, useDeleteMetric, useLeads, useProfiles, useUpdateCampaign } from '@/hooks/useHub';
import { useLeerAvisosDe } from '@/hooks/useNotificaciones';
import { atribucionCampana } from '@/lib/crm';
import { addDays, fmtDate, fmtDay, fmtInt, fmtPct, fmtUsd, fmtX, parseDia, relativeTime, toDateInput } from '@/lib/format';
import { CANAL_LABEL, ETAPAS_EMBUDO, OBJETIVO_LABEL } from '@/lib/labels';
import {
  aceptaMetricas,
  diasDeRango,
  ES_BORRADOR_O_RECHAZADA,
  nivelPresupuesto,
  ratios,
  ritmoCampana,
  sumar,
  transicionesPermitidas,
} from '@/lib/marketing';
import { CANAL_COLOR, EMBUDO_PASOS, NIVEL_STYLE } from '@/lib/styles';
import { notify } from '@/store/uiStore';
import type { Campaign, CampanaEstado, MarketingMetric, UtmLink } from '@/types/domain';
import { Funnel, Meter, TimeSeries } from './charts';
import { EstadoCampanaBadge } from './parts';

interface Props {
  campana: Campaign | null;
  metricas: MarketingMetric[];
  utm: UtmLink[];
  onClose: () => void;
  onEditar: (c: Campaign) => void;
  onDecidir: (c: Campaign, modo: 'APROBADA' | 'RECHAZADA') => void;
  onRegistrarDia: (c: Campaign, fecha?: string) => void;
  onVerEnlaces: (c: Campaign) => void;
}

const PASOS: { estado: CampanaEstado; label: string }[] = [
  { estado: 'BORRADOR', label: 'Borrador' },
  { estado: 'PENDIENTE_APROBACION', label: 'Aprobación' },
  { estado: 'APROBADA', label: 'Aprobada' },
  { estado: 'ACTIVA', label: 'En curso' },
  { estado: 'FINALIZADA', label: 'Finalizada' },
];

/** Posición en el flujo (RECHAZADA vuelve a la etapa de aprobación; PAUSADA sigue «en curso»). */
const POSICION: Record<CampanaEstado, number> = { BORRADOR: 0, PENDIENTE_APROBACION: 1, RECHAZADA: 1, APROBADA: 2, ACTIVA: 3, PAUSADA: 3, FINALIZADA: 4 };

interface Accion {
  a: CampanaEstado;
  label: string;
  icono: typeof Send;
  variante: 'primary' | 'secondary' | 'danger' | 'ghost';
}

function accionDe(desde: CampanaEstado, a: CampanaEstado): Accion {
  const m = (label: string, icono: Accion['icono'], variante: Accion['variante']): Accion => ({ a, label, icono, variante });
  if (a === 'PENDIENTE_APROBACION') return m('Enviar a aprobación', Send, 'primary');
  if (a === 'APROBADA') return m(desde === 'BORRADOR' ? 'Aprobar presupuesto' : 'Aprobar', Check, 'primary');
  if (a === 'RECHAZADA') return m('Rechazar', X, 'danger');
  if (a === 'BORRADOR') return m(desde === 'PENDIENTE_APROBACION' ? 'Retirar solicitud' : desde === 'RECHAZADA' ? 'Corregir y reenviar' : 'Volver a borrador', Undo2, 'secondary');
  if (a === 'ACTIVA') return m(desde === 'PAUSADA' ? 'Reanudar' : 'Lanzar campaña', desde === 'PAUSADA' ? Play : Rocket, 'primary');
  if (a === 'PAUSADA') return m('Pausar', Pause, 'secondary');
  return m('Finalizar', Square, 'secondary');
}

const ORDEN_ACCIONES: CampanaEstado[] = ['APROBADA', 'ACTIVA', 'PENDIENTE_APROBACION', 'PAUSADA', 'BORRADOR', 'FINALIZADA', 'RECHAZADA'];

export function CampaignDrawer({ campana, metricas, utm, onClose, onEditar, onDecidir, onRegistrarDia, onVerEnlaces }: Props) {
  const { can, isCeo } = useAuth();
  const { data: profiles = [] } = useProfiles();
  useLeerAvisosDe(campana?.id); // lo que la campana avisaba de esta campaña ya se está viendo
  const update = useUpdateCampaign();
  const del = useDeleteCampaign();
  const delMetric = useDeleteMetric();
  const [confirmar, setConfirmar] = useState<'finalizar' | 'eliminar' | null>(null);
  const [verTodo, setVerTodo] = useState(false);
  const [borrarDia, setBorrarDia] = useState<MarketingMetric | null>(null);
  const [copiado, setCopiado] = useState(false);

  const propias = useMemo(() => (campana ? metricas.filter((m) => m.campaign_id === campana.id).sort((a, b) => a.fecha.localeCompare(b.fecha)) : []), [metricas, campana]);
  const enlaces = useMemo(() => (campana ? utm.filter((u) => u.campaign_id === campana.id) : []), [utm, campana]);
  // Postulantes que RR.HH. atribuyó a esta campaña por su código utm_campaign (solo con acceso a RR.HH.).
  const verRrhh = can('RRHH', 'ver');
  const { data: candidatos = [] } = useCandidates(verRrhh && campana?.objetivo === 'VENDEDORES');
  const reclutados = useMemo(() => {
    if (!campana) return null;
    const suyos = candidatos.filter((x) => x.origen === 'CAMPANA' && x.utm_campaign === campana.utm_campaign);
    return {
      total: suyos.length,
      enProceso: suyos.filter((x) => x.estado === 'EN_CURSO' && x.etapa !== 'ACTIVO').length,
      activados: suyos.filter((x) => x.activado_en).length,
      bajas: suyos.filter((x) => x.estado === 'BAJA').length,
    };
  }, [candidatos, campana]);

  // Lo que cerró de verdad esta campaña: prospectos del CRM con su código utm_campaign y ventas de Sellers (solo con acceso al CRM).
  const verCrm = can('VENTAS', 'ver');
  const { data: leadsCrm = [] } = useLeads(verCrm && campana?.objetivo !== 'VENDEDORES');
  const { data: ventasCrm = [] } = useCrmVentas(verCrm && campana?.objetivo !== 'VENDEDORES');
  const atribucion = useMemo(() => (campana ? atribucionCampana(campana.utm_campaign, leadsCrm, ventasCrm) : null), [campana, leadsCrm, ventasCrm]);

  if (!campana) return <Drawer open={false} onClose={onClose}>{null}</Drawer>;

  const c = campana;
  const nombreDe = (id: string | null) => profiles.find((p) => p.id === id)?.nombre ?? '—';
  const puedeEditar = can('MARKETING', 'editar');
  const tot = sumar(propias);
  const r = ratios(tot);
  const et = ETAPAS_EMBUDO[c.objetivo];
  const nivel = nivelPresupuesto(tot.gasto, c.presupuesto);
  const sn = NIVEL_STYLE[nivel];
  const enCurso = c.estado === 'ACTIVA' || c.estado === 'PAUSADA';
  const ritmo = enCurso ? ritmoCampana(c, tot.gasto) : null;
  const acciones = transicionesPermitidas(c.estado, { esCeo: isCeo, puedeEditar })
    .sort((x, y) => ORDEN_ACCIONES.indexOf(x) - ORDEN_ACCIONES.indexOf(y))
    .map((a) => accionDe(c.estado, a));
  const pos = POSICION[c.estado];
  const empezo = c.fecha_inicio <= toDateInput(new Date());
  const rechazada = c.estado === 'RECHAZADA';

  // Gasto diario: del inicio al último día con datos (máx. 90 días).
  const ultimo = propias.length ? propias[propias.length - 1].fecha : null;
  const desdeGraf = (() => {
    if (!ultimo) return null;
    const ini = c.fecha_inicio < propias[0].fecha ? c.fecha_inicio : propias[0].fecha;
    const tope = toDateInput(addDays(parseDia(ultimo), -89));
    return ini < tope ? tope : ini;
  })();
  const dias = ultimo && desdeGraf ? diasDeRango(desdeGraf, ultimo) : [];
  const porDia = new Map(propias.map((m) => [m.fecha, m]));

  async function aplicar(a: CampanaEstado) {
    if (a === 'APROBADA' || a === 'RECHAZADA') return onDecidir(c, a);
    if (a === 'FINALIZADA') return setConfirmar('finalizar');
    try {
      await update.mutateAsync({ id: c.id, patch: { estado: a } });
      notify(
        a === 'PENDIENTE_APROBACION' ? 'Enviada a Dirección General para su aprobación.' : a === 'ACTIVA' ? (c.estado === 'PAUSADA' ? 'Campaña reanudada.' : 'Campaña lanzada. Ya puedes registrar su gasto.') : a === 'PAUSADA' ? 'Campaña pausada.' : 'Campaña devuelta a borrador.',
        'success',
      );
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  const copiar = async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1600);
    } catch {
      notify('No se pudo copiar; selecciónalo manualmente.', 'warning');
    }
  };

  const registros = verTodo ? [...propias].reverse() : [...propias].reverse().slice(0, 7);

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        width="max-w-[640px]"
        eyebrow={`${CANAL_LABEL[c.canal]} · ${OBJETIVO_LABEL[c.objetivo]}`}
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="min-w-0">{c.nombre}</span>
            <EstadoCampanaBadge estado={c.estado} />
          </span>
        }
        footer={
          <>
            {can('MARKETING', 'eliminar') && ES_BORRADOR_O_RECHAZADA(c.estado) && (
              <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmar('eliminar')}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            )}
            {puedeEditar && c.estado !== 'FINALIZADA' && (
              <Button variant="secondary" onClick={() => onEditar(c)}>
                <Pencil className="h-3.5 w-3.5" /> Editar
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Cerrar
            </Button>
          </>
        }
      >
        <div className="space-y-6">
          {c.descripcion && <p className="text-sm leading-relaxed text-ink-secondary">{c.descripcion}</p>}

          {/* Flujo de aprobación */}
          <ol className="flex items-center" aria-label="Flujo de la campaña">
            {PASOS.map((p, i) => {
              const hecho = i < pos || (i === pos && c.estado === 'FINALIZADA');
              const actual = i === pos && c.estado !== 'FINALIZADA';
              const tono = actual && rechazada ? 'border-danger bg-danger/15 text-danger' : actual ? 'border-accent bg-accent/15 text-accent-text' : hecho ? 'border-success/60 bg-success/15 text-success' : 'border-line-strong text-ink-muted';
              return (
                <li key={p.estado} className="flex flex-1 items-center last:flex-none" aria-current={actual ? 'step' : undefined}>
                  <span className="flex flex-col items-center gap-1.5">
                    <span className={`grid h-6 w-6 place-items-center rounded-full border text-[10.5px] font-semibold ${tono}`}>{hecho ? <Check className="h-3 w-3" /> : actual && rechazada ? <X className="h-3 w-3" /> : i + 1}</span>
                    <span className={`text-[11px] ${actual ? 'font-medium text-ink-primary' : 'text-ink-muted'}`}>{actual && c.estado === 'PAUSADA' ? 'Pausada' : actual && rechazada ? 'Rechazada' : p.label}</span>
                  </span>
                  {i < PASOS.length - 1 && <span aria-hidden className={`mx-1.5 mb-5 h-px flex-1 ${i < pos ? 'bg-success/50' : 'bg-line-strong'}`} />}
                </li>
              );
            })}
          </ol>

          {/* Decisión de Dirección General */}
          {c.decidido_en && (c.estado === 'APROBADA' || c.estado === 'RECHAZADA' || c.estado === 'ACTIVA' || c.estado === 'PAUSADA' || c.estado === 'FINALIZADA') && (
            <div className={`rounded-md border px-3.5 py-3 ${rechazada ? 'border-danger/30 bg-danger/[0.07]' : 'border-success/25 bg-success/[0.06]'}`}>
              <p className="text-[12.5px] font-medium text-ink-primary">
                {rechazada ? 'Rechazada' : 'Presupuesto aprobado'} por {nombreDe(c.decidido_por)} · {fmtDate(c.decidido_en)}
              </p>
              {c.nota_decision && <p className="mt-1 text-[13px] leading-snug text-ink-secondary">«{c.nota_decision}»</p>}
            </div>
          )}
          {c.estado === 'PENDIENTE_APROBACION' && (
            <div className="rounded-md border border-warning/25 bg-warning/[0.07] px-3.5 py-3 text-[12.5px] text-ink-secondary">
              {isCeo ? 'Esta campaña espera tu decisión.' : 'Esperando la aprobación de Dirección General. Mientras tanto no se puede lanzar ni cambiar su presupuesto.'}
            </div>
          )}

          {/* Acciones del flujo */}
          {acciones.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {acciones.map((a) => (
                <Button key={a.a} variant={a.variante} loading={update.isPending && update.variables?.patch.estado === a.a} disabled={update.isPending} onClick={() => void aplicar(a.a)}>
                  <a.icono className="h-4 w-4" /> {a.label}
                </Button>
              ))}
            </div>
          )}

          {/* Presupuesto y ritmo */}
          <section>
            <h3 className="eyebrow mb-3">Presupuesto</h3>
            <div className="flex items-end justify-between gap-3">
              <p className="font-sans text-[26px] font-semibold leading-none tracking-tight text-ink-primary">{fmtUsd(tot.gasto)}</p>
              <p className="text-[12.5px] text-ink-muted">
                de <span className="num text-ink-secondary">{fmtUsd(c.presupuesto)}</span> · <span className="num text-ink-secondary">{fmtPct(c.presupuesto > 0 ? tot.gasto / c.presupuesto : 0, 0)}</span>
              </p>
            </div>
            <div className="mt-3">
              <Meter ratio={c.presupuesto > 0 ? tot.gasto / c.presupuesto : 0} nivel={nivel} etiqueta="Gasto frente al presupuesto de la campaña" />
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
              <span className={`font-medium ${sn.text}`}>{tot.gasto === 0 ? 'Aún sin gasto' : sn.label}</span>
              {ritmo && (
                <span className={ritmo.tono === 'rapido' ? 'text-warning' : ritmo.tono === 'lento' ? 'text-info' : 'text-ink-muted'}>
                  {ritmo.etiqueta} · {fmtPct(ritmo.pctTiempo, 0)} del tiempo, {fmtPct(ritmo.pctGasto, 0)} del gasto
                </span>
              )}
              <span className="text-ink-muted">
                {fmtDate(parseDia(c.fecha_inicio))} → {fmtDate(parseDia(c.fecha_fin))}
              </span>
            </p>
          </section>

          {/* Resultados */}
          {propias.length > 0 && (
            <section>
              <h3 className="eyebrow mb-3">Resultados</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                <Dato k="Impresiones" v={fmtInt(tot.impresiones)} />
                <Dato k="Clics" v={fmtInt(tot.clics)} s={r.ctr == null ? undefined : `CTR ${fmtPct(r.ctr)}`} />
                <Dato k="Costo por clic" v={r.cpc == null ? '—' : fmtUsd(r.cpc, true)} />
                <Dato k={et.leads} v={fmtInt(tot.leads)} s={r.cpl == null ? undefined : `${fmtUsd(r.cpl, true)} c/u`} />
                <Dato k={et.conversiones} v={fmtInt(tot.conversiones)} s={r.cpa == null ? undefined : `CPA ${fmtUsd(r.cpa, true)}`} />
                <Dato k="Retorno (ROAS)" v={r.roas == null ? '—' : fmtX(r.roas)} s={tot.ingresos > 0 ? `${fmtUsd(tot.ingresos)} en ingresos` : undefined} />
              </dl>
              {tot.clics > 0 && (
                <div className="mt-5">
                  <Funnel
                    formato={fmtInt}
                    etapas={[
                      { nombre: 'Clics', valor: tot.clics, color: EMBUDO_PASOS[0] },
                      { nombre: et.leads, valor: tot.leads, color: EMBUDO_PASOS[1] },
                      { nombre: et.conversiones, valor: tot.conversiones, color: EMBUDO_PASOS[2] },
                    ]}
                  />
                </div>
              )}
            </section>
          )}

          {/* Lo que RR.HH. confirma: cuántos de los postulantes de esta campaña llegaron a vender */}
          {verRrhh && c.objetivo === 'VENDEDORES' && reclutados && (reclutados.total > 0 || enCurso || c.estado === 'FINALIZADA') && (
            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="eyebrow">Vendedores que trajo (RR.HH.)</h3>
                <Link to="/rrhh?tab=pipeline" className="text-[12px] font-medium text-accent-text hover:underline">
                  Ver en RR.HH.
                </Link>
              </div>
              {reclutados.total === 0 ? (
                <p className="rounded-md border border-dashed border-line-strong px-4 py-4 text-[12.5px] leading-relaxed text-ink-muted">
                  Todavía no hay postulantes con el código <span className="font-mono text-ink-secondary">{c.utm_campaign}</span>. RR.HH. lo asigna al registrar a cada postulante que llegó por esta campaña.
                </p>
              ) : (
                <>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                    <Dato k="Postulantes" v={fmtInt(reclutados.total)} />
                    <Dato k="En proceso" v={fmtInt(reclutados.enProceso)} />
                    <Dato k="Llegaron a vender" v={fmtInt(reclutados.activados)} s={reclutados.bajas > 0 ? `${reclutados.bajas} ya se dieron de baja` : undefined} />
                    <Dato k="Costo por vendedor" v={reclutados.activados > 0 && tot.gasto > 0 ? fmtUsd(tot.gasto / reclutados.activados, true) : '—'} s={reclutados.activados > 0 ? 'Gasto ÷ vendedores activados' : 'Aún sin activados'} />
                  </dl>
                  <p className="mt-2.5 text-[11.5px] leading-snug text-ink-muted">
                    Marketing carga a mano {fmtInt(tot.conversiones)} {et.conversiones.toLowerCase()}; RR.HH. confirma cuántos de verdad completaron el proceso. Si no coinciden, manda el dato de RR.HH.
                  </p>
                </>
              )}
            </section>
          )}

          {/* Lo que confirma el CRM: prospectos y ventas reales (Connexo Sellers) con el código de esta campaña */}
          {verCrm && c.objetivo !== 'VENDEDORES' && atribucion && (atribucion.leads > 0 || enCurso || c.estado === 'FINALIZADA') && (
            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="eyebrow">Ventas que cerró (CRM)</h3>
                <Link to="/crm?tab=leads" className="text-[12px] font-medium text-accent-text hover:underline">
                  Ver en el CRM
                </Link>
              </div>
              {atribucion.leads === 0 ? (
                <p className="rounded-md border border-dashed border-line-strong px-4 py-4 text-[12.5px] leading-relaxed text-ink-muted">
                  Todavía no hay prospectos con el código <span className="font-mono text-ink-secondary">{c.utm_campaign}</span>. Llegan solos si el formulario o el anuncio envía ese código en <span className="font-mono">utm_campaign</span>.
                </p>
              ) : (
                <>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                    <Dato k="Prospectos" v={fmtInt(atribucion.leads)} s={atribucion.enCurso > 0 ? `${atribucion.enCurso} en curso` : undefined} />
                    <Dato k="Ganados" v={fmtInt(atribucion.ganados)} s={atribucion.conversion != null ? `${fmtPct(atribucion.conversion, 0)} de los resueltos` : 'Aún sin resolver'} />
                    <Dato k="Facturado real" v={atribucion.ingresos > 0 ? fmtUsd(atribucion.ingresos) : '—'} s="Ventas de Sellers enlazadas" />
                    <Dato k="Costo por cliente" v={atribucion.ganados > 0 && tot.gasto > 0 ? fmtUsd(tot.gasto / atribucion.ganados, true) : '—'} s={tot.gasto > 0 && atribucion.ingresos > 0 ? `ROAS real ${fmtX(atribucion.ingresos / tot.gasto)}` : 'Gasto ÷ clientes ganados'} />
                  </dl>
                  <p className="mt-2.5 text-[11.5px] leading-snug text-ink-muted">
                    Marketing carga a mano {fmtInt(tot.conversiones)} {et.conversiones.toLowerCase()}; el CRM cuenta solo los prospectos que terminaron en una venta registrada en Connexo Sellers. Si no coinciden, manda el dato del CRM.
                  </p>
                </>
              )}
            </section>
          )}

          {dias.length > 1 && (
            <section>
              <h3 className="eyebrow mb-3">Gasto diario</h3>
              <TimeSeries
                dias={dias}
                alto={170}
                etiqueta={`Gasto diario de ${c.nombre}`}
                formato={(n) => fmtUsd(n, true)}
                formatoEje={(n) => fmtUsd(n)}
                series={[{ id: 'gasto', nombre: 'Gasto', color: CANAL_COLOR[c.canal], valores: dias.map((d) => porDia.get(d)?.gasto ?? null) }]}
              />
            </section>
          )}

          {/* Registro diario (también es la tabla gemela del gráfico) */}
          {aceptaMetricas(c.estado) ? (
            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="eyebrow">Registro diario</h3>
                {can('MARKETING', 'crear') && c.estado !== 'FINALIZADA' && empezo && (
                  <Button size="sm" variant="secondary" onClick={() => onRegistrarDia(c)}>
                    <Plus className="h-3.5 w-3.5" /> Registrar día
                  </Button>
                )}
              </div>
              {propias.length === 0 ? (
                <p className="rounded-md border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-muted">
                  {empezo
                    ? 'Todavía no hay resultados. Copia el gasto y los resultados de cada día del administrador de anuncios.'
                    : `La campaña empieza el ${fmtDate(parseDia(c.fecha_inicio))}: podrás registrar resultados desde ese día.`}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-line">
                  <table className="w-full min-w-[480px] border-collapse text-left">
                    <thead className="bg-surface-elevated/60">
                      <tr>
                        {['Día', 'Gasto', 'Clics', et.leads, 'Adq.', 'Ingresos', ''].map((h, i) => (
                          <th key={i} className={`eyebrow px-3 py-2 ${i > 0 && i < 6 ? 'text-right' : ''}`}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {registros.map((m) => (
                        <tr key={m.id} className="border-t border-line text-[12.5px]">
                          <td className="px-3 py-2 text-ink-secondary">{fmtDay(parseDia(m.fecha))}</td>
                          <td className="num px-3 py-2 text-right text-ink-primary">{fmtUsd(m.gasto, true)}</td>
                          <td className="num px-3 py-2 text-right text-ink-primary">{fmtInt(m.clics)}</td>
                          <td className="num px-3 py-2 text-right text-ink-primary">{fmtInt(m.leads)}</td>
                          <td className="num px-3 py-2 text-right text-ink-primary">{fmtInt(m.conversiones)}</td>
                          <td className="num px-3 py-2 text-right text-ink-primary">{fmtUsd(m.ingresos)}</td>
                          <td className="px-2 py-1 text-right">
                            <span className="inline-flex gap-0.5">
                              {can('MARKETING', 'editar') && c.estado !== 'FINALIZADA' && (
                                <button type="button" aria-label={`Corregir el ${fmtDay(parseDia(m.fecha))}`} onClick={() => onRegistrarDia(c, m.fecha)} className="rounded p-1.5 text-ink-muted hover:bg-veil/[0.06] hover:text-ink-primary">
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {can('MARKETING', 'eliminar') && c.estado !== 'FINALIZADA' && (
                                <button type="button" aria-label={`Eliminar el ${fmtDay(parseDia(m.fecha))}`} onClick={() => setBorrarDia(m)} className="rounded p-1.5 text-ink-muted hover:bg-danger/10 hover:text-danger">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {propias.length > 7 && (
                    <button type="button" onClick={() => setVerTodo((v) => !v)} className="w-full border-t border-line px-3 py-2 text-[12px] font-medium text-accent-text hover:bg-veil/[0.04]">
                      {verTodo ? 'Ver solo los últimos 7 días' : `Ver los ${propias.length} días`}
                    </button>
                  )}
                </div>
              )}
            </section>
          ) : (
            <p className="rounded-md border border-dashed border-line-strong px-4 py-4 text-[12.5px] leading-relaxed text-ink-muted">
              El gasto y los resultados se registran cuando la campaña está activa, es decir, después de que Dirección General apruebe el presupuesto y Marketing la lance.
            </p>
          )}

          {/* Enlaces con seguimiento */}
          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="eyebrow">Enlaces con seguimiento</h3>
              <button type="button" onClick={() => onVerEnlaces(c)} className="text-[12px] font-medium text-accent-text hover:underline">
                {can('MARKETING', 'crear') ? (enlaces.length > 0 ? 'Gestionar' : 'Crear enlace') : 'Ver enlaces'}
              </button>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-line bg-surface-base/50 px-3 py-2">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
              <code className="min-w-0 flex-1 truncate !bg-transparent !p-0 text-[12.5px]">utm_campaign={c.utm_campaign}</code>
              <button type="button" aria-label="Copiar código UTM" onClick={() => void copiar(c.utm_campaign)} className="rounded p-1.5 text-ink-muted hover:bg-veil/[0.06] hover:text-ink-primary">
                {copiado ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
            {enlaces.length > 0 && (
              <ul className="divide-hair mt-2 rounded-md border border-line">
                {enlaces.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 px-3 py-2 text-[12.5px]">
                    <span className="min-w-0 truncate text-ink-primary">{u.nombre}</span>
                    <span className="num shrink-0 text-ink-muted">
                      {fmtInt(u.clics)} clics · {fmtInt(u.leads)} {et.leads.toLowerCase()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="text-[11.5px] text-ink-muted">
            Creada por {nombreDe(c.creado_por)} · {relativeTime(c.creado_en)}
          </p>
        </div>
      </Drawer>

      <ConfirmModal
        open={confirmar === 'finalizar'}
        title="Finalizar campaña"
        message={`«${c.nombre}» quedará congelada: no se podrán registrar más resultados ni modificarla. Su historial se conserva para los reportes.`}
        confirmLabel="Finalizar"
        loading={update.isPending}
        onClose={() => setConfirmar(null)}
        onConfirm={async () => {
          try {
            await update.mutateAsync({ id: c.id, patch: { estado: 'FINALIZADA' } });
            notify('Campaña finalizada.', 'success');
            setConfirmar(null);
          } catch {
            /* aviso en la mutación */
          }
        }}
      />
      <ConfirmModal
        open={confirmar === 'eliminar'}
        title="Eliminar campaña"
        message={`«${c.nombre}» se eliminará. Los enlaces con seguimiento que tenga se conservan sin campaña asociada.`}
        loading={del.isPending}
        onClose={() => setConfirmar(null)}
        onConfirm={async () => {
          try {
            await del.mutateAsync(c.id);
            notify('Campaña eliminada.', 'success');
            setConfirmar(null);
            onClose();
          } catch {
            /* aviso en la mutación */
          }
        }}
      />
      <ConfirmModal
        open={!!borrarDia}
        title="Eliminar registro del día"
        message={borrarDia ? `Se eliminarán los resultados del ${fmtDay(parseDia(borrarDia.fecha))} (${fmtUsd(borrarDia.gasto, true)} de gasto). Esto cambia los totales y los reportes.` : ''}
        loading={delMetric.isPending}
        onClose={() => setBorrarDia(null)}
        onConfirm={async () => {
          if (!borrarDia) return;
          try {
            await delMetric.mutateAsync(borrarDia.id);
            setBorrarDia(null);
          } catch {
            /* aviso en la mutación */
          }
        }}
      />
    </>
  );
}

function Dato({ k, v, s }: { k: string; v: string; s?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11.5px] text-ink-muted">{k}</dt>
      <dd className="mt-0.5 font-sans text-[18px] font-semibold leading-tight tracking-tight text-ink-primary">{v}</dd>
      {s && <dd className="num text-[11px] text-ink-muted">{s}</dd>}
    </div>
  );
}
