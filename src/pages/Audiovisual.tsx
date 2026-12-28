import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, CalendarDays, Clapperboard, KanbanSquare, Lightbulb, List, Plus, Search, Video } from 'lucide-react';
import { Button, Input, Select, Spinner, Tabs } from '@/components/ui';
import { EmptyState, PageHeader } from '@/components/layout/PageHeader';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { useAuth } from '@/hooks/useAuth';
import { useAudiovisualDisponible, useCreateTask, useProfiles, useTasks, useUpdateTask } from '@/hooks/useHub';
import { veCalendarioDeArea } from '@/lib/areasCalendario';
import { cambioDeEtapa, enviadoARedes, esIdea, motivoNoEnviable, proximasGrabaciones, resumenAudiovisual, sinIdeas, videoDe } from '@/lib/audiovisual';
import { PRIORIDAD_LABEL, TIPO_VIDEO_LABEL, VOZ_VIDEO_LABEL } from '@/lib/labels';
import { cambiaAprobacion, isCeo, tieneRol } from '@/lib/permissions';
import { alMoverDireccion, avisoSigueVencida } from '@/lib/vencidas';
import { notify } from '@/store/uiStore';
import { PRIORIDADES, TIPOS_VIDEO, VOCES_VIDEO } from '@/types/domain';
import type { EtapaVideo, Prioridad } from '@/types/domain';
import { WikiDocs } from '@/features/diseno/BrandWiki';
import { VistaCalendario } from '@/features/calendario/VistaCalendario';
import { EnviarModal } from '@/features/audiovisual/EnviarModal';
import { GrabacionesTab } from '@/features/audiovisual/GrabacionesTab';
import { IdeasTab } from '@/features/audiovisual/IdeasTab';
import { VideoBoard } from '@/features/audiovisual/VideoBoard';
import { VideoDrawer } from '@/features/audiovisual/VideoDrawer';
import { VIDEO_VACIO, valuesToVideoTask } from '@/features/audiovisual/VideoForm';
import { VideoFormModal } from '@/features/audiovisual/VideoFormModal';
import { VideoTable } from '@/features/audiovisual/VideoTable';

const VISTAS = ['tablero', 'lista', 'ideas', 'grabaciones', 'calendario', 'guia'] as const;
type Vista = (typeof VISTAS)[number];

/** Los filtros guardables de esta pantalla, sin filtrar (la búsqueda de texto no se guarda). */
const VISTA_BASE = { quien: 'todos', prio: 'todas', tipo: 'todos', voz: 'todas' };

export default function Audiovisual() {
  const { can, profile, perms } = useAuth();
  const verCalendario = veCalendarioDeArea(profile, perms, 'AUDIOVISUAL');
  const [params, setParams] = useSearchParams();
  const disponible = useAudiovisualDisponible();
  const { data: tasks = [], isLoading } = useTasks('AUDIOVISUAL', disponible.data !== false);
  const { data: profilesList = [] } = useProfiles();
  const create = useCreateTask();
  const update = useUpdateTask();

  const pedida = params.get('tab');
  const vista: Vista = (VISTAS as readonly string[]).includes(pedida ?? '') && (pedida !== 'calendario' || verCalendario) ? (pedida as Vista) : 'tablero';
  const [q, setQ] = useState('');
  const [quien, setQuien] = useState('todos'); // todos | mios | sin | <userId>
  const [prio, setPrio] = useState('todas');
  const [tipo, setTipo] = useState('todos');
  const [voz, setVoz] = useState('todas');
  const [nuevo, setNuevo] = useState(false);
  const [enviarId, setEnviarId] = useState<string | null>(null);

  const profiles = useMemo(() => new Map(profilesList.map((p) => [p.id, p])), [profilesList]);
  const canCreate = can('AUDIOVISUAL', 'crear');
  const canEdit = can('AUDIOVISUAL', 'editar');

  const filtradas = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return tasks.filter((t) => {
      const v = videoDe(t);
      if (prio !== 'todas' && t.prioridad !== prio) return false;
      if (tipo !== 'todos' && v.tipo !== tipo) return false;
      if (voz !== 'todas' && v.voz !== voz) return false;
      if (quien === 'mios' && t.asignado_a !== profile?.id) return false;
      if (quien === 'sin' && t.asignado_a) return false;
      if (quien !== 'todos' && quien !== 'mios' && quien !== 'sin' && t.asignado_a !== quien) return false;
      if (needle) {
        const hay = `${t.titulo} ${t.descripcion ?? ''} ${t.etiquetas.join(' ')} ${v.guion ?? ''} ${v.persona ?? ''} ${v.grabacion_lugar ?? ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [tasks, q, quien, prio, tipo, voz, profile?.id]);

  const produccion = useMemo(() => sinIdeas(filtradas), [filtradas]);
  const ideas = useMemo(() => filtradas.filter(esIdea).sort((a, b) => b.creado_en.localeCompare(a.creado_en)), [filtradas]);
  const resumen = useMemo(() => resumenAudiovisual(tasks), [tasks]);
  const grabaciones = useMemo(() => proximasGrabaciones(tasks).length, [tasks]);

  const abierta = tasks.find((t) => t.id === params.get('tarea')) ?? null;
  const conTab = (extra: Record<string, string> = {}) => ({ ...(vista === 'tablero' ? {} : { tab: vista }), ...extra });
  const abrir = (id: string) => setParams(conTab({ tarea: id }), { replace: false });
  const cerrar = () => setParams(conTab(), { replace: true });
  const irA = (v: Vista) => setParams(v === 'tablero' ? {} : { tab: v }, { replace: true });

  function mover(id: string, etapa: EtapaVideo) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    if (etapa === 'EN_REDES') {
      const motivo = enviadoARedes(t) ? 'Este video ya se envió a Redes.' : motivoNoEnviable(t);
      if (motivo) notify(motivo, 'info');
      else setEnviarId(id);
      return;
    }
    const cambio = cambioDeEtapa(t, etapa);
    if (!cambio.ok) {
      notify(cambio.error, 'info');
      return;
    }
    // Sin cambio de etapa (`patch: null`) solo queda algo que guardar si Dirección la está sacando de «Tareas vencidas».
    const patch = alMoverDireccion(t, cambio.patch ?? {}, isCeo(profile));
    const sigueVencida = avisoSigueVencida(t, patch.estado ?? t.estado, isCeo(profile));
    if (!isCeo(profile) && cambiaAprobacion(t, { area: t.area, estado: patch.estado ?? t.estado })) {
      notify(
        etapa === 'APROBADO'
          ? 'Aprobar le toca a Dirección General. Pásalo a «En revisión» y le llega el aviso.'
          : 'Ya está aprobado: solo Dirección General puede cambiar su etapa.',
        'info',
      );
      return;
    }
    if (Object.keys(patch).length > 0) update.mutate({ id, patch });
    if (sigueVencida) notify(sigueVencida, 'info');
    if (etapa === 'AJUSTES' && cambio.patch) {
      notify('Registra las observaciones en los comentarios del video.', 'info');
      abrir(id);
    }
  }

  const equipo = profilesList.filter((p) => p.activo && (tieneRol(p, 'AUDIOVISUAL') || p.rol_principal === 'CEO'));
  const hayFiltros = !!q || quien !== 'todos' || prio !== 'todas' || tipo !== 'todos' || voz !== 'todas';
  const opcionesVista = {
    quien: ['todos', 'mios', 'sin', ...equipo.map((p) => p.id)],
    prio: ['todas', ...PRIORIDADES],
    tipo: ['todos', ...TIPOS_VIDEO],
    voz: ['todas', ...VOCES_VIDEO],
  };

  const encabezado = (
    <PageHeader
      eyebrow="Producción de video"
      title="Audiovisual"
      description="Reels, testimonios e historias: de la idea al guion, la grabación, la edición, la aprobación y el envío a Redes."
      actions={
        canCreate &&
        disponible.data !== false && (
          <Button onClick={() => setNuevo(true)}>
            <Plus className="h-4 w-4" /> Nuevo video
          </Button>
        )
      }
    />
  );

  if (disponible.data === false) {
    return (
      <div>
        {encabezado}
        <EmptyState icon={<Video className="h-5 w-5" />} title="Falta activar Audiovisual en la base de datos" hint="Hay que aplicar la migración 0025. El resto del Hub funciona con normalidad." />
      </div>
    );
  }

  return (
    <div>
      {encabezado}

      <dl className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ['En producción', resumen.enCurso, ''],
            ['Esperan aprobación', resumen.porEtapa.REVISION, resumen.porEtapa.REVISION ? 'text-violet' : ''],
            ['Listos para Redes', resumen.porEnviar, resumen.porEnviar ? 'text-success' : ''],
            ['Entregas vencidas', resumen.vencidos, resumen.vencidos ? 'text-danger' : ''],
          ] as const
        ).map(([nombre, cifra, tono]) => (
          <div key={nombre} className="glass-panel rounded-lg px-4 py-3">
            <dt className="eyebrow">{nombre}</dt>
            <dd className={`num mt-1 text-[22px] font-semibold ${tono || 'text-ink-primary'}`}>{cifra}</dd>
          </div>
        ))}
      </dl>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Tabs
          value={vista}
          onChange={irA}
          items={[
            { value: 'tablero', label: 'Tablero', icon: <KanbanSquare className="h-3.5 w-3.5" />, count: produccion.length },
            { value: 'lista', label: 'Lista', icon: <List className="h-3.5 w-3.5" /> },
            { value: 'ideas', label: 'Ideas', icon: <Lightbulb className="h-3.5 w-3.5" />, count: ideas.length },
            { value: 'grabaciones', label: 'Grabaciones', icon: <Clapperboard className="h-3.5 w-3.5" />, count: grabaciones },
            ...(verCalendario ? [{ value: 'calendario' as const, label: 'Calendario', icon: <CalendarDays className="h-3.5 w-3.5" /> }] : []),
            { value: 'guia', label: 'Guía', icon: <BookOpen className="h-3.5 w-3.5" /> },
          ]}
        />

        {(vista === 'tablero' || vista === 'lista' || vista === 'ideas' || vista === 'grabaciones') && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="w-48">
              <Input aria-label="Buscar videos" icon={<Search className="h-4 w-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="!h-9" />
            </div>
            <div className="w-40">
              <Select aria-label="Filtrar por responsable" value={quien} onChange={(e) => setQuien(e.target.value)} className="!h-9">
                <option value="todos">Todos</option>
                <option value="mios">Asignados a mí</option>
                <option value="sin">Sin asignar</option>
                {equipo.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-36">
              <Select aria-label="Filtrar por tipo de video" value={tipo} onChange={(e) => setTipo(e.target.value)} className="!h-9">
                <option value="todos">Todo tipo</option>
                {TIPOS_VIDEO.map((t) => (
                  <option key={t} value={t}>
                    {TIPO_VIDEO_LABEL[t]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-36">
              <Select aria-label="Filtrar por voz" value={voz} onChange={(e) => setVoz(e.target.value)} className="!h-9">
                <option value="todas">Toda voz</option>
                {VOCES_VIDEO.map((x) => (
                  <option key={x} value={x}>
                    {VOZ_VIDEO_LABEL[x]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-40">
              <Select aria-label="Filtrar por prioridad" value={prio} onChange={(e) => setPrio(e.target.value)} className="!h-9">
                <option value="todas">Toda prioridad</option>
                {PRIORIDADES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORIDAD_LABEL[p as Prioridad]}
                  </option>
                ))}
              </Select>
            </div>
            <VistasGuardadas
              clave="audiovisual"
              actuales={{ quien, prio, tipo, voz }}
              porDefecto={VISTA_BASE}
              opciones={opcionesVista}
              onAplicar={(v) => {
                setQuien(v.quien);
                setPrio(v.prio);
                setTipo(v.tipo);
                setVoz(v.voz);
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
                  setTipo('todos');
                  setVoz('todas');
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
        <VideoBoard tasks={produccion} profiles={profiles} canMove={canEdit} onOpen={abrir} onMove={mover} />
      ) : vista === 'lista' ? (
        <VideoTable tasks={produccion} profiles={profiles} onOpen={abrir} />
      ) : vista === 'ideas' ? (
        <IdeasTab
          ideas={ideas}
          canCreate={canCreate}
          canEdit={canEdit}
          onOpen={abrir}
          onProducir={(id) => {
            mover(id, 'GUION');
            notify('La idea pasó a «Guion» en el tablero.', 'success');
          }}
          onAnotar={async (titulo) => {
            await create.mutateAsync(
              valuesToVideoTask({
                ...VIDEO_VACIO,
                titulo,
                etapa: 'IDEA',
                tipo: '',
                formato: '',
                redes: [],
                asignado_a: profile && !isCeo(profile) && tieneRol(profile, 'AUDIOVISUAL') ? profile.id : '',
              }),
            );
            notify('Idea guardada.', 'success');
          }}
        />
      ) : vista === 'grabaciones' ? (
        <GrabacionesTab tasks={filtradas} onOpen={abrir} />
      ) : vista === 'calendario' ? (
        <VistaCalendario area="AUDIOVISUAL" />
      ) : (
        <WikiDocs area="AUDIOVISUAL" titulo="Guía de Audiovisual" vacio="Todavía no hay documentos en la guía de Audiovisual." />
      )}

      <VideoDrawer task={abierta} onClose={cerrar} onEnviar={setEnviarId} />
      <EnviarModal task={tasks.find((t) => t.id === enviarId) ?? null} onClose={() => setEnviarId(null)} />

      <VideoFormModal
        open={nuevo}
        onClose={() => setNuevo(false)}
        onSubmit={async (task) => {
          const t = await create.mutateAsync(task);
          notify('Video creado.', 'success');
          abrir(t.id);
        }}
      />
    </div>
  );
}
