import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, CalendarDays, KanbanSquare, ListTodo, NotebookPen, SearchCheck } from 'lucide-react';
import { Spinner, Tabs } from '@/components/ui';
import { EmptyState, PageHeader } from '@/components/layout/PageHeader';
import { VistaCalendario } from '@/features/calendario/VistaCalendario';
import { WikiDocs } from '@/features/diseno/BrandWiki';
import { BloqueDrawer } from '@/features/seo/BloqueDrawer';
import { EnviarModal } from '@/features/seo/EnviarModal';
import { PlanSeo } from '@/features/seo/PlanSeo';
import { NuevaTareaSeo, TareaSeoDrawer } from '@/features/seo/TareaSeo';
import { TareasSeoTab } from '@/features/seo/TareasSeoTab';
import { useAuth } from '@/hooks/useAuth';
import { useTasks } from '@/hooks/useHub';
import { useSeoBloques, useSeoDisponible } from '@/hooks/useSeo';
import { veCalendarioDeArea } from '@/lib/areasCalendario';
import type { SeoBloque, Task } from '@/types/domain';

type Tab = 'plan' | 'tareas' | 'calendario' | 'guia';
const TABS: Tab[] = ['plan', 'tareas', 'calendario', 'guia'];

export default function Seo() {
  const { can, profile, perms } = useAuth();
  const conCalendario = veCalendarioDeArea(profile, perms, 'SEO');
  const disponible = useSeoDisponible();
  const activo = disponible.data === true;
  const bloquesQ = useSeoBloques(activo);
  const tareasQ = useTasks('SEO', activo);
  // Lo enviado desde el plan vive en el tablero de Sistemas; de ahí solo interesa lo que salió de SEO.
  const sistemasQ = useTasks('SISTEMAS', activo);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const bloques = bloquesQ.data ?? [];
  const tareas = tareasQ.data ?? [];
  const envios = (sistemasQ.data ?? []).filter((t) => !!t.metadata_json.seo_bloque_id);
  const tareaDe = (b: SeoBloque): Task | null => (b.task_id ? (envios.find((t) => t.id === b.task_id) ?? null) : null);
  const cargando = disponible.isLoading || (activo && (bloquesQ.isLoading || tareasQ.isLoading || sistemasQ.isLoading));

  const tabParam = params.get('tab') as Tab | null;
  const tab: Tab = tabParam && TABS.includes(tabParam) ? tabParam : 'plan';
  const bloqueId = params.get('bloque');
  const tareaId = params.get('tarea');
  const envioId = params.get('envio');
  const bloque = bloques.find((b) => b.id === bloqueId) ?? null;
  const tarea = tareas.find((t) => t.id === tareaId) ?? null;

  const [enviando, setEnviando] = useState<SeoBloque | null>(null);
  const [nueva, setNueva] = useState(false);

  const ir = useCallback(
    (cambios: { tab?: Tab; bloque?: string | null; tarea?: string | null }) => {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          if (cambios.tab !== undefined) {
            if (cambios.tab === 'plan') n.delete('tab');
            else n.set('tab', cambios.tab);
          }
          // Un solo cajón a la vez.
          if (cambios.bloque !== undefined || cambios.tarea !== undefined) {
            n.delete('envio');
            n.delete('bloque');
            n.delete('tarea');
            if (cambios.bloque) n.set('bloque', cambios.bloque);
            if (cambios.tarea) n.set('tarea', cambios.tarea);
          }
          return n;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // Un enlace a algo que ya no existe se limpia solo.
  useEffect(() => {
    if (cargando || !activo) return;
    if ((bloqueId && !bloque) || (tareaId && !tarea)) ir({ bloque: null, tarea: null });
  }, [cargando, activo, bloqueId, bloque, tareaId, tarea, ir]);

  // Un aviso de la campana sobre una tarea de Sistemas: si salió del plan, abre su trabajo; si no, es una solicitud suya.
  const sistemasData = sistemasQ.data;
  useEffect(() => {
    if (!envioId || cargando || !activo || !sistemasData) return;
    const bloqueDeEnvio = sistemasData.find((t) => t.id === envioId)?.metadata_json.seo_bloque_id;
    if (bloqueDeEnvio) ir({ bloque: bloqueDeEnvio });
    else navigate(`/mi-espacio?tab=solicitudes&solicitud=${envioId}`, { replace: true });
  }, [envioId, cargando, activo, sistemasData, ir, navigate]);

  const abrirBloque = (id: string) => ir({ bloque: id });
  const abrirTarea = (id: string) => ir({ tarea: id });
  const cerrar = () => ir({ bloque: null, tarea: null });

  return (
    <div>
      <PageHeader
        eyebrow="Posicionamiento"
        title="SEO"
        description="El plan de posicionamiento de la web: anota cada trabajo con todo lo que necesita y envíalo a Sistemas con fecha."
        actions={
          <Link to="/mi-espacio?tab=notas" className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong px-3 text-[13px] font-medium text-ink-secondary transition-colors hover:border-accent/45 hover:text-ink-primary">
            <NotebookPen className="h-3.5 w-3.5" aria-hidden /> Mis notas
          </Link>
        }
      />

      {cargando ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : !activo ? (
        <EmptyState icon={<SearchCheck className="h-5 w-5" />} title="Falta activar SEO en la base de datos" hint="Hay que aplicar la migración 0022 en Supabase. El resto del Hub sigue funcionando igual." />
      ) : (
        <>
          <Tabs
            className="mb-5"
            value={tab}
            onChange={(t) => ir({ tab: t })}
            items={[
              { value: 'plan', label: 'Plan de trabajo', icon: <ListTodo className="h-3.5 w-3.5" /> },
              { value: 'tareas', label: 'Tareas', icon: <KanbanSquare className="h-3.5 w-3.5" /> },
              ...(conCalendario ? [{ value: 'calendario' as const, label: 'Calendario', icon: <CalendarDays className="h-3.5 w-3.5" /> }] : []),
              { value: 'guia', label: 'Notas y guía', icon: <BookOpen className="h-3.5 w-3.5" /> },
            ]}
          />

          {tab === 'plan' && <PlanSeo bloques={bloques} tareaDe={tareaDe} onAbrir={abrirBloque} puedeCrear={can('SEO', 'crear')} />}
          {tab === 'tareas' && (
            <TareasSeoTab
              tareas={tareas}
              envios={envios}
              onAbrir={abrirTarea}
              onAbrirEnvio={(t) => {
                const id = t.metadata_json.seo_bloque_id;
                if (id && bloques.some((b) => b.id === id)) abrirBloque(id);
              }}
              onNueva={() => setNueva(true)}
              onIrAlPlan={() => ir({ tab: 'plan' })}
            />
          )}
          {tab === 'calendario' && (
            <VistaCalendario
              area="SEO"
              onAbrir={(i) => {
                if (i.origen === 'tarea-seo') abrirTarea(i.refId);
                else if (i.origen === 'envio-seo') abrirBloque(i.refId);
                else return false;
                return true;
              }}
            />
          )}
          {tab === 'guia' && <WikiDocs area="SEO" titulo="Notas del área SEO" vacio="Todavía no hay documentos en la guía de SEO." />}
        </>
      )}

      <BloqueDrawer bloque={bloque} tarea={bloque ? tareaDe(bloque) : null} bloques={bloques} onClose={cerrar} onEnviar={setEnviando} onAbrir={abrirBloque} />
      <EnviarModal bloque={enviando} onClose={() => setEnviando(null)} onEnviado={() => setEnviando(null)} />
      <TareaSeoDrawer task={tarea} onClose={cerrar} />
      <NuevaTareaSeo open={nueva} onClose={() => setNueva(false)} onCreada={(t) => abrirTarea(t.id)} />
    </div>
  );
}
