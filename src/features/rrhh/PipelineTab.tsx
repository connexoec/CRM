import { useMemo, useState } from 'react';
import { LayoutGrid, List, Plus, Search, Users } from 'lucide-react';
import { Avatar, AvatarEmpty, Input, Select } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { ColumnaVencidas } from '@/components/Vencidas';
import { Button } from '@/components/ui';
import { useUpdateCandidate } from '@/hooks/useHub';
import { fmtDate } from '@/lib/format';
import { ETAPA_CORTA, ETAPA_LABEL, MOTIVO_SALIDA_LABEL, ORIGEN_LABEL } from '@/lib/labels';
import { accionParaHoy, diasEnEtapa, estaEstancado, evaluarCambioEtapa, hechosDe, idxEtapa, progresoEtapa, soportaAccion, tieneAccion, UMBRAL_ESTANCADO_DIAS } from '@/lib/rrhh';
import { ETAPA_COLOR } from '@/lib/styles';
import { accionesVencidas } from '@/lib/vencidas';
import { notify } from '@/store/uiStore';
import { ETAPAS_VENDEDOR, ORIGENES_CANDIDATO } from '@/types/domain';
import type { Candidate, CandidateCheck, ChecklistItem, EtapaVendedor, OrigenCandidato, Profile } from '@/types/domain';
import { BarraFiltros, Pastilla } from '@/features/marketing/parts';
import { EstadoCandidatoBadge, EtapaChip, ProgresoMini, ProximaAccionChip, TiempoEnEtapa } from './parts';

interface Props {
  candidatos: Candidate[];
  items: ChecklistItem[];
  checks: CandidateCheck[];
  perfiles: Profile[];
  puedeCrear: boolean;
  puedeMover: boolean;
  onAbrir: (id: string) => void;
  onNuevo: () => void;
}

type Vista = 'tablero' | 'lista';

/** Los filtros guardables del pipeline, sin filtrar (la búsqueda de texto y «Ver salidas» no se guardan). */
const VISTA_BASE = { responsable: 'todos', origen: 'todos', estancados: 'no', accion: 'no', vista: 'tablero' };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function PipelineTab({ candidatos, items, checks, perfiles, puedeCrear, puedeMover, onAbrir, onNuevo }: Props) {
  const update = useUpdateCandidate();
  const [vista, setVista] = useState<Vista>('tablero');
  const [busqueda, setBusqueda] = useState('');
  const [responsable, setResponsable] = useState<'todos' | 'sin' | string>('todos');
  const [origen, setOrigen] = useState<'todos' | OrigenCandidato>('todos');
  const [soloEstancados, setSoloEstancados] = useState(false);
  const [soloAccion, setSoloAccion] = useState(false);
  const [conSalidas, setConSalidas] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<EtapaVendedor | null>(null);

  const hoy = useMemo(() => new Date(), []);
  const perfilDe = useMemo(() => new Map(perfiles.map((p) => [p.id, p])), [perfiles]);
  const responsables = useMemo(() => perfiles.filter((p) => candidatos.some((c) => c.responsable_id === p.id)), [perfiles, candidatos]);

  const filtrados = useMemo(() => {
    const q = norm(busqueda.trim());
    return candidatos.filter((c) => {
      if (q && !norm([c.nombre, c.telefono ?? '', c.email ?? '', c.ciudad ?? '', c.lider ?? ''].join(' ')).includes(q)) return false;
      if (responsable === 'sin' ? !!c.responsable_id : responsable !== 'todos' && c.responsable_id !== responsable) return false;
      if (origen !== 'todos' && c.origen !== origen) return false;
      if (soloEstancados && !estaEstancado(c, hoy)) return false;
      if (soloAccion && !accionParaHoy(c, hoy)) return false;
      return true;
    });
  }, [candidatos, busqueda, responsable, origen, soloEstancados, soloAccion, hoy]);

  const abiertos = filtrados.filter((c) => c.estado === 'EN_CURSO');
  const cerrados = filtrados.filter((c) => c.estado !== 'EN_CURSO').sort((a, b) => (b.salida_en ?? '').localeCompare(a.salida_en ?? ''));
  const nEstancados = candidatos.filter((c) => estaEstancado(c, hoy)).length;
  const hayAccion = candidatos.some(soportaAccion);
  const nAccion = candidatos.filter((c) => accionParaHoy(c, hoy)).length;
  const hayFiltros = busqueda !== '' || responsable !== 'todos' || origen !== 'todos' || soloEstancados || soloAccion;

  const infoCard = (c: Candidate) => {
    const hechos = hechosDe(c.id, checks);
    return { progreso: progresoEtapa(c, items, hechos), hechos };
  };

  async function soltar(c: Candidate, destino: EtapaVendedor) {
    if (c.etapa === destino) return;
    const r = evaluarCambioEtapa(c, destino, items, hechosDe(c.id, checks));
    if (!r.ok) return notify(r.error ?? 'No se puede mover al candidato.', 'warning');
    try {
      await update.mutateAsync({ id: c.id, patch: { etapa: destino } });
      notify(`${c.nombre} ${idxEtapa(destino) > idxEtapa(c.etapa) ? 'pasó' : 'volvió'} a «${ETAPA_LABEL[destino]}».`, 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  const arrastrado = dragId ? candidatos.find((c) => c.id === dragId) : undefined;
  const vencidas = accionesVencidas(abiertos, hoy);

  if (candidatos.length === 0) {
    return (
      <EmptyState
        icon={<Users className="h-5 w-5" />}
        title="Todavía no hay postulantes"
        hint="Registra al primer postulante para empezar a seguirlo desde su postulación hasta que venda por su cuenta."
        action={
          puedeCrear ? (
            <Button onClick={onNuevo}>
              <Plus className="h-4 w-4" /> Nuevo postulante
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
          <Input aria-label="Buscar candidato" icon={<Search className="h-4 w-4" />} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre, teléfono, ciudad…" className="!h-9" />
        </div>
        <div className="w-full min-[420px]:w-44">
          <Select aria-label="Filtrar por responsable" value={responsable} onChange={(e) => setResponsable(e.target.value)} className="!h-9">
            <option value="todos">Todos los responsables</option>
            <option value="sin">Sin responsable</option>
            {responsables.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-full min-[420px]:w-44">
          <Select aria-label="Filtrar por origen" value={origen} onChange={(e) => setOrigen(e.target.value as 'todos' | OrigenCandidato)} className="!h-9">
            <option value="todos">Todos los orígenes</option>
            {ORIGENES_CANDIDATO.map((o) => (
              <option key={o} value={o}>
                {ORIGEN_LABEL[o]}
              </option>
            ))}
          </Select>
        </div>
        <Pastilla activa={soloEstancados} onClick={() => setSoloEstancados((v) => !v)} conteo={nEstancados}>
          Estancados
        </Pastilla>
        {hayAccion && (
          <Pastilla activa={soloAccion} onClick={() => setSoloAccion((v) => !v)} conteo={nAccion}>
            Acción hoy
          </Pastilla>
        )}
        <Pastilla activa={conSalidas} onClick={() => setConSalidas((v) => !v)} conteo={candidatos.filter((c) => c.estado !== 'EN_CURSO').length}>
          Ver salidas
        </Pastilla>
        <VistasGuardadas
          clave="rrhh-pipeline"
          actuales={{ responsable, origen, estancados: soloEstancados ? 'si' : 'no', accion: soloAccion ? 'si' : 'no', vista }}
          porDefecto={VISTA_BASE}
          opciones={{
            responsable: ['todos', 'sin', ...responsables.map((p) => p.id)],
            origen: ['todos', ...ORIGENES_CANDIDATO],
            estancados: ['no', 'si'],
            accion: ['no', 'si'],
            vista: ['tablero', 'lista'],
          }}
          onAplicar={(v) => {
            setResponsable(v.responsable);
            setOrigen(v.origen as 'todos' | OrigenCandidato);
            setSoloEstancados(v.estancados === 'si');
            setSoloAccion(v.accion === 'si');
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
            <div className="grid min-w-[1540px] grid-cols-7 gap-3">
              {/* La persona sigue en su etapa: aquí se listan las próximas acciones que ya pasaron de fecha. */}
              <ColumnaVencidas total={vencidas.length} ayuda="Próximas acciones con la fecha pasada">
                {vencidas.map((c) => (
                  <TarjetaCandidato
                    key={c.id}
                    c={c}
                    conEtapa
                    hoy={hoy}
                    progreso={infoCard(c).progreso}
                    responsable={c.responsable_id ? perfilDe.get(c.responsable_id) : undefined}
                    draggable={false}
                    dragging={false}
                    onOpen={() => onAbrir(c.id)}
                  />
                ))}
              </ColumnaVencidas>
              {ETAPAS_VENDEDOR.map((etapa) => {
                const col = abiertos.filter((c) => c.etapa === etapa).sort((a, b) => diasEnEtapa(b, hoy) - diasEnEtapa(a, hoy));
                const umbral = UMBRAL_ESTANCADO_DIAS[etapa];
                const destinoValido = !arrastrado || Math.abs(idxEtapa(etapa) - idxEtapa(arrastrado.etapa)) === 1;
                return (
                  <section
                    key={etapa}
                    aria-label={ETAPA_LABEL[etapa]}
                    data-over={overCol === etapa && dragId !== null && destinoValido}
                    className={`kanban-col flex min-h-[420px] flex-col rounded-lg transition-opacity ${dragId && !destinoValido && arrastrado?.etapa !== etapa ? 'opacity-45' : ''}`}
                    onDragOver={(e) => {
                      if (!puedeMover || !dragId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = destinoValido ? 'move' : 'none';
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
                      const c = candidatos.find((x) => x.id === id);
                      if (c) void soltar(c, etapa);
                    }}
                  >
                    <header className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: ETAPA_COLOR[etapa] }} />
                        <h3 className="text-[12.5px] font-semibold text-ink-primary">{ETAPA_CORTA[etapa]}</h3>
                        <span className="num ml-auto rounded bg-veil/[0.08] px-1.5 text-[11px] text-ink-muted">{col.length}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-ink-muted">{umbral != null ? `Lo habitual: hasta ${umbral} días` : 'Ya venden por su cuenta'}</p>
                    </header>
                    <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
                      {col.map((c) => {
                        const { progreso } = infoCard(c);
                        return (
                          <TarjetaCandidato
                            key={c.id}
                            c={c}
                            hoy={hoy}
                            progreso={progreso}
                            responsable={c.responsable_id ? perfilDe.get(c.responsable_id) : undefined}
                            draggable={puedeMover}
                            dragging={dragId === c.id}
                            onOpen={() => onAbrir(c.id)}
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', c.id);
                              e.dataTransfer.effectAllowed = 'move';
                              setDragId(c.id);
                            }}
                            onDragEnd={() => {
                              setDragId(null);
                              setOverCol(null);
                            }}
                          />
                        );
                      })}
                      {col.length === 0 && (
                        <div className="grid flex-1 place-items-center rounded-md border border-dashed border-line px-3 py-8 text-center text-xs text-ink-muted">{hayFiltros ? 'Sin coincidencias' : puedeMover ? 'Suelta una tarjeta aquí' : 'Nadie por ahora'}</div>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
          <p className="mt-2 text-[11.5px] text-ink-muted">
            {puedeMover ? 'Arrastra una tarjeta a la etapa contigua (en el celular, ábrela y usa «Avanzar»). Para avanzar debe tener completo lo obligatorio de su etapa.' : 'Tienes acceso de lectura: abre una tarjeta para ver su detalle.'}
          </p>
        </>
      ) : (
        <ListaCandidatos candidatos={conSalidas ? [...abiertos, ...cerrados] : abiertos} items={items} checks={checks} perfilDe={perfilDe} hoy={hoy} onAbrir={onAbrir} />
      )}

      {vista === 'tablero' && conSalidas && (
        <section className="glass-panel mt-5 rounded-lg">
          <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="card-title">Fuera del proceso</h2>
            <span className="num text-xs text-ink-muted">{cerrados.length}</span>
          </header>
          {cerrados.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">{hayFiltros ? 'Ninguna salida coincide con los filtros.' : 'Nadie ha salido del proceso todavía.'}</p>
          ) : (
            <ul className="divide-hair">
              {cerrados.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => onAbrir(c.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                    <span className="min-w-0 flex-1 basis-40 truncate text-[13px] font-medium text-ink-primary">{c.nombre}</span>
                    <EstadoCandidatoBadge estado={c.estado} />
                    <span className="text-[12px] text-ink-muted">en «{ETAPA_CORTA[c.etapa]}»</span>
                    <span className="text-[12px] text-ink-secondary">{c.motivo_salida ? MOTIVO_SALIDA_LABEL[c.motivo_salida] : '—'}</span>
                    <span className="num text-[11.5px] text-ink-muted">{c.salida_en ? fmtDate(c.salida_en) : ''}</span>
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
  c: Candidate;
  /** Solo en «Tareas vencidas»: muestra en qué etapa está. */
  conEtapa?: boolean;
  hoy: Date;
  progreso: { hechos: number; total: number };
  responsable?: Profile;
  draggable: boolean;
  dragging: boolean;
  onOpen: () => void;
  onDragStart?: (e: React.DragEvent) => void;
  onDragEnd?: () => void;
}

function TarjetaCandidato({ c, conEtapa, hoy, progreso, responsable, draggable, dragging, onOpen, onDragStart, onDragEnd }: TarjetaProps) {
  const estancado = estaEstancado(c, hoy);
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
      aria-label={`${c.nombre}, ${ETAPA_LABEL[c.etapa]}${estancado ? ', estancado' : ''}`}
      className={`kanban-card relative cursor-pointer overflow-hidden rounded-md py-3 pl-4 pr-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${draggable ? 'active:cursor-grabbing' : ''}`}
    >
      <span aria-hidden className={`absolute inset-y-0 left-0 w-[3px] ${estancado ? 'bg-warning' : 'bg-veil/[0.12]'}`} />
      <p className="text-[13px] font-medium leading-snug text-ink-primary">{c.nombre}</p>
      <p className="mt-0.5 truncate text-[11.5px] text-ink-muted">
        {ORIGEN_LABEL[c.origen]}
        {c.ciudad ? ` · ${c.ciudad}` : ''}
      </p>
      {conEtapa && (
        <div className="mt-2">
          <EtapaChip etapa={c.etapa} corta />
        </div>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        {c.etapa === 'ACTIVO' ? <span className="text-[11.5px] text-ink-muted">{c.lider ? `Líder: ${c.lider}` : 'Activo'}</span> : <ProgresoMini hechos={progreso.hechos} total={progreso.total} />}
        {responsable ? <Avatar name={responsable.nombre} size="xs" title={`Responsable: ${responsable.nombre}`} /> : <AvatarEmpty size="xs" title="Sin responsable" />}
      </div>
      {c.etapa !== 'ACTIVO' && (
        <div className="mt-2">
          <TiempoEnEtapa c={c} ahora={hoy} />
        </div>
      )}
      {tieneAccion(c) && (
        <div className="mt-2 border-t border-line pt-2">
          <ProximaAccionChip c={c} ahora={hoy} />
        </div>
      )}
    </article>
  );
}

// ── Lista ───────────────────────────────────────────────────────────────────

function ListaCandidatos({ candidatos, items, checks, perfilDe, hoy, onAbrir }: { candidatos: Candidate[]; items: ChecklistItem[]; checks: CandidateCheck[]; perfilDe: Map<string, Profile>; hoy: Date; onAbrir: (id: string) => void }) {
  // Primero los abiertos con más retraso relativo a su umbral; después las salidas.
  const orden = useMemo(() => {
    const exceso = (c: Candidate) => {
      const u = UMBRAL_ESTANCADO_DIAS[c.etapa];
      return c.estado === 'EN_CURSO' && u != null ? diasEnEtapa(c, hoy) / u : -1;
    };
    return [...candidatos].sort((a, b) => Number(a.estado !== 'EN_CURSO') - Number(b.estado !== 'EN_CURSO') || exceso(b) - exceso(a));
  }, [candidatos, hoy]);

  if (orden.length === 0) return <p className="glass-panel rounded-lg px-4 py-10 text-center text-sm text-ink-muted">Ningún candidato coincide con los filtros.</p>;

  // Sin la migración 0010 la columna no existe (el campo ni siquiera viene en la fila).
  const conAccion = candidatos.some(soportaAccion);

  return (
    <section className="glass-panel overflow-hidden rounded-lg">
      <div className="overflow-x-auto">
        <table className={`w-full border-collapse text-left ${conAccion ? 'min-w-[1020px]' : 'min-w-[820px]'}`}>
          <thead>
            <tr className="border-b border-line-strong">
              {['Candidato', 'Etapa', 'Avance', 'En la etapa', ...(conAccion ? ['Próxima acción'] : []), 'Responsable', 'Origen'].map((h) => (
                <th key={h} scope="col" className="eyebrow px-4 py-2.5">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orden.map((c) => {
              const prog = progresoEtapa(c, items, hechosDe(c.id, checks));
              const r = c.responsable_id ? perfilDe.get(c.responsable_id) : undefined;
              return (
                <tr key={c.id} className="cursor-pointer border-t border-line transition-colors hover:bg-veil/[0.04]" onClick={() => onAbrir(c.id)}>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAbrir(c.id);
                      }}
                      className="block max-w-[220px] truncate text-left text-[13px] font-medium text-ink-primary hover:text-accent-text focus-visible:outline-none focus-visible:underline"
                    >
                      {c.nombre}
                    </button>
                    <span className="block truncate text-[11.5px] text-ink-muted">{c.telefono ?? c.email}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <EtapaChip etapa={c.etapa} corta />
                      {c.estado !== 'EN_CURSO' && <EstadoCandidatoBadge estado={c.estado} />}
                    </span>
                  </td>
                  <td className="px-4 py-3">{c.estado === 'EN_CURSO' && c.etapa !== 'ACTIVO' ? <ProgresoMini hechos={prog.hechos} total={prog.total} /> : <span className="text-[12px] text-ink-muted">—</span>}</td>
                  <td className="px-4 py-3">{c.estado === 'EN_CURSO' ? <TiempoEnEtapa c={c} ahora={hoy} /> : <span className="num text-[12px] text-ink-muted">{c.salida_en ? fmtDate(c.salida_en) : '—'}</span>}</td>
                  {conAccion && <td className="max-w-[240px] px-4 py-3">{tieneAccion(c) ? <ProximaAccionChip c={c} ahora={hoy} /> : <span className="text-[12px] text-ink-muted">—</span>}</td>}
                  <td className="px-4 py-3">
                    {r ? (
                      <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-secondary">
                        <Avatar name={r.nombre} size="xs" /> {r.nombre.split(' ')[0]}
                      </span>
                    ) : (
                      <span className="text-[12px] text-ink-muted">Sin asignar</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[12.5px] text-ink-secondary">{ORIGEN_LABEL[c.origen]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
