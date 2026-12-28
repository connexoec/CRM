import { useState } from 'react';
import { FolderOpen, Link2, ListChecks, Share2 } from 'lucide-react';
import { Avatar, AvatarEmpty } from '@/components/ui';
import { DeadlineChip } from '@/components/shared';
import { ColumnaVencidas } from '@/components/Vencidas';
import { etapaDe, videoDe } from '@/lib/audiovisual';
import { checklistDe, progresoChecklist } from '@/lib/checklist';
import { ETAPA_VIDEO_LABEL, PRIORIDAD_LABEL, PRIORIDAD_PESO } from '@/lib/labels';
import { PRIORIDAD_BAR } from '@/lib/styles';
import { tareasVencidas } from '@/lib/vencidas';
import type { EtapaVideo, Profile, Task } from '@/types/domain';
import { DatosDeVideo, ETAPA_STYLE, EtapaChip } from './parts';

/** Las columnas del tablero: las ideas viven en su propia pestaña. */
export const COLUMNAS: EtapaVideo[] = ['GUION', 'GRABACION', 'EDICION', 'REVISION', 'AJUSTES', 'APROBADO', 'EN_REDES'];

interface Props {
  tasks: Task[];
  profiles: Map<string, Profile>;
  canMove: boolean;
  onOpen: (id: string) => void;
  onMove: (id: string, etapa: EtapaVideo) => void;
}

/** Más urgente primero; a igual prioridad, la que vence antes. */
function porUrgencia(a: Task, b: Task) {
  const p = PRIORIDAD_PESO[b.prioridad] - PRIORIDAD_PESO[a.prioridad];
  return p !== 0 ? p : (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9');
}

export function VideoBoard({ tasks, profiles, canMove, onOpen, onMove }: Props) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<EtapaVideo | null>(null);

  // Lo vencido sale de su columna de etapa y vive en la primera; la tarjeta dice en qué etapa sigue.
  const vencidas = tareasVencidas(tasks);
  const idsVencidas = new Set(vencidas.map((t) => t.id));

  const tarjeta = (t: Task, conEtapa = false) => (
    <Tarjeta
      key={t.id}
      task={t}
      conEtapa={conEtapa}
      assignee={t.asignado_a ? profiles.get(t.asignado_a) : undefined}
      draggable={canMove}
      dragging={dragId === t.id}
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
      <div className="grid min-w-[1712px] grid-cols-8 gap-3">
        <ColumnaVencidas total={vencidas.length}>{vencidas.map((t) => tarjeta(t, true))}</ColumnaVencidas>
        {COLUMNAS.map((etapa) => {
          const col = tasks.filter((t) => etapaDe(t) === etapa && !idsVencidas.has(t.id)).sort(porUrgencia);
          return (
            <section
              key={etapa}
              data-over={overCol === etapa && dragId !== null}
              aria-label={ETAPA_VIDEO_LABEL[etapa]}
              className="kanban-col flex min-h-[420px] flex-col rounded-lg"
              onDragOver={(e) => {
                if (!canMove || !dragId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (overCol !== etapa) setOverCol(etapa);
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
                // Una vencida también se puede soltar en la columna de su propia etapa: así Dirección la saca de «Tareas vencidas».
                if (t && (etapaDe(t) !== etapa || idsVencidas.has(t.id))) onMove(t.id, etapa);
              }}
            >
              <header className="flex items-center gap-2 px-3 py-3">
                <span className={`h-2 w-2 rounded-full ${ETAPA_STYLE[etapa].dot}`} aria-hidden />
                <h3 className="text-[12.5px] font-semibold text-ink-primary">{ETAPA_VIDEO_LABEL[etapa]}</h3>
                <span className="num ml-auto rounded bg-veil/[0.08] px-1.5 text-[11px] text-ink-muted">{col.length}</span>
              </header>
              <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
                {col.map((t) => tarjeta(t))}
                {col.length === 0 && (
                  <div className="grid flex-1 place-items-center rounded-md border border-dashed border-line px-3 py-8 text-center text-xs text-ink-muted">
                    {!canMove ? 'Sin videos' : etapa === 'EN_REDES' ? 'Suelta aquí un video aprobado para enviarlo' : 'Suelta una tarjeta aquí'}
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

interface TarjetaProps {
  task: Task;
  /** Solo en «Tareas vencidas»: muestra en qué etapa sigue. */
  conEtapa?: boolean;
  assignee?: Profile;
  draggable: boolean;
  dragging: boolean;
  onOpen: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
}

function Tarjeta({ task: t, conEtapa, assignee, draggable, dragging, onOpen, onDragStart, onDragEnd }: TarjetaProps) {
  const done = t.estado === 'APROBADO';
  const entregables = t.metadata_json.entregables?.length ?? 0;
  const recursos = videoDe(t).recursos?.length ?? 0;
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
      aria-label={`${t.titulo}. Prioridad ${PRIORIDAD_LABEL[t.prioridad]}${conEtapa ? `. Vencida, en ${ETAPA_VIDEO_LABEL[etapaDe(t)]}` : ''}`}
      className={`kanban-card relative cursor-pointer overflow-hidden rounded-md py-3 pl-4 pr-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
        draggable ? 'active:cursor-grabbing' : ''
      } ${done ? 'opacity-80' : ''}`}
    >
      <span aria-hidden className={`absolute inset-y-0 left-0 w-[3px] ${PRIORIDAD_BAR[t.prioridad]}`} />
      <p className={`text-[13px] font-medium leading-snug ${done ? 'text-ink-secondary' : 'text-ink-primary'}`}>{t.titulo}</p>
      <DatosDeVideo video={videoDe(t)} conGrabacion={!done} />
      {conEtapa && (
        <div className="mt-2">
          <EtapaChip etapa={etapaDe(t)} />
        </div>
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
          {recursos > 0 && (
            <span title={`${recursos} recurso(s)`} className="inline-flex items-center gap-0.5 text-[11px] text-ink-muted">
              <FolderOpen className="h-3 w-3" aria-hidden />
              {recursos}
            </span>
          )}
          {entregables > 0 && (
            <span title={`${entregables} enlace(s) del material final`} className="inline-flex items-center gap-0.5 text-[11px] text-success">
              <Link2 className="h-3 w-3" aria-hidden />
              {entregables}
            </span>
          )}
          {t.metadata_json.social_post_id && (
            <span title="Ligado a una publicación de Redes" className="text-info">
              <Share2 className="h-3 w-3" aria-hidden />
            </span>
          )}
          {assignee ? <Avatar name={assignee.nombre} size="xs" /> : <AvatarEmpty size="xs" />}
        </div>
      </div>
    </article>
  );
}
