import { useMemo } from 'react';
import { Plus, Send } from 'lucide-react';
import { Avatar, AvatarEmpty, Button } from '@/components/ui';
import { DeadlineChip } from '@/components/shared';
import { Kanban } from '@/features/diseno/Kanban';
import { useAuth } from '@/hooks/useAuth';
import { useProfiles, useUpdateTask } from '@/hooks/useHub';
import { ESTADO_TAREA_SEO_LABEL, ESTADO_TAREA_SISTEMAS_LABEL } from '@/lib/labels';
import { isCeo } from '@/lib/permissions';
import { ESTADO_TAREA_STYLE } from '@/lib/styles';
import { alMoverDireccion, avisoSigueVencida } from '@/lib/vencidas';
import { notify } from '@/store/uiStore';
import type { Task, TaskEstado } from '@/types/domain';

interface TareasSeoTabProps {
  /** Las del tablero del área. */
  tareas: Task[];
  /** Las de Sistemas que salieron del plan de SEO. */
  envios: Task[];
  onAbrir: (id: string) => void;
  onAbrirEnvio: (tarea: Task) => void;
  onNueva: () => void;
  onIrAlPlan: () => void;
}

export function TareasSeoTab({ tareas, envios, onAbrir, onAbrirEnvio, onNueva, onIrAlPlan }: TareasSeoTabProps) {
  const { can, profile } = useAuth();
  const { data: lista = [] } = useProfiles();
  const profiles = useMemo(() => new Map(lista.map((p) => [p.id, p])), [lista]);
  const update = useUpdateTask();
  function mover(id: string, estado: TaskEstado) {
    const t = tareas.find((x) => x.id === id);
    if (!t) return;
    update.mutate({ id, patch: alMoverDireccion(t, { estado }, isCeo(profile)) });
    const sigueVencida = avisoSigueVencida(t, estado, isCeo(profile));
    if (sigueVencida) notify(sigueVencida, 'info');
  }

  const enOrden = useMemo(
    () => [...envios].sort((a, b) => Number(a.estado === 'APROBADO') - Number(b.estado === 'APROBADO') || (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9')),
    [envios],
  );

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="card-title">Cambios enviados a Sistemas</h2>
          <Button variant="secondary" size="sm" onClick={onIrAlPlan}>
            <Send className="h-3.5 w-3.5" /> Enviar otro desde el plan
          </Button>
        </div>
        {enOrden.length === 0 ? (
          <p className="glass-panel rounded-lg px-5 py-6 text-center text-sm text-ink-muted">
            Todavía no se ha enviado ningún cambio. Abre un trabajo del plan, completa lo que hay que hacer y pulsa «Enviar a Sistemas».
          </p>
        ) : (
          <ul className="space-y-2">
            {enOrden.map((t) => {
              const resp = t.asignado_a ? profiles.get(t.asignado_a) : undefined;
              const estilo = ESTADO_TAREA_STYLE[t.estado];
              return (
                <li key={t.id}>
                  <button type="button" onClick={() => onAbrirEnvio(t)} className="glass-panel flex w-full flex-wrap items-center gap-3 rounded-lg px-4 py-3 text-left transition-colors hover:border-accent/45">
                    <span className="min-w-0 flex-1 basis-[220px] truncate text-[13.5px] font-medium text-ink-primary">{t.titulo}</span>
                    <span className={`inline-flex items-center gap-1.5 text-[12px] ${estilo.text}`}>
                      <span className={`h-2 w-2 rounded-full ${estilo.dot}`} aria-hidden />
                      {ESTADO_TAREA_SISTEMAS_LABEL[t.estado]}
                    </span>
                    <DeadlineChip iso={t.fecha_limite} done={t.estado === 'APROBADO'} />
                    <span className="inline-flex items-center gap-2 text-[12px] text-ink-muted">
                      {resp ? <Avatar name={resp.nombre} size="xs" /> : <AvatarEmpty size="xs" />}
                      {resp?.nombre ?? 'Sin asignar'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="card-title">Tareas del área</h2>
          {can('SEO', 'crear') && (
            <Button size="sm" onClick={onNueva}>
              <Plus className="h-4 w-4" /> Nueva tarea
            </Button>
          )}
        </div>
        <Kanban
          tasks={tareas}
          profiles={profiles}
          canMove={can('SEO', 'editar')}
          onOpen={onAbrir}
          onMove={mover}
          estadoLabel={ESTADO_TAREA_SEO_LABEL}
          vacioTexto="Sin tareas"
        />
      </section>
    </div>
  );
}
