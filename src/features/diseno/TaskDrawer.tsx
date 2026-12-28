import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Share2, Trash2 } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Drawer } from '@/components/ui';
import { HiloComentarios } from '@/components/HiloComentarios';
import { useAuth } from '@/hooks/useAuth';
import { useLeerAvisosDe } from '@/hooks/useNotificaciones';
import { useAddComment, useComments, useDeleteTask, useMencionables, usePosts, useProfiles, useUpdateTask } from '@/hooks/useHub';
import { isCeo, puedeCambiarFechas } from '@/lib/permissions';
import { fmtDate } from '@/lib/format';
import { ESTADO_TAREA_LABEL } from '@/lib/labels';
import { ESTADO_TAREA_STYLE } from '@/lib/styles';
import { hostOf, safeUrl } from '@/lib/url';
import { alMoverDireccion } from '@/lib/vencidas';
import { Field } from '@/components/shared';
import { checklistDe, conChecklist } from '@/lib/checklist';
import { opcionesDePublicacion } from '@/lib/disenoEnlaces';
import type { ItemChecklist, Task } from '@/types/domain';
import { Aprobacion } from './Aprobacion';
import { ChecklistTarea } from './Checklist';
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
  const fechaBloqueada = canEdit && !!task && !puedeCambiarFechas(profile, task, profiles);
  const update = useUpdateTask();
  const remove = useDeleteTask();
  useLeerAvisosDe(task?.id); // lo que la campana avisaba de esta tarea ya se está viendo

  // Los valores del formulario se recalculan solo si cambia algo que el formulario muestra: si se marca la lista de verificación (o llega
  // una recarga con los mismos datos), lo que la persona estaba escribiendo no se borra.
  const initialJson = task ? JSON.stringify(taskToValues(task)) : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initial = useMemo(() => (task ? taskToValues(task) : null), [initialJson]);
  const [values, setValues] = useState<TaskFormValues | null>(initial);
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => setValues(initial), [initial]);

  const dirty = !!values && !!initial && JSON.stringify(values) !== JSON.stringify(initial);
  const solicitante = profiles.find((p) => p.id === task?.creado_por);
  const postId = task?.metadata_json.social_post_id;
  const verRedes = can('REDES_SOCIALES', 'ver');
  const posts = usePosts(verRedes);
  const post = posts.data?.find((p) => p.id === postId);
  // Si Redes la pidió desde su publicación, el enlace va en las dos direcciones y no se cambia desde aquí.
  const pedidaPorRedes = !!task && !!post && post.task_id_relacionada === task.id;
  const publicaciones = canEdit && posts.data ? opcionesDePublicacion(posts.data, initial?.social_post_id) : undefined;

  async function save() {
    if (!task || !values) return;
    if (!values.titulo.trim()) return;
    const n = valuesToNewTask(values, task);
    const patch = {
      titulo: n.titulo,
      descripcion: n.descripcion,
      prioridad: n.prioridad,
      estado: n.estado,
      asignado_a: n.asignado_a,
      // La fecha solo se envía si cambió el día: así conserva su hora (el formulario le pondría las 18:00) y una fecha de Dirección ni se toca.
      ...(values.fecha_limite === initial?.fecha_limite ? {} : { fecha_limite: n.fecha_limite }),
      etiquetas: n.etiquetas,
      metadata_json: n.metadata_json,
    };
    // Cambiar el estado desde el cajón cuenta como mover la tarjeta (en el celular no se puede arrastrar).
    await update.mutateAsync({ id: task.id, patch: n.estado === task.estado ? patch : alMoverDireccion(task, patch, isCeo(profile)) });
  }

  // La lista de verificación se guarda sola con cada cambio (no espera a «Guardar cambios») y solo toca su parte del JSON.
  const checklist = useMemo(() => (task ? checklistDe(task) : []), [task]);
  function guardarChecklist(items: ItemChecklist[]) {
    if (!task) return;
    update.mutate({ id: task.id, patch: { metadata_json: conChecklist(task.metadata_json, items) } });
  }

  const entregables = (task?.metadata_json.entregables ?? []).filter((e) => safeUrl(e.url));
  const estadoStyle = task ? ESTADO_TAREA_STYLE[task.estado] : null;
  const esDireccion = isCeo(profile);
  // Cuando Dirección está decidiendo, los entregables van junto a los botones y no se repiten más abajo.
  const decidiendo = esDireccion && task?.estado === 'EN_REVISION';
  const listaEntregables = entregables.length > 0 && (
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
  );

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

            <Aprobacion task={task} esDireccion={esDireccion} hayCambios={dirty}>
              {listaEntregables || <p className="text-xs text-ink-muted">Todavía no tiene enlaces de entregables. Revisa los comentarios.</p>}
            </Aprobacion>

            {postId && (
              <div className="flex items-center gap-2.5 rounded-md border border-info/25 bg-info/[0.07] px-3.5 py-2.5 text-[12.5px] text-ink-secondary">
                <Share2 className="h-3.5 w-3.5 shrink-0 text-info" />
                <span className="min-w-0 flex-1">
                  {pedidaPorRedes ? 'Solicitado desde Redes Sociales' : post ? 'Para la publicación de Redes' : 'Enlazado a una publicación de Redes'}
                  {post && (
                    <>
                      : <strong className="font-medium text-ink-primary">{post.titulo}</strong>
                    </>
                  )}
                </span>
                {verRedes && (
                  <Link to={`/redes?publicacion=${postId}`} className="shrink-0 text-xs font-medium text-info hover:underline">
                    Ver publicación
                  </Link>
                )}
              </div>
            )}

            <TaskFields
              values={values}
              onChange={(patch) => setValues({ ...values, ...patch })}
              profiles={profiles}
              readOnly={!canEdit}
              fechaBloqueada={fechaBloqueada}
              puedeAprobar={esDireccion}
              paraRedes={!!values.social_post_id}
              publicaciones={publicaciones}
              publicacionBloqueada={pedidaPorRedes ? 'Esta tarea la pidió Redes desde su publicación, así que no se puede cambiar de publicación.' : undefined}
              showEstado
            />

            {!canEdit && (
              <p className="-mt-3 text-xs text-ink-muted">Tu rol puede consultar este requerimiento y comentar, pero no editarlo.</p>
            )}

            {(canEdit || checklist.length > 0) && <ChecklistTarea items={checklist} readOnly={!canEdit} onChange={guardarChecklist} />}

            {!decidiendo && listaEntregables}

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
export function Comments({ taskId, meId, vacio, placeholder }: { taskId: string; meId?: string; vacio?: string; placeholder?: string }) {
  const { data: comments = [], isLoading } = useComments(taskId);
  const { data: profiles = [] } = useProfiles();
  const add = useAddComment(taskId);
  // Solo se puede mencionar a quien ve este requerimiento (la base lo vuelve a comprobar y no avisa a nadie más).
  const { data: idsMencionables = [] } = useMencionables(taskId);
  const mencionables = useMemo(() => profiles.filter((p) => idsMencionables.includes(p.id)), [profiles, idsMencionables]);
  return (
    <HiloComentarios
      comentarios={comments}
      cargando={isLoading}
      perfiles={profiles}
      meId={meId}
      onEnviar={(texto, menciones) => add.mutateAsync({ contenido: texto, menciones })}
      enviando={add.isPending}
      mencionables={mencionables}
      vacio={vacio ?? 'Sin comentarios. Aquí se registran las observaciones de revisión y ajustes.'}
      placeholder={placeholder ?? 'Escribe una observación… (Ctrl + Enter para enviar)'}
    />
  );
}
