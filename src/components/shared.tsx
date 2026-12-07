import type { ReactNode } from 'react';
import { CalendarClock } from 'lucide-react';
import { Badge } from '@/components/ui';
import { deadlineInfo } from '@/lib/format';
import { PRIORIDAD_LABEL, RED_LABEL } from '@/lib/labels';
import { PRIORIDAD_BADGE, RED_COLOR } from '@/lib/styles';
import type { Prioridad, RedSocial } from '@/types/domain';

export function PrioridadBadge({ prioridad }: { prioridad: Prioridad }) {
  return <Badge variant={PRIORIDAD_BADGE[prioridad]}>{PRIORIDAD_LABEL[prioridad]}</Badge>;
}

/** Red social con su punto de color de marca. */
export function RedChip({ red }: { red: RedSocial }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-primary">
      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: RED_COLOR[red], boxShadow: `0 0 8px ${RED_COLOR[red]}66` }} />
      {RED_LABEL[red]}
    </span>
  );
}

/** Las redes de una publicación, una junto a otra. */
export function RedesChips({ redes }: { redes: RedSocial[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
      {redes.map((r) => (
        <RedChip key={r} red={r} />
      ))}
    </span>
  );
}

const TONE: Record<'late' | 'soon' | 'ok' | 'none', string> = {
  late: 'text-danger',
  soon: 'text-warning',
  ok: 'text-ink-secondary',
  none: 'text-ink-muted',
};

/** Fecha límite con tono (vencida / pronto / normal). */
export function DeadlineChip({ iso, done }: { iso: string | null; done?: boolean }) {
  const info = deadlineInfo(iso);
  const tone = done ? 'none' : info.tone;
  return (
    <span className={`inline-flex items-center gap-1 text-[11.5px] font-medium ${TONE[tone]}`}>
      <CalendarClock className="h-3 w-3" />
      {info.label}
    </span>
  );
}

/** Rótulo + valor para fichas de detalle. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="eyebrow mb-1.5">{label}</p>
      <div className="text-sm text-ink-primary">{children}</div>
    </div>
  );
}

/** Pastilla numérica de resumen. */
export function Stat({ label, value, hint, ember }: { label: string; value: ReactNode; hint?: string; ember?: boolean }) {
  return (
    <div className={`glass-panel rounded-lg p-4 ${ember ? 'panel-ember' : ''}`}>
      <p className="eyebrow">{label}</p>
      <p className="num mt-2 text-[30px] font-medium leading-none text-ink-primary">{value}</p>
      {hint && <p className="mt-2 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

/** Panel con cabecera (título + acción) y cuerpo sin relleno, para listas. */
export function Panel({
  title,
  action,
  children,
  ember,
  className = '',
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  ember?: boolean;
  className?: string;
}) {
  return (
    <section className={`glass-panel rounded-lg ${ember ? 'panel-ember' : ''} ${className}`}>
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="card-title">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
