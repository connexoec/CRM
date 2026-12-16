import { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, LayoutGrid, List, Plus, Search, Shuffle, ThumbsDown, UserPlus } from 'lucide-react';
import { Avatar, AvatarEmpty, Button, Input, Select } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { ColumnaVencidas } from '@/components/Vencidas';
import { BarraFiltros, Pastilla } from '@/features/marketing/parts';
import { useAutoassignPending, useUpdateLead } from '@/hooks/useHub';
import { diasEnEtapaLead, horasSinContacto, idxEtapaLead, leadEstancado, seguimientoVencido } from '@/lib/crm';
import { fmtDate, fmtDay } from '@/lib/format';
import { ETAPA_LEAD_AYUDA, ETAPA_LEAD_LABEL, MODO_DISTRIBUCION_LABEL, MOTIVO_PERDIDA_LABEL, ORIGEN_LEAD_LABEL } from '@/lib/labels';
import { ETAPA_LEAD_COLOR } from '@/lib/styles';
import { prospectosVencidos } from '@/lib/vencidas';
import { notify } from '@/store/uiStore';
import { ETAPAS_LEAD, ORIGENES_LEAD } from '@/types/domain';
import type { CrmConfig, EtapaLead, Lead, OrigenLead, Vendedor } from '@/types/domain';
import { EstadoLeadBadge, EtapaLeadChip, norm, TiempoLead } from './parts';

interface Props {
  leads: Lead[];
  vendedores: Vendedor[];
  config: CrmConfig | undefined;
  puedeCrear: boolean;
  puedeEditar: boolean;
  onAbrir: (id: string) => void;
  onNuevo: () => void;
  onPerdido: (l: Lead) => void;
  onGanar: (l: Lead) => void;
}

type Vista = 'tablero' | 'lista';

/** Los filtros guardables de Prospectos, sin filtrar (la búsqueda de texto y «Ver cerrados» no se guardan). */
const VISTA_BASE = { vendedor: 'todos', origen: 'todos', sinContacto: 'no', estancados: 'no', seguimiento: 'no', vista: 'tablero' };
const si = (b: boolean) => (b ? 'si' : 'no');

export function LeadsTab({ leads, vendedores, config, puedeCrear, puedeEditar, onAbrir, onNuevo, onPerdido, onGanar }: Props) {
  const update = useUpdateLead();
  const repartir = useAutoassignPending();
  const [vista, setVista] = useState<Vista>('tablero');
  const [busqueda, setBusqueda] = useState('');
  const [vendedor, setVendedor] = useState<'todos' | 'sin' | string>('todos');
  const [origen, setOrigen] = useState<'todos' | OrigenLead>('todos');
  const [soloDesatendidos, setSoloDesatendidos] = useState(false);
  const [soloEstancados, setSoloEstancados] = useState(false);
  const [soloSeguimiento, setSoloSeguimiento] = useState(false);
  const [conCerrados, setConCerrados] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<EtapaLead | 'PERDIDO' | 'GANADO' | null>(null);

  const hoy = useMemo(() => new Date(), []);
  const sla = config?.sla_contacto_horas ?? 24;
  const vendedorDe = useMemo(() => new Map(vendedores.map((v) => [v.id, v])), [vendedores]);
  const conLeads = useMemo(() => vendedores.filter((v) => leads.some((l) => l.vendedor_id === v.id)), [vendedores, leads]);

  const desatendido = (l: Lead) => {
    const h = horasSinContacto(l, hoy);
    return h != null && h > sla;
  };

  const filtrados = useMemo(() => {
    const q = norm(busqueda.trim());
    return leads.filter((l) => {
      if (q && !norm([l.nombre, l.empresa ?? '', l.telefono ?? '', l.email ?? '', l.ciudad ?? ''].join(' ')).includes(q)) return false;
      if (vendedor === 'sin' ? !!l.vendedor_id : vendedor !== 'todos' && l.vendedor_id !== vendedor) return false;
      if (origen !== 'todos' && l.origen !== origen) return false;
      if (soloDesatendidos && !desatendido(l)) return false;
      if (soloEstancados && !leadEstancado(l, hoy)) return false;
      if (soloSeguimiento && !seguimientoVencido(l, hoy)) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, busqueda, vendedor, origen, soloDesatendidos, soloEstancados, soloSeguimiento, hoy, sla]);

  const abiertos = filtrados.filter((l) => l.estado === 'EN_CURSO');
  const cerrados = filtrados.filter((l) => l.estado !== 'EN_CURSO').sort((a, b) => (b.cerrado_en ?? '').localeCompare(a.cerrado_en ?? ''));
  const nDesatendidos = leads.filter((l) => l.estado === 'EN_CURSO' && desatendido(l)).length;
  const nEstancados = leads.filter((l) => leadEstancado(l, hoy)).length;
  const nSeguimiento = leads.filter((l) => seguimientoVencido(l, hoy)).length;
  const sinAsignar = leads.filter((l) => l.estado === 'EN_CURSO' && !l.vendedor_id).length;
  const hayFiltros = busqueda !== '' || vendedor !== 'todos' || origen !== 'todos' || soloDesatendidos || soloEstancados || soloSeguimiento;
  const arrastrado = dragId ? leads.find((l) => l.id === dragId) : undefined;
  const vencidas = prospectosVencidos(abiertos, sla, hoy);

  async function soltar(l: Lead, destino: EtapaLead) {
    if (l.estado !== 'EN_CURSO' || l.etapa === destino) return;
    if (destino !== 'NUEVO' && !l.vendedor_id) return notify('Asigna un vendedor antes de avanzar el prospecto: ábrelo y elige a quién le toca.', 'warning');
    try {
      await update.mutateAsync({ id: l.id, patch: { etapa: destino } });
      notify(`${l.nombre} ${idxEtapaLead(destino) > idxEtapaLead(l.etapa) ? 'pasó' : 'volvió'} a «${ETAPA_LEAD_LABEL[destino]}».`, 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function repartirPendientes() {
    try {
      const n = await repartir.mutateAsync();
      notify(n > 0 ? `Se repartieron ${n} ${n === 1 ? 'prospecto' : 'prospectos'} entre los vendedores disponibles.` : 'No hay vendedores disponibles para repartir (revisa cupo, sede y pausas).', n > 0 ? 'success' : 'warning');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  if (leads.length === 0) {
    return (
      <EmptyState
        icon={<UserPlus className="h-5 w-5" />}
        title="Todavía no hay prospectos"
        hint="Los prospectos llegan solos desde las fuentes conectadas (pestaña Puente) o puedes registrar uno a mano."
        action={
          puedeCrear ? (
            <Button onClick={onNuevo}>
              <Plus className="h-4 w-4" /> Nuevo prospecto
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div>
      {sinAsignar > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-warning/25 bg-warning/[0.06] px-4 py-3">
          <p className="min-w-0 flex-1 basis-64 text-[12.5px] leading-snug text-ink-secondary">
            <strong className="font-medium text-ink-primary">
              {sinAsignar} {sinAsignar === 1 ? 'prospecto espera' : 'prospectos esperan'} vendedor.
            </strong>{' '}
            {config?.modo_distribucion === 'MANUAL' ? 'La distribución está en modo manual: ábrelos y elige a quién le toca.' : `Distribución ${MODO_DISTRIBUCION_LABEL[config?.modo_distribucion ?? 'MANUAL'].toLowerCase()}: se reparten solos al llegar; esto cubre los que quedaron sin cupo.`}
          </p>
          {puedeEditar && config?.modo_distribucion !== 'MANUAL' && (
            <Button size="sm" variant="secondary" loading={repartir.isPending} onClick={() => void repartirPendientes()}>
              <Shuffle className="h-3.5 w-3.5" /> Repartir ahora
            </Button>
          )}
        </div>
      )}

      <BarraFiltros>
        <div className="w-full sm:w-64">
          <Input aria-label="Buscar prospecto" icon={<Search className="h-4 w-4" />} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Nombre, empresa, teléfono…" className="!h-9" />
        </div>
        <div className="w-full min-[420px]:w-44">
          <Select aria-label="Filtrar por vendedor" value={vendedor} onChange={(e) => setVendedor(e.target.value)} className="!h-9">
            <option value="todos">Todos los vendedores</option>
            <option value="sin">Sin vendedor</option>
            {conLeads.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-full min-[420px]:w-40">
          <Select aria-label="Filtrar por origen" value={origen} onChange={(e) => setOrigen(e.target.value as 'todos' | OrigenLead)} className="!h-9">
            <option value="todos">Todos los orígenes</option>
            {ORIGENES_LEAD.map((o) => (
              <option key={o} value={o}>
                {ORIGEN_LEAD_LABEL[o]}
              </option>
            ))}
          </Select>
        </div>
        <Pastilla activa={soloDesatendidos} onClick={() => setSoloDesatendidos((v) => !v)} conteo={nDesatendidos}>
          Sin contacto
        </Pastilla>
        <Pastilla activa={soloEstancados} onClick={() => setSoloEstancados((v) => !v)} conteo={nEstancados}>
          Estancados
        </Pastilla>
        <Pastilla activa={soloSeguimiento} onClick={() => setSoloSeguimiento((v) => !v)} conteo={nSeguimiento}>
          Seguimiento vencido
        </Pastilla>
        <Pastilla activa={conCerrados} onClick={() => setConCerrados((v) => !v)} conteo={leads.filter((l) => l.estado !== 'EN_CURSO').length}>
          Ver cerrados
        </Pastilla>
        <VistasGuardadas
          clave="crm-prospectos"
          actuales={{ vendedor, origen, sinContacto: si(soloDesatendidos), estancados: si(soloEstancados), seguimiento: si(soloSeguimiento), vista }}
          porDefecto={VISTA_BASE}
          opciones={{
            vendedor: ['todos', 'sin', ...conLeads.map((v) => v.id)],
            origen: ['todos', ...ORIGENES_LEAD],
            sinContacto: ['no', 'si'],
            estancados: ['no', 'si'],
            seguimiento: ['no', 'si'],
            vista: ['tablero', 'lista'],
          }}
          onAplicar={(v) => {
            setVendedor(v.vendedor);
            setOrigen(v.origen as 'todos' | OrigenLead);
            setSoloDesatendidos(v.sinContacto === 'si');
            setSoloEstancados(v.estancados === 'si');
            setSoloSeguimiento(v.seguimiento === 'si');
            setVista(v.vista as Vista);
          }}
        />
        <div className="flex items-center gap-1.5 sm:ml-auto" role="group" aria-label="Vista">
          <Pastilla activa={vista === 'tablero'} onClick={() => setVista('tablero')}>
            <LayoutGrid className="h-3.5 w-3.5" /> Tablero
          </Pastilla>
          <Pastilla activa={vista === 'lista'} onClick={() => setVista('lista')}>
            <List className="h-3.5 w-3.5" /> Lista
          </Pastilla>
        </div>
      </BarraFiltros>

      {vista === 'tablero' ? (
        <>
          <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            <div className="grid min-w-[1320px] grid-cols-6 gap-3">
              {/* El prospecto sigue en su etapa: aquí se lista lo que ya debió hacerse con él. */}
              <ColumnaVencidas total={vencidas.length} ayuda="Primer contacto o seguimiento fuera de plazo">
                {vencidas.map(({ lead: l }) => (
                  <TarjetaLead
                    key={l.id}
                    l={l}
                    conEtapa
                    hoy={hoy}
                    sla={sla}
                    vendedor={l.vendedor_id ? vendedorDe.get(l.vendedor_id) : undefined}
                    draggable={false}
                    dragging={false}
                    onOpen={() => onAbrir(l.id)}
                  />
                ))}
              </ColumnaVencidas>
              {ETAPAS_LEAD.map((etapa) => {
                const col = abiertos
                  .filter((l) => l.etapa === etapa)
                  .sort((a, b) => (etapa === 'NUEVO' ? a.creado_en.localeCompare(b.creado_en) : diasEnEtapaLead(b, hoy) - diasEnEtapaLead(a, hoy)));
                return (
                  <section
                    key={etapa}
                    aria-label={ETAPA_LEAD_LABEL[etapa]}
                    data-over={overCol === etapa && dragId !== null}
                    className="kanban-col flex min-h-[420px] flex-col rounded-lg"
                    onDragOver={(e) => {
                      if (!puedeEditar || !dragId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (overCol !== etapa) setOverCol(etapa);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverCol(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData('text/plain') || dragId;
                      setOverCol(null);
                      setDragId(null);
                      const l = leads.find((x) => x.id === id);
                      if (l) void soltar(l, etapa);
                    }}
                  >
                    <header className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: ETAPA_LEAD_COLOR[etapa] }} />
                        <h3 className="text-[12.5px] font-semibold text-ink-primary">{ETAPA_LEAD_LABEL[etapa]}</h3>
                        <span className="num ml-auto rounded bg-veil/[0.08] px-1.5 text-[11px] text-ink-muted">{col.length}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 min-h-[2.2em] text-[11px] leading-snug text-ink-muted">{ETAPA_LEAD_AYUDA[etapa]}</p>
                    </header>
                    <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
                      {col.map((l) => (
                        <TarjetaLead
                          key={l.id}
                          l={l}
                          hoy={hoy}
                          sla={sla}
                          vendedor={l.vendedor_id ? vendedorDe.get(l.vendedor_id) : undefined}
                          draggable={puedeEditar}
                          dragging={dragId === l.id}
                          onOpen={() => onAbrir(l.id)}
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', l.id);
                            e.dataTransfer.effectAllowed = 'move';
                            setDragId(l.id);
                          }}
                          onDragEnd={() => {
                            setDragId(null);
                            setOverCol(null);
                          }}
                        />
                      ))}
                      {col.length === 0 && <div className="grid flex-1 place-items-center rounded-md border border-dashed border-line px-3 py-8 text-center text-xs text-ink-muted">{hayFiltros ? 'Sin coincidencias' : puedeEditar ? 'Suelta una tarjeta aquí' : 'Nadie por ahora'}</div>}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>

          {/* Zonas de cierre: aparecen solo mientras se arrastra una tarjeta */}
          {arrastrado && puedeEditar && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2" aria-label="Cerrar el prospecto">
              {(
                [
                  { id: 'GANADO' as const, icono: CheckCircle2, titulo: 'Ganado', ayuda: 'Se enlaza con la venta registrada en Sellers', accion: onGanar },
                  { id: 'PERDIDO' as const, icono: ThumbsDown, titulo: 'Perdido', ayuda: 'Se te pedirá el motivo', accion: onPerdido },
                ]
              ).map((z) => (
                <div
                  key={z.id}
                  data-over={overCol === z.id}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (overCol !== z.id) setOverCol(z.id);
                  }}
                  onDragLeave={() => setOverCol(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    const l = leads.find((x) => x.id === (e.dataTransfer.getData('text/plain') || dragId));
                    setOverCol(null);
                    setDragId(null);
                    if (l && l.estado === 'EN_CURSO') z.accion(l);
                  }}
                  className={`flex items-center gap-3 rounded-lg border border-dashed px-4 py-4 text-[13px] transition-colors ${overCol === z.id ? 'border-accent bg-accent/10 text-ink-primary' : 'border-line-strong text-ink-secondary'}`}
                >
                  <z.icono className="h-4 w-4 shrink-0" aria-hidden />
                  <span>
                    <strong className="font-medium text-ink-primary">{z.titulo}</strong>
                    <span className="block text-[11.5px] text-ink-muted">{z.ayuda}</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          <p className="mt-2 text-[11.5px] text-ink-muted">
            {puedeEditar
              ? 'Arrastra una tarjeta a otra etapa (en el celular, ábrela y usa «Avanzar»). Para pasar de «Nuevo» necesita un vendedor. Un prospecto se gana cuando el vendedor registra la venta en Connexo Sellers.'
              : 'Tienes acceso de lectura: abre una tarjeta para ver su detalle.'}
          </p>
        </>
      ) : (
        <ListaLeads leads={conCerrados ? [...abiertos, ...cerrados] : abiertos} vendedorDe={vendedorDe} hoy={hoy} sla={sla} onAbrir={onAbrir} />
      )}

      {vista === 'tablero' && conCerrados && (
        <section className="glass-panel mt-5 rounded-lg">
          <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="card-title">Cerrados</h2>
            <span className="num text-xs text-ink-muted">{cerrados.length}</span>
          </header>
          {cerrados.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">{hayFiltros ? 'Ningún prospecto cerrado coincide con los filtros.' : 'Todavía no se ha cerrado ningún prospecto.'}</p>
          ) : (
            <ul className="divide-hair">
              {cerrados.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => onAbrir(l.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                    <span className="min-w-0 flex-1 basis-40 truncate text-[13px] font-medium text-ink-primary">{l.nombre}</span>
                    <EstadoLeadBadge estado={l.estado} />
                    <span className="text-[12px] text-ink-secondary">{l.estado === 'PERDIDO' && l.motivo_perdida ? MOTIVO_PERDIDA_LABEL[l.motivo_perdida] : l.vendedor_id ? (vendedorDe.get(l.vendedor_id)?.nombre ?? '') : ''}</span>
                    <span className="num text-[11.5px] text-ink-muted">{l.cerrado_en ? fmtDate(l.cerrado_en) : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

// ── Tarjeta ─────────────────────────────────────────────────────────────────

interface TarjetaProps {
  l: Lead;
  /** Solo en «Tareas vencidas»: muestra en qué etapa está. */
  conEtapa?: boolean;
  hoy: Date;
  sla: number;
  vendedor?: Vendedor;
  draggable: boolean;
  dragging: boolean;
  onOpen: () => void;
  onDragStart?: (e: React.DragEvent) => void;
  onDragEnd?: () => void;
}

function TarjetaLead({ l, conEtapa, hoy, sla, vendedor, draggable, dragging, onOpen, onDragStart, onDragEnd }: TarjetaProps) {
  const h = horasSinContacto(l, hoy);
  const tarde = h != null && h > sla;
  const estancado = leadEstancado(l, hoy) && l.etapa !== 'NUEVO';
  const vencido = seguimientoVencido(l, hoy);
  return (
    <article
      data-dragging={dragging}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`${l.nombre}, ${ETAPA_LEAD_LABEL[l.etapa]}${tarde ? ', sin contacto' : ''}${estancado ? ', estancado' : ''}${vencido ? ', seguimiento vencido' : ''}`}
      className={`kanban-card relative cursor-pointer overflow-hidden rounded-md py-3 pl-4 pr-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${draggable ? 'active:cursor-grabbing' : ''}`}
    >
      <span aria-hidden className={`absolute inset-y-0 left-0 w-[3px] ${tarde ? 'bg-danger' : estancado || vencido ? 'bg-warning' : 'bg-veil/[0.12]'}`} />
      <p className="text-[13px] font-medium leading-snug text-ink-primary">{l.nombre}</p>
      <p className="mt-0.5 truncate text-[11.5px] text-ink-muted">
        {l.empresa ?? ORIGEN_LEAD_LABEL[l.origen]}
        {l.ciudad ? ` · ${l.ciudad}` : ''}
      </p>
      {conEtapa && (
        <div className="mt-2">
          <EtapaLeadChip etapa={l.etapa} />
        </div>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[11.5px] text-ink-secondary">{l.plan_interes ? `Interés: ${l.plan_interes}` : ORIGEN_LEAD_LABEL[l.origen]}</span>
        {vendedor ? <Avatar name={vendedor.nombre} size="xs" title={`Vendedor: ${vendedor.nombre}`} /> : <AvatarEmpty size="xs" title="Sin vendedor" />}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <TiempoLead l={l} ahora={hoy} sla={sla} />
        {vencido && (
          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-warning" title={l.proxima_accion ?? 'Seguimiento vencido'}>
            <CalendarClock className="h-3 w-3" aria-hidden /> Toca seguir
          </span>
        )}
      </div>
    </article>
  );
}

// ── Lista ───────────────────────────────────────────────────────────────────

function ListaLeads({ leads, vendedorDe, hoy, sla, onAbrir }: { leads: Lead[]; vendedorDe: Map<string, Vendedor>; hoy: Date; sla: number; onAbrir: (id: string) => void }) {
  // Primero los abiertos más antiguos (los que más esperan); después los cerrados.
  const orden = useMemo(() => [...leads].sort((a, b) => Number(a.estado !== 'EN_CURSO') - Number(b.estado !== 'EN_CURSO') || a.creado_en.localeCompare(b.creado_en)), [leads]);
  if (orden.length === 0) return <p className="glass-panel rounded-lg px-4 py-10 text-center text-sm text-ink-muted">Ningún prospecto coincide con los filtros.</p>;
  return (
    <section className="glass-panel overflow-hidden rounded-lg">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line-strong">
              {['Prospecto', 'Etapa', 'En la etapa', 'Vendedor', 'Origen', 'Interés', 'Próxima acción'].map((h) => (
                <th key={h} scope="col" className="eyebrow px-4 py-2.5">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orden.map((l) => {
              const v = l.vendedor_id ? vendedorDe.get(l.vendedor_id) : undefined;
              return (
                <tr key={l.id} className="cursor-pointer border-t border-line transition-colors hover:bg-veil/[0.04]" onClick={() => onAbrir(l.id)}>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAbrir(l.id);
                      }}
                      className="block max-w-[220px] truncate text-left text-[13px] font-medium text-ink-primary hover:text-accent-text focus-visible:outline-none focus-visible:underline"
                    >
                      {l.nombre}
                    </button>
                    <span className="block truncate text-[11.5px] text-ink-muted">{l.empresa ?? l.telefono ?? l.email}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <EtapaLeadChip etapa={l.etapa} />
                      {l.estado !== 'EN_CURSO' && <EstadoLeadBadge estado={l.estado} />}
                    </span>
                  </td>
                  <td className="px-4 py-3">{l.estado === 'EN_CURSO' ? <TiempoLead l={l} ahora={hoy} sla={sla} /> : <span className="num text-[12px] text-ink-muted">{l.cerrado_en ? fmtDate(l.cerrado_en) : '—'}</span>}</td>
                  <td className="px-4 py-3">
                    {v ? (
                      <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-secondary">
                        <Avatar name={v.nombre} size="xs" /> {v.nombre.split(' ')[0]}
                      </span>
                    ) : (
                      <span className="text-[12px] text-ink-muted">Sin asignar</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[12.5px] text-ink-secondary">{ORIGEN_LEAD_LABEL[l.origen]}</td>
                  <td className="px-4 py-3 text-[12.5px] text-ink-secondary">{l.plan_interes ?? '—'}</td>
                  <td className="px-4 py-3 text-[12px] text-ink-secondary">
                    {l.estado === 'EN_CURSO' && l.proxima_accion_en ? (
                      <span className={seguimientoVencido(l, hoy) ? 'font-medium text-warning' : ''}>
                        {fmtDay(l.proxima_accion_en)}
                        {l.proxima_accion ? ` · ${l.proxima_accion}` : ''}
                      </span>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
