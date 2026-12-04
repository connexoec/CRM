import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, MessageSquare, Send, Share2, Trash2 } from 'lucide-react';
import { Avatar, Badge, Button, ConfirmModal, Drawer, Spinner, Textarea } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useAddComment, useComments, useDeleteTask, usePosts, useProfiles, useUpdateTask } from '@/hooks/useHub';
import { fmtDate, relativeTime } from '@/lib/format';
import { ESTADO_TAREA_LABEL } from '@/lib/labels';
import { ESTADO_TAREA_STYLE } from '@/lib/styles';
import { hostOf, safeUrl } from '@/lib/url';
import { Field } from '@/components/shared';
import type { Task } from '@/types/domain';
import { TaskFields, taskToValues, valuesToNewTask, type TaskFormValues } from './TaskForm';

interface TaskDrawerProps {
  task: Task | null;
  onClose: () => void;
}

export function TaskDrawer({ task, onClose }: TaskDrawerProps) {
  const { can, profile } = useAuth();
  const canEdit = can('DISENO', 'editar');
  const canDelete = can('DISENO', 'eliminar');
  const { data: profiles = [] } = useProfiles();
  const update = useUpdateTask();
  const remove = useDeleteTask();

  const initial = useMemo(() => (task ? taskToValues(task) : null), [task]);
  const [values, setValues] = useState<TaskFormValues | null>(initial);
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => setValues(initial), [initial]);

  const dirty = !!values && !!initial && JSON.stringify(values) !== JSON.stringify(initial);
  const solicitante = profiles.find((p) => p.id === task?.creado_por);
  const postId = task?.metadata_json.social_post_id;
  const posts = usePosts(can('REDES_SOCIALES', 'ver') && !!postId);
  const post = posts.data?.find((p) => p.id === postId);

  async function save() {
    if (!task || !values) return;
    if (!values.titulo.trim()) return;
    const n = valuesToNewTask(values, task);
    await update.mutateAsync({
      id: task.id,
      patch: {
        titulo: n.titulo,
        descripcion: n.descripcion,
        prioridad: n.prioridad,
        estado: n.estado,
        asignado_a: n.asignado_a,
        fecha_limite: n.fecha_limite,
        etiquetas: n.etiquetas,
        metadata_json: n.metadata_json,
      },
    });
  }

  const entregables = (task?.metadata_json.entregables ?? []).filter((e) => safeUrl(e.url));
  const estadoStyle = task ? ESTADO_TAREA_STYLE[task.estado] : null;

  return (
    <>
      <Drawer
        open={!!task}
        onClose={onClose}
        eyebrow="Requerimiento de diseño"
        title={task?.titulo}
        footer={
          task && (
            <>
              {canDelete && (
                <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmDel(true)}>
                  <Trash2 className="h-3.5 w-3.5" /> Eliminar
                </Button>
              )}
              <Button variant="ghost" onClick={onClose}>
                {dirty ? 'Descartar' : 'Cerrar'}
              </Button>
              {canEdit && (
                <Button loading={update.isPending} disabled={!dirty || !values?.titulo.trim()} onClick={() => void save()}>
                  Guardar cambios
                </Button>
              )}
            </>
          )
        }
      >
        {task && values && (
          <div className="space-y-7">
            {/* Ficha rápida */}
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-line bg-surface-base/50 p-4 sm:grid-cols-3">
              <Field label="Estado">
                <span className="inline-flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${estadoStyle?.dot}`} />
                  {ESTADO_TAREA_LABEL[task.estado]}
                </span>
              </Field>
              <Field label="Solicitante">
                {solicitante ? (
                  <span className="inline-flex items-center gap-2">
                    <Avatar name={solicitante.nombre} size="xs" /> {solicitante.nombre}
                  </span>
                ) : (
                  '—'
                )}
              </Field>
              <Field label="Emitido">
                <span className="num">{fmtDate(task.creado_en)}</span>
              </Field>
            </div>

            {postId && (
              <div className="flex items-center gap-2.5 rounded-md border border-info/25 bg-info/[0.07] px-3.5 py-2.5 text-[12.5px] text-ink-secondary">
                <Share2 className="h-3.5 w-3.5 shrink-0 text-info" />
                <span className="min-w-0 flex-1">
                  Solicitado desde Redes Sociales
                  {post && (
                    <>
                      : <strong className="font-medium text-ink-primary">{post.titulo}</strong>
                    </>
                  )}
                </span>
                {can('REDES_SOCIALES', 'ver') && (
                  <Link to="/redes" className="shrink-0 text-xs font-medium text-info hover:underline">
                    Ver publicación
                  </Link>
                )}
              </div>
            )}

            <TaskFields values={values} onChange={(patch) => setValues({ ...values, ...patch })} profiles={profiles} readOnly={!canEdit} showEstado />

            {!canEdit && (
              <p className="-mt-3 text-xs text-ink-muted">Tu rol puede consultar este requerimiento y comentar, pero no editarlo.</p>
            )}

            {entregables.length > 0 && (
              <div>
                <p className="eyebrow mb-2">Entregables</p>
                <ul className="flex flex-wrap gap-2">
                  {entregables.map((e, i) => (
                    <li key={i}>
                      <a
                        href={safeUrl(e.url)!}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-2 rounded-md border border-line-strong bg-surface-elevated/60 px-3 py-1.5 text-[12.5px] text-ink-primary transition-colors hover:border-accent/45"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-accent-text" />
                        {e.titulo}
                        <span className="text-ink-muted">{hostOf(e.url)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <Comments taskId={task.id} meId={profile?.id} />
          </div>
        )}
      </Drawer>

      <ConfirmModal
        open={confirmDel}
        title="Eliminar requerimiento"
        message={`«${task?.titulo ?? ''}» se eliminará junto con sus comentarios. Esta acción no se puede deshacer.`}
        loading={remove.isPending}
        onClose={() => setConfirmDel(false)}
        onConfirm={async () => {
          if (!task) return;
          await remove.mutateAsync(task.id);
          setConfirmDel(false);
          onClose();
        }}
      />
    </>
  );
}

/** Hilo de comentarios de una tarea (lo reutilizan los requerimientos de Diseño y las tareas de Sistemas). */
export function Comments({ taskId, meId }: { taskId: string; meId?: string }) {
  const { data: comments = [], isLoading } = useComments(taskId);
  const { data: profiles = [] } = useProfiles();
  const add = useAddComment(taskId);
  const [text, setText] = useState('');

  async function send() {
    if (!text.trim()) return;
    await add.mutateAsync(text);
    setText('');
  }

  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-ink-muted" />
        <h3 className="card-title">Comentarios</h3>
        <Badge>{comments.length}</Badge>
      </div>

      {isLoading ? (
        <div className="py-6 text-center text-ink-muted">
          <Spinner className="mx-auto h-4 w-4" />
        </div>
      ) : comments.length === 0 ? (
        <p className="rounded-md border border-dashed border-line-strong px-3 py-4 text-center text-xs text-ink-muted">
          Sin comentarios. Aquí se registran las observaciones de revisión y ajustes.
        </p>
      ) : (
        <ul className="space-y-3">
          {comments.map((c) => {
            const autor = profiles.find((p) => p.id === c.user_id);
            const mine = c.user_id === meId;
            return (
              <li key={c.id} className="flex gap-3">
                <Avatar name={autor?.nombre ?? '?'} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px]">
                    <span className="font-medium text-ink-primary">{autor?.nombre ?? 'Usuario'}</span>
                    {mine && <span className="ml-1.5 text-ink-muted">(tú)</span>}
                    <span className="ml-2 text-ink-muted">{relativeTime(c.creado_en)}</span>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap rounded-md border border-line bg-surface-base/50 px-3 py-2 text-[13px] leading-relaxed text-ink-secondary">
                    {c.contenido}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 space-y-2">
        <Textarea
          aria-label="Nuevo comentario"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void send();
          }}
          placeholder="Escribe una observación… (Ctrl + Enter para enviar)"
          rows={3}
          className="!min-h-[72px]"
        />
        <div className="flex justify-end">
          <Button size="sm" variant="secondary" loading={add.isPending} disabled={!text.trim()} onClick={() => void send()}>
            <Send className="h-3.5 w-3.5" /> Comentar
          </Button>
        </div>
      </div>
    </section>
  );
}
