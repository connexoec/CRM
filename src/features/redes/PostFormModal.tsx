import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Share2, Trash2 } from 'lucide-react';
import { SelectorVarias } from '@/components/SelectorVarias';
import { Button, ConfirmModal, Input, Modal, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useCreatePost, useDeletePost, useProfiles, useRedesMultiples, useTasks, useUpdatePost } from '@/hooks/useHub';
import { enviadoARedes } from '@/lib/audiovisual';
import { tareasDeLaPublicacion } from '@/lib/disenoEnlaces';
import { addDays, toDateTimeInput } from '@/lib/format';
import { ESTADO_POST_LABEL, FORMATOS_PIEZA, PILARES, RED_LABEL, ROL_CORTO } from '@/lib/labels';
import { redesDe } from '@/lib/redes';
import { RED_COLOR } from '@/lib/styles';
import { notify } from '@/store/uiStore';
import { DisenoEnDrive, rutaDeMaterial } from './DisenoEnDrive';
import { ESTADOS_POST, REDES_SOCIALES } from '@/types/domain';
import type { NewPost, PostEstado, RedSocial, SocialPost } from '@/types/domain';

interface FormValues {
  redes: RedSocial[];
  titulo: string;
  formato: string;
  pilar_contenido: string;
  copy: string;
  fecha: string; // datetime-local
  estado: PostEstado;
  responsable_id: string;
}

function defaults(meId: string): FormValues {
  const d = addDays(new Date(), 1);
  d.setHours(12, 0, 0, 0);
  return {
    redes: ['INSTAGRAM'],
    titulo: '',
    formato: 'Post',
    pilar_contenido: '',
    copy: '',
    fecha: toDateTimeInput(d),
    estado: 'IDEA',
    responsable_id: meId,
  };
}

function fromPost(p: SocialPost): FormValues {
  return {
    redes: redesDe(p),
    titulo: p.titulo,
    formato: p.formato ?? '',
    pilar_contenido: p.pilar_contenido ?? '',
    copy: p.copy,
    fecha: toDateTimeInput(p.fecha_publicacion),
    estado: p.estado,
    responsable_id: p.responsable_id,
  };
}

/** Una publicación nueva que arranca con datos ya llenos (p. ej. al convertir una idea del banco). */
function fromBorrador(b: NewPost, meId: string): FormValues {
  return {
    redes: redesDe(b),
    titulo: b.titulo,
    formato: b.formato ?? '',
    pilar_contenido: b.pilar_contenido ?? '',
    copy: b.copy,
    fecha: toDateTimeInput(b.fecha_publicacion),
    estado: b.estado ?? 'IDEA',
    responsable_id: b.responsable_id ?? meId,
  };
}

interface PostFormModalProps {
  open: boolean;
  post: SocialPost | null; // null = nueva publicación
  onClose: () => void;
  /** Solo para una publicación nueva: los datos con los que arranca el formulario. */
  borrador?: NewPost | null;
  /** Se llama con la publicación recién creada (no al editar), antes de cerrar. */
  onCreada?: (post: SocialPost) => void | Promise<void>;
}

export function PostFormModal({ open, post, onClose, borrador, onCreada }: PostFormModalProps) {
  const { profile, can } = useAuth();
  const { data: profiles = [] } = useProfiles();
  const create = useCreatePost();
  const update = useUpdatePost();
  const remove = useDeletePost();
  // Sin la migración 0017 la base solo guarda una red por publicación.
  const { data: varias } = useRedesMultiples();

  const [v, setV] = useState<FormValues>(() => defaults(profile?.id ?? ''));
  const [error, setError] = useState<string>();
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    if (!open) return;
    setV(post ? fromPost(post) : borrador ? fromBorrador(borrador, profile?.id ?? '') : defaults(profile?.id ?? ''));
    setError(undefined);
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, post?.id]);

  // Las tareas de Diseño de esta publicación (la que pidió Redes y las que quien diseña le enlazó): de ahí salen el estado y los enlaces del
  // diseño. Sin permiso de ver Diseño, no se pide ni se pinta.
  const verDiseno = can('DISENO', 'ver');
  const verAudiovisual = can('AUDIOVISUAL', 'ver');
  const { data: deDiseno = [] } = useTasks('DISENO', open && verDiseno && !!post);
  const { data: videos = [] } = useTasks('AUDIOVISUAL', open && verAudiovisual && !!post);
  const tareas = post ? tareasDeLaPublicacion(post, [...deDiseno, ...videos]) : [];
  const nDisenos = tareas.filter((t) => t.area === 'DISENO').length;
  const nVideos = tareas.length - nDisenos;
  const resumenDelMaterial = post?.task_id_relacionada
    ? `Esta publicación tiene una pieza solicitada a Diseño.${nVideos ? ' Audiovisual también le enlazó un video.' : ''}`
    : nDisenos && nVideos
      ? 'Diseño y Audiovisual enlazaron material a esta publicación.'
      : nVideos
        ? tareas.some(enviadoARedes)
          ? 'Audiovisual te envió el material de esta publicación.'
          : 'Audiovisual enlazó un video a esta publicación.'
        : nDisenos === 1
          ? 'Diseño enlazó una pieza a esta publicación.'
          : `Diseño enlazó ${nDisenos} piezas a esta publicación.`;

  const editing = !!post;
  const readOnly = editing ? !can('REDES_SOCIALES', 'editar') : !can('REDES_SOCIALES', 'crear');
  const set = (patch: Partial<FormValues>) => setV((x) => ({ ...x, ...patch }));
  const dis = readOnly ? { disabled: true } : {};
  // «Esperando diseño» solo tiene sentido con una solicitud enlazada.
  const estados = ESTADOS_POST.filter((e) => e !== 'ESPERANDO_DISENO' || post?.task_id_relacionada);

  async function submit() {
    if (!v.redes.length) return setError('Elige al menos una red social.');
    if (!v.titulo.trim()) return setError('Escribe un título para la publicación.');
    if (!v.copy.trim()) return setError('Falta el copy o el guion.');
    if (!v.fecha) return setError('Elige fecha y hora de publicación.');
    const payload = {
      red_social: v.redes[0],
      ...(varias ? { redes: v.redes } : {}),
      titulo: v.titulo,
      formato: v.formato.trim() || null,
      pilar_contenido: v.pilar_contenido.trim() || null,
      copy: v.copy,
      fecha_publicacion: new Date(v.fecha).toISOString(),
      estado: v.estado,
      responsable_id: v.responsable_id || profile?.id,
    };
    try {
      if (post) await update.mutateAsync({ id: post.id, patch: payload });
      else {
        const creada = await create.mutateAsync(payload);
        await onCreada?.(creada);
      }
      notify(post ? 'Publicación actualizada.' : 'Publicación creada.', 'success');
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
        title={editing ? 'Publicación' : 'Nueva publicación'}
        size="lg"
        footer={
          <>
            {editing && can('REDES_SOCIALES', 'eliminar') && (
              <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmDel(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              {readOnly ? 'Cerrar' : 'Cancelar'}
            </Button>
            {!readOnly && (
              <Button loading={create.isPending || update.isPending} onClick={() => void submit()}>
                {editing ? 'Guardar cambios' : 'Crear publicación'}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          {post && (post.task_id_relacionada || tareas.length > 0) && (
            <div className="space-y-2.5 rounded-md border border-info/25 bg-info/[0.07] px-3.5 py-2.5 text-[12.5px] text-ink-secondary">
              <div className="flex items-center gap-2.5">
                <Share2 className="h-3.5 w-3.5 shrink-0 text-info" />
                <span className="flex-1">{resumenDelMaterial}</span>
                {/* Sin la tarea a la vista (cargando o sin permiso para leerla) se deja el acceso directo al requerimiento pedido. */}
                {verDiseno && post.task_id_relacionada && nDisenos === 0 && (
                  <Link to={`/diseno?tarea=${post.task_id_relacionada}`} className="text-xs font-medium text-info hover:underline">
                    Abrir requerimiento
                  </Link>
                )}
              </div>
              {/* El material de ESTA publicación: el diseño de quien diseña y el video de quien produce. */}
              {tareas.map((t) => (
                <div key={t.id} className="space-y-2">
                  <div className="flex items-center gap-2.5 border-t border-info/20 pt-2.5">
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-ink-primary">{t.titulo}</span>
                    <Link to={rutaDeMaterial(t)} className="shrink-0 text-xs font-medium text-info hover:underline">
                      {t.area === 'AUDIOVISUAL' ? 'Abrir video' : 'Abrir requerimiento'}
                    </Link>
                  </div>
                  <DisenoEnDrive task={t} variante="detalle" />
                </div>
              ))}
            </div>
          )}

          <SelectorVarias
            etiqueta="Red social"
            opciones={REDES_SOCIALES.map((r) => ({ valor: r, etiqueta: RED_LABEL[r], color: RED_COLOR[r] }))}
            valor={v.redes}
            onChange={(redes) => {
              set({ redes: redes as RedSocial[] });
              setError(undefined);
            }}
            unaSola={!varias}
            disabled={readOnly}
            error={error && !v.redes.length ? error : undefined}
          />

          <Input
            id="titulo"
            label="Título interno"
            value={v.titulo}
            onChange={(e) => {
              set({ titulo: e.target.value });
              setError(undefined);
            }}
            placeholder="Ej. Seis negocios, un solo enlace"
            error={error && v.redes.length && !v.titulo.trim() ? error : undefined}
            {...dis}
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <Input id="fecha" type="datetime-local" label="Fecha y hora" value={v.fecha} onChange={(e) => set({ fecha: e.target.value })} {...dis} />
            <Input id="formato" label="Formato" list="formatos-post" value={v.formato} onChange={(e) => set({ formato: e.target.value })} placeholder="Carrusel, Reel, Story…" {...dis} />
            <Input id="pilar" label="Pilar de contenido" list="pilares" value={v.pilar_contenido} onChange={(e) => set({ pilar_contenido: e.target.value })} placeholder="Producto, Educación…" {...dis} />
          </div>
          <datalist id="formatos-post">
            {FORMATOS_PIEZA.map((f) => (
              <option key={f.formato} value={f.formato} />
            ))}
          </datalist>
          <datalist id="pilares">
            {PILARES.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>

          <Textarea
            id="copy"
            label="Copy / guion"
            value={v.copy}
            onChange={(e) => {
              set({ copy: e.target.value });
              setError(undefined);
            }}
            rows={6}
            placeholder="Texto de la publicación o guion técnico de grabación"
            error={error && v.titulo.trim() && !v.copy.trim() ? error : undefined}
            {...dis}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Select id="estado" label="Estado" value={v.estado} onChange={(e) => set({ estado: e.target.value as PostEstado })} {...dis}>
              {estados.map((s) => (
                <option key={s} value={s}>
                  {ESTADO_POST_LABEL[s]}
                </option>
              ))}
            </Select>
            <Select id="resp" label="Responsable" value={v.responsable_id} onChange={(e) => set({ responsable_id: e.target.value })} {...dis}>
              {profiles
                .filter((p) => p.activo)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} · {ROL_CORTO[p.rol_principal]}
                  </option>
                ))}
            </Select>
          </div>

          {error && v.redes.length > 0 && v.titulo.trim() && v.copy.trim() && <p className="text-xs text-danger">{error}</p>}
        </div>
      </Modal>

      <ConfirmModal
        open={confirmDel}
        title="Eliminar publicación"
        message={`«${post?.titulo ?? ''}» se eliminará de la parrilla. Si tenía una solicitud en Diseño, esa tarea se conserva sin enlace.`}
        loading={remove.isPending}
        onClose={() => setConfirmDel(false)}
        onConfirm={async () => {
          if (!post) return;
          await remove.mutateAsync(post.id);
          setConfirmDel(false);
          onClose();
        }}
      />
    </>
  );
}
