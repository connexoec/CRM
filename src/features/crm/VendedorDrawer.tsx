import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Pause, Save } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, Button, Drawer, Select, Switch, Textarea } from '@/components/ui';
import { Field } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useUpdateVendedor } from '@/hooks/useHub';
import { candidatoDe, motivoNoElegible, periodoDe, resumenVendedores } from '@/lib/crm';
import { fmtDate, fmtDay, fmtInt, fmtPct, fmtUsd } from '@/lib/format';
import { ESTADO_CANDIDATO_LABEL, ETAPA_CORTA, ETAPA_LEAD_LABEL, ROL_SELLERS_LABEL } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import type { Candidate, Lead, Sede, Vendedor, Venta } from '@/types/domain';
import { Aviso, PlanBadge } from './parts';

interface Props {
  vendedor: Vendedor | null;
  vendedores: Vendedor[];
  ventas: Venta[];
  leads: Lead[];
  candidatos: Candidate[];
  sedes: Sede[];
  puedeEditar: boolean;
  onClose: () => void;
  onAbrirLead: (id: string) => void;
  onAbrirVendedor: (id: string) => void;
}

export function VendedorDrawer({ vendedor, vendedores, ventas, leads, candidatos, sedes, puedeEditar, onClose, onAbrirLead, onAbrirVendedor }: Props) {
  const { can } = useAuth();
  const update = useUpdateVendedor();
  const [nota, setNota] = useState('');
  const hoy = useMemo(() => new Date(), []);
  const periodo = periodoDe(hoy);

  useEffect(() => {
    setNota(vendedor?.nota ?? '');
  }, [vendedor?.id, vendedor?.nota, vendedor]);

  const resumen = useMemo(() => (vendedor ? resumenVendedores(vendedores, ventas, leads, candidatos, periodo, hoy).find((r) => r.vendedor.id === vendedor.id) : undefined), [vendedor, vendedores, ventas, leads, candidatos, periodo, hoy]);
  const equipo = useMemo(() => (vendedor ? vendedores.filter((x) => x.padre_id === vendedor.id) : []), [vendedores, vendedor]);
  const abiertos = useMemo(() => (vendedor ? leads.filter((l) => l.vendedor_id === vendedor.id && l.estado === 'EN_CURSO').sort((a, b) => a.creado_en.localeCompare(b.creado_en)) : []), [leads, vendedor]);
  const recientes = useMemo(() => (vendedor ? ventas.filter((x) => x.vendedor_id === vendedor.id && !x.anulada_en).sort((a, b) => b.creado_en.localeCompare(a.creado_en)).slice(0, 6) : []), [ventas, vendedor]);

  if (!vendedor || !resumen) return <Drawer open={false} onClose={onClose}>{null}</Drawer>;

  const v = vendedor;
  const verRrhh = can('RRHH', 'ver');
  const candidato = candidatoDe(v, candidatos);
  const motivo = motivoNoElegible(v, candidato);
  const padre = v.padre_id ? vendedores.find((x) => x.id === v.padre_id) : undefined;
  const sede = v.sede_id ? sedes.find((s) => s.id === v.sede_id) : undefined;
  const notaCambio = nota.trim() !== (v.nota ?? '');

  async function guardar(patch: Parameters<typeof update.mutateAsync>[0]['patch'], ok: string) {
    try {
      await update.mutateAsync({ id: v.id, patch });
      notify(ok, 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      width="max-w-[620px]"
      eyebrow={`${ROL_SELLERS_LABEL[v.rol]}${sede ? ` · ${sede.nombre}` : ''}`}
      title={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="flex min-w-0 items-center gap-3">
            <Avatar name={v.nombre} size="md" />
            <span className="min-w-0">{v.nombre}</span>
          </span>
          {!v.en_sellers ? <Badge variant="default">Ya no está en Sellers</Badge> : v.certificado ? <Badge variant="success">Certificado</Badge> : <Badge variant="warning">Sin certificar</Badge>}
        </span>
      }
      footer={
        <Button variant="ghost" onClick={onClose}>
          Cerrar
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Distribución */}
        <section aria-labelledby="v-dist">
          <h3 id="v-dist" className="eyebrow mb-2">
            Reparto de prospectos
          </h3>
          <div className="flex items-start gap-3 rounded-md border border-line px-3.5 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-ink-primary">{motivo ? 'No recibe prospectos' : 'Recibe prospectos'}</p>
              <p className="mt-0.5 text-[12.5px] leading-snug text-ink-muted">{motivo ? `Porque ${motivo}.` : 'Está certificado, activo en Sellers, sin pausa y en regla con RR.HH.'}</p>
            </div>
            {puedeEditar && v.en_sellers && (
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-[12px] text-ink-secondary">{v.pausado ? 'Pausado' : 'Activo'}</span>
                <Switch checked={!v.pausado} onChange={() => void guardar({ pausado: !v.pausado }, v.pausado ? `${v.nombre} volvió a recibir prospectos.` : `${v.nombre} quedó fuera de la distribución.`)} label={v.pausado ? 'Reactivar en la distribución' : 'Pausar en la distribución'} disabled={update.isPending} />
              </div>
            )}
          </div>
          {v.pausado && (
            <p className="mt-2 flex items-center gap-1.5 text-[12px] text-warning">
              <Pause className="h-3 w-3" aria-hidden /> Pausado a mano: sus prospectos abiertos se conservan, pero no recibe nuevos.
            </p>
          )}
        </section>

        {/* Cifras */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Cifras del vendedor">
          {[
            { l: 'Este mes', v: fmtUsd(resumen.facturadoMes), n: `${resumen.planesMes} ${resumen.planesMes === 1 ? 'plan' : 'planes'}` },
            { l: 'Nivel', v: resumen.nivel ? resumen.nivel.label.replace('Vendedor ', '').replace('Distribuidor ', 'D') : '—', n: resumen.nivel ? `${(resumen.nivel.tasa * 100).toFixed(0)} % de comisión` : 'No comisiona' },
            { l: 'Prospectos', v: fmtInt(resumen.leadsAbiertos), n: 'abiertos ahora' },
            { l: 'Conversión 90 d', v: resumen.conversion == null ? '—' : fmtPct(resumen.conversion, 0), n: resumen.cerrados90 > 0 ? `${resumen.ganados90} de ${resumen.cerrados90}` : 'sin cierres aún' },
          ].map((x) => (
            <div key={x.l} className="rounded-md border border-line px-3 py-2.5">
              <p className="eyebrow mb-1.5">{x.l}</p>
              <p className="num text-[17px] font-medium leading-none text-ink-primary">{x.v}</p>
              <p className="mt-1.5 text-[11.5px] text-ink-muted">{x.n}</p>
            </div>
          ))}
        </section>

        {/* Nota */}
        <section aria-labelledby="v-nota">
          <h3 id="v-nota" className="eyebrow mb-2">
            Nota interna
          </h3>
          <Textarea id="v-nota-t" aria-label="Nota interna" value={nota} onChange={(e) => setNota(e.target.value)} rows={2} maxLength={1000} placeholder="Ej. De vacaciones hasta el 20; prefiere llamadas por la tarde." className="!min-h-[64px]" disabled={!puedeEditar} />
          {puedeEditar && notaCambio && (
            <div className="mt-2 flex justify-end">
              <Button size="sm" variant="secondary" loading={update.isPending} onClick={() => void guardar({ nota: nota.trim() || null }, 'Nota guardada.')}>
                <Save className="h-3.5 w-3.5" /> Guardar nota
              </Button>
            </div>
          )}
        </section>

        {/* RR.HH. */}
        <section aria-labelledby="v-rrhh">
          <h3 id="v-rrhh" className="eyebrow mb-2">
            En RR.HH.
          </h3>
          {!verRrhh ? (
            <Aviso tono="info">{v.candidate_id ? 'Este vendedor está vinculado con su ficha de RR.HH.' : 'Sin ficha de RR.HH. vinculada.'} No tienes acceso al módulo para ver más.</Aviso>
          ) : (
            <div className="space-y-2">
              {candidato ? (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-secondary">
                  <Link to={`/rrhh?candidato=${candidato.id}`} className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline">
                    {candidato.nombre} <ExternalLink className="h-3 w-3" aria-hidden />
                  </Link>
                  <span className="text-ink-muted">
                    · {ETAPA_CORTA[candidato.etapa]} · {ESTADO_CANDIDATO_LABEL[candidato.estado]}
                  </span>
                </p>
              ) : (
                <p className="text-[12.5px] text-ink-muted">Sin ficha vinculada. El puente la busca por correo o RUC; si no coincide, vincúlala a mano.</p>
              )}
              {puedeEditar && (
                <Select id="v-cand" aria-label="Ficha de RR.HH." value={v.candidate_id ?? ''} onChange={(e) => void guardar({ candidate_id: e.target.value || null }, e.target.value ? 'Ficha de RR.HH. vinculada.' : 'Ficha desvinculada.')} disabled={update.isPending}>
                  <option value="">Sin vincular</option>
                  {candidatos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} — {ETAPA_CORTA[c.etapa]}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          )}
        </section>

        {/* Equipo */}
        {v.rol === 'DISTRIBUTOR' && (
          <section aria-labelledby="v-equipo">
            <h3 id="v-equipo" className="eyebrow mb-2">
              Su red ({equipo.length})
            </h3>
            {equipo.length === 0 ? (
              <p className="text-[12.5px] text-ink-muted">Todavía no tiene vendedores a su cargo en Sellers.</p>
            ) : (
              <ul className="divide-hair rounded-md border border-line">
                {equipo.map((m) => {
                  const mr = resumenVendedores([m], ventas, leads, candidatos, periodo, hoy)[0];
                  return (
                    <li key={m.id}>
                      <button type="button" onClick={() => onAbrirVendedor(m.id)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-veil/[0.04]">
                        <Avatar name={m.nombre} size="xs" />
                        <span className="min-w-0 flex-1 truncate text-[13px] text-ink-primary">{m.nombre}</span>
                        <span className="num text-[12px] text-ink-muted">
                          {mr.planesMes} {mr.planesMes === 1 ? 'plan' : 'planes'} · {fmtUsd(mr.facturadoMes)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
        {padre && (
          <p className="text-[12.5px] text-ink-muted">
            Pertenece a la red de{' '}
            <button type="button" onClick={() => onAbrirVendedor(padre.id)} className="font-medium text-accent-text hover:underline">
              {padre.nombre}
            </button>
            .
          </p>
        )}

        {/* Prospectos abiertos */}
        <section aria-labelledby="v-leads">
          <h3 id="v-leads" className="eyebrow mb-2">
            Prospectos abiertos ({abiertos.length})
          </h3>
          {abiertos.length === 0 ? (
            <p className="text-[12.5px] text-ink-muted">No tiene prospectos en curso.</p>
          ) : (
            <ul className="divide-hair rounded-md border border-line">
              {abiertos.slice(0, 8).map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => onAbrirLead(l.id)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-veil/[0.04]">
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink-primary">{l.nombre}</span>
                    <span className="text-[12px] text-ink-muted">{ETAPA_LEAD_LABEL[l.etapa]}</span>
                  </button>
                </li>
              ))}
              {abiertos.length > 8 && <li className="px-3.5 py-2 text-[11.5px] text-ink-muted">y {abiertos.length - 8} más…</li>}
            </ul>
          )}
        </section>

        {/* Ventas recientes */}
        <section aria-labelledby="v-ventas">
          <h3 id="v-ventas" className="eyebrow mb-2">
            Ventas recientes
          </h3>
          {recientes.length === 0 ? (
            <p className="text-[12.5px] text-ink-muted">Todavía no registró ventas en Sellers.</p>
          ) : (
            <ul className="divide-hair rounded-md border border-line">
              {recientes.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5">
                  <PlanBadge plan={x.plan} frecuencia={x.frecuencia} />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ink-primary">{x.cliente_nombre ?? 'Sin nombre'}</span>
                  <span className="num text-[12px] text-ink-muted">{fmtDay(x.creado_en)}</span>
                  <span className="num w-16 text-right text-[13px] text-ink-primary">{x.monto > 0 ? fmtUsd(x.monto, true) : 'Gratis'}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Datos de Sellers */}
        <section aria-labelledby="v-datos">
          <h3 id="v-datos" className="eyebrow mb-3">
            Datos en Connexo Sellers
          </h3>
          <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Field label="Correo">{v.email ? <a href={`mailto:${v.email}`} className="truncate hover:text-accent-text">{v.email}</a> : <span className="text-ink-muted">—</span>}</Field>
            <Field label="RUC">{v.ruc ? <span className="num">{v.ruc}</span> : <span className="text-ink-muted">Sin registrar</span>}</Field>
            <Field label="Comisiones acumuladas">
              <span className="num">{fmtUsd(v.saldo, true)}</span>
            </Field>
            <Field label="Términos aceptados">{v.terminos_en ? fmtDate(v.terminos_en) : <span className="text-ink-muted">Pendiente</span>}</Field>
            <Field label="En Sellers desde">{fmtDate(v.creado_ext)}</Field>
            <Field label="Última sincronización">{fmtDate(v.sync_en)}</Field>
          </div>
        </section>
      </div>
    </Drawer>
  );
}
