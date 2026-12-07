import { Check, Lock, UserRound } from 'lucide-react';
import { Badge } from '@/components/ui';
import { DeadlineChip } from '@/components/shared';
import { ESTADO_MI_TAREA_LABEL } from '@/lib/labels';
import { esAsignada, esNuevaParaMi, estaAbierta, fechaComoIso, puedeCambiarEstado } from '@/lib/miEspacio';
import { esInforme } from '@/lib/pedidos';
import { ESTADO_MI_TAREA_STYLE, PRIORIDAD_BAR } from '@/lib/styles';
import { ESTADOS_MI_TAREA } from '@/types/domain';
import type { EstadoMiTarea, Profile, UserTask } from '@/types/domain';

export const nombreDe = (perfiles: Profile[], id: string | null | undefined) => perfiles.find((p) => p.id === id)?.nombre ?? 'Alguien del equipo';
export const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? nombre;

export function EstadoChip({ estado }: { estado: EstadoMiTarea }) {
  const s = ESTADO_MI_TAREA_STYLE[estado];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-px text-[10.5px] font-medium ${s.chip}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {ESTADO_MI_TAREA_LABEL[estado]}
    </span>
  );
}

interface TareaFilaProps {
  tarea: UserTask;
  perfiles: Profile[];
  yo: Profile | null;
  /** `origen`: quién me la asignó (mis tareas). `persona`: a quién se la asigné (vista de Dirección General). */
  contexto: 'origen' | 'persona';
  onAbrir: () => void;
  onAlternar: () => void;
}

/** Una tarea en una lista: casilla para completarla, título, plazo y de dónde viene. */
export function TareaFila({ tarea: t, perfiles, yo, contexto, onAbrir, onAlternar }: TareaFilaProps) {
  const hecha = !estaAbierta(t);
  // Un informe no se marca a mano: se cumple al enviarlo.
  const informe = esInforme(t);
  const puede = puedeCambiarEstado(t, yo) && !informe;
  const nueva = esNuevaParaMi(t, yo?.id);
  const asignada = esAsignada(t);

  return (
    <li className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-veil/[0.04]">
      <button
        type="button"
        role="checkbox"
        aria-checked={hecha}
        aria-label={informe ? (hecha ? `Informe «${t.titulo}» enviado` : `Informe «${t.titulo}»: se cumple al enviarlo`) : hecha ? `Reabrir «${t.titulo}»` : `Marcar «${t.titulo}» como hecha`}
        title={informe ? (hecha ? 'Informe enviado' : 'Se cumple al enviar el informe') : hecha ? 'Reabrir' : 'Marcar como hecha'}
        disabled={!puede}
        onClick={onAlternar}
        className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          hecha ? 'border-success bg-success text-white' : 'border-line-strong bg-surface-inset text-transparent hover:border-accent hover:text-accent-text'
        }`}
      >
        <Check className="h-3 w-3" strokeWidth={3} />
      </button>

      <button type="button" onClick={onAbrir} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span aria-hidden className={`h-9 w-[3px] shrink-0 rounded-full ${hecha ? 'bg-line-strong' : PRIORIDAD_BAR[t.prioridad]}`} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[13.5px] font-medium ${hecha ? 'text-ink-muted line-through decoration-ink-muted/60' : 'text-ink-primary'}`}>{t.titulo}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            {t.fecha_limite && <DeadlineChip iso={fechaComoIso(t.fecha_limite)} done={hecha} />}
            {!hecha && t.estado === 'EN_CURSO' && <EstadoChip estado="EN_CURSO" />}
            {contexto === 'origen' ? (
              asignada ? (
                <span className="inline-flex items-center gap-1 text-[11.5px] text-ink-muted">
                  <UserRound className="h-3 w-3" aria-hidden /> Te la asignó {primerNombre(nombreDe(perfiles, t.creado_por))}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11.5px] text-ink-muted">
                  <Lock className="h-3 w-3" aria-hidden /> Personal
                </span>
              )
            ) : (
              <span className="text-[11.5px] text-ink-muted">{t.visto_en ? 'Ya la abrió' : 'Aún sin abrir'}</span>
            )}
          </span>
        </span>
        {informe && <Badge variant="info">Informe</Badge>}
        {nueva && <Badge variant="primary">Nueva</Badge>}
        {!hecha && (t.prioridad === 'URGENTE' || t.prioridad === 'ALTA') && <Badge variant={t.prioridad === 'URGENTE' ? 'error' : 'warning'}>{t.prioridad === 'URGENTE' ? 'Urgente' : 'Alta'}</Badge>}
      </button>
    </li>
  );
}

/** Los tres estados como control segmentado (cambian al instante). */
export function SelectorEstado({ valor, onCambiar, deshabilitado }: { valor: EstadoMiTarea; onCambiar: (e: EstadoMiTarea) => void; deshabilitado?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Estado de la tarea" className="inline-flex rounded-md border border-line bg-surface-base/70 p-0.5">
      {ESTADOS_MI_TAREA.map((e) => {
        const activo = e === valor;
        const s = ESTADO_MI_TAREA_STYLE[e];
        return (
          <button
            key={e}
            type="button"
            role="radio"
            aria-checked={activo}
            disabled={deshabilitado}
            onClick={() => !activo && onCambiar(e)}
            className={`inline-flex h-8 items-center gap-2 rounded-[7px] px-3 text-[12.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              activo ? 'bg-surface-elevated text-ink-primary shadow-panel' : 'text-ink-secondary hover:bg-veil/[0.05] hover:text-ink-primary'
            }`}
          >
            <span aria-hidden className={`h-2 w-2 rounded-full ${activo ? s.dot : 'bg-line-strong'}`} />
            {ESTADO_MI_TAREA_LABEL[e]}
          </button>
        );
      })}
    </div>
  );
}
