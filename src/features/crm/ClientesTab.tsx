import { useMemo, useState } from 'react';
import { Download, Plus, Search, Users } from 'lucide-react';
import { Avatar, Button, Input, Select } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { BarraFiltros, Pastilla } from '@/features/marketing/parts';
import { resumenClientes, type EstadoCliente, type ResumenCliente } from '@/lib/crm';
import { fmtDate, fmtUsd } from '@/lib/format';
import { PERFIL_CLIENTE_LABEL } from '@/lib/labels';
import { PERFILES_CLIENTE } from '@/types/domain';
import type { Cliente, PerfilCliente, Vendedor, Venta } from '@/types/domain';
import { descargarCsv } from './csv';
import { ESTADO_CLIENTE_LABEL, EstadoClienteBadge, norm, PlanBadge } from './parts';

interface Props {
  clientes: Cliente[];
  ventas: Venta[];
  vendedores: Vendedor[];
  puedeCrear: boolean;
  /** Solo Dirección General descarga datos. */
  esCeo: boolean;
  onAbrir: (id: string) => void;
  onNuevo: () => void;
}

/** Qué cliente pide atención primero: renovaciones y pruebas, después vencidos, después los que están al día. */
const PRIORIDAD: Record<EstadoCliente, number> = { POR_RENOVAR: 0, EN_PRUEBA: 1, PRUEBA_VENCIDA: 2, VENCIDO: 3, ACTIVO: 4, SIN_COMPRAS: 5 };
const ESTADOS: EstadoCliente[] = ['POR_RENOVAR', 'EN_PRUEBA', 'PRUEBA_VENCIDA', 'VENCIDO', 'ACTIVO', 'SIN_COMPRAS'];

/** Los filtros guardables de Clientes, sin filtrar (la búsqueda de texto no se guarda). */
const VISTA_BASE = { estado: 'todos', vendedor: 'todos', perfil: 'todos' };

export function ClientesTab({ clientes, ventas, vendedores, puedeCrear, esCeo, onAbrir, onNuevo }: Props) {
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState<'todos' | EstadoCliente>('todos');
  const [vendedor, setVendedor] = useState<'todos' | 'sin' | string>('todos');
  const [perfil, setPerfil] = useState<'todos' | PerfilCliente>('todos');

  const hoy = useMemo(() => new Date(), []);
  const resumen = useMemo(() => resumenClientes(clientes, ventas, hoy), [clientes, ventas, hoy]);
  const vendedorDe = useMemo(() => new Map(vendedores.map((v) => [v.id, v])), [vendedores]);
  const conteo = useMemo(() => {
    const c = {} as Record<EstadoCliente, number>;
    for (const e of ESTADOS) c[e] = resumen.filter((r) => r.estado === e).length;
    return c;
  }, [resumen]);

  const filtrados = useMemo(() => {
    const q = norm(busqueda.trim());
    return resumen
      .filter((r) => {
        const c = r.cliente;
        if (q && !norm([c.nombre, c.empresa ?? '', c.telefono ?? '', c.email ?? ''].join(' ')).includes(q)) return false;
        if (estado !== 'todos' && r.estado !== estado) return false;
        if (vendedor === 'sin' ? !!c.vendedor_id : vendedor !== 'todos' && c.vendedor_id !== vendedor) return false;
        if (perfil !== 'todos' && c.perfil !== perfil) return false;
        return true;
      })
      .sort((a, b) => PRIORIDAD[a.estado] - PRIORIDAD[b.estado] || (a.diasParaVencer ?? 9999) - (b.diasParaVencer ?? 9999) || (b.ultima ?? '').localeCompare(a.ultima ?? ''));
  }, [resumen, busqueda, estado, vendedor, perfil]);

  const conPlan = conteo.ACTIVO + conteo.POR_RENOVAR;
  const hayFiltros = busqueda !== '' || estado !== 'todos' || vendedor !== 'todos' || perfil !== 'todos';

  function exportar() {
    descargarCsv(
      'clientes-connexo.csv',
      ['Cliente', 'Negocio', 'Teléfono', 'Correo', 'Tipo de negocio', 'Estado', 'Plan', 'Vence', 'Compras', 'Total pagado', 'Vendedor'],
      filtrados.map((r) => [
        r.cliente.nombre,
        r.cliente.empresa,
        r.cliente.telefono,
        r.cliente.email,
        r.cliente.perfil ? PERFIL_CLIENTE_LABEL[r.cliente.perfil] : '',
        ESTADO_CLIENTE_LABEL[r.estado],
        r.plan,
        r.vence ? fmtDate(r.vence) : '',
        r.compras,
        r.total,
        r.cliente.vendedor_id ? (vendedorDe.get(r.cliente.vendedor_id)?.nombre ?? '') : '',
      ]),
    );
  }

  if (clientes.length === 0) {
    return (
      <EmptyState
        icon={<Users className="h-5 w-5" />}
        title="Todavía no hay clientes"
        hint="Los clientes aparecen solos cuando un vendedor registra una venta o una prueba en Connexo Sellers. También puedes agregar uno a mano."
        action={
          puedeCrear ? (
            <Button onClick={onNuevo}>
              <Plus className="h-4 w-4" /> Nuevo cliente
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div>
      <BarraFiltros>
        <div className="w-full sm:w-64">
          <Input aria-label="Buscar cliente" icon={<Search className="h-4 w-4" />} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Nombre, negocio, teléfono…" className="!h-9" />
        </div>
        <div className="w-full min-[420px]:w-44">
          <Select aria-label="Filtrar por vendedor" value={vendedor} onChange={(e) => setVendedor(e.target.value)} className="!h-9">
            <option value="todos">Todos los vendedores</option>
            <option value="sin">Sin vendedor</option>
            {vendedores
              .filter((v) => clientes.some((c) => c.vendedor_id === v.id))
              .map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nombre}
                </option>
              ))}
          </Select>
        </div>
        <div className="w-full min-[420px]:w-44">
          <Select aria-label="Filtrar por tipo de negocio" value={perfil} onChange={(e) => setPerfil(e.target.value as 'todos' | PerfilCliente)} className="!h-9">
            <option value="todos">Todos los tipos</option>
            {PERFILES_CLIENTE.map((p) => (
              <option key={p} value={p}>
                {PERFIL_CLIENTE_LABEL[p]}
              </option>
            ))}
          </Select>
        </div>
        <VistasGuardadas
          clave="crm-clientes"
          actuales={{ estado, vendedor, perfil }}
          porDefecto={VISTA_BASE}
          opciones={{
            estado: ['todos', ...ESTADOS],
            vendedor: ['todos', 'sin', ...vendedores.filter((v) => clientes.some((c) => c.vendedor_id === v.id)).map((v) => v.id)],
            perfil: ['todos', ...PERFILES_CLIENTE],
          }}
          onAplicar={(v) => {
            setEstado(v.estado as 'todos' | EstadoCliente);
            setVendedor(v.vendedor);
            setPerfil(v.perfil as 'todos' | PerfilCliente);
          }}
        />
        <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
          {esCeo && (
            <Button size="sm" variant="secondary" onClick={exportar} disabled={filtrados.length === 0} title="Descarga la lista filtrada como CSV">
              <Download className="h-3.5 w-3.5" /> Descargar
            </Button>
          )}
          {puedeCrear && (
            <Button size="sm" onClick={onNuevo}>
              <Plus className="h-3.5 w-3.5" /> Nuevo cliente
            </Button>
          )}
        </div>
      </BarraFiltros>

      <div className="-mt-2 mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Estado del cliente">
        <Pastilla activa={estado === 'todos'} onClick={() => setEstado('todos')} conteo={clientes.length}>
          Todos
        </Pastilla>
        {ESTADOS.map((e) => (
          <Pastilla key={e} activa={estado === e} onClick={() => setEstado(estado === e ? 'todos' : e)} conteo={conteo[e]}>
            {ESTADO_CLIENTE_LABEL[e]}
          </Pastilla>
        ))}
        <span className="ml-auto text-[12px] text-ink-muted">
          <span className="num text-ink-secondary">{conPlan}</span> con plan de pago vigente
        </span>
      </div>

      {filtrados.length === 0 ? (
        <p className="glass-panel rounded-lg px-4 py-10 text-center text-sm text-ink-muted">{hayFiltros ? 'Ningún cliente coincide con los filtros.' : 'No hay clientes.'}</p>
      ) : (
        <section className="glass-panel overflow-hidden rounded-lg">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line-strong">
                  {['Cliente', 'Plan', 'Estado', 'Vence', 'Compras', 'Vendedor'].map((h, i) => (
                    <th key={h} scope="col" className={`eyebrow px-4 py-2.5 ${i === 4 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtrados.map((r) => (
                  <FilaCliente key={r.cliente.id} r={r} vendedor={r.cliente.vendedor_id ? vendedorDe.get(r.cliente.vendedor_id) : undefined} onAbrir={onAbrir} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function FilaCliente({ r, vendedor, onAbrir }: { r: ResumenCliente; vendedor?: Vendedor; onAbrir: (id: string) => void }) {
  const c = r.cliente;
  const urgente = r.diasParaVencer != null && r.diasParaVencer <= 7 && (r.estado === 'EN_PRUEBA' || r.estado === 'POR_RENOVAR');
  return (
    <tr className="cursor-pointer border-t border-line transition-colors hover:bg-veil/[0.04]" onClick={() => onAbrir(c.id)}>
      <td className="px-4 py-3">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAbrir(c.id);
          }}
          className="block max-w-[240px] truncate text-left text-[13px] font-medium text-ink-primary hover:text-accent-text focus-visible:outline-none focus-visible:underline"
        >
          {c.nombre}
        </button>
        <span className="block max-w-[240px] truncate text-[11.5px] text-ink-muted">{[c.empresa, c.perfil ? PERFIL_CLIENTE_LABEL[c.perfil] : null].filter(Boolean).join(' · ') || c.telefono || c.email}</span>
      </td>
      <td className="px-4 py-3">{r.plan ? <PlanBadge plan={r.plan} frecuencia={r.frecuencia} /> : <span className="text-[12px] text-ink-muted">—</span>}</td>
      <td className="px-4 py-3">
        <EstadoClienteBadge estado={r.estado} />
      </td>
      <td className="px-4 py-3 text-[12.5px]">
        {r.vence ? (
          <span className={urgente ? 'font-medium text-warning' : 'text-ink-secondary'}>
            {fmtDate(r.vence)}
            {r.diasParaVencer != null && <span className="num block text-[11.5px] text-ink-muted">{r.diasParaVencer < 0 ? `hace ${-r.diasParaVencer} d` : r.diasParaVencer === 0 ? 'hoy' : `en ${r.diasParaVencer} d`}</span>}
          </span>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </td>
      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">
        {r.compras > 0 ? (
          <>
            {r.compras}
            <span className="block text-[11.5px] text-ink-muted">{fmtUsd(r.total)}</span>
          </>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        {vendedor ? (
          <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-secondary">
            <Avatar name={vendedor.nombre} size="xs" /> {vendedor.nombre.split(' ')[0]}
          </span>
        ) : (
          <span className="text-[12px] text-ink-muted">Sin vendedor</span>
        )}
      </td>
    </tr>
  );
}
