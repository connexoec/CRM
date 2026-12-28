import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Bug, ChevronsUpDown, Headset, KanbanSquare, List, Plus, Search, Server } from 'lucide-react';
import { Avatar, AvatarEmpty, Button, Input, Select, Tabs } from '@/components/ui';
import { DeadlineChip, PrioridadBadge } from '@/components/shared';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { Kanban } from '@/features/diseno/Kanban';
import { useAuth } from '@/hooks/useAuth';
import { useProfiles, useUpdateTask } from '@/hooks/useHub';
import { CATEGORIA_SISTEMAS_LABEL, ESTADO_TAREA_SISTEMAS_LABEL, PRIORIDAD_LABEL, PRIORIDAD_PESO } from '@/lib/labels';
import { ESTADO_TAREA_STYLE, PRIORIDAD_BAR } from '@/lib/styles';
import { notify } from '@/store/uiStore';
import { CATEGORIAS_SISTEMAS, ESTADOS_TAREA, PRIORIDADES } from '@/types/domain';
import type { CategoriaSistemas, Prioridad, Profile, SysApp, Task, TaskEstado } from '@/types/domain';
import { TareaFormModal } from './TareaForm';
import { isCeo, tieneRol } from '@/lib/permissions';
import { alMoverDireccion, avisoSigueVencida } from '@/lib/vencidas';

type Vista = 'tablero' | 'lista';

/** Los filtros guardables de Tareas, sin filtrar (la búsqueda de texto no se guarda). */
const VISTA_BASE = { quien: 'todos', prio: 'todas', cat: 'todas', app: 'todas' };

interface TareasTabProps {
  tareas: Task[];
  activos: SysApp[];
  onAbrir: (id: string) => void;
}

/** Tareas propias del área: mismo tablero que Diseño, con el vocabulario de Sistemas. */
export function TareasTab({ tareas, activos, onAbrir }: TareasTabProps) {
  const { can, profile } = useAuth();
  const { data: profilesList = [] } = useProfiles();
  const update = useUpdateTask();
  const canCreate = can('SISTEMAS', 'crear');
  const canEdit = can('SISTEMAS', 'editar');

  const [vista, setVista] = useState<Vista>('tablero');
  const [q, setQ] = useState('');
  const [quien, setQuien] = useState('todos'); // todos | mios | sin | <userId>
  const [prio, setPrio] = useState<'todas' | Prioridad>('todas');
  const [cat, setCat] = useState<'todas' | CategoriaSistemas>('todas');
  const [app, setApp] = useState('todas');
  const [nueva, setNueva] = useState(false);

  const profiles = useMemo(() => new Map(profilesList.map((p) => [p.id, p])), [profilesList]);
  const nombreApp = useMemo(() => new Map(activos.map((a) => [a.id, a.nombre])), [activos]);

  const filtradas = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return tareas.filter((t) => {
      if (prio !== 'todas' && t.prioridad !== prio) return false;
      if (cat !== 'todas' && (t.metadata_json.categoria ?? 'MANTENIMIENTO') !== cat) return false;
      if (app !== 'todas' && t.metadata_json.activo_id !== app) return false;
      if (quien === 'mios' && t.asignado_a !== profile?.id) return false;
      if (quien === 'sin' && t.asignado_a) return false;
      if (quien !== 'todos' && quien !== 'mios' && quien !== 'sin' && t.asignado_a !== quien) return false;
      if (needle) {
        const deApp = t.metadata_json.activo_id ? (nombreApp.get(t.metadata_json.activo_id) ?? '') : '';
        const hay = `${t.titulo} ${t.descripcion ?? ''} ${t.etiquetas.join(' ')} ${deApp}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [tareas, q, quien, prio, cat, app, profile?.id, nombreApp]);

  function mover(id: string, estado: TaskEstado) {
    const t = tareas.find((x) => x.id === id);
    if (!t) return;
    update.mutate({ id, patch: alMoverDireccion(t, { estado }, isCeo(profile)) });
    const sigueVencida = avisoSigueVencida(t, estado, isCeo(profile));
    if (sigueVencida) notify(sigueVencida, 'info');
    if (estado === 'AJUSTES' && t.estado !== estado) {
      // «Bloqueada» pide contexto: se abre la tarea para dejar en comentarios qué la frena.
      notify('Deja en un comentario qué la bloquea y qué se espera.', 'info');
      onAbrir(id);
    }
  }

  const responsables = profilesList.filter((p) => p.activo && (tieneRol(p, 'SISTEMAS') || p.rol_principal === 'CEO'));
  const hayFiltros = q || quien !== 'todos' || prio !== 'todas' || cat !== 'todas' || app !== 'todas';

  const renderMeta = (t: Task) => {
    const c = t.metadata_json.categoria;
    const nombre = t.metadata_json.activo_id ? nombreApp.get(t.metadata_json.activo_id) : undefined;
    const pidio = t.metadata_json.solicitud ? (profiles.get(t.creado_por)?.nombre ?? 'alguien del equipo') : null;
    const deSeo = !!t.metadata_json.seo_bloque_id;
    if (!c && !nombre && !t.metadata_json.error_id && !pidio && !deSeo) return null;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        {pidio && (
          <span title={`Solicitud de ${pidio}`} className="inline-flex min-w-0 items-center gap-1 rounded-sm border border-accent/30 bg-accent/10 px-1.5 py-px text-[10.5px] font-medium text-accent-text">
            <Headset className="h-3 w-3 shrink-0" aria-hidden />
            <span className="truncate">Pide {pidio.split(/\s+/)[0]}</span>
          </span>
        )}
        {deSeo && <span className="rounded-sm border border-info/40 bg-info/10 px-1.5 py-px text-[10.5px] font-medium text-info">Textos web · SEO</span>}
        {c && <span className="rounded-sm border border-line bg-veil/[0.05] px-1.5 py-px text-[10.5px] text-ink-secondary">{CATEGORIA_SISTEMAS_LABEL[c]}</span>}
        {nombre && (
          <span className="inline-flex min-w-0 items-center gap-1 text-[10.5px] text-ink-muted">
            <Server className="h-3 w-3 shrink-0" aria-hidden />
            <span className="truncate">{nombre}</span>
          </span>
        )}
        {t.metadata_json.error_id && (
          <span title="Nació de un error reportado" className="text-danger">
            <Bug className="h-3 w-3" aria-hidden />
            <span className="sr-only">Nació de un error reportado</span>
          </span>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Tabs
          value={vista}
          onChange={setVista}
          items={[
            { value: 'tablero', label: 'Tablero', icon: <KanbanSquare className="h-3.5 w-3.5" />, count: filtradas.length },
            { value: 'lista', label: 'Lista', icon: <List className="h-3.5 w-3.5" /> },
          ]}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="w-52">
            <Input aria-label="Buscar tareas" icon={<Search className="h-4 w-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="!h-9" />
          </div>
          <div className="w-40">
            <Select aria-label="Filtrar por responsable" value={quien} onChange={(e) => setQuien(e.target.value)} className="!h-9">
              <option value="todos">Todos</option>
              <option value="mios">Asignadas a mí</option>
              <option value="sin">Sin asignar</option>
              {responsables.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-36">
            <Select aria-label="Filtrar por prioridad" value={prio} onChange={(e) => setPrio(e.target.value as 'todas' | Prioridad)} className="!h-9">
              <option value="todas">Toda prioridad</option>
              {PRIORIDADES.map((p) => (
                <option key={p} value={p}>
                  {PRIORIDAD_LABEL[p]}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-40">
            <Select aria-label="Filtrar por tipo de trabajo" value={cat} onChange={(e) => setCat(e.target.value as 'todas' | CategoriaSistemas)} className="!h-9">
              <option value="todas">Todo tipo</option>
              {CATEGORIAS_SISTEMAS.map((c) => (
                <option key={c} value={c}>
                  {CATEGORIA_SISTEMAS_LABEL[c]}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-44">
            <Select aria-label="Filtrar por aplicación" value={app} onChange={(e) => setApp(e.target.value)} className="!h-9">
              <option value="todas">Toda aplicación</option>
              {activos
                .filter((a) => !a.archivada)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
            </Select>
          </div>
          <VistasGuardadas
            clave="sistemas-tareas"
            actuales={{ quien, prio, cat, app }}
            porDefecto={VISTA_BASE}
            opciones={{
              quien: ['todos', 'mios', 'sin', ...responsables.map((p) => p.id)],
              prio: ['todas', ...PRIORIDADES],
              cat: ['todas', ...CATEGORIAS_SISTEMAS],
              app: ['todas', ...activos.filter((a) => !a.archivada).map((a) => a.id)],
            }}
            onAplicar={(v) => {
              setQuien(v.quien);
              setPrio(v.prio as 'todas' | Prioridad);
              setCat(v.cat as 'todas' | CategoriaSistemas);
              setApp(v.app);
            }}
          />
          {hayFiltros && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQ('');
                setQuien('todos');
                setPrio('todas');
                setCat('todas');
                setApp('todas');
              }}
            >
              Limpiar
            </Button>
          )}
          {canCreate && (
            <Button size="sm" onClick={() => setNueva(true)}>
              <Plus className="h-4 w-4" /> Nueva tarea
            </Button>
          )}
        </div>
      </div>

      {vista === 'tablero' ? (
        <Kanban tasks={filtradas} profiles={profiles} canMove={canEdit} onOpen={onAbrir} onMove={mover} estadoLabel={ESTADO_TAREA_SISTEMAS_LABEL} vacioTexto="Sin tareas" renderMeta={renderMeta} />
      ) : (
        <TablaTareas tareas={filtradas} profiles={profiles} nombreApp={nombreApp} onAbrir={onAbrir} />
      )}

      <TareaFormModal open={nueva} onClose={() => setNueva(false)} profiles={profilesList} activos={activos} onCreada={(t) => onAbrir(t.id)} />
    </div>
  );
}

type SortKey = 'prioridad' | 'titulo' | 'estado' | 'limite';

const COLS: { key: SortKey | null; label: string; className?: string }[] = [
  { key: 'prioridad', label: 'Prioridad', className: 'w-[120px]' },
  { key: 'titulo', label: 'Tarea' },
  { key: 'estado', label: 'Estado', className: 'w-[130px]' },
  { key: null, label: 'Responsable', className: 'w-[170px]' },
  { key: null, label: 'Aplicación', className: 'w-[170px]' },
  { key: 'limite', label: 'Fecha límite', className: 'w-[140px]' },
];

function TablaTareas({ tareas, profiles, nombreApp, onAbrir }: { tareas: Task[]; profiles: Map<string, Profile>; nombreApp: Map<string, string>; onAbrir: (id: string) => void }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'limite', dir: 1 });

  const filas = useMemo(() => {
    const cmp = (a: Task, b: Task): number => {
      switch (sort.key) {
        case 'prioridad':
          return PRIORIDAD_PESO[a.prioridad] - PRIORIDAD_PESO[b.prioridad];
        case 'titulo':
          return a.titulo.localeCompare(b.titulo, 'es');
        case 'estado':
          return ESTADOS_TAREA.indexOf(a.estado) - ESTADOS_TAREA.indexOf(b.estado);
        case 'limite':
          return (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9');
      }
    };
    return [...tareas].sort((a, b) => cmp(a, b) * sort.dir);
  }, [tareas, sort]);

  function alternar(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'prioridad' ? -1 : 1 }));
  }

  return (
    <div className="glass-panel overflow-x-auto rounded-lg">
      <table className="w-full min-w-[900px] border-collapse text-left">
        <thead>
          <tr className="border-b border-line-strong">
            {COLS.map((c) => (
              <th key={c.label} className={`px-4 py-3 ${c.className ?? ''}`} aria-sort={c.key && sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                {c.key ? (
                  <button onClick={() => alternar(c.key!)} className="eyebrow inline-flex items-center gap-1.5 transition-colors hover:text-ink-primary">
                    {c.label}
                    {sort.key === c.key ? sort.dir === 1 ? <ArrowUp className="h-3 w-3 text-accent-text" /> : <ArrowDown className="h-3 w-3 text-accent-text" /> : <ChevronsUpDown className="h-3 w-3 opacity-50" />}
                  </button>
                ) : (
                  <span className="eyebrow">{c.label}</span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((t) => {
            const a = t.asignado_a ? profiles.get(t.asignado_a) : undefined;
            const est = ESTADO_TAREA_STYLE[t.estado];
            const app = t.metadata_json.activo_id ? nombreApp.get(t.metadata_json.activo_id) : undefined;
            const cat = t.metadata_json.categoria;
            return (
              <tr
                key={t.id}
                tabIndex={0}
                onClick={() => onAbrir(t.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onAbrir(t.id);
                }}
                className="cursor-pointer border-t border-line outline-none transition-colors first:border-t-0 hover:bg-veil/[0.04] focus-visible:bg-veil/[0.06]"
              >
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2.5">
                    <span className={`h-5 w-[3px] rounded-full ${PRIORIDAD_BAR[t.prioridad]}`} />
                    <PrioridadBadge prioridad={t.prioridad} />
                  </span>
                </td>
                <td className="px-4 py-3">
                  <p className="max-w-[420px] truncate text-[13.5px] font-medium text-ink-primary">{t.titulo}</p>
                  <p className="mt-0.5 truncate text-[11.5px] text-ink-muted">
                    {t.metadata_json.seo_bloque_id && <span className="mr-2 font-medium text-info">Textos web · SEO</span>}
                    {t.metadata_json.solicitud && (
                      <span className="mr-2 inline-flex items-center gap-1 font-medium text-accent-text">
                        <Headset className="h-3 w-3" aria-hidden /> Solicitud de {profiles.get(t.creado_por)?.nombre.split(/\s+/)[0] ?? 'alguien'}
                      </span>
                    )}
                    {[cat ? CATEGORIA_SISTEMAS_LABEL[cat] : null, ...t.etiquetas.map((x) => `#${x}`)].filter(Boolean).join('  ')}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-secondary">
                    <span className={`h-2 w-2 rounded-full ${est.dot}`} />
                    {ESTADO_TAREA_SISTEMAS_LABEL[t.estado]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {a ? (
                    <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-primary">
                      <Avatar name={a.nombre} size="xs" /> {a.nombre}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-muted">
                      <AvatarEmpty size="xs" /> Sin asignar
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-[12.5px] text-ink-secondary">{app ?? '—'}</td>
                <td className="px-4 py-3">
                  <DeadlineChip iso={t.fecha_limite} done={t.estado === 'APROBADO'} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {filas.length === 0 && <p className="px-4 py-12 text-center text-sm text-ink-muted">Ninguna tarea coincide con los filtros.</p>}
    </div>
  );
}
