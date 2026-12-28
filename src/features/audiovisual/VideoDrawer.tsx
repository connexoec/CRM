import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Send, Share2, Trash2, TriangleAlert } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Drawer } from '@/components/ui';
import { Field } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useLeerAvisosDe } from '@/hooks/useNotificaciones';
import { useDeleteTask, usePosts, useProfiles, useUpdateTask } from '@/hooks/useHub';
import { advertencias, CHECKLIST_VIDEO, enviadoARedes, etapaDe, motivoNoEnviable } from '@/lib/audiovisual';
import { checklistDe, conChecklist } from '@/lib/checklist';
import { opcionesDePublicacion } from '@/lib/disenoEnlaces';
import { fmtDate, fmtDay, fmtTime } from '@/lib/format';
import { isCeo, puedeCambiarFechas } from '@/lib/permissions';
import { hostOf, safeUrl } from '@/lib/url';
import { alMoverDireccion } from '@/lib/vencidas';
import { Aprobacion } from '@/features/diseno/Aprobacion';
import { ChecklistTarea } from '@/features/diseno/Checklist';
import { Comments } from '@/features/diseno/TaskDrawer';
import type { ItemChecklist, Task } from '@/types/domain';
import { EtapaChip } from './parts';
import { valuesToVideoTask, VideoFields, videoToValues, type VideoFormValues } from './VideoForm';

interface Props {
  task: Task | null;
  onClose: () => void;
  onEnviar: (id: string) => void;
}

export function VideoDrawer({ task, onClose, onEnviar }: Props) {
  const { can, profile } = useAuth();
  const canEdit = can('AUDIOVISUAL', 'editar');
  const canDelete = can('AUDIOVISUAL', 'eliminar');
  const { data: profiles = [] } = useProfiles();
  const fechaBloqueada = canEdit && !!task && !puedeCambiarFechas(profile, task, profiles);
  const update = useUpdateTask();
  const remove = useDeleteTask();
  useLeerAvisosDe(task?.id);

  // Igual que en Diseño: el formulario solo se recalcula si cambia algo que muestra.
  const initialJson = task ? JSON.stringify(videoToValues(task)) : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initial = useMemo(() => (task ? videoToValues(task) : null), [initialJson]);
  const [values, setValues] = useState<VideoFormValues | null>(initial);
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => setValues(initial), [initial]);

  const dirty = !!values && !!initial && JSON.stringify(values) !== JSON.stringify(initial);
  const solicitante = profiles.find((p) => p.id === task?.creado_por);
  const esDireccion = isCeo(profile);
  const envio = task ? enviadoARedes(task) : null;
  const enviadoPor = profiles.find((p) => p.id === envio?.por);
  const verRedes = can('REDES_SOCIALES', 'ver');
  const posts = usePosts(verRedes);
  const postId = task?.metadata_json.social_post_id;
  const post = posts.data?.find((p) => p.id === postId);
  const publicaciones = canEdit && posts.data ? opcionesDePublicacion(posts.data, initial?.social_post_id) : undefined;

  async function save() {
    if (!task || !values || !values.titulo.trim()) return;
    const n = valuesToVideoTask(values, task);
    const patch = {
      titulo: n.titulo,
      descripcion: n.descripcion,
      prioridad: n.prioridad,
      estado: n.estado,
      asignado_a: n.asignado_a,
      ...(values.fecha_limite === initial?.fecha_limite ? {} : { fecha_limite: n.fecha_limite }),
      etiquetas: n.etiquetas,
      metadata_json: n.metadata_json,
    };
    const cambiaEtapa = values.etapa !== initial?.etapa;
    await update.mutateAsync({ id: task.id, patch: cambiaEtapa ? alMoverDireccion(task, patch, esDireccion) : patch });
  }

  const checklist = useMemo(() => (task ? checklistDe(task) : []), [task]);
  function guardarChecklist(items: ItemChecklist[]) {
    if (!task) return;
    update.mutate({ id: task.id, patch: { metadata_json: conChecklist(task.metadata_json, items) } });
  }

  const etapa = task ? etapaDe(task) : null;
  const finales = (task?.metadata_json.entregables ?? []).filter((e) => safeUrl(e.url));
  const avisos = task && etapa !== 'IDEA' && etapa !== 'GUION' && etapa !== 'GRABACION' ? advertencias(task) : [];
  const motivo = task ? motivoNoEnviable(task) : null;
  const decidiendo = esDireccion && task?.estado === 'EN_REVISION';
  const listaFinales = finales.length > 0 && (
    <div>
      <p className="eyebrow mb-2">Material final</p>
      <ul className="flex flex-wrap gap-2">
        {finales.map((e, i) => (
          <li key={i}>
            <a
              href={safeUrl(e.url)!}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-2 rounded-md border border-line-strong bg-surface-elevated/60 px-3 py-1.5 text-[12.5px] text-ink-primary transition-colors hover:border-accent/45"
            >
              <ExternalLink className="h-3.5 w-3.5 text-accent-text" aria-hidden />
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
        width="max-w-[640px]"
        eyebrow="Video · Audiovisual"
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
        {task && values && etapa && (
          <div className="space-y-7">
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-line bg-surface-base/50 p-4 sm:grid-cols-3">
              <Field label="Va en">
                <EtapaChip etapa={etapa} />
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
              <Field label="Creado">
                <span className="num">{fmtDate(task.creado_en)}</span>
              </Field>
            </div>

            <Aprobacion task={task} esDireccion={esDireccion} hayCambios={dirty} cosa="Video">
              {listaFinales || <p className="text-xs text-ink-muted">Todavía no tiene el enlace del material final. Revisa los comentarios.</p>}
            </Aprobacion>

            {task.estado === 'APROBADO' && !envio && canEdit && (
              <section className="space-y-3 rounded-lg border border-success/30 bg-success/[0.07] p-4">
                <h3 className="flex items-center gap-2 text-[13.5px] font-semibold text-ink-primary">
                  <Send className="h-4 w-4 text-success" aria-hidden /> Listo para publicar
                </h3>
                <p className="text-[12.5px] text-ink-secondary">{motivo ?? 'Envíalo a Redes con su material final, los recursos y una nota.'}</p>
                {dirty && <p className="text-xs text-warning">Guarda o descarta los cambios del formulario antes de enviar.</p>}
                <Button size="sm" disabled={!!motivo || dirty} onClick={() => onEnviar(task.id)}>
                  <Send className="h-3.5 w-3.5" /> Enviar a Redes
                </Button>
              </section>
            )}

            {envio && (
              <section className="space-y-1.5 rounded-lg border border-teal/30 bg-teal/[0.08] p-4 text-[12.5px] text-ink-secondary">
                <h3 className="flex items-center gap-2 text-[13.5px] font-semibold text-ink-primary">
                  <Send className="h-4 w-4 text-teal" aria-hidden /> Enviado a Redes
                </h3>
                <p>
                  {fmtDay(envio.en)} · {fmtTime(envio.en)}
                  {enviadoPor && ` · ${enviadoPor.nombre}`}
                </p>
                {envio.nota && <p className="text-ink-primary">«{envio.nota}»</p>}
                {verRedes && (
                  <Link to={`/redes?publicacion=${envio.post_id}`} className="inline-block font-medium text-teal hover:underline">
                    Ver la publicación{post ? `: ${post.titulo}` : ''}
                  </Link>
                )}
                {esDireccion && <p className="text-xs text-ink-muted">Para pedir cambios, cambia la etapa a «Ajustes» y guarda: Redes recibe el aviso de no publicarlo todavía.</p>}
              </section>
            )}

            {!envio && postId && (
              <div className="flex items-center gap-2.5 rounded-md border border-info/25 bg-info/[0.07] px-3.5 py-2.5 text-[12.5px] text-ink-secondary">
                <Share2 className="h-3.5 w-3.5 shrink-0 text-info" aria-hidden />
                <span className="min-w-0 flex-1">
                  {post ? 'Para la publicación de Redes' : 'Enlazado a una publicación de Redes'}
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

            {avisos.length > 0 && (
              <ul className="space-y-1 rounded-md border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-[12.5px] text-ink-primary">
                {avisos.map((a) => (
                  <li key={a} className="flex items-start gap-2">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden /> {a}
                  </li>
                ))}
              </ul>
            )}

            <VideoFields
              values={values}
              onChange={(patch) => setValues({ ...values, ...patch })}
              profiles={profiles}
              readOnly={!canEdit}
              fechaBloqueada={fechaBloqueada}
              puedeAprobar={esDireccion}
              enviado={!!envio}
              publicaciones={publicaciones}
            />

            {!canEdit && <p className="-mt-3 text-xs text-ink-muted">Tu rol puede consultar este video y comentar, pero no editarlo.</p>}

            {(canEdit || checklist.length > 0) && (
              <ChecklistTarea items={checklist} readOnly={!canEdit} onChange={guardarChecklist} listaEstandar={CHECKLIST_VIDEO} nombreEstandar="video" />
            )}

            {!decidiendo && listaFinales}

            <Comments taskId={task.id} meId={profile?.id} vacio="Sin comentarios. Aquí van las observaciones de revisión y los cambios." />
          </div>
        )}
      </Drawer>

      <ConfirmModal
        open={confirmDel}
        title="Eliminar video"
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
