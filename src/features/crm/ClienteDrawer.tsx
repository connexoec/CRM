import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Badge, Button, ConfirmModal, Drawer } from '@/components/ui';
import { Field } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useDeleteCliente } from '@/hooks/useHub';
import { type ResumenCliente } from '@/lib/crm';
import { fmtDate, fmtUsd } from '@/lib/format';
import { ESTADO_LEAD_LABEL, ETAPA_LEAD_LABEL, ORIGEN_LEAD_LABEL, PERFIL_CLIENTE_LABEL } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import type { Lead, Vendedor } from '@/types/domain';
import { Contacto, EstadoClienteBadge, PlanBadge } from './parts';

interface Props {
  resumen: ResumenCliente | null;
  vendedores: Vendedor[];
  leads: Lead[];
  onClose: () => void;
  onEditar: (id: string) => void;
  onAbrirLead: (id: string) => void;
  onAbrirVendedor: (id: string) => void;
}

const ORIGEN_CLIENTE = { SELLERS: 'Connexo Sellers', LEAD: 'Prospecto ganado', MANUAL: 'Registro manual' } as const;

export function ClienteDrawer({ resumen, vendedores, leads, onClose, onEditar, onAbrirLead, onAbrirVendedor }: Props) {
  const { can } = useAuth();
  const del = useDeleteCliente();
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const propios = useMemo(() => (resumen ? leads.filter((l) => l.cliente_id === resumen.cliente.id) : []), [leads, resumen]);

  if (!resumen) return <Drawer open={false} onClose={onClose}>{null}</Drawer>;

  const { cliente: c } = resumen;
  const vendedor = c.vendedor_id ? vendedores.find((v) => v.id === c.vendedor_id) : undefined;
  const nombreVend = (id: string) => vendedores.find((v) => v.id === id)?.nombre ?? 'Vendedor';

  async function eliminar() {
    try {
      await del.mutateAsync(c.id);
      notify('Cliente eliminado.', 'success');
      setConfirmarBorrar(false);
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        width="max-w-[600px]"
        eyebrow={`Cliente · ${ORIGEN_CLIENTE[c.origen]}`}
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="min-w-0">{c.nombre}</span>
            <EstadoClienteBadge estado={resumen.estado} />
          </span>
        }
        footer={
          <>
            {can('VENTAS', 'eliminar') && (
              <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmarBorrar(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            )}
            {can('VENTAS', 'editar') && (
              <Button variant="secondary" onClick={() => onEditar(c.id)}>
                <Pencil className="h-3.5 w-3.5" /> Editar datos
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Cerrar
            </Button>
          </>
        }
      >
        <div className="space-y-6">
          {/* Plan */}
          <section className="grid grid-cols-3 gap-3" aria-label="Resumen de compras">
            {[
              { l: 'Plan', v: resumen.plan ? <PlanBadge plan={resumen.plan} frecuencia={resumen.frecuencia} /> : <span className="text-ink-muted">—</span> },
              { l: resumen.estado === 'EN_PRUEBA' || resumen.estado === 'PRUEBA_VENCIDA' ? 'Prueba' : 'Renovación', v: resumen.vence ? <span className="text-[13px]">{fmtDate(resumen.vence)}</span> : <span className="text-ink-muted">—</span> },
              { l: 'Pagado', v: <span className="num text-[15px] font-medium">{fmtUsd(resumen.total)}</span> },
            ].map((x) => (
              <div key={x.l} className="rounded-md border border-line px-3 py-2.5">
                <p className="eyebrow mb-1.5">{x.l}</p>
                <div className="text-ink-primary">{x.v}</div>
                {x.l !== 'Plan' && x.l !== 'Pagado' && resumen.diasParaVencer != null && <p className="num mt-0.5 text-[11.5px] text-ink-muted">{resumen.diasParaVencer < 0 ? `hace ${-resumen.diasParaVencer} d` : resumen.diasParaVencer === 0 ? 'hoy' : `en ${resumen.diasParaVencer} d`}</p>}
              </div>
            ))}
          </section>

          <section aria-labelledby="c-datos">
            <h3 id="c-datos" className="eyebrow mb-3">
              Datos
            </h3>
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Contacto">
                  <Contacto telefono={c.telefono} email={c.email} />
                </Field>
              </div>
              <Field label="Negocio">{c.empresa ?? <span className="text-ink-muted">—</span>}</Field>
              <Field label="Tipo de negocio">{c.perfil ? PERFIL_CLIENTE_LABEL[c.perfil] : <span className="text-ink-muted">Sin definir</span>}</Field>
              <Field label="Vendedor">
                {vendedor ? (
                  <button type="button" onClick={() => onAbrirVendedor(vendedor.id)} className="font-medium text-accent-text hover:underline">
                    {vendedor.nombre}
                  </button>
                ) : (
                  <span className="text-ink-muted">Sin vendedor</span>
                )}
              </Field>
              <Field label="Cliente desde">{resumen.primera ? fmtDate(resumen.primera) : fmtDate(c.creado_en)}</Field>
              {c.notas && (
                <div className="sm:col-span-2">
                  <Field label="Notas">
                    <span className="whitespace-pre-wrap text-[13px] leading-snug text-ink-secondary">{c.notas}</span>
                  </Field>
                </div>
              )}
            </div>
          </section>

          <section aria-labelledby="c-compras">
            <h3 id="c-compras" className="eyebrow mb-3">
              Compras y pruebas
            </h3>
            {resumen.ventas.length === 0 ? (
              <p className="rounded-md border border-dashed border-line px-3.5 py-4 text-center text-[12.5px] text-ink-muted">Todavía no tiene ventas en Connexo Sellers.</p>
            ) : (
              <ul className="divide-hair rounded-md border border-line">
                {[...resumen.ventas].reverse().map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-3">
                    <PlanBadge plan={v.plan} frecuencia={v.frecuencia} />
                    <span className="num text-[13px] font-medium text-ink-primary">{v.monto > 0 ? fmtUsd(v.monto, true) : 'Gratis'}</span>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-ink-muted">
                      {fmtDate(v.creado_en)} · {nombreVend(v.vendedor_id)}
                    </span>
                    {v.monto > 0 && <span className="num text-[11.5px] text-ink-muted">comisión {fmtUsd(v.comision, true)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {propios.length > 0 && (
            <section aria-labelledby="c-leads">
              <h3 id="c-leads" className="eyebrow mb-3">
                Prospectos relacionados
              </h3>
              <ul className="divide-hair rounded-md border border-line">
                {propios.map((l) => (
                  <li key={l.id}>
                    <button type="button" onClick={() => onAbrirLead(l.id)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-primary">{l.nombre}</span>
                      <Badge variant={l.estado === 'GANADO' ? 'success' : l.estado === 'PERDIDO' ? 'default' : 'info'}>{ESTADO_LEAD_LABEL[l.estado]}</Badge>
                      <span className="text-[12px] text-ink-muted">
                        {ETAPA_LEAD_LABEL[l.etapa]} · {ORIGEN_LEAD_LABEL[l.origen]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </Drawer>

      <ConfirmModal
        open={confirmarBorrar}
        title="Eliminar cliente"
        message={`Se eliminará a ${c.nombre} del CRM. Sus ventas siguen en Connexo Sellers y, si vuelve a comprar, el puente lo creará de nuevo. No se puede deshacer.`}
        loading={del.isPending}
        onConfirm={() => void eliminar()}
        onClose={() => setConfirmarBorrar(false)}
      />
    </>
  );
}
