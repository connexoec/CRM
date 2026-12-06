import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CalendarClock, CheckCircle2, PhoneCall, RefreshCw, Shuffle, Timer } from 'lucide-react';
import type { ComponentType } from 'react';
import { Button } from '@/components/ui';
import { Panel } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useAutoassignPending, useCrmClientes, useCrmConfig, useCrmVentas, useLeads } from '@/hooks/useHub';
import { colaDeVentas, type TipoPendienteVentas } from '@/lib/ventasDia';
import { notify } from '@/store/uiStore';

const MAX_FILAS = 7;

const ICONO: Record<TipoPendienteVentas, ComponentType<{ className?: string; 'aria-hidden'?: boolean }>> = {
  SIN_CONTACTO: PhoneCall,
  SEGUIMIENTO: CalendarClock,
  PRUEBA: Timer,
  RENOVACION: RefreshCw,
};

const ETIQUETA: Record<TipoPendienteVentas, string> = {
  SIN_CONTACTO: 'Primer contacto',
  SEGUIMIENTO: 'Seguimiento',
  PRUEBA: 'Prueba',
  RENOVACION: 'Renovación',
};

/**
 * «Mi día» de Ventas: la cola de lo que toca hacer hoy en el CRM (primer contacto pasado de plazo, seguimientos de hoy y vencidos,
 * pruebas por convertir, renovaciones) más el aviso de prospectos sin vendedor con su botón «Repartir ahora». Usa las mismas reglas
 * que el módulo (`lib/ventasDia.ts`), así que no dice nada distinto a lo que se ve en Prospectos y Clientes.
 */
export function PanelVentasDia() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const leadsQ = useLeads();
  const clientesQ = useCrmClientes();
  const ventasQ = useCrmVentas();
  const configQ = useCrmConfig();
  const repartir = useAutoassignPending();
  const puedeEditar = can('VENTAS', 'editar');

  const dia = useMemo(
    () => colaDeVentas({ leads: leadsQ.data ?? [], clientes: clientesQ.data ?? [], ventas: ventasQ.data ?? [], config: configQ.data }),
    [leadsQ.data, clientesQ.data, ventasQ.data, configQ.data],
  );

  const visibles = dia.pendientes.slice(0, MAX_FILAS);
  const resto = dia.pendientes.length - visibles.length;
  const hayUrgente = dia.pendientes.some((p) => p.urgente);
  const modo = configQ.data?.modo_distribucion;

  async function repartirAhora() {
    try {
      const n = await repartir.mutateAsync();
      notify(n > 0 ? `Se repartieron ${n} ${n === 1 ? 'prospecto' : 'prospectos'} entre los vendedores disponibles.` : 'No hay vendedores disponibles para repartir (revisa cupo, sede y pausas).', n > 0 ? 'success' : 'warning');
    } catch {
      /* el aviso de error lo muestra la mutación */
    }
  }

  const resumen = [
    { etiqueta: 'Sin contacto', n: dia.sinContacto, mal: dia.sinContacto > 0 },
    { etiqueta: 'Seguimientos', n: dia.seguimientosVencidos + dia.seguimientosHoy, mal: dia.seguimientosVencidos > 0 },
    { etiqueta: 'Pruebas', n: dia.pruebas, mal: false },
    { etiqueta: 'Renovaciones', n: dia.renovaciones, mal: false },
  ];

  return (
    <Panel
      title="Mi día en ventas"
      ember={hayUrgente}
      action={
        <Link to="/crm?tab=leads" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
          Abrir prospectos <ArrowUpRight className="h-3 w-3" />
        </Link>
      }
    >
      <div className="grid grid-cols-2 divide-x divide-y divide-line border-b border-line sm:grid-cols-4 sm:divide-y-0">
        {resumen.map((k) => (
          <div key={k.etiqueta} className="px-4 py-3.5">
            <p className="eyebrow">{k.etiqueta}</p>
            <p className={`num mt-1.5 text-[24px] font-medium leading-none ${k.mal ? 'text-danger' : 'text-ink-primary'}`}>{k.n}</p>
          </div>
        ))}
      </div>

      {dia.sinVendedor > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-warning/[0.06] px-4 py-3">
          <p className="min-w-0 flex-1 basis-56 text-[12.5px] leading-snug text-ink-secondary">
            <strong className="font-medium text-ink-primary">
              {dia.sinVendedor} {dia.sinVendedor === 1 ? 'prospecto espera' : 'prospectos esperan'} vendedor.
            </strong>{' '}
            {modo === 'MANUAL' ? 'La distribución es manual: asígnalos desde su ficha.' : 'Reparte los que quedaron sin cupo.'}
          </p>
          {puedeEditar && modo && modo !== 'MANUAL' ? (
            <Button size="sm" variant="secondary" loading={repartir.isPending} onClick={() => void repartirAhora()}>
              <Shuffle className="h-3.5 w-3.5" /> Repartir ahora
            </Button>
          ) : (
            <Link to="/crm?tab=leads" className="text-xs font-medium text-accent-text hover:underline">
              Ver prospectos
            </Link>
          )}
        </div>
      )}

      {visibles.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-ink-muted">
          <CheckCircle2 className="h-4 w-4 text-success" /> Nada pendiente hoy: estás al día con tus prospectos y clientes.
        </div>
      ) : (
        <>
          <ul className="divide-hair">
            {visibles.map((p) => {
              const Icono = ICONO[p.tipo];
              return (
                <li key={p.id}>
                  <button
                    onClick={() => navigate(p.leadId ? `/crm?tab=leads&lead=${p.leadId}` : `/crm?tab=clientes&cliente=${p.clienteId}`)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]"
                  >
                    <Icono className={`mt-0.5 h-4 w-4 shrink-0 ${p.urgente ? 'text-danger' : 'text-ink-muted'}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium leading-snug text-ink-primary">{p.titulo}</span>
                      <span className="mt-0.5 block truncate text-[12px] text-ink-muted">{p.detalle}</span>
                    </span>
                    <span className={`mt-0.5 shrink-0 text-[11px] font-medium ${p.urgente ? 'text-danger' : 'text-ink-muted'}`}>{p.urgente ? 'Urgente · ' : ''}{ETIQUETA[p.tipo]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {resto > 0 && (
            <Link to="/crm?tab=resumen" className="block border-t border-line px-4 py-2.5 text-center text-xs font-medium text-accent-text transition-colors hover:bg-veil/[0.04]">
              Ver {resto} {resto === 1 ? 'pendiente más' : 'pendientes más'}
            </Link>
          )}
        </>
      )}
    </Panel>
  );
}
