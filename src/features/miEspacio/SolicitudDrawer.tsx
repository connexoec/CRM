import { Lock } from 'lucide-react';
import { Avatar, Badge, Button, Drawer } from '@/components/ui';
import { DeadlineChip, Field } from '@/components/shared';
import { Comments } from '@/features/diseno/TaskDrawer';
import { useAuth } from '@/hooks/useAuth';
import { useProfiles } from '@/hooks/useHub';
import { useLeerAvisosDe } from '@/hooks/useNotificaciones';
import { fmtDate } from '@/lib/format';
import { CATEGORIA_SISTEMAS_LABEL, PRIORIDAD_LABEL } from '@/lib/labels';
import { estadoSolicitud } from '@/lib/solicitudes';
import { ESTADO_TAREA_STYLE, PRIORIDAD_BADGE } from '@/lib/styles';
import type { Task } from '@/types/domain';

/**
 * Una solicitud mía a Sistemas. Se ve el avance y se puede comentar; mover el estado, asignarla o borrarla es de quien
 * trabaja en Sistemas (la base lo impone: quien pide solo tiene lectura sobre la tarea).
 */
export function SolicitudDrawer({ tarea, onClose }: { tarea: Task | null; onClose: () => void }) {
  const { profile } = useAuth();
  const { data: perfiles = [] } = useProfiles();
  useLeerAvisosDe(tarea?.id); // lo que la campana avisaba de esta solicitud ya se está viendo

  const est = tarea ? estadoSolicitud(tarea) : null;
  const responsable = tarea?.asignado_a ? perfiles.find((p) => p.id === tarea.asignado_a) : undefined;
  const categoria = tarea?.metadata_json.categoria;

  return (
    <Drawer
      open={!!tarea}
      onClose={onClose}
      eyebrow={tarea ? `Solicitud a Sistemas${categoria ? ` · ${CATEGORIA_SISTEMAS_LABEL[categoria]}` : ''}` : undefined}
      title={tarea?.titulo}
      footer={
        <Button variant="ghost" onClick={onClose}>
          Cerrar
        </Button>
      }
    >
      {tarea && est && (
        <div className="space-y-7">
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-line bg-surface-base/50 p-4 sm:grid-cols-3">
            <Field label="Estado">
              <span className="inline-flex items-center gap-2">
                <span aria-hidden className={`h-2 w-2 rounded-full ${ESTADO_TAREA_STYLE[tarea.estado].dot}`} />
                {est.etiqueta}
              </span>
            </Field>
            <Field label="Atiende">
              {responsable ? (
                <span className="inline-flex items-center gap-2">
                  <Avatar name={responsable.nombre} size="xs" /> {responsable.nombre}
                </span>
              ) : (
                <span className="text-ink-muted">Sin responsable aún</span>
              )}
            </Field>
            <Field label="Pedida">
              <span className="num">{fmtDate(tarea.creado_en)}</span>
            </Field>
            <Field label="Prioridad">
              <Badge variant={PRIORIDAD_BADGE[tarea.prioridad]}>{PRIORIDAD_LABEL[tarea.prioridad]}</Badge>
            </Field>
            <Field label="Lo necesito para">{tarea.fecha_limite ? <DeadlineChip iso={tarea.fecha_limite} done={!est.abierta} /> : <span className="text-ink-muted">Sin fecha</span>}</Field>
          </div>

          <section aria-labelledby="sol-que">
            <h3 id="sol-que" className="eyebrow mb-2">
              Qué pediste
            </h3>
            {tarea.descripcion ? <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink-secondary">{tarea.descripcion}</p> : <p className="text-[12.5px] text-ink-muted">No agregaste detalle.</p>}
          </section>

          <section aria-labelledby="sol-hilo">
            <h3 id="sol-hilo" className="eyebrow mb-3">
              Conversación con Sistemas
            </h3>
            <Comments taskId={tarea.id} meId={profile?.id} vacio="Todavía no hay mensajes. Si necesitas aclarar algo o agregar información, escríbelo aquí." placeholder="Escribe a Sistemas… (Ctrl + Enter para enviar)" />
          </section>

          <p className="flex items-start gap-2 rounded-md border border-line px-3.5 py-2.5 text-[12px] leading-snug text-ink-muted">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            Solo tú, el equipo de Sistemas y Dirección General ven esta solicitud. Si algo cambia, escríbelo arriba y Sistemas recibe el aviso.
          </p>
        </div>
      )}
    </Drawer>
  );
}
