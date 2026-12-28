import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bug, CalendarDays, LayoutTemplate, Server, Trash2 } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Drawer } from '@/components/ui';
import { Field } from '@/components/shared';
import { Comments } from '@/features/diseno/TaskDrawer';
import { useAuth } from '@/hooks/useAuth';
import { useLeerAvisosDe } from '@/hooks/useNotificaciones';
import { useDeleteTask, useProfiles, useUpdateTask } from '@/hooks/useHub';
import { isCeo, puedeCambiarFechas } from '@/lib/permissions';
import { alMoverDireccion } from '@/lib/vencidas';
import { fmtDate } from '@/lib/format';
import { CATEGORIA_SISTEMAS_LABEL, ESTADO_TAREA_SISTEMAS_LABEL } from '@/lib/labels';
import { ESTADO_TAREA_STYLE } from '@/lib/styles';
import type { SysApp, SysError, Task } from '@/types/domain';
import { TareaCampos, tareaAValores, validarTarea, valoresATarea, type TareaValues } from './TareaForm';

interface TareaDrawerProps {
  task: Task | null;
  activos: SysApp[];
  errores: SysError[];
  onClose: () => void;
  onAbrirError: (id: string) => void;
  onAbrirActivo: (id: string) => void;
}

export function TareaDrawer({ task, activos, errores, onClose, onAbrirError, onAbrirActivo }: TareaDrawerProps) {
  const { can, profile } = useAuth();
  const canEdit = can('SISTEMAS', 'editar');
  const canDelete = can('SISTEMAS', 'eliminar');
  const { data: profiles = [] } = useProfiles();
  const fechaBloqueada = canEdit && !!task && !puedeCambiarFechas(profile, task, profiles);
  const update = useUpdateTask();
  const remove = useDeleteTask();
  useLeerAvisosDe(task?.id); // lo que la campana avisaba de esta tarea ya se está viendo

  const initial = useMemo(() => (task ? tareaAValores(task) : null), [task]);
  const [values, setValues] = useState<TareaValues | null>(initial);
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => setValues(initial), [initial]);

  const dirty = !!values && !!initial && JSON.stringify(values) !== JSON.stringify(initial);
  const error = values ? validarTarea(values) : null;
  const creador = profiles.find((p) => p.id === task?.creado_por);
  const errorOrigen = task?.metadata_json.error_id ? errores.find((e) => e.id === task.metadata_json.error_id) : undefined;
  const activo = task?.metadata_json.activo_id ? activos.find((a) => a.id === task.metadata_json.activo_id) : undefined;
  const estadoStyle = task ? ESTADO_TAREA_STYLE[task.estado] : null;

  async function save() {
    if (!task || !values || error) return;
    const n = valoresATarea(values, task);
    const patch = {
      titulo: n.titulo,
      descripcion: n.descripcion,
      prioridad: n.prioridad,
      estado: n.estado,
      asignado_a: n.asignado_a,
      // Una fecha solo se envía si cambió el día: así conserva su hora y las fechas de Dirección ni se tocan.
      ...(values.fecha_inicio === initial?.fecha_inicio ? {} : { fecha_inicio: n.fecha_inicio }),
      ...(values.fecha_limite === initial?.fecha_limite ? {} : { fecha_limite: n.fecha_limite }),
      etiquetas: n.etiquetas,
      metadata_json: n.metadata_json,
    };
    await update.mutateAsync({ id: task.id, patch: n.estado === task.estado ? patch : alMoverDireccion(task, patch, isCeo(profile)) });
  }

  return (
    <>
      <Drawer
        open={!!task}
        onClose={onClose}
        eyebrow={task ? `Tarea de Sistemas · ${CATEGORIA_SISTEMAS_LABEL[task.metadata_json.categoria ?? 'MANTENIMIENTO']}` : undefined}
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
                <Button loading={update.isPending} disabled={!dirty || !!error} onClick={() => void save()}>
                  Guardar cambios
                </Button>
              )}
            </>
          )
        }
      >
        {task && values && (
          <div className="space-y-7">
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-line bg-surface-base/50 p-4 sm:grid-cols-3">
              <Field label="Estado">
                <span className="inline-flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${estadoStyle?.dot}`} />
                  {ESTADO_TAREA_SISTEMAS_LABEL[task.estado]}
                </span>
              </Field>
              <Field label="Creada por">
                {creador ? (
                  <span className="inline-flex items-center gap-2">
                    <Avatar name={creador.nombre} size="xs" /> {creador.nombre}
                  </span>
                ) : (
                  '—'
                )}
              </Field>
              <Field label="Creada">
                <span className="num">{fmtDate(task.creado_en)}</span>
              </Field>
            </div>

            {task.metadata_json.seo_bloque_id && can('SEO', 'ver') && (
              <Link
                to={`/seo?bloque=${task.metadata_json.seo_bloque_id}`}
                className="flex items-center gap-2.5 rounded-md border border-info/30 bg-info/[0.07] px-3.5 py-2.5 text-[12.5px] text-ink-secondary transition-colors hover:bg-info/[0.12]"
              >
                <LayoutTemplate className="h-3.5 w-3.5 shrink-0 text-info" aria-hidden />
                <span className="min-w-0 flex-1">Cambio de textos de la web pedido por SEO.</span>
                <span className="shrink-0 text-xs font-medium text-info">Ver la vista previa</span>
              </Link>
            )}

            {(errorOrigen || activo) && (
              <div className="space-y-2">
                {errorOrigen && (
                  <button
                    type="button"
                    onClick={() => onAbrirError(errorOrigen.id)}
                    className="flex w-full items-center gap-2.5 rounded-md border border-danger/25 bg-danger/[0.07] px-3.5 py-2.5 text-left text-[12.5px] text-ink-secondary transition-colors hover:bg-danger/[0.12]"
                  >
                    <Bug className="h-3.5 w-3.5 shrink-0 text-danger" aria-hidden />
                    <span className="min-w-0 flex-1">
                      Nació de un error: <strong className="font-medium text-ink-primary">{errorOrigen.mensaje}</strong>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-danger">Ver error</span>
                  </button>
                )}
                {activo && (
                  <button
                    type="button"
                    onClick={() => onAbrirActivo(activo.id)}
                    className="flex w-full items-center gap-2.5 rounded-md border border-line bg-surface-base/50 px-3.5 py-2.5 text-left text-[12.5px] text-ink-secondary transition-colors hover:border-accent/40"
                  >
                    <Server className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden />
                    <span className="min-w-0 flex-1">
                      Sobre <strong className="font-medium text-ink-primary">{activo.nombre}</strong>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-accent-text">Ver ficha</span>
                  </button>
                )}
              </div>
            )}

            <TareaCampos values={values} onChange={(patch) => setValues({ ...values, ...patch })} profiles={profiles} activos={activos} readOnly={!canEdit} fechaBloqueada={fechaBloqueada} showEstado error={error ?? undefined} />

            {task.fecha_limite && (
              <Link to="/calendario" className="inline-flex items-center gap-2 text-xs font-medium text-accent-text hover:underline">
                <CalendarDays className="h-3.5 w-3.5" /> Ver en el Calendario general
              </Link>
            )}

            {!canEdit && <p className="-mt-3 text-xs text-ink-muted">Tu rol puede consultar esta tarea y comentar, pero no editarla.</p>}

            <Comments taskId={task.id} meId={profile?.id} />
          </div>
        )}
      </Drawer>

      <ConfirmModal
        open={confirmDel}
        title="Eliminar tarea"
        message={`«${task?.titulo ?? ''}» se eliminará junto con sus comentarios y saldrá del Calendario. Esta acción no se puede deshacer.`}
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
