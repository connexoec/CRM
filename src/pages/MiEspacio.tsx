import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarRange, ClipboardPlus, Headset, ListTodo, NotebookPen, Plus, Users } from 'lucide-react';
import { Button, Spinner, Tabs } from '@/components/ui';
import { EmptyState, PageHeader } from '@/components/layout/PageHeader';
import { EquipoTab } from '@/features/miEspacio/EquipoTab';
import { NotaDrawer } from '@/features/miEspacio/NotaDrawer';
import { NotasTab } from '@/features/miEspacio/NotasTab';
import { PreparacionTab } from '@/features/preparacion/PreparacionTab';
import { SolicitudDrawer } from '@/features/miEspacio/SolicitudDrawer';
import { SolicitudFormModal } from '@/features/miEspacio/SolicitudFormModal';
import { SolicitudesTab } from '@/features/miEspacio/SolicitudesTab';
import { TareaDrawer } from '@/features/miEspacio/TareaDrawer';
import { TareaFormModal } from '@/features/miEspacio/TareaFormModal';
import { TareasTab } from '@/features/miEspacio/TareasTab';
import { useAuth } from '@/hooks/useAuth';
import { useProfiles, useSolicitudesDisponibles, useTasks } from '@/hooks/useHub';
import { usePlanes } from '@/hooks/usePlanes';
import { useCreateMiNota, useMiEspacio, useMisNotas } from '@/hooks/useMiEspacio';
import { esAsignada, estaAbierta, estaVencida, misTareas } from '@/lib/miEspacio';
import { esSolicitud, estadoSolicitud, misSolicitudes } from '@/lib/solicitudes';

type Tab = 'tareas' | 'notas' | 'solicitudes' | 'preparacion' | 'equipo';
/** Qué se abre en el cajón lateral: solo uno a la vez, y se puede enlazar (`?tab=tareas&tarea=<id>`). */
type Foco = 'tarea' | 'nota' | 'solicitud';

export default function MiEspacio() {
  const { profile, isCeo } = useAuth();
  const [params, setParams] = useSearchParams();
  const { disponible, cargando, faltaMigracion, tareas, yo } = useMiEspacio();
  const { data: perfiles = [] } = useProfiles();
  const notasQ = useMisNotas(disponible);
  const crearNota = useCreateMiNota();
  const [formulario, setFormulario] = useState<{ modo: 'personal' | 'asignar'; personaId?: string } | null>(null);
  const [pidiendo, setPidiendo] = useState(false);

  // «Pedir a Sistemas» (migración 0010): las solicitudes son tareas de Sistemas que creé yo. Quien no tiene permiso en Sistemas solo
  // recibe las suyas (la base lo filtra); quien sí lo tiene recibe todas y aquí se quedan solo las que pidió como solicitud.
  const { data: solicitudesOk = false, isLoading: probandoSolicitudes } = useSolicitudesDisponibles();
  const tareasSistemas = useTasks('SISTEMAS', solicitudesOk);

  const notas = useMemo(() => notasQ.data ?? [], [notasQ.data]);
  const solicitudes = useMemo(() => misSolicitudes(tareasSistemas.data ?? [], yo).filter(esSolicitud), [tareasSistemas.data, yo]);
  const solicitudesAbiertas = solicitudes.filter((t) => estadoSolicitud(t).abierta).length;
  // «Preparación» (migración 0011): el taller de calendarios por área; solo Dirección General. Se muestra aunque falte la migración
  // (la propia pestaña explica qué falta). El número = calendarios que aún no se han enviado.
  const planesQ = usePlanes(isCeo);
  const sinEnviar = (planesQ.data ?? []).filter((p) => p.estado !== 'ENVIADO').length;
  const tabs: Tab[] = [
    ...(['tareas', 'notas'] as Tab[]),
    ...(solicitudesOk ? (['solicitudes'] as Tab[]) : []),
    ...(isCeo ? (['preparacion', 'equipo'] as Tab[]) : []),
  ];
  const tabParam = params.get('tab') as Tab | null;
  const tab: Tab = tabParam && tabs.includes(tabParam) ? tabParam : 'tareas';
  const tareaId = params.get('tarea');
  const notaId = params.get('nota');
  const solicitudId = params.get('solicitud');
  const tarea = useMemo(() => tareas.find((t) => t.id === tareaId) ?? null, [tareas, tareaId]);
  const nota = useMemo(() => notas.find((n) => n.id === notaId) ?? null, [notas, notaId]);
  const solicitud = useMemo(() => solicitudes.find((t) => t.id === solicitudId) ?? null, [solicitudes, solicitudId]);

  const ir = useCallback(
    (cambios: { tab?: Tab; foco?: { tipo: Foco; id: string } | null }) => {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          if (cambios.tab !== undefined) {
            if (cambios.tab === 'tareas') n.delete('tab');
            else n.set('tab', cambios.tab);
            if (cambios.tab !== 'preparacion') n.delete('plan');
          }
          if (cambios.foco !== undefined) {
            n.delete('tarea');
            n.delete('nota');
            n.delete('solicitud');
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
  const solicitudesListas = !probandoSolicitudes && (!solicitudesOk || !tareasSistemas.isLoading);
  useEffect(() => {
    if (!listo || !disponible) return;
    if ((tareaId && !tarea) || (notaId && !nota)) ir({ foco: null });
  }, [listo, disponible, tareaId, tarea, notaId, nota, ir]);
  useEffect(() => {
    if (solicitudId && solicitudesListas && !solicitud) ir({ foco: null });
  }, [solicitudId, solicitudesListas, solicitud, ir]);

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
      {solicitudesOk && (
        <Button variant="secondary" onClick={() => setPidiendo(true)}>
          <Headset className="h-4 w-4" /> Pedir a Sistemas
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
              ...(solicitudesOk ? [{ value: 'solicitudes' as const, label: 'Solicitudes', icon: <Headset className="h-3.5 w-3.5" />, count: solicitudesAbiertas > 0 ? solicitudesAbiertas : undefined }] : []),
              ...(isCeo ? [{ value: 'preparacion' as const, label: 'Preparación', icon: <CalendarRange className="h-3.5 w-3.5" />, count: sinEnviar > 0 ? sinEnviar : undefined }] : []),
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
          {tab === 'solicitudes' &&
            (tareasSistemas.isLoading ? (
              <div className="grid place-items-center py-16 text-ink-muted">
                <Spinner className="h-5 w-5" />
              </div>
            ) : (
              <SolicitudesTab solicitudes={solicitudes} perfiles={perfiles} onAbrir={(id) => ir({ foco: { tipo: 'solicitud', id } })} onNueva={() => setPidiendo(true)} />
            ))}
          {tab === 'preparacion' && isCeo && <PreparacionTab perfiles={perfiles} yo={profile} />}
          {tab === 'equipo' && isCeo && (
            <EquipoTab tareas={tareas} perfiles={perfiles} yo={profile} onAbrir={(id) => ir({ foco: { tipo: 'tarea', id } })} onAsignar={(personaId) => setFormulario({ modo: 'asignar', personaId })} />
          )}
        </>
      )}

      <TareaDrawer tarea={tarea} onClose={() => ir({ foco: null })} />
      <NotaDrawer nota={nota} onClose={() => ir({ foco: null })} />
      <SolicitudDrawer tarea={solicitud} onClose={() => ir({ foco: null })} />
      <SolicitudFormModal open={pidiendo} onClose={() => setPidiendo(false)} onCreada={(id) => ir({ tab: 'solicitudes', foco: { tipo: 'solicitud', id } })} />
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
