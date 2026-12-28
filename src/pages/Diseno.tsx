import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, CalendarDays, KanbanSquare, List, Plus, Search } from 'lucide-react';
import { Button, Input, Select, Spinner, Tabs } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { useAuth } from '@/hooks/useAuth';
import { useCreateTask, useProfiles, useTasks, useUpdateTask } from '@/hooks/useHub';
import { veCalendarioDeArea } from '@/lib/areasCalendario';
import { PRIORIDAD_LABEL } from '@/lib/labels';
import { cambiaAprobacion, isCeo, tieneRol } from '@/lib/permissions';
import { alMoverDireccion, avisoSigueVencida } from '@/lib/vencidas';
import { notify } from '@/store/uiStore';
import { PRIORIDADES } from '@/types/domain';
import type { Prioridad, TaskEstado } from '@/types/domain';
import { Kanban } from '@/features/diseno/Kanban';
import { TaskTable } from '@/features/diseno/TaskTable';
import { TaskDrawer } from '@/features/diseno/TaskDrawer';
import { TaskFormModal } from '@/features/diseno/TaskFormModal';
import { BrandWiki } from '@/features/diseno/BrandWiki';
import { VistaCalendario } from '@/features/calendario/VistaCalendario';

type Vista = 'tablero' | 'lista' | 'calendario' | 'wiki';

/** Los filtros guardables de esta pantalla, sin filtrar (la búsqueda de texto no se guarda). */
const VISTA_BASE = { quien: 'todos', prio: 'todas' };

export default function Diseno() {
  const { can, profile, perms } = useAuth();
  const verCalendario = veCalendarioDeArea(profile, perms, 'DISENO');
  const [params, setParams] = useSearchParams();
  const { data: tasks = [], isLoading } = useTasks('DISENO');
  const { data: profilesList = [] } = useProfiles();
  const create = useCreateTask();
  const update = useUpdateTask();

  const [vista, setVista] = useState<Vista>('tablero');
  const [q, setQ] = useState('');
  const [quien, setQuien] = useState('todos'); // todos | mios | sin | <userId>
  const [prio, setPrio] = useState<'todas' | Prioridad>('todas');
  const [nuevo, setNuevo] = useState(false);

  const profiles = useMemo(() => new Map(profilesList.map((p) => [p.id, p])), [profilesList]);
  const canCreate = can('DISENO', 'crear');
  const canEdit = can('DISENO', 'editar');

  const filtradas = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return tasks.filter((t) => {
      if (prio !== 'todas' && t.prioridad !== prio) return false;
      if (quien === 'mios' && t.asignado_a !== profile?.id) return false;
      if (quien === 'sin' && t.asignado_a) return false;
      if (quien !== 'todos' && quien !== 'mios' && quien !== 'sin' && t.asignado_a !== quien) return false;
      if (needle) {
        const hay = `${t.titulo} ${t.descripcion ?? ''} ${t.etiquetas.join(' ')} ${t.metadata_json.formato ?? ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [tasks, q, quien, prio, profile?.id]);

  const abierta = useMemo(() => tasks.find((t) => t.id === params.get('tarea')) ?? null, [tasks, params]);
  const abrir = (id: string) => setParams({ tarea: id }, { replace: false });
  const cerrar = () => setParams({}, { replace: true });

  function mover(id: string, estado: TaskEstado) {
    const t = tasks.find((x) => x.id === id);
    if (t && !isCeo(profile) && cambiaAprobacion(t, { area: t.area, estado })) {
      notify(
        estado === 'APROBADO'
          ? 'Aprobar le toca a Dirección General. Pásalo a «En revisión» y le llega el aviso.'
          : 'Ya está aprobado: solo Dirección General puede cambiar su estado.',
        'info',
      );
      return;
    }
    if (!t) return;
    update.mutate({ id, patch: alMoverDireccion(t, { estado }, isCeo(profile)) });
    const sigueVencida = avisoSigueVencida(t, estado, isCeo(profile));
    if (sigueVencida) notify(sigueVencida, 'info');
    if (estado === 'AJUSTES' && t.estado !== estado) {
      // «Ajustes» exige observaciones: se abre el requerimiento para dejarlas en comentarios.
      notify('Registra las observaciones en los comentarios del requerimiento.', 'info');
      abrir(id);
    }
  }

  const designers = profilesList.filter((p) => p.activo && (tieneRol(p, 'DISENO') || p.rol_principal === 'CEO'));
  const hayFiltros = q || quien !== 'todos' || prio !== 'todas';
  const opcionesVista = { quien: ['todos', 'mios', 'sin', ...designers.map((p) => p.id)], prio: ['todas', ...PRIORIDADES] };

  return (
    <div>
      <PageHeader
        eyebrow="Producción creativa"
        title="Diseño gráfico"
        description="Del brief a la pieza aprobada. Arrastra las tarjetas entre columnas, o ábrelas y cambia su estado, para avanzar el flujo."
        actions={
          canCreate && (
            <Button onClick={() => setNuevo(true)}>
              <Plus className="h-4 w-4" /> Nuevo requerimiento
            </Button>
          )
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Tabs
          value={vista}
          onChange={setVista}
          items={[
            { value: 'tablero', label: 'Tablero', icon: <KanbanSquare className="h-3.5 w-3.5" />, count: filtradas.length },
            { value: 'lista', label: 'Lista', icon: <List className="h-3.5 w-3.5" /> },
            ...(verCalendario ? [{ value: 'calendario' as const, label: 'Calendario', icon: <CalendarDays className="h-3.5 w-3.5" /> }] : []),
            { value: 'wiki', label: 'Brand Wiki', icon: <BookOpen className="h-3.5 w-3.5" /> },
          ]}
        />

        {(vista === 'tablero' || vista === 'lista') && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="w-56">
              <Input aria-label="Buscar requerimientos" icon={<Search className="h-4 w-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="!h-9" />
            </div>
            <div className="w-44">
              <Select aria-label="Filtrar por responsable" value={quien} onChange={(e) => setQuien(e.target.value)} className="!h-9">
                <option value="todos">Todos</option>
                <option value="mios">Asignados a mí</option>
                <option value="sin">Sin asignar</option>
                {designers.map((p) => (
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
            <VistasGuardadas
              clave="diseno"
              actuales={{ quien, prio }}
              porDefecto={VISTA_BASE}
              opciones={opcionesVista}
              onAplicar={(v) => {
                setQuien(v.quien);
                setPrio(v.prio as 'todas' | Prioridad);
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
                }}
              >
                Limpiar
              </Button>
            )}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : vista === 'tablero' ? (
        <Kanban tasks={filtradas} profiles={profiles} canMove={canEdit} onOpen={abrir} onMove={mover} />
      ) : vista === 'lista' ? (
        <TaskTable tasks={filtradas} profiles={profiles} onOpen={abrir} />
      ) : vista === 'calendario' ? (
        <VistaCalendario area="DISENO" />
      ) : (
        <BrandWiki />
      )}

      <TaskDrawer task={abierta} onClose={cerrar} />

      <TaskFormModal
        open={nuevo}
        onClose={() => setNuevo(false)}
        title="Nuevo requerimiento de diseño"
        onSubmit={async (task) => {
          const t = await create.mutateAsync(task);
          notify('Requerimiento creado y en cola.', 'success');
          abrir(t.id);
        }}
      />
    </div>
  );
}
