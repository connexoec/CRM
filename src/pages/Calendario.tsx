import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, List, Plus } from 'lucide-react';
import { Button, Modal, Spinner, Tabs } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useCampaigns, useEventAccess, useEvents, usePosts, useProfiles, useSysApps, useTasks, useUpdateTask } from '@/hooks/useHub';
import { puedeCambiarFechas } from '@/lib/permissions';
import { addDays, fmtDay, fmtMonthYear, fmtWeekdayLong, startOfDay, startOfWeek } from '@/lib/format';
import { TIPO_EVENTO_LABEL } from '@/lib/labels';
import { inicioDelPeriodo, RE_PERIODO } from '@/lib/planes';
import { TIPO_EVENTO_STYLE } from '@/lib/styles';
import { notify } from '@/store/uiStore';
import { TIPOS_EVENTO } from '@/types/domain';
import type { CalendarEvent, TipoEvento } from '@/types/domain';
import { AgendaView } from '@/features/calendario/AgendaView';
import { buildItems, itemsOnDay, moverTarea, type CalItem } from '@/features/calendario/calendarModel';
import { EventModal } from '@/features/calendario/EventModal';
import { MonthView } from '@/features/calendario/MonthView';
import { WeekView } from '@/features/calendario/WeekView';

type Vista = 'mes' | 'semana' | 'agenda';

export default function Calendario() {
  const { can, profile } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const verDiseno = can('DISENO', 'ver');
  const verRedes = can('REDES_SOCIALES', 'ver');
  const verMarketing = can('MARKETING', 'ver');
  const verSistemas = can('SISTEMAS', 'ver');
  const canCreate = can('CALENDARIO', 'crear');
  const editaDiseno = can('DISENO', 'editar');
  const editaSistemas = can('SISTEMAS', 'editar');
  const actualizarTarea = useUpdateTask();

  const events = useEvents();
  const access = useEventAccess();
  const tasks = useTasks('DISENO', verDiseno);
  const posts = usePosts(verRedes);
  const campanas = useCampaigns(verMarketing);
  const tareasSistemas = useTasks('SISTEMAS', verSistemas);
  const activosSistemas = useSysApps(verSistemas);
  const { data: profiles = [] } = useProfiles();

  const [vista, setVista] = useState<Vista>('mes');
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [capas, setCapas] = useState<Set<TipoEvento>>(() => new Set(TIPOS_EVENTO));

  const [modal, setModal] = useState<{ event: CalendarEvent | null; start?: Date } | null>(null);
  const [diaAbierto, setDiaAbierto] = useState<Date | null>(null);

  const items = useMemo(() => {
    const tareaPorId = new Map([...(tasks.data ?? []), ...(tareasSistemas.data ?? [])].map((t) => [t.id, t]));
    return buildItems({
      events: events.data ?? [],
      tasks: tasks.data ?? [],
      posts: posts.data ?? [],
      campanas: campanas.data ?? [],
      tareasSistemas: tareasSistemas.data ?? [],
      activos: activosSistemas.data ?? [],
      capas,
    }).map((i) => {
      const edita = (i.origen === 'tarea' && editaDiseno) || (i.origen === 'tarea-sistemas' && editaSistemas);
      const tarea = edita ? tareaPorId.get(i.refId) : undefined;
      // La fecha que manda Dirección General solo la mueve un CEO.
      if (tarea && !puedeCambiarFechas(profile, tarea, profiles)) return { ...i, movible: false, sub: 'Fecha fijada por Dirección General' };
      return { ...i, movible: edita };
    });
  }, [events.data, tasks.data, posts.data, campanas.data, tareasSistemas.data, activosSistemas.data, capas, editaDiseno, editaSistemas, profile, profiles]);

  const hayMovibles = items.some((i) => i.movible);

  const eventById = useMemo(() => new Map((events.data ?? []).map((e) => [e.id, e])), [events.data]);

  // Enlace profundo (p. ej. desde el buscador): ?evento=<id> lleva al mes del evento y abre su ficha. Si ya no existe o no se
  // puede ver, el enlace se limpia solo.
  const eventoId = params.get('evento');
  useEffect(() => {
    if (!eventoId || events.isLoading) return;
    const ev = eventById.get(eventoId);
    if (ev) {
      const ini = new Date(ev.fecha_inicio);
      setAnchor(new Date(ini.getFullYear(), ini.getMonth(), 1));
      setModal({ event: ev });
    }
    setParams({}, { replace: true });
  }, [eventoId, events.isLoading, eventById, setParams]);

  // Enlace profundo del aviso «Se ha cargado un calendario»: ?mes=YYYY-MM lleva a ese mes. Un valor raro se ignora y se limpia.
  const mesParam = params.get('mes');
  useEffect(() => {
    if (!mesParam) return;
    if (RE_PERIODO.test(mesParam)) setAnchor(inicioDelPeriodo(mesParam));
    setParams({}, { replace: true });
  }, [mesParam, setParams]);

  function abrir(item: CalItem) {
    if (item.origen === 'evento') {
      const ev = eventById.get(item.refId);
      if (ev) setModal({ event: ev });
    } else if (item.origen === 'tarea') {
      navigate(`/diseno?tarea=${item.refId}`);
    } else if (item.origen === 'campana') {
      navigate(`/marketing?tab=campanas&campana=${item.refId}`);
    } else if (item.origen === 'tarea-sistemas') {
      navigate(`/sistemas?tab=tareas&tarea=${item.refId}`);
    } else if (item.origen === 'activo') {
      navigate(`/sistemas?tab=aplicaciones&app=${item.refId}`);
    } else {
      navigate(`/redes?publicacion=${item.refId}`);
    }
  }

  /** Arrastrar una tarea a otro día cambia su fecha límite (la base vuelve a comprobar el permiso). */
  function reprogramar(item: CalItem, desde: Date, hasta: Date) {
    const lista = item.origen === 'tarea' ? tasks.data : tareasSistemas.data;
    const tarea = lista?.find((t) => t.id === item.refId);
    const patch = tarea ? moverTarea(tarea, desde, hasta) : null;
    if (!tarea || !patch) return;
    actualizarTarea.mutate({ id: tarea.id, patch }, { onSuccess: () => notify(`«${tarea.titulo}» ahora vence el ${fmtDay(new Date(patch.fecha_limite))}.`, 'success') });
  }

  function mover(dir: -1 | 1) {
    setAnchor((a) => {
      if (vista === 'semana') return addDays(a, dir * 7);
      return new Date(a.getFullYear(), a.getMonth() + dir, 1);
    });
  }

  const etiqueta =
    vista === 'semana'
      ? (() => {
          const ini = startOfWeek(anchor);
          const fin = addDays(ini, 6);
          return `${fmtDay(ini)} – ${fmtDay(fin)} ${fin.getFullYear()}`;
        })()
      : fmtMonthYear(anchor);

  const loading = events.isLoading || access.isLoading;

  return (
    <div>
      <PageHeader
        eyebrow="Agenda institucional"
        title="Calendario general"
        description="Eventos, entregas de Diseño, publicaciones, campañas y tareas de Sistemas en una sola agenda. Cada quien ve solo lo que tiene permitido."
        actions={
          canCreate && (
            <Button onClick={() => setModal({ event: null, start: anchor })}>
              <Plus className="h-4 w-4" /> Nuevo evento
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => setAnchor(startOfDay(new Date()))}>
            Hoy
          </Button>
          <button onClick={() => mover(-1)} className="rounded-md border border-line-strong p-1.5 text-ink-secondary transition-colors hover:border-accent/45 hover:text-ink-primary" aria-label="Anterior">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button onClick={() => mover(1)} className="rounded-md border border-line-strong p-1.5 text-ink-secondary transition-colors hover:border-accent/45 hover:text-ink-primary" aria-label="Siguiente">
            <ChevronRight className="h-4 w-4" />
          </button>
          <h2 className="ml-2 min-w-[150px] font-heading text-[18px] font-semibold text-ink-primary">{etiqueta}</h2>
        </div>

        <Tabs
          className="sm:ml-auto"
          value={vista}
          onChange={setVista}
          items={[
            { value: 'mes', label: 'Mes', icon: <CalendarDays className="h-3.5 w-3.5" /> },
            { value: 'semana', label: 'Semana', icon: <CalendarRange className="h-3.5 w-3.5" /> },
            { value: 'agenda', label: 'Agenda', icon: <List className="h-3.5 w-3.5" /> },
          ]}
        />
      </div>

      {/* Capas */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Capas del calendario">
        <span className="eyebrow mr-1">Capas</span>
        {TIPOS_EVENTO.map((t) => {
          const on = capas.has(t);
          const s = TIPO_EVENTO_STYLE[t];
          return (
            <button
              key={t}
              onClick={() =>
                setCapas((c) => {
                  const n = new Set(c);
                  if (n.has(t)) n.delete(t);
                  else n.add(t);
                  return n;
                })
              }
              aria-pressed={on}
              className={`inline-flex h-7 items-center gap-2 rounded-md border px-2.5 text-[12px] font-medium transition-colors ${
                on ? 'border-line-strong bg-surface-elevated text-ink-primary' : 'border-line text-ink-muted hover:text-ink-secondary'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${on ? s.dot : 'bg-ink-muted/40'}`} />
              {TIPO_EVENTO_LABEL[t]}
            </button>
          );
        })}
        {/* Arrastrar solo funciona con ratón: en pantallas táctiles la fecha se cambia dentro de la tarea. */}
        {hayMovibles && vista !== 'agenda' && <span className="ml-auto hidden text-xs text-ink-muted md:inline">Arrastra una tarea a otro día para cambiar su fecha.</span>}
      </div>

      {loading ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : vista === 'mes' ? (
        <MonthView
          anchor={anchor}
          items={items}
          canCreate={canCreate}
          onCreate={(d) => setModal({ event: null, start: d })}
          onOpen={abrir}
          onMore={setDiaAbierto}
          onMover={reprogramar}
        />
      ) : vista === 'semana' ? (
        <WeekView
          anchor={anchor}
          items={items}
          canCreate={canCreate}
          onCreate={(d, h) => {
            const s = new Date(d);
            s.setHours(h, 0, 0, 0);
            setModal({ event: null, start: s });
          }}
          onOpen={abrir}
          onMover={reprogramar}
        />
      ) : (
        <AgendaView anchor={anchor} items={items} onOpen={abrir} />
      )}

      <EventModal
        open={!!modal}
        onClose={() => setModal(null)}
        event={modal?.event ?? null}
        access={access.data ?? []}
        start={modal?.start}
      />

      {/* Todos los elementos de un día («+N más») */}
      <Modal open={!!diaAbierto} onClose={() => setDiaAbierto(null)} title={diaAbierto ? fmtWeekdayLong(diaAbierto) : ''} size="md">
        <ul className="space-y-1.5">
          {diaAbierto &&
            itemsOnDay(items, diaAbierto).map((it) => (
              <li key={it.key}>
                <button
                  onClick={() => {
                    setDiaAbierto(null);
                    abrir(it);
                  }}
                  className={`flex w-full items-center gap-3 rounded-md border-l-[3px] bg-veil/[0.05] px-3 py-2.5 text-left transition-colors hover:bg-veil/[0.1] ${TIPO_EVENTO_STYLE[it.tipo].bar}`}
                >
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink-primary">{it.titulo}</span>
                  <span className={`shrink-0 rounded-sm border px-1.5 py-px text-[10.5px] ${TIPO_EVENTO_STYLE[it.tipo].chip}`}>{TIPO_EVENTO_LABEL[it.tipo]}</span>
                </button>
              </li>
            ))}
        </ul>
      </Modal>
    </div>
  );
}
