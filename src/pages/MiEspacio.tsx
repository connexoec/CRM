import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardPlus, ListTodo, NotebookPen, Plus, Users } from 'lucide-react';
import { Button, Spinner, Tabs } from '@/components/ui';
import { EmptyState, PageHeader } from '@/components/layout/PageHeader';
import { EquipoTab } from '@/features/miEspacio/EquipoTab';
import { NotaDrawer } from '@/features/miEspacio/NotaDrawer';
import { NotasTab } from '@/features/miEspacio/NotasTab';
import { TareaDrawer } from '@/features/miEspacio/TareaDrawer';
import { TareaFormModal } from '@/features/miEspacio/TareaFormModal';
import { TareasTab } from '@/features/miEspacio/TareasTab';
import { useAuth } from '@/hooks/useAuth';
import { useProfiles } from '@/hooks/useHub';
import { useCreateMiNota, useMiEspacio, useMisNotas } from '@/hooks/useMiEspacio';
import { esAsignada, estaAbierta, estaVencida, misTareas } from '@/lib/miEspacio';

type Tab = 'tareas' | 'notas' | 'equipo';
/** Qué se abre en el cajón lateral: solo uno a la vez, y se puede enlazar (`?tab=tareas&tarea=<id>`). */
type Foco = 'tarea' | 'nota';

export default function MiEspacio() {
  const { profile, isCeo } = useAuth();
  const [params, setParams] = useSearchParams();
  const { disponible, cargando, faltaMigracion, tareas, yo } = useMiEspacio();
  const { data: perfiles = [] } = useProfiles();
  const notasQ = useMisNotas(disponible);
  const crearNota = useCreateMiNota();
  const [formulario, setFormulario] = useState<{ modo: 'personal' | 'asignar'; personaId?: string } | null>(null);

  const notas = useMemo(() => notasQ.data ?? [], [notasQ.data]);
  const tabs: Tab[] = isCeo ? ['tareas', 'notas', 'equipo'] : ['tareas', 'notas'];
  const tabParam = params.get('tab') as Tab | null;
  const tab: Tab = tabParam && tabs.includes(tabParam) ? tabParam : 'tareas';
  const tareaId = params.get('tarea');
  const notaId = params.get('nota');
  const tarea = useMemo(() => tareas.find((t) => t.id === tareaId) ?? null, [tareas, tareaId]);
  const nota = useMemo(() => notas.find((n) => n.id === notaId) ?? null, [notas, notaId]);

  const ir = useCallback(
    (cambios: { tab?: Tab; foco?: { tipo: Foco; id: string } | null }) => {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          if (cambios.tab !== undefined) {
            if (cambios.tab === 'tareas') n.delete('tab');
            else n.set('tab', cambios.tab);
          }
          if (cambios.foco !== undefined) {
            n.delete('tarea');
            n.delete('nota');
            if (cambios.foco) n.set(cambios.foco.tipo, cambios.foco.id);
          }
          return n;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // Un enlace a algo que ya no existe (o que no se puede ver) se limpia solo.
  const listo = !cargando && (!disponible || !notasQ.isLoading);
  useEffect(() => {
    if (!listo || !disponible) return;
    if ((tareaId && !tarea) || (notaId && !nota)) ir({ foco: null });
  }, [listo, disponible, tareaId, tarea, notaId, nota, ir]);

  const mias = useMemo(() => misTareas(tareas, yo), [tareas, yo]);
  const abiertas = mias.filter(estaAbierta).length;
  const vencidasEquipo = tareas.filter((t) => esAsignada(t) && t.asignado_a !== yo && estaVencida(t)).length;

  async function nuevaNota() {
    try {
      const n = await crearNota.mutateAsync({});
      ir({ tab: 'notas', foco: { tipo: 'nota', id: n.id } });
    } catch {
      /* el aviso de error ya lo muestra el hook */
    }
  }

  const acciones = (
    <>
      <Button variant={isCeo ? 'secondary' : 'primary'} onClick={() => setFormulario({ modo: 'personal' })}>
        <Plus className="h-4 w-4" /> Nueva tarea
      </Button>
      {isCeo && (
        <Button onClick={() => setFormulario({ modo: 'asignar' })}>
          <ClipboardPlus className="h-4 w-4" /> Asignar tarea
        </Button>
      )}
    </>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Personal"
        title="Mi espacio"
        description={
          isCeo
            ? 'Tus tareas, tus notas privadas y lo que has asignado al equipo, en un solo lugar.'
            : 'Tus tareas —las que te asigna Dirección General y las tuyas— y tus notas privadas, en un solo lugar.'
        }
        actions={disponible ? acciones : undefined}
      />

      {cargando ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : faltaMigracion ? (
        <EmptyState
          icon={<ListTodo className="h-5 w-5" />}
          title="Mi espacio aún no está activo"
          hint="Falta aplicar la migración 0008 (tareas y notas personales) en la base de datos. En cuanto se aplique, esta pantalla se enciende sola."
        />
      ) : (
        <>
          <Tabs
            className="mb-5"
            value={tab}
            onChange={(t) => ir({ tab: t })}
            items={[
              { value: 'tareas', label: 'Mis tareas', icon: <ListTodo className="h-3.5 w-3.5" />, count: abiertas > 0 ? abiertas : undefined },
              { value: 'notas', label: 'Mis notas', icon: <NotebookPen className="h-3.5 w-3.5" />, count: notas.length > 0 ? notas.length : undefined },
              ...(isCeo ? [{ value: 'equipo' as const, label: 'Equipo', icon: <Users className="h-3.5 w-3.5" />, count: vencidasEquipo > 0 ? vencidasEquipo : undefined }] : []),
            ]}
          />

          {tab === 'tareas' && <TareasTab tareas={tareas} perfiles={perfiles} yo={profile} onAbrir={(id) => ir({ foco: { tipo: 'tarea', id } })} />}
          {tab === 'notas' &&
            (notasQ.isLoading ? (
              <div className="grid place-items-center py-16 text-ink-muted">
                <Spinner className="h-5 w-5" />
              </div>
            ) : (
              <NotasTab notas={notas} onAbrir={(id) => ir({ foco: { tipo: 'nota', id } })} onNueva={() => void nuevaNota()} creando={crearNota.isPending} />
            ))}
          {tab === 'equipo' && isCeo && (
            <EquipoTab tareas={tareas} perfiles={perfiles} yo={profile} onAbrir={(id) => ir({ foco: { tipo: 'tarea', id } })} onAsignar={(personaId) => setFormulario({ modo: 'asignar', personaId })} />
          )}
        </>
      )}

      <TareaDrawer tarea={tarea} onClose={() => ir({ foco: null })} />
      <NotaDrawer nota={nota} onClose={() => ir({ foco: null })} />
      <TareaFormModal
        open={!!formulario}
        modo={formulario?.modo ?? 'personal'}
        personaId={formulario?.personaId}
        onClose={() => setFormulario(null)}
        onCreada={() => ir({ tab: formulario?.modo === 'asignar' ? 'equipo' : 'tareas', foco: null })}
      />
    </div>
  );
}
