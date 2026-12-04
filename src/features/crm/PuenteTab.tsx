import { ArrowDownToLine, ArrowRightLeft, Ban, RefreshCw } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { useCancelOutbox, useRunSync } from '@/hooks/useHub';
import { etiquetaPeriodo } from '@/lib/crm';
import { fmtDate, fmtInt, fmtTime, fmtUsd, relativeTime } from '@/lib/format';
import { CONCEPTO_PAGO_LABEL, ESTADO_OUTBOX_LABEL, MODO_PUENTE_LABEL, TIPO_OUTBOX_LABEL } from '@/lib/labels';
import { isSupabaseConfigured } from '@/lib/supabase';
import { notify } from '@/store/uiStore';
import type { ConceptoPago, CrmConfig, EstadoOutbox, OutboxItem, SyncResumen, SyncRun, Vendedor } from '@/types/domain';
import { HORAS_SYNC_CAIDO } from './alertas';
import { Aviso, EstadoSyncBadge } from './parts';
import { IngestaPanel, ReglasPanel } from './PuenteAjustes';

interface Props {
  config: CrmConfig | undefined;
  runs: SyncRun[];
  outbox: OutboxItem[];
  vendedores: Vendedor[];
  esCeo: boolean;
  puedeEditar: boolean;
  puedeCrear: boolean;
}

const ORIGEN_RUN = { MANUAL: 'Manual', PROGRAMADA: 'Programada', DEMO: 'Demo' } as const;
const BADGE_OUTBOX: Record<EstadoOutbox, 'warning' | 'success' | 'error' | 'default'> = { PENDIENTE: 'warning', ENVIADO: 'success', ERROR: 'error', CANCELADO: 'default' };

/** Qué es cada envío de la cola, en una frase (el payload es el mismo en el demo y en Supabase). */
function descripcionOutbox(o: OutboxItem, vendedores: Vendedor[]): string {
  const p = o.payload as { vendedor_id?: string; nombre?: string; periodo?: string; concepto?: ConceptoPago; monto?: number };
  const quien = vendedores.find((v) => v.id === p.vendedor_id)?.nombre ?? 'un vendedor';
  if (o.tipo === 'CREAR_PAGO') {
    const concepto = p.concepto ? CONCEPTO_PAGO_LABEL[p.concepto].toLowerCase() : 'pago';
    return `${p.monto != null ? fmtUsd(p.monto, true) : 'Pago'} para ${quien} · ${concepto}${p.periodo ? ` de ${etiquetaPeriodo(p.periodo)}` : ''}`;
  }
  return `«${p.nombre ?? 'Prospecto'}» asignado a ${quien}`;
}

/** Lo que trajo una sincronización, en frases cortas (solo lo que cambió). */
function frasesDe(r: SyncResumen): string[] {
  const f: string[] = [];
  if (r.vendedores_nuevos) f.push(`${r.vendedores_nuevos} ${r.vendedores_nuevos === 1 ? 'vendedor nuevo' : 'vendedores nuevos'}`);
  if (r.ventas_nuevas) f.push(`${r.ventas_nuevas} ${r.ventas_nuevas === 1 ? 'venta nueva' : 'ventas nuevas'}`);
  if (r.ventas_actualizadas) f.push(`${r.ventas_actualizadas} ${r.ventas_actualizadas === 1 ? 'venta corregida' : 'ventas corregidas'}`);
  if (r.ventas_anuladas) f.push(`${r.ventas_anuladas} ${r.ventas_anuladas === 1 ? 'venta anulada' : 'ventas anuladas'}`);
  if (r.clientes_nuevos) f.push(`${r.clientes_nuevos} ${r.clientes_nuevos === 1 ? 'cliente nuevo' : 'clientes nuevos'}`);
  if (r.pagos_nuevos) f.push(`${r.pagos_nuevos} ${r.pagos_nuevos === 1 ? 'pago nuevo' : 'pagos nuevos'}`);
  if (r.leads_ganados) f.push(`${r.leads_ganados} ${r.leads_ganados === 1 ? 'prospecto ganado' : 'prospectos ganados'}`);
  if (r.leads_en_prueba) f.push(`${r.leads_en_prueba} ${r.leads_en_prueba === 1 ? 'pasó a prueba' : 'pasaron a prueba'}`);
  return f;
}

export function PuenteTab({ config, runs, outbox, vendedores, esCeo, puedeEditar, puedeCrear }: Props) {
  const sync = useRunSync();
  const cancel = useCancelOutbox();
  const ultimo = runs[0];
  const horas = ultimo ? (Date.now() - new Date(ultimo.terminado_en).getTime()) / 3_600_000 : null;
  const vieja = horas != null && horas > HORAS_SYNC_CAIDO;
  const pendientes = outbox.filter((o) => o.estado === 'PENDIENTE').length;

  async function sincronizar() {
    try {
      const run = await sync.mutateAsync();
      const f = frasesDe(run.resumen);
      notify(run.estado === 'OK' ? (f.length ? `Sincronizado: ${f.slice(0, 3).join(', ')}.` : 'Sincronizado: no había novedades en Connexo Sellers.') : `Sincronización ${run.estado === 'PARCIAL' ? 'parcial' : 'con error'}: ${run.error ?? 'revisa el historial.'}`, run.estado === 'OK' ? 'success' : 'warning');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <div className="space-y-5">
      {/* Estado */}
      <section className={`glass-panel rounded-lg p-4 sm:p-5 ${ultimo?.estado === 'ERROR' || vieja ? 'panel-ember' : ''}`}>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="min-w-0 flex-1 basis-72">
            <p className="eyebrow">Puente con Connexo Sellers</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 className="font-heading text-[20px] font-semibold leading-tight text-ink-primary">{!ultimo ? 'Sin sincronizar' : ultimo.estado === 'ERROR' ? 'La última lectura falló' : vieja ? 'Desactualizado' : 'Al día'}</h2>
              {ultimo && <EstadoSyncBadge estado={ultimo.estado} />}
              <Badge variant="default">{config ? MODO_PUENTE_LABEL[config.modo_puente] : '…'}</Badge>
            </div>
            <p className="mt-2 text-[13px] leading-snug text-ink-secondary">
              {ultimo ? (
                <>
                  Última lectura {relativeTime(ultimo.terminado_en)} ({fmtDate(ultimo.terminado_en)} · {fmtTime(ultimo.terminado_en)}), {ORIGEN_RUN[ultimo.origen].toLowerCase()}, en {(ultimo.duracion_ms / 1000).toFixed(1).replace('.', ',')} s.
                </>
              ) : (
                'Todavía no se ha leído Connexo Sellers. Sincroniza para traer el equipo, las ventas y los clientes.'
              )}
            </p>
            {ultimo?.error && <p className="mt-1.5 text-[12.5px] leading-snug text-danger">{ultimo.error}</p>}
            {ultimo && frasesDe(ultimo.resumen).length > 0 && <p className="mt-1.5 text-[12.5px] text-ink-muted">Trajo: {frasesDe(ultimo.resumen).join(' · ')}.</p>}
          </div>
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            {puedeEditar ? (
              <Button loading={sync.isPending} onClick={() => void sincronizar()}>
                <RefreshCw className="h-4 w-4" /> Sincronizar ahora
              </Button>
            ) : (
              <p className="max-w-[16rem] text-right text-[12px] text-ink-muted">Solo quien edita el CRM puede sincronizar a mano.</p>
            )}
            <p className="text-[11.5px] text-ink-muted sm:text-right">{isSupabaseConfigured ? 'Además se sincroniza solo, cada pocos minutos.' : 'En la demo, «Sellers» es una copia simulada que recibe ventas nuevas entre una lectura y otra.'}</p>
          </div>
        </div>

        {ultimo && (
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Vendedores', ultimo.resumen.vendedores],
              ['Ventas leídas', ultimo.resumen.ventas],
              ['Pagos leídos', ultimo.resumen.pagos],
              ['Clientes nuevos', ultimo.resumen.clientes_nuevos],
              ['Prospectos ganados', ultimo.resumen.leads_ganados],
              ['Omitidas', ultimo.resumen.omitidas],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="eyebrow">{k}</dt>
                <dd className="num mt-1 text-[18px] font-medium leading-none text-ink-primary">{fmtInt(v as number)}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {!isSupabaseConfigured && (
        <Aviso tono="info">Estás en el modo demo: no hay conexión real con Connexo Sellers. Todo lo que ves se calcula con las mismas reglas que usará el puente real, sobre datos de ejemplo guardados en este navegador.</Aviso>
      )}

      {/* Cómo funciona */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-3" aria-label="Cómo funciona el puente">
        {[
          { icono: ArrowDownToLine, t: 'Sellers manda, el Hub copia', d: 'Vendedores, ventas, pagos y comisiones se leen de Connexo Sellers y se guardan como espejo aquí. No se editan en el Hub: se corrigen en Sellers y llegan solos.' },
          { icono: ArrowRightLeft, t: 'Prospectos ↔ ventas', d: 'Cuando un vendedor registra una venta, el puente la une con su prospecto por teléfono o correo y lo marca como ganado. Las pruebas CONNECTA mueven el prospecto a «En prueba».' },
          { icono: Ban, t: 'Solo lectura por defecto', d: 'El Hub nunca borra ni cambia datos de Sellers. Con «Lectura y avisos» activo deja en una cola avisos de prospectos y pagos pendientes, que puedes revisar o cancelar antes de que salgan.' },
        ].map((x) => (
          <div key={x.t} className="glass-panel rounded-lg p-4">
            <x.icono className="h-4 w-4 text-accent-text" aria-hidden />
            <h3 className="mt-3 text-[13px] font-semibold text-ink-primary">{x.t}</h3>
            <p className="mt-1.5 text-[12.5px] leading-snug text-ink-muted">{x.d}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ReglasPanel config={config} esCeo={esCeo} />
        <IngestaPanel esCeo={esCeo} puedeCrear={puedeCrear} />
      </div>

      {/* Cola de avisos */}
      {(config?.modo_puente === 'BIDIRECCIONAL' || outbox.length > 0) && (
        <section className="glass-panel rounded-lg">
          <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div>
              <h2 className="card-title">Cola hacia Sellers</h2>
              <p className="mt-0.5 text-xs text-ink-muted">Lo que el Hub le pedirá a Sellers en la próxima sincronización.</p>
            </div>
            {pendientes > 0 && <span className="num rounded bg-veil/[0.08] px-1.5 text-[11px] text-ink-muted">{pendientes} en cola</span>}
          </header>
          {outbox.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">La cola está vacía. Aquí aparecerán los avisos de prospectos asignados y los pagos que pidas crear.</p>
          ) : (
            <ul className="divide-hair">
              {outbox.slice(0, 12).map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="text-[13px] font-medium text-ink-primary">{TIPO_OUTBOX_LABEL[o.tipo]}</p>
                    <p className="mt-0.5 truncate text-[12px] text-ink-muted">
                      {descripcionOutbox(o, vendedores)} · {relativeTime(o.creado_en)}
                      {o.error ? ` · ${o.error}` : ''}
                    </p>
                  </div>
                  <Badge variant={BADGE_OUTBOX[o.estado]}>{ESTADO_OUTBOX_LABEL[o.estado]}</Badge>
                  {esCeo && o.estado === 'PENDIENTE' && (
                    <Button size="sm" variant="ghost" loading={cancel.isPending && cancel.variables === o.id} onClick={() => cancel.mutate(o.id)}>
                      Cancelar
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Historial */}
      <section className="glass-panel rounded-lg">
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="card-title">Historial de sincronizaciones</h2>
          <span className="num text-xs text-ink-muted">{runs.length}</span>
        </header>
        {runs.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-ink-muted">Todavía no hay sincronizaciones.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line-strong">
                  {['Cuándo', 'Origen', 'Resultado', 'Duración', 'Qué trajo'].map((h, i) => (
                    <th key={h} scope="col" className={`eyebrow px-4 py-2.5 ${i === 3 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {runs.slice(0, 15).map((r) => {
                  const f = frasesDe(r.resumen);
                  return (
                    <tr key={r.id} className="border-t border-line align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-[12.5px] text-ink-secondary">
                        {fmtDate(r.iniciado_en)} · <span className="num">{fmtTime(r.iniciado_en)}</span>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-ink-secondary">{ORIGEN_RUN[r.origen]}</td>
                      <td className="px-4 py-3">
                        <EstadoSyncBadge estado={r.estado} />
                      </td>
                      <td className="num px-4 py-3 text-right text-[12.5px] text-ink-secondary">{(r.duracion_ms / 1000).toFixed(1).replace('.', ',')} s</td>
                      <td className="px-4 py-3 text-[12.5px] leading-snug text-ink-secondary">{r.error ? <span className="text-danger">{r.error}</span> : f.length ? f.join(' · ') : <span className="text-ink-muted">Sin novedades</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
