import { useMemo, useState } from 'react';
import { Pause, Search, UserCog } from 'lucide-react';
import { Avatar, Badge, Input, Select, Switch } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { BarraFiltros, Pastilla } from '@/features/marketing/parts';
import { useUpdateVendedor } from '@/hooks/useHub';
import { periodoDe, resumenVendedores } from '@/lib/crm';
import { fmtDay, fmtInt, fmtPct, fmtUsd } from '@/lib/format';
import { ROL_SELLERS_LABEL } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import type { Candidate, Lead, Sede, Vendedor, Venta } from '@/types/domain';
import { KpiCrm, norm } from './parts';

interface Props {
  vendedores: Vendedor[];
  ventas: Venta[];
  leads: Lead[];
  candidatos: Candidate[];
  sedes: Sede[];
  puedeEditar: boolean;
  onAbrir: (id: string) => void;
}

type Filtro = 'todos' | 'elegibles' | 'pausados' | 'sin-certificar';

export function VendedoresTab({ vendedores, ventas, leads, candidatos, sedes, puedeEditar, onAbrir }: Props) {
  const update = useUpdateVendedor();
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [sede, setSede] = useState<'todas' | string>('todas');

  const hoy = useMemo(() => new Date(), []);
  const periodo = periodoDe(hoy);
  const sedeDe = useMemo(() => new Map(sedes.map((s) => [s.id, s])), [sedes]);
  const padreDe = useMemo(() => new Map(vendedores.map((v) => [v.id, v])), [vendedores]);
  const resumen = useMemo(() => resumenVendedores(vendedores, ventas, leads, candidatos, periodo, hoy), [vendedores, ventas, leads, candidatos, periodo, hoy]);

  const en = resumen.filter((r) => r.vendedor.en_sellers);
  const n = {
    total: en.length,
    elegibles: en.filter((r) => !r.elegible).length,
    pausados: en.filter((r) => r.vendedor.pausado).length,
    sinCert: en.filter((r) => !r.vendedor.certificado).length,
  };

  const filtrados = useMemo(() => {
    const q = norm(busqueda.trim());
    return resumen
      .filter((r) => {
        const v = r.vendedor;
        if (q && !norm([v.nombre, v.email ?? '', v.ruc ?? ''].join(' ')).includes(q)) return false;
        if (sede !== 'todas' && v.sede_id !== sede) return false;
        if (filtro === 'elegibles') return !r.elegible;
        if (filtro === 'pausados') return v.pausado;
        if (filtro === 'sin-certificar') return !v.certificado;
        return true;
      })
      .sort((a, b) => Number(!a.vendedor.en_sellers) - Number(!b.vendedor.en_sellers) || b.facturadoMes - a.facturadoMes || a.vendedor.nombre.localeCompare(b.vendedor.nombre));
  }, [resumen, busqueda, filtro, sede]);

  async function alternarPausa(v: Vendedor) {
    try {
      await update.mutateAsync({ id: v.id, patch: { pausado: !v.pausado } });
      notify(v.pausado ? `${v.nombre} volvió a recibir prospectos.` : `${v.nombre} quedó fuera de la distribución.`, 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  if (vendedores.length === 0) {
    return <EmptyState icon={<UserCog className="h-5 w-5" />} title="Todavía no hay vendedores" hint="El equipo se copia de Connexo Sellers con la primera sincronización (pestaña Puente)." />;
  }

  return (
    <div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCrm etiqueta="Equipo en Sellers" valor={fmtInt(n.total)} nota="Vendedores y distribuidores activos" />
        <KpiCrm etiqueta="Reciben prospectos" valor={fmtInt(n.elegibles)} nota="Certificados, sin pausa y en regla con RR.HH." />
        <KpiCrm etiqueta="Pausados" valor={fmtInt(n.pausados)} nota="Fuera de la distribución automática" alerta={n.pausados > 0} />
        <KpiCrm etiqueta="Sin certificar" valor={fmtInt(n.sinCert)} nota="Aún no aprueban la Academia: no comisionan" />
      </div>

      <BarraFiltros>
        <div className="w-full sm:w-64">
          <Input aria-label="Buscar vendedor" icon={<Search className="h-4 w-4" />} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Nombre, correo o RUC…" className="!h-9" />
        </div>
        {sedes.length > 0 && (
          <div className="w-full min-[420px]:w-44">
            <Select aria-label="Filtrar por sede" value={sede} onChange={(e) => setSede(e.target.value)} className="!h-9">
              <option value="todas">Todas las sedes</option>
              {sedes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </Select>
          </div>
        )}
        <Pastilla activa={filtro === 'todos'} onClick={() => setFiltro('todos')}>
          Todos
        </Pastilla>
        <Pastilla activa={filtro === 'elegibles'} onClick={() => setFiltro(filtro === 'elegibles' ? 'todos' : 'elegibles')} conteo={n.elegibles}>
          Reciben prospectos
        </Pastilla>
        <Pastilla activa={filtro === 'pausados'} onClick={() => setFiltro(filtro === 'pausados' ? 'todos' : 'pausados')} conteo={n.pausados}>
          Pausados
        </Pastilla>
        <Pastilla activa={filtro === 'sin-certificar'} onClick={() => setFiltro(filtro === 'sin-certificar' ? 'todos' : 'sin-certificar')} conteo={n.sinCert}>
          Sin certificar
        </Pastilla>
      </BarraFiltros>

      {filtrados.length === 0 ? (
        <p className="glass-panel rounded-lg px-4 py-10 text-center text-sm text-ink-muted">Ningún vendedor coincide con los filtros.</p>
      ) : (
        <section className="glass-panel overflow-hidden rounded-lg">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line-strong">
                  {['Vendedor', 'Nivel', 'Este mes', 'Última venta', 'Prospectos', 'Conversión 90 d', 'Distribución'].map((h, i) => (
                    <th key={h} scope="col" className={`eyebrow px-4 py-2.5 ${i === 2 || i === 4 || i === 5 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtrados.map((r) => {
                  const v = r.vendedor;
                  const padre = v.padre_id ? padreDe.get(v.padre_id) : undefined;
                  return (
                    <tr key={v.id} className={`cursor-pointer border-t border-line transition-colors hover:bg-veil/[0.04] ${v.en_sellers ? '' : 'opacity-60'}`} onClick={() => onAbrir(v.id)}>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-3">
                          <Avatar name={v.nombre} size="sm" />
                          <span className="min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onAbrir(v.id);
                              }}
                              className="block max-w-[200px] truncate text-left text-[13px] font-medium text-ink-primary hover:text-accent-text focus-visible:outline-none focus-visible:underline"
                            >
                              {v.nombre}
                            </button>
                            <span className="block max-w-[200px] truncate text-[11.5px] text-ink-muted">
                              {ROL_SELLERS_LABEL[v.rol]}
                              {v.sede_id && sedeDe.get(v.sede_id) ? ` · ${sedeDe.get(v.sede_id)?.nombre}` : ''}
                              {padre ? ` · de ${padre.nombre.split(' ')[0]}` : ''}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-ink-secondary">{r.nivel ? r.nivel.label : <span className="text-ink-muted">Sin certificar</span>}</td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">
                        {r.planesMes > 0 ? (
                          <>
                            {fmtUsd(r.facturadoMes)}
                            <span className="block text-[11.5px] text-ink-muted">
                              {r.planesMes} {r.planesMes === 1 ? 'plan' : 'planes'}
                            </span>
                          </>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-ink-secondary">
                        {r.ultimaVenta ? (
                          <>
                            {fmtDay(r.ultimaVenta)}
                            <span className="num block text-[11.5px] text-ink-muted">{r.diasSinVender === 0 ? 'hoy' : `hace ${r.diasSinVender} d`}</span>
                          </>
                        ) : (
                          <span className="text-ink-muted">Sin ventas</span>
                        )}
                      </td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">{r.leadsAbiertos}</td>
                      <td className="num px-4 py-3 text-right text-[13px] text-ink-primary">
                        {r.conversion == null ? <span className="text-ink-muted">—</span> : fmtPct(r.conversion, 0)}
                        {r.cerrados90 > 0 && (
                          <span className="block text-[11.5px] text-ink-muted">
                            {r.ganados90} de {r.cerrados90}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <span className="flex items-center gap-2.5">
                          {puedeEditar && v.en_sellers && <Switch checked={!v.pausado} onChange={() => void alternarPausa(v)} label={v.pausado ? `Reactivar a ${v.nombre}` : `Pausar a ${v.nombre}`} disabled={update.isPending} />}
                          {!v.en_sellers ? (
                            <Badge variant="default">Ya no está en Sellers</Badge>
                          ) : r.elegible ? (
                            <span className="inline-flex items-center gap-1 text-[12px] text-ink-muted" title={`No recibe prospectos: ${r.elegible}.`}>
                              {v.pausado && <Pause className="h-3 w-3" aria-hidden />}
                              <span className="max-w-[150px] truncate">{v.pausado ? 'Pausado' : r.elegible}</span>
                            </span>
                          ) : (
                            <Badge variant="success">Recibe prospectos</Badge>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className="mt-2 text-[11.5px] text-ink-muted">Nombre, rol, nivel y certificación vienen de Connexo Sellers. Aquí solo se decide si un vendedor entra o no en el reparto de prospectos.</p>
    </div>
  );
}
