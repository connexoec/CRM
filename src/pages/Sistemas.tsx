import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Bug, CalendarDays, KanbanSquare, LayoutDashboard, Server } from 'lucide-react';
import { Spinner, Tabs } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { WikiDocs } from '@/features/diseno/BrandWiki';
import { EventModal } from '@/features/calendario/EventModal';
import { VistaCalendario } from '@/features/calendario/VistaCalendario';
import { ActivoDrawer } from '@/features/sistemas/ActivoDrawer';
import { ActivoFormModal } from '@/features/sistemas/ActivoFormModal';
import { ActivosTab } from '@/features/sistemas/ActivosTab';
import type { TabSistemas } from '@/features/sistemas/alertas';
import { ErrorDrawer } from '@/features/sistemas/ErrorDrawer';
import { ErroresTab } from '@/features/sistemas/ErroresTab';
import { ResumenTab } from '@/features/sistemas/ResumenTab';
import { TareaDrawer } from '@/features/sistemas/TareaDrawer';
import { TareaFormModal } from '@/features/sistemas/TareaForm';
import { TareasTab } from '@/features/sistemas/TareasTab';
import { useAuth } from '@/hooks/useAuth';
import { useEvents, useProfiles, useSysApps, useSysErrors, useTasks } from '@/hooks/useHub';
import { veCalendarioDeArea } from '@/lib/areasCalendario';
import { addDays } from '@/lib/format';
import { contarSinAtender, tareaHecha, tareaVencida } from '@/lib/sistemas';
import type { SysApp } from '@/types/domain';

const TABS: TabSistemas[] = ['resumen', 'errores', 'tareas', 'calendario', 'aplicaciones', 'guia'];
/** Qué se abre en el cajón lateral: solo uno a la vez, y se puede enlazar (`?tab=errores&error=<id>`). */
type Foco = 'error' | 'tarea' | 'app';

export default function Sistemas() {
  const { can, profile, perms } = useAuth();
  const conCalendarioArea = veCalendarioDeArea(profile, perms, 'SISTEMAS');
  const [params, setParams] = useSearchParams();
  const apps = useSysApps(true);
  const errores = useSysErrors(true);
  const tareasQ = useTasks('SISTEMAS');
  const { data: profiles = [] } = useProfiles();
  const verCalendario = can('CALENDARIO', 'ver');
  const { data: calendario = [] } = useEvents(verCalendario);

  const activos = apps.data ?? [];
  const listaErrores = errores.data ?? [];
  const tareas = tareasQ.data ?? [];
  const cargando = apps.isLoading || errores.isLoading || tareasQ.isLoading;

  const tabParam = params.get('tab') as TabSistemas | null;
  const tab: TabSistemas = tabParam && TABS.includes(tabParam) ? tabParam : 'resumen';
  const errorId = params.get('error');
  const tareaId = params.get('tarea');
  const appId = params.get('app');

  const error = useMemo(() => listaErrores.find((e) => e.id === errorId) ?? null, [listaErrores, errorId]);
  const tarea = useMemo(() => tareas.find((t) => t.id === tareaId) ?? null, [tareas, tareaId]);
  const app = useMemo(() => activos.find((a) => a.id === appId) ?? null, [activos, appId]);

  const [formApp, setFormApp] = useState<{ app: SysApp | null } | null>(null);
  const [tareaDeApp, setTareaDeApp] = useState<SysApp | null>(null);
  const [mantenimiento, setMantenimiento] = useState(false);

  const ir = useCallback(
    (cambios: { tab?: TabSistemas; foco?: { tipo: Foco; id: string } | null }) => {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          if (cambios.tab !== undefined) {
            if (cambios.tab === 'resumen') n.delete('tab');
            else n.set('tab', cambios.tab);
          }
          if (cambios.foco !== undefined) {
            n.delete('error');
            n.delete('tarea');
            n.delete('app');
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
  useEffect(() => {
    if (cargando) return;
    if ((errorId && !error) || (tareaId && !tarea) || (appId && !app)) ir({ foco: null });
  }, [cargando, errorId, error, tareaId, tarea, appId, app, ir]);

  const abrirError = (id: string) => ir({ foco: { tipo: 'error', id } });
  const abrirTarea = (id: string) => ir({ foco: { tipo: 'tarea', id } });
  const abrirApp = (id: string) => ir({ foco: { tipo: 'app', id } });
  const cerrar = () => ir({ foco: null });

  const sinAtender = contarSinAtender(listaErrores);
  const vencidas = tareas.filter((t) => !tareaHecha(t) && tareaVencida(t)).length;

  // Mañana a las 10:00 para «Programar mantenimiento».
  const inicioMantenimiento = useMemo(() => {
    const d = addDays(new Date(), 1);
    d.setHours(10, 0, 0, 0);
    return d;
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Tecnología"
        title="Sistemas"
        description="Las aplicaciones y servicios de Connexo, los errores que reportan en tiempo real y las tareas del equipo de Sistemas, todo con fechas en el Calendario general."
      />

      <Tabs
        className="mb-5"
        value={tab}
        onChange={(t) => ir({ tab: t })}
        items={[
          { value: 'resumen', label: 'Resumen', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
          { value: 'errores', label: 'Errores', icon: <Bug className="h-3.5 w-3.5" />, count: sinAtender > 0 ? sinAtender : undefined },
          { value: 'tareas', label: 'Tareas', icon: <KanbanSquare className="h-3.5 w-3.5" />, count: vencidas > 0 ? vencidas : undefined },
          ...(conCalendarioArea ? [{ value: 'calendario' as const, label: 'Calendario', icon: <CalendarDays className="h-3.5 w-3.5" /> }] : []),
          { value: 'aplicaciones', label: 'Aplicaciones', icon: <Server className="h-3.5 w-3.5" /> },
          { value: 'guia', label: 'Guía', icon: <BookOpen className="h-3.5 w-3.5" /> },
        ]}
      />

      {cargando ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <>
          {tab === 'resumen' && (
            <ResumenTab
              activos={activos}
              errores={listaErrores}
              tareas={tareas}
              eventos={verCalendario ? calendario : null}
              puedeProgramar={can('CALENDARIO', 'crear')}
              onAbrirError={abrirError}
              onAbrirActivo={abrirApp}
              onAbrirTarea={abrirTarea}
              onIrA={(t) => ir({ tab: t })}
              onProgramar={() => setMantenimiento(true)}
            />
          )}
          {tab === 'errores' && <ErroresTab errores={listaErrores} activos={activos} onAbrir={abrirError} />}
          {tab === 'tareas' && <TareasTab tareas={tareas} activos={activos} onAbrir={abrirTarea} />}
          {tab === 'calendario' && (
            <VistaCalendario
              area="SISTEMAS"
              onAbrir={(i) => {
                if (i.origen === 'tarea-sistemas') abrirTarea(i.refId);
                else if (i.origen === 'activo') abrirApp(i.refId);
                else return false;
                return true;
              }}
            />
          )}
          {tab === 'aplicaciones' && <ActivosTab activos={activos} errores={listaErrores} profiles={profiles} onAbrir={abrirApp} onNueva={() => setFormApp({ app: null })} />}
          {tab === 'guia' && <WikiDocs area="SISTEMAS" titulo="Guía de Sistemas" vacio="Todavía no hay documentos en la guía de Sistemas." />}
        </>
      )}

      <ErrorDrawer error={error} activos={activos} profiles={profiles} tareas={tareas} onClose={cerrar} onAbrirTarea={abrirTarea} onAbrirActivo={abrirApp} />
      <TareaDrawer task={tarea} activos={activos} errores={listaErrores} onClose={cerrar} onAbrirError={abrirError} onAbrirActivo={abrirApp} />
      <ActivoDrawer
        app={app}
        errores={listaErrores}
        tareas={tareas}
        profiles={profiles}
        onClose={cerrar}
        onEditar={(a) => setFormApp({ app: a })}
        onNuevaTarea={(a) => setTareaDeApp(a)}
        onAbrirError={abrirError}
        onAbrirTarea={abrirTarea}
      />

      <ActivoFormModal open={!!formApp} app={formApp?.app ?? null} profiles={profiles} onClose={() => setFormApp(null)} onGuardada={(a, creada) => creada && ir({ tab: 'aplicaciones', foco: { tipo: 'app', id: a.id } })} />

      <TareaFormModal
        open={!!tareaDeApp}
        onClose={() => setTareaDeApp(null)}
        profiles={profiles}
        activos={activos}
        inicial={{ activo_id: tareaDeApp?.id ?? '' }}
        onCreada={(t) => ir({ tab: 'tareas', foco: { tipo: 'tarea', id: t.id } })}
      />

      <EventModal open={mantenimiento} onClose={() => setMantenimiento(false)} event={null} access={[]} start={inicioMantenimiento} tipoInicial="SISTEMAS" tituloInicial="Ventana de mantenimiento" />
    </div>
  );
}
