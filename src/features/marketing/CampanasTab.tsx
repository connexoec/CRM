import { useMemo, useState } from 'react';
import { Check, Megaphone, Plus, Search, X } from 'lucide-react';
import { Button, Input, Select } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { fmtDay, fmtInt, fmtUsd, parseDia } from '@/lib/format';
import { CANAL_LABEL, ESTADO_CAMPANA_LABEL, ETAPAS_EMBUDO, OBJETIVO_CORTO } from '@/lib/labels';
import { nivelPresupuesto, porCampana, ratios, sumar } from '@/lib/marketing';
import { ESTADOS_CAMPANA, CANALES_PAUTA } from '@/types/domain';
import type { Campaign, CampanaEstado, CanalPauta, MarketingMetric } from '@/types/domain';
import { Meter } from './charts';
import { BarraFiltros, CanalChip, EstadoCampanaBadge, Pastilla } from './parts';

interface Props {
  campanas: Campaign[];
  metricas: MarketingMetric[];
  estado: 'todos' | CampanaEstado;
  onEstado: (e: 'todos' | CampanaEstado) => void;
  esCeo: boolean;
  puedeCrear: boolean;
  onAbrir: (id: string) => void;
  onNueva: () => void;
  onDecidir: (c: Campaign, modo: 'APROBADA' | 'RECHAZADA') => void;
}

/** Los filtros guardables de esta pestaña, sin filtrar (la búsqueda de texto no se guarda). */
const VISTA_BASE = { estado: 'todos', canal: 'todos' };
const VISTA_OPCIONES = { estado: ['todos', ...ESTADOS_CAMPANA], canal: ['todos', ...CANALES_PAUTA] };

/** Primero lo que pide una acción, luego lo que corre, al final lo cerrado. */
const ORDEN: CampanaEstado[] = ['PENDIENTE_APROBACION', 'ACTIVA', 'PAUSADA', 'APROBADA', 'BORRADOR', 'RECHAZADA', 'FINALIZADA'];

export function CampanasTab({ campanas, metricas, estado, onEstado, esCeo, puedeCrear, onAbrir, onNueva, onDecidir }: Props) {
  const [canal, setCanal] = useState<'todos' | CanalPauta>('todos');
  const [q, setQ] = useState('');

  const porC = useMemo(() => porCampana(metricas), [metricas]);
  const totales = useMemo(() => new Map(campanas.map((c) => [c.id, sumar(porC.get(c.id) ?? [])])), [campanas, porC]);
  const conteo = useMemo(() => {
    const m = new Map<CampanaEstado, number>();
    campanas.forEach((c) => m.set(c.estado, (m.get(c.estado) ?? 0) + 1));
    return m;
  }, [campanas]);

  const filtradas = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return campanas
      .filter((c) => (estado === 'todos' || c.estado === estado) && (canal === 'todos' || c.canal === canal))
      .filter((c) => !needle || `${c.nombre} ${c.utm_campaign} ${c.descripcion ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado) || b.fecha_inicio.localeCompare(a.fecha_inicio));
  }, [campanas, estado, canal, q]);

  if (campanas.length === 0) {
    return (
      <EmptyState
        icon={<Megaphone className="h-5 w-5" />}
        title="Aún no hay campañas"
        hint="Crea la primera, defínele canal, objetivo y presupuesto, y envíala a Dirección General para su aprobación."
        action={
          puedeCrear && (
            <Button onClick={onNueva}>
              <Plus className="h-4 w-4" /> Nueva campaña
            </Button>
          )
        }
      />
    );
  }

  return (
    <div>
      <BarraFiltros>
        <div className="flex max-w-full flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por estado">
          <Pastilla activa={estado === 'todos'} onClick={() => onEstado('todos')} conteo={campanas.length}>
            Todas
          </Pastilla>
          {ESTADOS_CAMPANA.filter((e) => (conteo.get(e) ?? 0) > 0 || estado === e).map((e) => (
            <Pastilla key={e} activa={estado === e} onClick={() => onEstado(estado === e ? 'todos' : e)} conteo={conteo.get(e) ?? 0}>
              {ESTADO_CAMPANA_LABEL[e]}
            </Pastilla>
          ))}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          <div className="w-full min-[420px]:w-48">
            <Input aria-label="Buscar campañas" icon={<Search className="h-4 w-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="!h-9" />
          </div>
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
          <VistasGuardadas
            clave="marketing-campanas"
            actuales={{ estado, canal }}
            porDefecto={VISTA_BASE}
            opciones={VISTA_OPCIONES}
            onAplicar={(v) => {
              onEstado(v.estado as 'todos' | CampanaEstado);
              setCanal(v.canal as 'todos' | CanalPauta);
            }}
          />
        </div>
      </BarraFiltros>

      <div className="glass-panel overflow-x-auto rounded-lg">
        <table className="w-full min-w-[900px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line-strong">
              {['Campaña', 'Canal', 'Estado', 'Gasto / presupuesto', 'Resultados', 'CPA', 'Fechas'].map((h, i) => (
                <th key={i} className={`eyebrow whitespace-nowrap px-4 py-3 ${i === 5 ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtradas.map((c) => {
              const t = totales.get(c.id)!;
              const r = ratios(t);
              const et = ETAPAS_EMBUDO[c.objetivo];
              const nivel = nivelPresupuesto(t.gasto, c.presupuesto);
              const decide = esCeo && c.estado === 'PENDIENTE_APROBACION';
              return (
                <tr
                  key={c.id}
                  onClick={() => onAbrir(c.id)}
                  className="cursor-pointer border-t border-line align-top transition-colors first:border-t-0 hover:bg-veil/[0.04]"
                >
                  <td className="px-3 py-3.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAbrir(c.id);
                      }}
                      className="block max-w-[230px] truncate text-left text-[13.5px] font-medium text-ink-primary hover:text-accent-text"
                    >
                      {c.nombre}
                    </button>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">{c.utm_campaign}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5">
                    <CanalChip canal={c.canal} />
                    <p className="mt-0.5 text-[11.5px] text-ink-muted">{OBJETIVO_CORTO[c.objetivo]}</p>
                  </td>
                  <td className="px-3 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <EstadoCampanaBadge estado={c.estado} />
                    {decide && (
                      <span className="mt-2 flex gap-1.5">
                        <Button size="sm" onClick={() => onDecidir(c, 'APROBADA')}>
                          <Check className="h-3.5 w-3.5" /> Aprobar
                        </Button>
                        <Button size="sm" variant="secondary" aria-label={`Rechazar ${c.nombre}`} onClick={() => onDecidir(c, 'RECHAZADA')}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </span>
                    )}
                  </td>
                  <td className="w-[170px] whitespace-nowrap px-3 py-3.5">
                    <p className="num text-[12.5px] text-ink-primary">
                      {fmtUsd(t.gasto)} <span className="text-ink-muted">/ {fmtUsd(c.presupuesto)}</span>
                    </p>
                    <div className="mt-1.5">
                      <Meter ratio={c.presupuesto > 0 ? t.gasto / c.presupuesto : 0} nivel={t.gasto === 0 ? 'sin' : nivel} alto={4} etiqueta={`Gasto de ${c.nombre}`} />
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-[12.5px] text-ink-secondary">
                    {t.leads + t.conversiones === 0 ? (
                      <span className="text-ink-muted">—</span>
                    ) : (
                      <>
                        <p>
                          <span className="num font-medium text-ink-primary">{fmtInt(t.leads)}</span> {et.leads.toLowerCase()}
                        </p>
                        <p className="mt-0.5">
                          <span className="num font-medium text-ink-primary">{fmtInt(t.conversiones)}</span> {et.conversiones.toLowerCase()}
                        </p>
                      </>
                    )}
                  </td>
                  <td className="num px-3 py-3.5 text-right text-[13px] text-ink-primary">{r.cpa == null ? <span className="text-ink-muted">—</span> : fmtUsd(r.cpa, true)}</td>
                  <td className="num whitespace-nowrap px-3 py-3.5 text-[12px] text-ink-secondary">
                    {fmtDay(parseDia(c.fecha_inicio))} <span className="text-ink-muted">→</span> {fmtDay(parseDia(c.fecha_fin))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtradas.length === 0 && <p className="px-4 py-14 text-center text-sm text-ink-muted">Ninguna campaña coincide con los filtros.</p>}
      </div>
    </div>
  );
}
