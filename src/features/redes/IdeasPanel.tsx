import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ban, ExternalLink, Lightbulb, Plus, RotateCcw, Search, Send, Trash2 } from 'lucide-react';
import { Badge, Button, ConfirmModal, Input, Modal, Select, Spinner, Textarea } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { RedChip } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useCreateIdea, useDeleteIdea, useIdeas, useIdeasDisponible, usePosts, useProfiles, useUpdateIdea } from '@/hooks/useHub';
import { relativeTime } from '@/lib/format';
import { ESTADO_IDEA_LABEL, filtrarIdeas, IDEA_FORMATO_MAX, IDEA_NOTA_MAX, IDEA_TITULO_MAX, ordenarIdeas, postDesdeIdea, validarIdea } from '@/lib/ideas';
import { RED_LABEL } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import { ESTADOS_IDEA, REDES_SOCIALES } from '@/types/domain';
import type { EstadoIdea, NewPost, RedSocial, SocialIdea } from '@/types/domain';
import { PostFormModal } from './PostFormModal';

const BADGE_IDEA: Record<EstadoIdea, 'primary' | 'success' | 'default'> = { ABIERTA: 'primary', USADA: 'success', DESCARTADA: 'default' };

/**
 * Banco de ideas de Redes: lo que se anota «para después» antes de ser una publicación. Una idea se convierte en publicación con un
 * clic (queda enlazada y marcada como usada) o se descarta; las usadas se conservan como historial.
 */
export function IdeasPanel() {
  const { can, profile } = useAuth();
  const { data: disponible, isLoading: probando } = useIdeasDisponible();
  const { data: ideas = [], isLoading } = useIdeas(disponible === true);
  const { data: perfiles = [] } = useProfiles();
  const { data: posts = [] } = usePosts();
  const crear = useCreateIdea();
  const actualizar = useUpdateIdea();
  const [params, setParams] = useSearchParams();

  const [estado, setEstado] = useState<'todas' | EstadoIdea>('ABIERTA');
  const [red, setRed] = useState<'todas' | RedSocial>('todas');
  const [q, setQ] = useState('');
  const [rapida, setRapida] = useState('');
  const [abierta, setAbierta] = useState<SocialIdea | null>(null);
  const [modalIdea, setModalIdea] = useState(false);
  const [aConvertir, setAConvertir] = useState<{ idea: SocialIdea; borrador: NewPost } | null>(null);

  const puedeCrear = can('REDES_SOCIALES', 'crear');
  const puedeEditar = can('REDES_SOCIALES', 'editar');
  const puedeConvertir = puedeCrear && puedeEditar;
  const personas = useMemo(() => new Map(perfiles.map((p) => [p.id, p])), [perfiles]);
  const postIds = useMemo(() => new Set(posts.map((p) => p.id)), [posts]);

  const conteo = useMemo(() => {
    const m: Record<EstadoIdea, number> = { ABIERTA: 0, USADA: 0, DESCARTADA: 0 };
    ideas.forEach((i) => (m[i.estado] += 1));
    return m;
  }, [ideas]);

  const visibles = useMemo(() => ordenarIdeas(filtrarIdeas(ideas, q, red, estado)), [ideas, q, red, estado]);

  // Enlace profundo: ?idea=<id> abre esa idea (y muestra todas, por si ya no está abierta).
  const deepId = params.get('idea');
  useEffect(() => {
    if (!deepId || isLoading) return;
    const i = ideas.find((x) => x.id === deepId);
    if (i) {
      setEstado('todas');
      setAbierta(i);
      setModalIdea(true);
    }
    const sig = new URLSearchParams(params);
    sig.delete('idea');
    setParams(sig, { replace: true });
  }, [deepId, ideas, isLoading, params, setParams]);

  async function anotarRapida() {
    const titulo = rapida.trim();
    const error = validarIdea({ titulo });
    if (error) return notify(error, 'warning');
    try {
      await crear.mutateAsync({ titulo });
      setRapida('');
      if (estado !== 'ABIERTA' && estado !== 'todas') setEstado('ABIERTA');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function cambiar(idea: SocialIdea, estadoNuevo: 'ABIERTA' | 'DESCARTADA') {
    try {
      await actualizar.mutateAsync({ id: idea.id, patch: { estado: estadoNuevo } });
      notify(estadoNuevo === 'DESCARTADA' ? 'Idea descartada.' : 'Idea reabierta.', 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  function convertir(idea: SocialIdea) {
    setAConvertir({ idea, borrador: postDesdeIdea(idea, profile?.id ?? '') });
  }

  /** Ya se creó la publicación: se marca la idea como usada. Si eso falla no se vuelve a crear nada, solo se avisa. */
  async function alCrearPublicacion(idea: SocialIdea, post: { id: string }) {
    try {
      await actualizar.mutateAsync({ id: idea.id, patch: { estado: 'USADA', post_id: post.id } });
    } catch {
      notify('La publicación se creó, pero no se pudo marcar la idea como usada. Márcala a mano desde la idea.', 'warning');
    }
  }

  if (probando) {
    return (
      <div className="grid place-items-center py-24 text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (!disponible) {
    return (
      <EmptyState
        icon={<Lightbulb className="h-5 w-5" />}
        title="Falta activar el banco de ideas"
        hint="La base de datos todavía no tiene la tabla de ideas (migración 0010). Pide a quien administra el Hub que la aplique y vuelve a entrar."
      />
    );
  }

  return (
    <div>
      {/* Anotar rápido */}
      {puedeCrear && (
        <form
          className="glass-panel mb-4 flex flex-wrap items-center gap-2 rounded-lg p-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void anotarRapida();
          }}
        >
          <div className="min-w-[220px] flex-1">
            <Input aria-label="Anotar una idea" icon={<Lightbulb className="h-4 w-4" />} value={rapida} maxLength={IDEA_TITULO_MAX} onChange={(e) => setRapida(e.target.value)} placeholder="Anota una idea y pulsa Enter…" className="!h-9" />
          </div>
          <Button type="submit" size="sm" loading={crear.isPending} disabled={!rapida.trim()}>
            <Plus className="h-3.5 w-3.5" /> Anotar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setAbierta(null);
              setModalIdea(true);
            }}
          >
            Con detalle
          </Button>
        </form>
      )}

      {/* Filtros */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por estado">
          <Pastilla activa={estado === 'todas'} onClick={() => setEstado('todas')} etiqueta="Todas" n={ideas.length} />
          {ESTADOS_IDEA.map((e) => (
            <Pastilla key={e} activa={estado === e} onClick={() => setEstado(e)} etiqueta={`${ESTADO_IDEA_LABEL[e]}s`} n={conteo[e]} />
          ))}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          <div className="w-full sm:w-52">
            <Input aria-label="Buscar ideas" icon={<Search className="h-4 w-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="!h-9" />
          </div>
          <div className="w-full sm:w-40">
            <Select aria-label="Filtrar por red" value={red} onChange={(e) => setRed(e.target.value as 'todas' | RedSocial)} className="!h-9">
              <option value="todas">Todas las redes</option>
              {REDES_SOCIALES.map((r) => (
                <option key={r} value={r}>
                  {RED_LABEL[r]}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="grid place-items-center py-20 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : visibles.length === 0 ? (
        ideas.length === 0 ? (
          <EmptyState icon={<Lightbulb className="h-5 w-5" />} title="Todavía no hay ideas" hint="Anota aquí lo que se te ocurra para publicar. Cuando una idea esté lista, conviértela en publicación con un clic y queda enlazada." />
        ) : (
          <p className="glass-panel flex items-center justify-center gap-2 rounded-lg px-4 py-14 text-sm text-ink-muted">
            <Lightbulb className="h-4 w-4" /> Ninguna idea coincide con los filtros.
          </p>
        )
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visibles.map((i) => (
            <TarjetaIdea
              key={i.id}
              idea={i}
              autor={personas.get(i.creado_por)?.nombre ?? null}
              postVive={!!i.post_id && postIds.has(i.post_id)}
              puedeEditar={puedeEditar}
              puedeConvertir={puedeConvertir}
              ocupado={actualizar.isPending}
              onAbrir={() => {
                setAbierta(i);
                setModalIdea(true);
              }}
              onConvertir={() => convertir(i)}
              onCambiar={(e) => void cambiar(i, e)}
            />
          ))}
        </ul>
      )}

      <IdeaModal
        open={modalIdea}
        idea={abierta}
        puedeConvertir={puedeConvertir}
        onClose={() => setModalIdea(false)}
        onConvertir={(i) => {
          setModalIdea(false);
          convertir(i);
        }}
      />

      <PostFormModal
        open={!!aConvertir}
        post={null}
        borrador={aConvertir?.borrador ?? null}
        onClose={() => setAConvertir(null)}
        onCreada={(post) => (aConvertir ? alCrearPublicacion(aConvertir.idea, post) : undefined)}
      />
    </div>
  );
}

// ── Pieza: tarjeta de una idea ──────────────────────────────────────────────

function Pastilla({ activa, onClick, etiqueta, n }: { activa: boolean; onClick: () => void; etiqueta: string; n: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={`inline-flex h-8 items-center gap-2 rounded-md border px-3 text-[12.5px] font-medium transition-colors ${
        activa ? 'border-accent/50 bg-accent/10 text-ink-primary' : 'border-line bg-surface-base/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary'
      }`}
    >
      {etiqueta}
      <span className="num text-[11px] text-ink-muted">{n}</span>
    </button>
  );
}

interface TarjetaProps {
  idea: SocialIdea;
  autor: string | null;
  postVive: boolean;
  puedeEditar: boolean;
  puedeConvertir: boolean;
  ocupado: boolean;
  onAbrir: () => void;
  onConvertir: () => void;
  onCambiar: (e: 'ABIERTA' | 'DESCARTADA') => void;
}

function TarjetaIdea({ idea: i, autor, postVive, puedeEditar, puedeConvertir, ocupado, onAbrir, onConvertir, onCambiar }: TarjetaProps) {
  return (
    <li className={`glass-panel flex flex-col rounded-lg p-4 ${i.estado === 'DESCARTADA' ? 'opacity-70' : ''}`}>
      <button type="button" onClick={onAbrir} className="min-w-0 flex-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/60">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Badge variant={BADGE_IDEA[i.estado]}>{ESTADO_IDEA_LABEL[i.estado]}</Badge>
          {i.red_social && <RedChip red={i.red_social} />}
          {i.formato && <span className="num text-[11.5px] text-ink-muted">{i.formato}</span>}
        </span>
        <span className="mt-2 block text-[14px] font-medium leading-snug text-ink-primary">{i.titulo}</span>
        {i.nota && <span className="mt-1 line-clamp-3 block whitespace-pre-wrap text-[12.5px] leading-snug text-ink-secondary">{i.nota}</span>}
      </button>
      <p className="mt-3 text-[11.5px] text-ink-muted">
        {autor ? `${autor} · ` : ''}
        {relativeTime(i.creado_en)}
      </p>

      {i.estado === 'USADA' ? (
        <div className="mt-2.5 text-[12.5px]">
          {postVive ? (
            <Link to={`/redes?publicacion=${i.post_id}`} className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline">
              Ver la publicación <ExternalLink className="h-3 w-3" aria-hidden />
            </Link>
          ) : (
            <span className="text-ink-muted">La publicación ya no existe.</span>
          )}
        </div>
      ) : (
        puedeEditar && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {i.estado === 'ABIERTA' ? (
              <>
                {puedeConvertir && (
                  <Button size="sm" onClick={onConvertir} disabled={ocupado}>
                    <Send className="h-3.5 w-3.5" /> Convertir en publicación
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => onCambiar('DESCARTADA')} disabled={ocupado}>
                  <Ban className="h-3.5 w-3.5" /> Descartar
                </Button>
              </>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => onCambiar('ABIERTA')} disabled={ocupado}>
                <RotateCcw className="h-3.5 w-3.5" /> Reabrir
              </Button>
            )}
          </div>
        )
      )}
    </li>
  );
}

// ── Modal: crear / editar / consultar una idea ──────────────────────────────

interface Valores {
  titulo: string;
  nota: string;
  red: '' | RedSocial;
  formato: string;
}

const VACIO: Valores = { titulo: '', nota: '', red: '', formato: '' };

function IdeaModal({ open, idea, onClose, onConvertir, puedeConvertir }: { open: boolean; idea: SocialIdea | null; onClose: () => void; onConvertir: (i: SocialIdea) => void; puedeConvertir: boolean }) {
  const { can } = useAuth();
  const crear = useCreateIdea();
  const actualizar = useUpdateIdea();
  const borrar = useDeleteIdea();
  const [v, setV] = useState<Valores>(VACIO);
  const [error, setError] = useState<string>();
  const [confirmar, setConfirmar] = useState(false);

  useEffect(() => {
    if (!open) return;
    setV(idea ? { titulo: idea.titulo, nota: idea.nota ?? '', red: idea.red_social ?? '', formato: idea.formato ?? '' } : VACIO);
    setError(undefined);
    // Solo se inicializa al abrir o al cambiar de idea.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, idea?.id]);

  const editando = !!idea;
  const usada = idea?.estado === 'USADA';
  const soloLectura = usada || (editando ? !can('REDES_SOCIALES', 'editar') : !can('REDES_SOCIALES', 'crear'));
  const set = (p: Partial<Valores>) => setV((x) => ({ ...x, ...p }));
  const dis = soloLectura ? { disabled: true } : {};

  async function guardar() {
    const err = validarIdea({ titulo: v.titulo, nota: v.nota, formato: v.formato });
    if (err) return setError(err);
    const datos = { titulo: v.titulo, nota: v.nota, red_social: v.red || null, formato: v.formato };
    try {
      if (idea) await actualizar.mutateAsync({ id: idea.id, patch: datos });
      else await crear.mutateAsync(datos);
      notify(idea ? 'Idea actualizada.' : 'Idea anotada.', 'success');
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={editando ? 'Idea' : 'Nueva idea'}
        footer={
          <>
            {editando && can('REDES_SOCIALES', 'eliminar') && (
              <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmar(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              {soloLectura ? 'Cerrar' : 'Cancelar'}
            </Button>
            {editando && idea?.estado === 'ABIERTA' && puedeConvertir && (
              <Button variant="secondary" onClick={() => onConvertir(idea)}>
                <Send className="h-3.5 w-3.5" /> Convertir en publicación
              </Button>
            )}
            {!soloLectura && (
              <Button loading={crear.isPending || actualizar.isPending} onClick={() => void guardar()}>
                {editando ? 'Guardar cambios' : 'Anotar idea'}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          {usada && <p className="rounded-md border border-line px-3.5 py-2.5 text-[12.5px] text-ink-secondary">Esta idea ya se usó: se conserva como historial y no se edita.</p>}
          <Input
            id="idea-titulo"
            label="Idea"
            value={v.titulo}
            maxLength={IDEA_TITULO_MAX}
            onChange={(e) => {
              set({ titulo: e.target.value });
              setError(undefined);
            }}
            placeholder="Ej. Reel mostrando el antes y después de un negocio"
            error={error}
            {...dis}
          />
          <Textarea id="idea-nota" label="Notas (opcional)" value={v.nota} maxLength={IDEA_NOTA_MAX} onChange={(e) => set({ nota: e.target.value })} rows={5} placeholder="Ángulo, referencias, qué mostrar, enlace de inspiración…" {...dis} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select id="idea-red" label="Red (opcional)" value={v.red} onChange={(e) => set({ red: e.target.value as '' | RedSocial })} {...dis}>
              <option value="">Sin definir</option>
              {REDES_SOCIALES.map((r) => (
                <option key={r} value={r}>
                  {RED_LABEL[r]}
                </option>
              ))}
            </Select>
            <Input id="idea-formato" label="Formato (opcional)" value={v.formato} maxLength={IDEA_FORMATO_MAX} onChange={(e) => set({ formato: e.target.value })} placeholder="Carrusel, Reel, Story…" {...dis} />
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={confirmar}
        title="Eliminar idea"
        message={`«${idea?.titulo ?? ''}» se eliminará del banco. No se puede deshacer; si solo no la vas a usar, mejor descártala.`}
        loading={borrar.isPending}
        onClose={() => setConfirmar(false)}
        onConfirm={async () => {
          if (!idea) return;
          try {
            await borrar.mutateAsync(idea.id);
            setConfirmar(false);
            onClose();
          } catch {
            /* el aviso lo muestra la mutación */
          }
        }}
      />
    </>
  );
}
