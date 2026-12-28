import { useState, type ReactNode } from 'react';
import { Link2, ListChecks, Share2 } from 'lucide-react';
import { Avatar, AvatarEmpty } from '@/components/ui';
import { DeadlineChip } from '@/components/shared';
import { ColumnaVencidas } from '@/components/Vencidas';
import { tareasVencidas } from '@/lib/vencidas';
import { checklistDe, progresoChecklist } from '@/lib/checklist';
import { ESTADO_TAREA_LABEL, PRIORIDAD_LABEL, PRIORIDAD_PESO } from '@/lib/labels';
import { ESTADO_TAREA_STYLE, PRIORIDAD_BAR } from '@/lib/styles';
import { ESTADOS_TAREA } from '@/types/domain';
import type { Profile, Task, TaskEstado } from '@/types/domain';

interface KanbanProps {
  tasks: Task[];
  profiles: Map<string, Profile>;
  canMove: boolean;
  onOpen: (id: string) => void;
  onMove: (id: string, estado: TaskEstado) => void;
  /** Nombres de las columnas (por defecto, los del flujo de Diseño). Sistemas usa su propio vocabulario. */
  estadoLabel?: Record<TaskEstado, string>;
  /** Texto de una columna vacía cuando no se puede soltar nada. */
  vacioTexto?: string;
  /** Lo que lleva la tarjeta bajo el título (por defecto, formato y etiquetas de Diseño). */
  renderMeta?: (task: Task) => ReactNode;
}

/** Más urgente primero; a igual prioridad, la que vence antes. */
function byUrgency(a: Task, b: Task) {
  const p = PRIORIDAD_PESO[b.prioridad] - PRIORIDAD_PESO[a.prioridad];
  if (p !== 0) return p;
  return (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9');
}

export function Kanban({ tasks, profiles, canMove, onOpen, onMove, estadoLabel = ESTADO_TAREA_LABEL, vacioTexto = 'Sin requerimientos', renderMeta }: KanbanProps) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<TaskEstado | null>(null);

  // Lo vencido sale de su columna de estado y vive en la primera; la tarjeta dice en qué estado sigue.
  const vencidas = tareasVencidas(tasks);
  const idsVencidas = new Set(vencidas.map((t) => t.id));

  const tarjeta = (t: Task, estadoVisible?: string) => (
    <Card
      key={t.id}
      task={t}
      estadoVisible={estadoVisible}
      assignee={t.asignado_a ? profiles.get(t.asignado_a) : undefined}
      draggable={canMove}
      dragging={dragId === t.id}
      renderMeta={renderMeta}
      onOpen={() => onOpen(t.id)}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', t.id);
        e.dataTransfer.effectAllowed = 'move';
        setDragId(t.id);
      }}
      onDragEnd={() => {
        setDragId(null);
        setOverCol(null);
      }}
    />
  );

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
      <div className="grid min-w-[1296px] grid-cols-6 gap-3">
        <ColumnaVencidas total={vencidas.length}>{vencidas.map((t) => tarjeta(t, estadoLabel[t.estado]))}</ColumnaVencidas>
        {ESTADOS_TAREA.map((estado) => {
          const col = tasks.filter((t) => t.estado === estado && !idsVencidas.has(t.id)).sort(byUrgency);
          const style = ESTADO_TAREA_STYLE[estado];
          return (
            <section
              key={estado}
              data-over={overCol === estado && dragId !== null}
              className="kanban-col flex min-h-[420px] flex-col rounded-lg"
              onDragOver={(e) => {
                if (!canMove || !dragId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (overCol !== estado) setOverCol(estado);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverCol(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData('text/plain') || dragId;
                setOverCol(null);
                setDragId(null);
                const t = tasks.find((x) => x.id === id);
                // Una vencida también se puede soltar en la columna de su propio estado: así Dirección la saca de «Tareas vencidas».
                if (t && (t.estado !== estado || idsVencidas.has(t.id))) onMove(t.id, estado);
              }}
            >
              <header className="flex items-center gap-2 px-3 py-3">
                <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                <h3 className="text-[12.5px] font-semibold text-ink-primary">{estadoLabel[estado]}</h3>
                <span className="num ml-auto rounded bg-veil/[0.08] px-1.5 text-[11px] text-ink-muted">{col.length}</span>
              </header>

              <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
                {col.map((t) => tarjeta(t))}
                {col.length === 0 && (
                  <div className="grid flex-1 place-items-center rounded-md border border-dashed border-line px-3 py-8 text-center text-xs text-ink-muted">
                    {canMove ? 'Suelta una tarjeta aquí' : vacioTexto}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

interface CardProps {
  task: Task;
  /** Solo en «Tareas vencidas»: en qué estado sigue. */
  estadoVisible?: string;
  assignee?: Profile;
  draggable: boolean;
  dragging: boolean;
  renderMeta?: (task: Task) => ReactNode;
  onOpen: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
}

function Card({ task: t, estadoVisible, assignee, draggable, dragging, renderMeta, onOpen, onDragStart, onDragEnd }: CardProps) {
  const done = t.estado === 'APROBADO';
  const entregables = t.metadata_json.entregables?.length ?? 0;
  const lista = progresoChecklist(checklistDe(t));
  return (
    <article
      data-dragging={dragging}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`${t.titulo}. Prioridad ${PRIORIDAD_LABEL[t.prioridad]}${estadoVisible ? `. Vencida, en ${estadoVisible}` : ''}`}
      className={`kanban-card relative cursor-pointer overflow-hidden rounded-md py-3 pl-4 pr-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
        draggable ? 'active:cursor-grabbing' : ''
      } ${done ? 'opacity-80' : ''}`}
    >
      <span aria-hidden className={`absolute inset-y-0 left-0 w-[3px] ${PRIORIDAD_BAR[t.prioridad]}`} />
      <p className={`text-[13px] font-medium leading-snug ${done ? 'text-ink-secondary' : 'text-ink-primary'}`}>{t.titulo}</p>

      {renderMeta ? (
        renderMeta(t)
      ) : (t.metadata_json.formato || t.etiquetas.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {t.metadata_json.formato && (
            <span className="num rounded-sm border border-line bg-veil/[0.05] px-1.5 py-px text-[10.5px] text-ink-secondary">
              {t.metadata_json.formato}
            </span>
          )}
          {t.etiquetas.slice(0, 2).map((tag) => (
            <span key={tag} className="rounded-sm px-1.5 py-px text-[10.5px] text-ink-muted">
              #{tag}
            </span>
          ))}
        </div>
      )}

      {estadoVisible && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
          <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${ESTADO_TAREA_STYLE[t.estado].dot}`} />
          {estadoVisible}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between gap-2">
        <DeadlineChip iso={t.fecha_limite} done={done} />
        <div className="flex items-center gap-1.5">
          {lista.total > 0 && (
            <span title={`Lista de verificación: ${lista.hechos} de ${lista.total}`} className={`inline-flex items-center gap-0.5 text-[11px] ${lista.completa ? 'text-success' : 'text-ink-muted'}`}>
              <ListChecks className="h-3 w-3" aria-hidden />
              <span className="num">
                {lista.hechos}/{lista.total}
              </span>
            </span>
          )}
          {entregables > 0 && (
            <span title={`${entregables} enlace(s) de entregable`} className="inline-flex items-center gap-0.5 text-[11px] text-ink-muted">
              <Link2 className="h-3 w-3" />
              {entregables}
            </span>
          )}
          {t.metadata_json.social_post_id && (
            <span title="Ligado a una publicación de Redes" className="text-info">
              <Share2 className="h-3 w-3" />
            </span>
          )}
          {assignee ? <Avatar name={assignee.nombre} size="xs" /> : <AvatarEmpty size="xs" />}
        </div>
      </div>
    </article>
  );
}
