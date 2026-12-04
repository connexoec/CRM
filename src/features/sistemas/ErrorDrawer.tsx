import { useEffect, useState } from 'react';
import { CheckCircle2, EyeOff, ListPlus, RotateCcw, Trash2, UserCheck } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Drawer, Textarea } from '@/components/ui';
import { Field } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useCreateTask, useDeleteSysError, useUpdateSysError } from '@/hooks/useHub';
import { fmtDate, fmtTime, relativeTime } from '@/lib/format';
import { ENTORNO_LABEL, NIVEL_ERROR_LABEL } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import type { Prioridad, Profile, SysApp, SysError, Task } from '@/types/domain';
import { EstadoErrorBadge, NivelErrorBadge } from './parts';

interface ErrorDrawerProps {
  error: SysError | null;
  activos: SysApp[];
  profiles: Profile[];
  tareas: Task[];
  onClose: () => void;
  onAbrirTarea: (id: string) => void;
  onAbrirActivo: (id: string) => void;
}

const PRIORIDAD_POR_NIVEL: Record<SysError['nivel'], Prioridad> = { CRITICO: 'URGENTE', ERROR: 'ALTA', AVISO: 'MEDIA' };
const DIAS_POR_NIVEL: Record<SysError['nivel'], number> = { CRITICO: 1, ERROR: 3, AVISO: 7 };

export function ErrorDrawer({ error, activos, profiles, tareas, onClose, onAbrirTarea, onAbrirActivo }: ErrorDrawerProps) {
  const { can, profile } = useAuth();
  const canEdit = can('SISTEMAS', 'editar');
  const canDelete = can('SISTEMAS', 'eliminar');
  const canCreateTask = can('SISTEMAS', 'crear') && canEdit;
  const update = useUpdateSysError();
  const remove = useDeleteSysError();
  const createTask = useCreateTask();

  const [cierre, setCierre] = useState<'RESUELTO' | 'IGNORADO' | null>(null);
  const [nota, setNota] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);

  // Al abrir otro error (o cambiarle el estado) se cierra el formulario de nota.
  useEffect(() => {
    setCierre(null);
    setNota('');
  }, [error?.id, error?.estado]);

  const app = error ? activos.find((a) => a.id === error.app_id) : undefined;
  const tarea = error?.task_id ? tareas.find((t) => t.id === error.task_id) : undefined;
  const atendio = error?.atendido_por ? profiles.find((p) => p.id === error.atendido_por) : undefined;
  const contexto = error ? Object.entries(error.contexto ?? {}) : [];

  async function cambiar(estado: SysError['estado'], notaCierre?: string) {
    if (!error) return;
    await update.mutateAsync({ id: error.id, patch: notaCierre !== undefined ? { estado, nota_resolucion: notaCierre } : { estado } }).catch(() => undefined);
  }

  async function crearTarea() {
    if (!error) return;
    const limite = new Date();
    limite.setDate(limite.getDate() + DIAS_POR_NIVEL[error.nivel]);
    limite.setHours(18, 0, 0, 0);
    try {
      const t = await createTask.mutateAsync({
        area: 'SISTEMAS',
        titulo: `Corregir: ${error.mensaje.slice(0, 100)}`,
        descripcion: [
          `Origen: error ${NIVEL_ERROR_LABEL[error.nivel].toLowerCase()} en ${app?.nombre ?? 'una aplicación'} (${error.ocurrencias} ${error.ocurrencias === 1 ? 'ocurrencia' : 'ocurrencias'}, última ${relativeTime(error.ultima_vez)}).`,
          error.origen ? `Dónde: ${error.origen}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
        prioridad: PRIORIDAD_POR_NIVEL[error.nivel],
        asignado_a: app?.responsable_id ?? profile?.id ?? null,
        fecha_limite: limite.toISOString(),
        metadata_json: { categoria: 'MANTENIMIENTO', activo_id: error.app_id, error_id: error.id },
      });
      await update.mutateAsync({ id: error.id, patch: { task_id: t.id } });
      notify('Tarea creada y enlazada al error. Ya aparece en el Calendario general.', 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  const cerrado = error?.estado === 'RESUELTO' || error?.estado === 'IGNORADO';

  return (
    <>
      <Drawer
        open={!!error}
        onClose={onClose}
        eyebrow={error ? `Error · ${app?.nombre ?? 'aplicación'}` : undefined}
        title={error?.mensaje}
        width="max-w-[620px]"
        footer={
          error && (
            <>
              {canDelete && (
                <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmDel(true)}>
                  <Trash2 className="h-3.5 w-3.5" /> Eliminar
                </Button>
              )}
              <Button variant="ghost" onClick={onClose}>
                Cerrar
              </Button>
            </>
          )
        }
      >
        {error && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <NivelErrorBadge nivel={error.nivel} />
              <EstadoErrorBadge estado={error.estado} />
              {error.regresiones > 0 && (
                <span className="inline-flex items-center gap-1 rounded-sm border border-warning/25 bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
                  <RotateCcw className="h-3 w-3" aria-hidden /> Regresión{error.regresiones > 1 ? ` ×${error.regresiones}` : ''}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-lg border border-line bg-surface-base/50 p-4 sm:grid-cols-3">
              <Field label="Ocurrencias">
                <span className="num">{error.ocurrencias}</span>
              </Field>
              <Field label="Primera vez">
                <span className="num">
                  {fmtDate(error.primera_vez)} · {fmtTime(error.primera_vez)}
                </span>
              </Field>
              <Field label="Última vez">
                <span className="num">{relativeTime(error.ultima_vez)}</span>
              </Field>
              <Field label="Aplicación">
                {app ? (
                  <button type="button" onClick={() => onAbrirActivo(app.id)} className="text-left font-medium text-accent-text hover:underline">
                    {app.nombre}
                  </button>
                ) : (
                  '—'
                )}
              </Field>
              <Field label="Versión">{error.version ?? '—'}</Field>
              <Field label="Entorno">{app ? ENTORNO_LABEL[app.entorno] : '—'}</Field>
              {error.origen && (
                <div className="col-span-2 sm:col-span-3">
                  <Field label="Dónde ocurrió">
                    <code className="num break-all text-[12.5px] text-ink-secondary">{error.origen}</code>
                  </Field>
                </div>
              )}
            </div>

            {error.detalle && (
              <section>
                <p className="eyebrow mb-2">Detalle de la última ocurrencia</p>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border border-line bg-surface-inset p-3 font-mono text-[12px] leading-relaxed text-ink-secondary">{error.detalle}</pre>
              </section>
            )}

            {contexto.length > 0 && (
              <section>
                <p className="eyebrow mb-2">Contexto</p>
                <dl className="divide-hair rounded-md border border-line">
                  {contexto.map(([k, v]) => (
                    <div key={k} className="flex items-baseline gap-3 px-3 py-2 text-[12.5px]">
                      <dt className="w-28 shrink-0 text-ink-muted">{k}</dt>
                      <dd className="min-w-0 break-words text-ink-primary">{typeof v === 'string' ? v : JSON.stringify(v)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {/* Tarea enlazada */}
            <section>
              <p className="eyebrow mb-2">Seguimiento</p>
              {tarea ? (
                <button
                  type="button"
                  onClick={() => onAbrirTarea(tarea.id)}
                  className="flex w-full items-center gap-2.5 rounded-md border border-line bg-surface-base/50 px-3.5 py-2.5 text-left text-[13px] transition-colors hover:border-accent/40"
                >
                  <ListPlus className="h-4 w-4 shrink-0 text-accent-text" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium text-ink-primary">{tarea.titulo}</span>
                  <span className="shrink-0 text-xs font-medium text-accent-text">Abrir tarea</span>
                </button>
              ) : canCreateTask ? (
                <Button variant="secondary" size="sm" loading={createTask.isPending} onClick={() => void crearTarea()}>
                  <ListPlus className="h-3.5 w-3.5" /> Crear tarea para corregirlo
                </Button>
              ) : (
                <p className="text-xs text-ink-muted">Sin tarea enlazada.</p>
              )}
            </section>

            {/* Estado y cierre */}
            <section>
              <p className="eyebrow mb-2">Estado</p>
              {cerrado && (
                <div className="mb-3 rounded-md border border-line bg-surface-base/50 px-3.5 py-3 text-[12.5px] leading-relaxed text-ink-secondary">
                  {atendio && (
                    <p className="mb-1.5 flex items-center gap-2 text-ink-primary">
                      <Avatar name={atendio.nombre} size="xs" /> {error.estado === 'RESUELTO' ? 'Resuelto' : 'Ignorado'} por {atendio.nombre}
                      {error.atendido_en && <span className="text-ink-muted">· {relativeTime(error.atendido_en)}</span>}
                    </p>
                  )}
                  {error.nota_resolucion ? <p className="whitespace-pre-wrap">{error.nota_resolucion}</p> : <p className="text-ink-muted">Sin nota de cierre.</p>}
                </div>
              )}
              {error.estado === 'RECONOCIDO' && atendio && (
                <p className="mb-3 flex items-center gap-2 text-[12.5px] text-ink-secondary">
                  <UserCheck className="h-3.5 w-3.5 text-info" aria-hidden /> Lo atiende <strong className="font-medium text-ink-primary">{atendio.nombre}</strong>
                  {error.atendido_en && <span className="text-ink-muted">desde {relativeTime(error.atendido_en)}</span>}
                </p>
              )}

              {canEdit ? (
                cierre ? (
                  <div className="space-y-2.5">
                    <Textarea
                      aria-label={cierre === 'RESUELTO' ? 'Nota de resolución' : 'Motivo para ignorarlo'}
                      value={nota}
                      onChange={(e) => setNota(e.target.value)}
                      rows={3}
                      autoFocus
                      placeholder={cierre === 'RESUELTO' ? 'Qué lo causaba y qué se hizo (opcional, pero ayuda a la próxima vez)…' : 'Por qué es ruido y no hace falta atenderlo (obligatorio)…'}
                    />
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setCierre(null)}>
                        Cancelar
                      </Button>
                      <Button size="sm" loading={update.isPending} disabled={cierre === 'IGNORADO' && !nota.trim()} onClick={() => void cambiar(cierre, nota)}>
                        {cierre === 'RESUELTO' ? 'Marcar como resuelto' : 'Ignorar este error'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {error.estado === 'NUEVO' && (
                      <Button size="sm" loading={update.isPending} onClick={() => void cambiar('RECONOCIDO')}>
                        <UserCheck className="h-3.5 w-3.5" /> Reconocer (lo atiendo yo)
                      </Button>
                    )}
                    {(error.estado === 'NUEVO' || error.estado === 'RECONOCIDO') && (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => setCierre('RESUELTO')}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Resolver
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setCierre('IGNORADO')}>
                          <EyeOff className="h-3.5 w-3.5" /> Ignorar
                        </Button>
                      </>
                    )}
                    {error.estado === 'RECONOCIDO' && (
                      <Button size="sm" variant="ghost" loading={update.isPending} onClick={() => void cambiar('NUEVO')}>
                        Soltar
                      </Button>
                    )}
                    {cerrado && (
                      <Button size="sm" variant="secondary" loading={update.isPending} onClick={() => void cambiar('NUEVO')}>
                        <RotateCcw className="h-3.5 w-3.5" /> Reabrir
                      </Button>
                    )}
                  </div>
                )
              ) : (
                <p className="text-xs text-ink-muted">Tu rol puede consultar el error, pero no cambiar su estado.</p>
              )}
            </section>
          </div>
        )}
      </Drawer>

      <ConfirmModal
        open={confirmDel}
        title="Eliminar error"
        message="Se borra el error con todo su historial. Si vuelve a ocurrir, aparecerá como uno nuevo. Para dejar de verlo sin perder el historial, mejor ignóralo."
        loading={remove.isPending}
        onClose={() => setConfirmDel(false)}
        onConfirm={async () => {
          if (!error) return;
          await remove.mutateAsync(error.id);
          setConfirmDel(false);
          onClose();
        }}
      />
    </>
  );
}
