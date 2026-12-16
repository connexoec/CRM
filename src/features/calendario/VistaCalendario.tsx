import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, List, Lock, Plus } from 'lucide-react';
import { Button, Modal, Spinner, Tabs } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useCampaigns, useCandidates, useEventAccess, useEvents, useLeads, usePosts, useProfiles, useSysApps, useTasks, useUpdateTask } from '@/hooks/useHub';
import { areasDeCalendario, eventoDeArea, TIPOS_DE_AREA, veCalendarioDeArea } from '@/lib/areasCalendario';
import { puedeCambiarFechas } from '@/lib/permissions';
import { addDays, fmtDay, fmtMonthYear, fmtWeekdayLong, startOfDay, startOfWeek } from '@/lib/format';
import { ROL_LABEL, TIPO_EVENTO_LABEL } from '@/lib/labels';
import { inicioDelPeriodo, RE_PERIODO } from '@/lib/planes';
import { TIPO_EVENTO_STYLE } from '@/lib/styles';
import { notify } from '@/store/uiStore';
import { TIPOS_EVENTO } from '@/types/domain';
import type { AreaPlan, CalendarEvent, TipoEvento } from '@/types/domain';
import { AgendaView } from './AgendaView';
import { buildItems, itemsOnDay, moverTarea, type CalItem } from './calendarModel';
import { EventModal } from './EventModal';
import { MonthView } from './MonthView';
import { WeekView } from './WeekView';

type Vista = 'mes' | 'semana' | 'agenda';

interface VistaCalendarioProps {
  /** El calendario de un área (pestaña dentro de ella). Sin esto es la página «Calendario»: lo propio, o todo para el CEO. */
  area?: AreaPlan;
  /** La página que lo aloja abre lo suyo sin salir del calendario: devuelve `true` si ya lo hizo. */
  onAbrir?: (item: CalItem) => boolean;
  /** Qué hace el clic en un día, en vez de crear un evento (Redes crea una publicación). */
  onCrearDia?: (dia: Date) => void;
}

export function VistaCalendario({ area, onAbrir, onCrearDia }: VistaCalendarioProps) {
  const { can, profile, perms, isCeo } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const verEventos = can('CALENDARIO', 'ver');
  const canCreate = can('CALENDARIO', 'crear');
  const editaDiseno = can('DISENO', 'editar');
  const editaSistemas = can('SISTEMAS', 'editar');
  const editaSeo = can('SEO', 'editar');
  const editaVideos = can('AUDIOVISUAL', 'editar');
  const actualizarTarea = useUpdateTask();

  const propias = useMemo(() => areasDeCalendario(profile, perms), [profile, perms]);
  // Qué áreas entran aquí. Nunca basta con «solo ver» el módulo de otra: ver `lib/areasCalendario.ts`.
  const incluye = (a: AreaPlan) => (area ? area === a && veCalendarioDeArea(profile, perms, a) : propias.includes(a));
  const conDiseno = incluye('DISENO');
  const conVideos = incluye('AUDIOVISUAL');
  const conRedes = incluye('REDES');
  const conMarketing = incluye('MARKETING');
  const conSistemas = incluye('SISTEMAS');
  const conRrhh = incluye('RRHH');
  const conVentas = incluye('VENTAS');
  const conSeo = incluye('SEO');

  const events = useEvents(verEventos);
  const access = useEventAccess(verEventos);
  const tasks = useTasks('DISENO', conDiseno);
  const videos = useTasks('AUDIOVISUAL', conVideos);
  const posts = usePosts(conRedes);
  const campanas = useCampaigns(conMarketing);
  // Quien sigue SEO también lee lo que ese área mandó a Sistemas (la base solo le entrega esas tareas).
  const tareasSistemas = useTasks('SISTEMAS', conSistemas || conSeo);
  const tareasSeo = useTasks('SEO', conSeo);
  const activosSistemas = useSysApps(conSistemas);
  const candidatos = useCandidates(conRrhh);
  const leads = useLeads(conVentas);
  const { data: profiles = [] } = useProfiles();

  const [vista, setVista] = useState<Vista>('mes');
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [capas, setCapas] = useState<Set<TipoEvento>>(() => new Set(TIPOS_EVENTO));

  const [modal, setModal] = useState<{ event: CalendarEvent | null; start?: Date } | null>(null);
  const [diaAbierto, setDiaAbierto] = useState<Date | null>(null);

  const eventos = useMemo(() => {
    const todos = verEventos ? (events.data ?? []) : [];
    if (!area) return todos;
    const roles = new Map(profiles.map((p) => [p.id, p.rol_principal]));
    return todos.filter((e) => eventoDeArea(e, access.data ?? [], area, (id) => roles.get(id)));
  }, [verEventos, events.data, access.data, profiles, area]);

  const items = useMemo(() => {
    // Lo que no entra se descarta aunque ya esté en caché por otra pantalla.
    const diseno = conDiseno ? (tasks.data ?? []) : [];
    const sistemas = conSistemas ? (tareasSistemas.data ?? []) : [];
    const seo = conSeo ? (tareasSeo.data ?? []) : [];
    const audiovisual = conVideos ? (videos.data ?? []) : [];
    // En «Calendario» con ambas áreas ya salen en la capa de Sistemas; no se repiten.
    const envios = conSeo && !conSistemas ? (tareasSistemas.data ?? []).filter((t) => !!t.metadata_json.seo_bloque_id) : [];
    const tareaPorId = new Map([...diseno, ...audiovisual, ...sistemas, ...seo].map((t) => [t.id, t]));
    return buildItems({
      events: eventos,
      tasks: diseno,
      videos: audiovisual,
      posts: conRedes ? (posts.data ?? []) : [],
      campanas: conMarketing ? (campanas.data ?? []) : [],
      tareasSistemas: sistemas,
      activos: conSistemas ? (activosSistemas.data ?? []) : [],
      candidatos: conRrhh ? (candidatos.data ?? []) : [],
      leads: conVentas ? (leads.data ?? []) : [],
      tareasSeo: seo,
      enviosSeo: envios,
      incluirHechas: !!area,
      capas: area ? new Set(TIPOS_EVENTO) : capas,
    }).map((i) => {
      const edita = !i.hecho && ((i.origen === 'tarea' && editaDiseno) || (i.origen === 'tarea-sistemas' && editaSistemas) || (i.origen === 'tarea-seo' && editaSeo) || (i.origen === 'video' && editaVideos));
      const tarea = edita ? tareaPorId.get(i.refId) : undefined;
      // La fecha que manda Dirección General solo la mueve un CEO.
      if (tarea && !puedeCambiarFechas(profile, tarea, profiles)) return { ...i, movible: false, sub: 'Fecha fijada por Dirección General' };
      return { ...i, movible: edita };
    });
  }, [eventos, tasks.data, videos.data, conVideos, editaVideos, posts.data, campanas.data, tareasSistemas.data, tareasSeo.data, activosSistemas.data, candidatos.data, leads.data, conDiseno, conRedes, conMarketing, conSistemas, conRrhh, conVentas, conSeo, area, capas, editaDiseno, editaSistemas, editaSeo, profile, profiles]);

  const hayMovibles = items.some((i) => i.movible);
  const eventById = useMemo(() => new Map(eventos.map((e) => [e.id, e])), [eventos]);

  /** Las capas que se ofrecen: todas al CEO; al resto, las de lo suyo y las que de verdad le llegan. */
  const capasOfrecidas = useMemo(() => {
    if (isCeo) return TIPOS_EVENTO;
    const mias = new Set<TipoEvento>(['GENERAL', ...propias.flatMap((a) => TIPOS_DE_AREA[a]), ...eventos.map((e) => e.tipo_evento)]);
    return TIPOS_EVENTO.filter((t) => mias.has(t));
  }, [isCeo, propias, eventos]);

  // Enlace profundo (p. ej. desde el buscador): ?evento=<id> lleva al mes del evento y abre su ficha. Si ya no existe o no se
  // puede ver, el enlace se limpia solo.
  const eventoId = area ? null : params.get('evento');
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
  const mesParam = area ? null : params.get('mes');
  useEffect(() => {
    if (!mesParam) return;
    if (RE_PERIODO.test(mesParam)) setAnchor(inicioDelPeriodo(mesParam));
    setParams({}, { replace: true });
  }, [mesParam, setParams]);

  function abrir(item: CalItem) {
    if (item.origen === 'evento') {
      const ev = eventById.get(item.refId);
      if (ev) setModal({ event: ev });
      return;
    }
    if (onAbrir?.(item)) return;
    if (item.origen === 'tarea') navigate(`/diseno?tarea=${item.refId}`);
    else if (item.origen === 'video' || item.origen === 'grabacion') navigate(`/audiovisual?tarea=${item.refId}`);
    else if (item.origen === 'campana') navigate(`/marketing?tab=campanas&campana=${item.refId}`);
    else if (item.origen === 'tarea-sistemas') navigate(`/sistemas?tab=tareas&tarea=${item.refId}`);
    else if (item.origen === 'activo') navigate(`/sistemas?tab=aplicaciones&app=${item.refId}`);
    else if (item.origen === 'candidato') navigate(`/rrhh?tab=pipeline&candidato=${item.refId}`);
    else if (item.origen === 'lead') navigate(`/crm?tab=leads&lead=${item.refId}`);
    else if (item.origen === 'tarea-seo') navigate(`/seo?tab=tareas&tarea=${item.refId}`);
    else if (item.origen === 'envio-seo') navigate(`/seo?bloque=${item.refId}`);
    else navigate(`/redes?publicacion=${item.refId}`);
  }

  /** Arrastrar una tarea a otro día cambia su fecha límite (la base vuelve a comprobar el permiso). */
  function reprogramar(item: CalItem, desde: Date, hasta: Date) {
    const lista = item.origen === 'tarea' ? tasks.data : item.origen === 'video' ? videos.data : item.origen === 'tarea-seo' ? tareasSeo.data : tareasSistemas.data;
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

  if (area && !veCalendarioDeArea(profile, perms, area)) return null;

  const loading = events.isLoading || access.isLoading;
  const puedeCrearDia = onCrearDia ? true : canCreate;
  const crearEn = (d: Date) => (onCrearDia ? onCrearDia(d) : setModal({ event: null, start: d }));
  const nuevoEvento = canCreate && (
    <Button variant={area ? 'secondary' : 'primary'} size={area ? 'sm' : 'md'} onClick={() => setModal({ event: null, start: anchor })}>
      <Plus className="h-4 w-4" /> Nuevo evento
    </Button>
  );

  return (
    <div>
      {!area && (
        <PageHeader
          eyebrow={isCeo ? 'Agenda institucional' : 'Tu agenda'}
          title={isCeo ? 'Calendario general' : 'Mi calendario'}
          description={
            isCeo
              ? 'Los calendarios de todas las áreas en una sola agenda. Solo tú los ves todos: usa las capas para mirar uno o cruzar dos.'
              : 'Las tareas y actividades de tu área y lo que es para todo el equipo. Las demás áreas no ven tu calendario ni tú el suyo.'
          }
          actions={nuevoEvento}
        />
      )}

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

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <Tabs
            value={vista}
            onChange={setVista}
            items={[
              { value: 'mes', label: 'Mes', icon: <CalendarDays className="h-3.5 w-3.5" /> },
              { value: 'semana', label: 'Semana', icon: <CalendarRange className="h-3.5 w-3.5" /> },
              { value: 'agenda', label: 'Agenda', icon: <List className="h-3.5 w-3.5" /> },
            ]}
          />
          {area && nuevoEvento}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {area ? (
          <p className="flex items-center gap-2 text-xs text-ink-muted">
            <Lock className="h-3.5 w-3.5" aria-hidden /> Calendario de {ROL_LABEL[area]}: lo ven esa área y Dirección General.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Capas del calendario">
            <span className="eyebrow mr-1">Capas</span>
            {capasOfrecidas.map((t) => {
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
          </div>
        )}
        {/* Arrastrar solo funciona con ratón: en pantallas táctiles la fecha se cambia dentro de la tarea. */}
        {hayMovibles && vista !== 'agenda' && <span className="ml-auto hidden text-xs text-ink-muted md:inline">Arrastra una tarea a otro día para cambiar su fecha.</span>}
      </div>

      {loading ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : vista === 'mes' ? (
        <MonthView anchor={anchor} items={items} canCreate={puedeCrearDia} onCreate={crearEn} onOpen={abrir} onMore={setDiaAbierto} onMover={reprogramar} />
      ) : vista === 'semana' ? (
        <WeekView
          anchor={anchor}
          items={items}
          canCreate={puedeCrearDia}
          onCreate={(d, h) => {
            const s = new Date(d);
            s.setHours(h, 0, 0, 0);
            crearEn(s);
          }}
          onOpen={abrir}
          onMover={reprogramar}
        />
      ) : (
        <AgendaView anchor={anchor} items={items} onOpen={abrir} />
      )}

      <EventModal open={!!modal} onClose={() => setModal(null)} event={modal?.event ?? null} access={access.data ?? []} start={modal?.start} areaInicial={area} />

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
