import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, Clapperboard, Lightbulb, List, Palette, Plus, Search, Sparkles } from 'lucide-react';
import { Avatar, Badge, Button, Input, Select, Spinner } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { RedesChips } from '@/components/shared';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { PanelVencidas } from '@/components/Vencidas';
import { useAuth } from '@/hooks/useAuth';
import { usePosts, useProfiles, useRequestDesign, useTasks } from '@/hooks/useHub';
import { veCalendarioDeArea } from '@/lib/areasCalendario';
import { tareasDeLaPublicacion } from '@/lib/disenoEnlaces';
import { addDays, fmtDay, fmtTime, startOfDay, toDateInput } from '@/lib/format';
import { ESTADO_POST_LABEL, FORMATOS_PIEZA, RED_LABEL } from '@/lib/labels';
import { nombresDeRedes, redesDe } from '@/lib/redes';
import { publicacionesVencidas } from '@/lib/vencidas';
import { ESTADO_POST_BADGE, ESTADO_TAREA_STYLE, RED_COLOR } from '@/lib/styles';
import { notify } from '@/store/uiStore';
import { ESTADOS_POST, REDES_SOCIALES } from '@/types/domain';
import type { NewPost, PostEstado, RedSocial, SocialPost } from '@/types/domain';
import { TaskFormModal } from '@/features/diseno/TaskFormModal';
import type { TaskFormValues } from '@/features/diseno/TaskForm';
import { PostFormModal } from '@/features/redes/PostFormModal';
import { DisenoEnDrive, estadoDeMaterial, rutaDeMaterial } from '@/features/redes/DisenoEnDrive';
import { IdeasPanel } from '@/features/redes/IdeasPanel';
import { VistaCalendario } from '@/features/calendario/VistaCalendario';

type VistaRedes = 'parrilla' | 'calendario' | 'ideas';

/** Cuántos diseños se listan en la celda de la parrilla; el resto se ve al abrir la publicación. */
const MAX_DISENOS_EN_FILA = 3;

/** Los filtros guardables de esta pantalla, sin filtrar (la búsqueda de texto no se guarda). */
const VISTA_BASE = { red: 'todas', estado: 'todos' };
const VISTA_OPCIONES = { red: ['todas', ...REDES_SOCIALES], estado: ['todos', ...ESTADOS_POST] };

/** Valores con los que se precarga el requerimiento a Diseño a partir de la publicación. */
function designDraft(post: SocialPost): Partial<TaskFormValues> {
  const dimension = FORMATOS_PIEZA.find((f) => f.formato === post.formato)?.dimension ?? '';
  // Se pide con un día de margen antes de publicar (y nunca en el pasado).
  const publicacion = startOfDay(new Date(post.fecha_publicacion));
  const limite = addDays(publicacion, -1);
  const hoy = startOfDay(new Date());
  const dias = Math.round((publicacion.getTime() - hoy.getTime()) / 86_400_000);
  return {
    titulo: `${post.formato ?? 'Pieza'} · ${post.titulo}`,
    descripcion: `Pieza para ${nombresDeRedes(redesDe(post))} (${post.pilar_contenido ?? 'sin pilar'}).\n\nCopy / guion:\n${post.copy}`,
    prioridad: dias <= 2 ? 'ALTA' : 'MEDIA',
    fecha_limite: toDateInput(limite < hoy ? hoy : limite),
    formato: dimension,
    etiquetas: [...redesDe(post).map((r) => RED_LABEL[r]), post.pilar_contenido ?? ''].filter(Boolean).join(', ').toLowerCase(),
  };
}

export default function Redes() {
  const { can, profile, perms } = useAuth();
  const conCalendario = veCalendarioDeArea(profile, perms, 'REDES');
  const { data: posts = [], isLoading } = usePosts();
  const { data: profiles = [] } = useProfiles();
  const verDiseno = can('DISENO', 'ver');
  const { data: deDiseno = [] } = useTasks('DISENO', verDiseno);
  const { data: videos = [] } = useTasks('AUDIOVISUAL', can('AUDIOVISUAL', 'ver'));
  const tasks = useMemo(() => [...deDiseno, ...videos], [deDiseno, videos]);
  const requestDesign = useRequestDesign();
  const [params, setParams] = useSearchParams();
  // Parrilla (por defecto), Calendario (`?vista=calendario`) o Banco de ideas (`?vista=ideas`).
  const pedida = params.get('publicacion') ? null : params.get('vista');
  const vista: VistaRedes = pedida === 'ideas' ? 'ideas' : pedida === 'calendario' && conCalendario ? 'calendario' : 'parrilla';
  const cambiarVista = (v: VistaRedes) => {
    const sig = new URLSearchParams(params);
    if (v === 'parrilla') sig.delete('vista');
    else sig.set('vista', v);
    setParams(sig, { replace: true });
  };

  const [red, setRed] = useState<'todas' | RedSocial>('todas');
  const [estado, setEstado] = useState<'todos' | PostEstado>('todos');
  const [q, setQ] = useState('');
  const [editando, setEditando] = useState<SocialPost | null>(null);
  const [borrador, setBorrador] = useState<NewPost | null>(null);
  const [modalPost, setModalPost] = useState(false);
  const [paraDiseno, setParaDiseno] = useState<SocialPost | null>(null);

  const people = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const filtradas = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return posts
      .filter((p) => (red === 'todas' || redesDe(p).includes(red)) && (estado === 'todos' || p.estado === estado))
      .filter((p) => !needle || `${p.titulo} ${p.copy} ${p.pilar_contenido ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => a.fecha_publicacion.localeCompare(b.fecha_publicacion));
  }, [posts, red, estado, q]);

  const porRed = useMemo(() => {
    const m = new Map<RedSocial, number>();
    posts.forEach((p) => redesDe(p).forEach((r) => m.set(r, (m.get(r) ?? 0) + 1)));
    return m;
  }, [posts]);

  const porEstado = useMemo(() => {
    const m = new Map<PostEstado, number>();
    posts.forEach((p) => m.set(p.estado, (m.get(p.estado) ?? 0) + 1));
    return m;
  }, [posts]);

  // Enlace profundo (p. ej. desde el calendario): ?publicacion=<id> abre esa publicación.
  const deepId = params.get('publicacion');
  useEffect(() => {
    if (!deepId) return;
    const p = posts.find((x) => x.id === deepId);
    if (p) {
      setEditando(p);
      setModalPost(true);
      setParams({}, { replace: true });
    }
  }, [deepId, posts, setParams]);

  const puedePedirDiseno = can('DISENO', 'crear') && can('REDES_SOCIALES', 'editar');

  const abrirPost = (p: SocialPost | null, nuevo: NewPost | null = null) => {
    setEditando(p);
    setBorrador(nuevo);
    setModalPost(true);
  };
  /** Clic en un día del calendario: publicación nueva para ese día (a mediodía si no se eligió hora). */
  const publicarEl = (dia: Date) => {
    const d = new Date(dia);
    if (d.getHours() === 0) d.setHours(12, 0, 0, 0);
    abrirPost(null, { red_social: 'INSTAGRAM', titulo: '', copy: '', formato: 'Post', fecha_publicacion: d.toISOString() });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Parrilla editorial"
        title="Redes sociales"
        description="Planifica cada publicación por canal. Si necesita una pieza gráfica, pídesela a Diseño desde aquí y queda enlazada."
        actions={
          vista !== 'ideas' &&
          can('REDES_SOCIALES', 'crear') && (
            <Button onClick={() => abrirPost(null)}>
              <Plus className="h-4 w-4" /> Nueva publicación
            </Button>
          )
        }
      />

      <div className="mb-5 flex items-center gap-1.5" role="group" aria-label="Sección de Redes">
        <button
          type="button"
          onClick={() => cambiarVista('parrilla')}
          aria-pressed={vista === 'parrilla'}
          className={`inline-flex h-9 items-center gap-2 rounded-md border px-3.5 text-[13px] font-medium transition-colors ${vista === 'parrilla' ? 'border-accent/50 bg-accent/10 text-ink-primary' : 'border-line bg-surface-base/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary'}`}
        >
          <List className="h-3.5 w-3.5" aria-hidden /> Parrilla
        </button>
        {conCalendario && (
          <button
            type="button"
            onClick={() => cambiarVista('calendario')}
            aria-pressed={vista === 'calendario'}
            className={`inline-flex h-9 items-center gap-2 rounded-md border px-3.5 text-[13px] font-medium transition-colors ${vista === 'calendario' ? 'border-accent/50 bg-accent/10 text-ink-primary' : 'border-line bg-surface-base/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary'}`}
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden /> Calendario
          </button>
        )}
        <button
          type="button"
          onClick={() => cambiarVista('ideas')}
          aria-pressed={vista === 'ideas'}
          className={`inline-flex h-9 items-center gap-2 rounded-md border px-3.5 text-[13px] font-medium transition-colors ${vista === 'ideas' ? 'border-accent/50 bg-accent/10 text-ink-primary' : 'border-line bg-surface-base/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary'}`}
        >
          <Lightbulb className="h-3.5 w-3.5" aria-hidden /> Banco de ideas
        </button>
      </div>

      {vista === 'ideas' ? (
        <IdeasPanel />
      ) : vista === 'calendario' ? (
        <VistaCalendario
          area="REDES"
          onCrearDia={can('REDES_SOCIALES', 'crear') ? publicarEl : undefined}
          onAbrir={(i) => {
            const p = i.origen === 'post' ? posts.find((x) => x.id === i.refId) : undefined;
            if (!p) return false;
            abrirPost(p);
            return true;
          }}
        />
      ) : (
        <>
      <PanelVencidas
        filas={publicacionesVencidas(filtradas).map((p) => ({
          id: p.id,
          titulo: p.titulo,
          detalle: `${ESTADO_POST_LABEL[p.estado]} · ${people.get(p.responsable_id)?.nombre ?? 'Sin responsable'}`,
          desde: p.fecha_publicacion,
          onAbrir: () => abrirPost(p),
        }))}
      />

      {/* Embudo editorial: Idea → Guion → Esperando diseño → Programado → Publicado */}
      <ol className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Embudo editorial">
        {ESTADOS_POST.map((e, i) => {
          const active = estado === e;
          return (
            <li key={e}>
              <button
                onClick={() => setEstado(active ? 'todos' : e)}
                aria-pressed={active}
                className={`glass-panel relative w-full rounded-lg px-3.5 py-3 text-left transition-colors ${
                  active ? '!border-accent/55 bg-accent/[0.06]' : 'hover:border-line-strong'
                }`}
              >
                <span className="eyebrow flex items-center justify-between">
                  {ESTADO_POST_LABEL[e]}
                  {i < ESTADOS_POST.length - 1 && <ArrowRight className="hidden h-3 w-3 opacity-50 sm:block" />}
                </span>
                <span className="num mt-1.5 block text-[24px] font-medium leading-none text-ink-primary">{porEstado.get(e) ?? 0}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Filtros: selector de red + búsqueda */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex max-w-full flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por red">
          <RedFilter active={red === 'todas'} onClick={() => setRed('todas')} label="Todas" count={posts.length} />
          {REDES_SOCIALES.map((r) => (
            <RedFilter key={r} active={red === r} onClick={() => setRed(r)} label={RED_LABEL[r]} count={porRed.get(r) ?? 0} dot={RED_COLOR[r]} />
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="w-52">
            <Input aria-label="Buscar publicaciones" icon={<Search className="h-4 w-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="!h-9" />
          </div>
          <div className="w-44">
            <Select aria-label="Filtrar por estado" value={estado} onChange={(e) => setEstado(e.target.value as 'todos' | PostEstado)} className="!h-9">
              <option value="todos">Todos los estados</option>
              {ESTADOS_POST.map((s) => (
                <option key={s} value={s}>
                  {ESTADO_POST_LABEL[s]}
                </option>
              ))}
            </Select>
          </div>
          <VistasGuardadas
            clave="redes"
            actuales={{ red, estado }}
            porDefecto={VISTA_BASE}
            opciones={VISTA_OPCIONES}
            onAplicar={(v) => {
              setRed(v.red as 'todas' | RedSocial);
              setEstado(v.estado as 'todos' | PostEstado);
            }}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <div className="glass-panel overflow-x-auto rounded-lg">
          <table className="w-full min-w-[960px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line-strong">
                {['Fecha y hora', 'Red', 'Publicación', 'Estado', 'Responsable', 'Diseño y video'].map((h) => (
                  <th key={h} className="eyebrow px-4 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtradas.map((p) => {
                const resp = people.get(p.responsable_id);
                // El material de esta publicación: el diseño pedido por Redes, lo que quien diseña le enlazó y los videos de Audiovisual.
                const disenos = tareasDeLaPublicacion(p, tasks);
                const pasada = new Date(p.fecha_publicacion).getTime() < Date.now();
                return (
                  <tr
                    key={p.id}
                    onClick={() => abrirPost(p)}
                    className="cursor-pointer border-t border-line transition-colors first:border-t-0 hover:bg-veil/[0.04]"
                  >
                    <td className="px-4 py-3.5">
                      <p className={`num text-[13px] ${pasada && p.estado !== 'PUBLICADO' ? 'text-warning' : 'text-ink-primary'}`}>{fmtDay(p.fecha_publicacion)}</p>
                      <p className="num mt-0.5 text-[11.5px] text-ink-muted">{fmtTime(p.fecha_publicacion)}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <RedesChips redes={redesDe(p)} />
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="max-w-[360px] truncate text-[13.5px] font-medium text-ink-primary">{p.titulo}</p>
                      <p className="mt-0.5 flex items-center gap-2 text-[11.5px] text-ink-muted">
                        {p.formato && <span className="num">{p.formato}</span>}
                        {p.formato && p.pilar_contenido && <span aria-hidden>·</span>}
                        {p.pilar_contenido}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={ESTADO_POST_BADGE[p.estado]}>{ESTADO_POST_LABEL[p.estado]}</Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      {resp ? (
                        <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-primary">
                          <Avatar name={resp.nombre} size="xs" /> {resp.nombre}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                      {disenos.length > 0 ? (
                        <div className="space-y-1.5">
                          {disenos.slice(0, MAX_DISENOS_EN_FILA).map((t) => (
                            <div key={t.id} className="flex flex-wrap items-center gap-2">
                              <Link
                                to={rutaDeMaterial(t)}
                                title={t.titulo}
                                className="inline-flex items-center gap-2 rounded-md border border-line-strong bg-surface-elevated/60 px-2.5 py-1.5 text-[12px] text-ink-primary transition-colors hover:border-accent/45"
                              >
                                <span className={`h-2 w-2 rounded-full ${ESTADO_TAREA_STYLE[t.estado].dot}`} />
                                {t.area === 'AUDIOVISUAL' && <Clapperboard className="h-3 w-3 text-cyan" aria-label="Video" />}
                                {estadoDeMaterial(t)}
                              </Link>
                              {/* El enlace de Drive de ESTA pieza: el que dejó en su tarea quien la hace. */}
                              <DisenoEnDrive task={t} variante="fila" onMas={() => abrirPost(p)} />
                            </div>
                          ))}
                          {disenos.length > MAX_DISENOS_EN_FILA && (
                            <button type="button" onClick={() => abrirPost(p)} className="text-[11.5px] text-ink-muted hover:text-ink-primary hover:underline">
                              +{disenos.length - MAX_DISENOS_EN_FILA} pieza(s) más
                            </button>
                          )}
                        </div>
                      ) : p.task_id_relacionada ? (
                        verDiseno ? (
                          <Link
                            to={`/diseno?tarea=${p.task_id_relacionada}`}
                            className="inline-flex items-center gap-2 rounded-md border border-line-strong bg-surface-elevated/60 px-2.5 py-1.5 text-[12px] text-ink-primary transition-colors hover:border-accent/45"
                          >
                            <span className="h-2 w-2 rounded-full bg-ink-muted" />
                            En Diseño
                          </Link>
                        ) : (
                          <span className="text-[12px] text-ink-muted">Solicitada</span>
                        )
                      ) : puedePedirDiseno && p.estado !== 'PUBLICADO' ? (
                        <Button variant="secondary" size="sm" onClick={() => setParaDiseno(p)}>
                          <Palette className="h-3.5 w-3.5 text-accent-text" /> Generar solicitud a Diseño
                        </Button>
                      ) : (
                        <span className="text-[12px] text-ink-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtradas.length === 0 && (
            <p className="flex items-center justify-center gap-2 px-4 py-14 text-sm text-ink-muted">
              <Sparkles className="h-4 w-4" /> Ninguna publicación coincide con los filtros.
            </p>
          )}
        </div>
      )}
        </>
      )}

      <PostFormModal open={modalPost} post={editando} borrador={borrador} onClose={() => setModalPost(false)} />

      <TaskFormModal
        open={!!paraDiseno}
        onClose={() => setParaDiseno(null)}
        title="Generar solicitud a Diseño"
        submitLabel="Enviar a Diseño"
        initial={paraDiseno ? designDraft(paraDiseno) : undefined}
        hint={
          <>
            Se creará un requerimiento <strong className="font-medium text-ink-primary">Pendiente</strong> en el tablero de Diseño enlazado a esta publicación. Cuando la pieza se
            apruebe, la publicación pasará sola a <strong className="font-medium text-ink-primary">Programado</strong>.
          </>
        }
        onSubmit={async (input) => {
          if (!paraDiseno) return;
          await requestDesign.mutateAsync({ postId: paraDiseno.id, input });
          notify('Solicitud enviada al tablero de Diseño.', 'success');
        }}
      />
    </div>
  );
}

function RedFilter({ active, onClick, label, count, dot }: { active: boolean; onClick: () => void; label: string; count: number; dot?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex h-8 items-center gap-2 rounded-md border px-3 text-[12.5px] font-medium transition-colors ${
        active ? 'border-accent/50 bg-accent/10 text-ink-primary' : 'border-line bg-surface-base/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary'
      }`}
    >
      {dot && <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: dot }} />}
      {label}
      <span className="num text-[11px] text-ink-muted">{count}</span>
    </button>
  );
}
