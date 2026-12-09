import { BadgeCheck, ExternalLink, Hourglass } from 'lucide-react';
import { enlacesDeDiseno } from '@/lib/disenoEnlaces';
import { ESTADO_TAREA_LABEL } from '@/lib/labels';
import { hostOf } from '@/lib/url';
import type { Task } from '@/types/domain';

interface DisenoEnDriveProps {
  /** La tarea de Diseño enlazada a la publicación (si la persona no puede ver Diseño, no llega y no se pinta nada). */
  task: Task | undefined;
  /** `fila`: botones pequeños para la parrilla. `detalle`: estado del diseño y todos sus enlaces, dentro de la publicación. */
  variante: 'fila' | 'detalle';
  /** Solo en `fila`: qué hacer con el «+N» cuando hay más enlaces de los que caben. */
  onMas?: () => void;
}

const MAX_EN_FILA = 2;

/**
 * Los enlaces del diseño de ESTA publicación: los que quien diseña dejó en «Enlaces de entregables» de la tarea enlazada. Un diseño
 * aprobado por Dirección se marca como definitivo; uno que no, avisa que todavía puede cambiar.
 */
export function DisenoEnDrive({ task, variante, onMas }: DisenoEnDriveProps) {
  if (!task) return null;
  const enlaces = enlacesDeDiseno(task.metadata_json);
  const aprobado = task.estado === 'APROBADO';

  if (variante === 'fila') {
    if (enlaces.length === 0) return <span className="text-[11.5px] text-ink-muted">Sin enlace aún</span>;
    const visibles = enlaces.slice(0, MAX_EN_FILA);
    const resto = enlaces.length - visibles.length;
    return (
      <>
        {visibles.map((e) => (
          <a
            key={e.url}
            href={e.url}
            target="_blank"
            rel="noreferrer noopener"
            title={`${e.titulo} · ${hostOf(e.url)}${aprobado ? '' : ' (todavía no está aprobado)'}`}
            className={`inline-flex max-w-[190px] items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] text-ink-primary transition-colors ${
              aprobado ? 'border-success/40 bg-success/[0.08] hover:border-success' : 'border-line-strong bg-surface-elevated/60 hover:border-accent/45'
            }`}
          >
            <ExternalLink className={`h-3.5 w-3.5 shrink-0 ${aprobado ? 'text-success' : 'text-accent-text'}`} aria-hidden />
            <span className="truncate">{e.titulo}</span>
          </a>
        ))}
        {resto > 0 && (
          <button type="button" onClick={onMas} className="text-[11.5px] text-ink-muted hover:text-ink-primary hover:underline" title="Abre la publicación para ver todos">
            +{resto} más
          </button>
        )}
      </>
    );
  }

  return (
    <div className="space-y-2">
      {aprobado ? (
        <p className="flex items-center gap-2 text-[12.5px] text-ink-primary">
          <BadgeCheck className="h-4 w-4 shrink-0 text-success" aria-hidden /> Aprobado por Dirección General: es el diseño definitivo.
        </p>
      ) : (
        <p className="flex items-center gap-2 text-[12.5px] text-ink-secondary">
          <Hourglass className="h-4 w-4 shrink-0 text-warning" aria-hidden /> Todavía no está aprobado ({ESTADO_TAREA_LABEL[task.estado]}): puede cambiar.
        </p>
      )}
      {enlaces.length === 0 ? (
        <p className="text-[12.5px] text-ink-muted">Quien diseña todavía no dejó el enlace del diseño.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {enlaces.map((e) => (
            <li key={e.url}>
              <a
                href={e.url}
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
      )}
    </div>
  );
}
