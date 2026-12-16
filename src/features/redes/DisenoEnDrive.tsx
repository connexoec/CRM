import { BadgeCheck, ExternalLink, Hourglass } from 'lucide-react';
import { enviadoARedes, videoDe } from '@/lib/audiovisual';
import { enlacesDeDiseno } from '@/lib/disenoEnlaces';
import { ESTADO_TAREA_LABEL, ESTADO_TAREA_VIDEO_LABEL, TIPO_RECURSO_LABEL } from '@/lib/labels';
import { hostOf } from '@/lib/url';
import type { Task } from '@/types/domain';

interface DisenoEnDriveProps {
  /** La tarea de Diseño o el video de Audiovisual enlazado a la publicación (si la persona no puede ver esa área, no llega). */
  task: Task | undefined;
  /** `fila`: botones pequeños para la parrilla. `detalle`: estado del diseño y todos sus enlaces, dentro de la publicación. */
  variante: 'fila' | 'detalle';
  /** Solo en `fila`: qué hacer con el «+N» cuando hay más enlaces de los que caben. */
  onMas?: () => void;
}

const MAX_EN_FILA = 2;

/** El nombre del estado, en el vocabulario del área que hace la pieza. */
export const estadoDeMaterial = (t: Task): string => (t.area === 'AUDIOVISUAL' ? ESTADO_TAREA_VIDEO_LABEL : ESTADO_TAREA_LABEL)[t.estado];

/** Dónde se abre la tarea de la pieza. */
export const rutaDeMaterial = (t: Pick<Task, 'area' | 'id'>): string => `/${t.area === 'AUDIOVISUAL' ? 'audiovisual' : 'diseno'}?tarea=${t.id}`;

/**
 * Los enlaces de la pieza de ESTA publicación: el diseño (lo que quien diseña dejó en «Enlaces de entregables») o el material final de
 * un video. Lo aprobado por Dirección se marca como definitivo; lo que no, avisa que todavía puede cambiar.
 */
export function DisenoEnDrive({ task, variante, onMas }: DisenoEnDriveProps) {
  if (!task) return null;
  const enlaces = enlacesDeDiseno(task.metadata_json);
  const aprobado = task.estado === 'APROBADO';
  const esVideo = task.area === 'AUDIOVISUAL';
  const pieza = esVideo ? 'el video' : 'el diseño';
  const envio = esVideo ? enviadoARedes(task) : null;
  const recursos = envio ? (envio.recursos ?? []) : [];
  const guion = esVideo ? videoDe(task).guion : undefined;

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
          <BadgeCheck className="h-4 w-4 shrink-0 text-success" aria-hidden /> Aprobado por Dirección General: es {pieza} definitivo.
        </p>
      ) : (
        <p className="flex items-center gap-2 text-[12.5px] text-ink-secondary">
          <Hourglass className="h-4 w-4 shrink-0 text-warning" aria-hidden /> Todavía no está aprobado ({estadoDeMaterial(task)}): puede cambiar.
        </p>
      )}
      {enlaces.length === 0 ? (
        <p className="text-[12.5px] text-ink-muted">{esVideo ? 'Todavía no está el enlace del material final.' : 'Quien diseña todavía no dejó el enlace del diseño.'}</p>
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
      {envio?.nota && (
        <p className="text-[12.5px] text-ink-primary">
          <span className="text-ink-muted">Nota de Audiovisual: </span>
          {envio.nota}
        </p>
      )}
      {recursos.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
          <span className="text-ink-muted">Recursos:</span>
          {recursos.map((r) => (
            <a key={r.url} href={r.url} target="_blank" rel="noreferrer noopener" title={`${TIPO_RECURSO_LABEL[r.tipo]} · ${hostOf(r.url)}`} className="font-medium text-info hover:underline">
              {r.titulo}
            </a>
          ))}
        </p>
      )}
      {guion && (
        <details className="text-[12.5px]">
          <summary className="cursor-pointer font-medium text-ink-secondary">Ver el guion</summary>
          <p className="mt-1.5 whitespace-pre-wrap text-ink-secondary">{guion}</p>
        </details>
      )}
    </div>
  );
}
