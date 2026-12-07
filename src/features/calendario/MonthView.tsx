import { Plus } from 'lucide-react';
import { useArrastre } from './useArrastre';
import { sameDay } from '@/lib/format';
import { ItemChip } from './Chip';
import { itemsOnDay, monthGrid, type CalItem } from './calendarModel';

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MAX_CHIPS = 3;

interface MonthViewProps {
  anchor: Date;
  items: CalItem[];
  canCreate: boolean;
  onCreate: (day: Date) => void;
  onOpen: (item: CalItem) => void;
  onMore: (day: Date) => void;
  /** Arrastrar un elemento `movible` de un día a otro. Sin esto, nada se arrastra. */
  onMover?: (item: CalItem, desde: Date, hasta: Date) => void;
  /** Ancho mínimo de la cuadrícula (una clase de Tailwind completa); más angosto cuando comparte la fila con una lista lateral. */
  minWidth?: string;
  /** Lo que se anota en un día: rayado si no se trabaja y unas líneas cortas (las horas). Solo en los días del mes que se mira. */
  marcaDe?: (day: Date) => MarcaDia | null;
}

export interface MarcaDia {
  libre: boolean;
  lineas: string[];
}

/** Cuadrícula mensual (lunes a domingo, 6 semanas). */
export function MonthView({ anchor, items, canCreate, onCreate, onOpen, onMore, onMover, minWidth = 'min-w-[860px]', marcaDe }: MonthViewProps) {
  const { origen, destino } = useArrastre(onMover);
  const today = new Date();
  const days = monthGrid(anchor);

  return (
    <div className="glass-panel overflow-hidden rounded-lg">
      <div className="overflow-x-auto">
        <div className={minWidth} role="grid" aria-label="Calendario mensual">
          <div className="grid grid-cols-7 border-b border-line-strong bg-surface-base/60" role="row">
            {DIAS.map((d) => (
              <div key={d} role="columnheader" className="eyebrow px-3 py-2.5">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7" role="rowgroup">
            {days.map((day) => {
              const dayItems = itemsOnDay(items, day);
              const extra = dayItems.length - MAX_CHIPS;
              const outside = day.getMonth() !== anchor.getMonth();
              const isToday = sameDay(day, today);
              const marca = outside ? null : marcaDe?.(day);
              return (
                <div
                  key={day.toISOString()}
                  role="gridcell"
                  data-outside={outside}
                  data-today={isToday}
                  data-libre={marca?.libre || undefined}
                  onClick={() => canCreate && onCreate(day)}
                  {...destino(day)}
                  className={`cal-cell group relative min-h-[118px] border-l border-t border-line p-1.5 first:border-l-0 data-[sobre=true]:bg-accent/10 data-[sobre=true]:ring-2 data-[sobre=true]:ring-inset data-[sobre=true]:ring-accent/60 [&:nth-child(7n+1)]:border-l-0 ${canCreate ? 'cursor-pointer' : ''}`}
                >
                  <div className="mb-1 flex items-center justify-between px-0.5">
                    <span
                      className={`cal-day num grid h-6 min-w-6 place-items-center rounded-md px-1 text-[12px] ${
                        isToday ? 'bg-accent font-semibold text-accent-on' : 'text-ink-secondary'
                      }`}
                    >
                      {day.getDate()}
                    </span>
                    {canCreate && (
                      <Plus aria-hidden className="h-3.5 w-3.5 text-ink-muted opacity-0 transition-opacity group-hover:opacity-100" />
                    )}
                  </div>
                  {marca && marca.lineas.length > 0 && (
                    <div className={`mb-1 px-0.5 text-[10px] leading-[1.35] ${marca.libre ? 'font-medium text-ink-secondary' : 'num text-ink-muted'}`}>
                      {marca.lineas.map((l) => (
                        <p key={l} className="truncate" title={l}>
                          {l}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="space-y-[3px]">
                    {dayItems.slice(0, MAX_CHIPS).map((it) => (
                      <ItemChip key={it.key} item={it} onOpen={onOpen} {...(onMover ? origen(it, day) : {})} />
                    ))}
                    {extra > 0 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onMore(day);
                        }}
                        className="w-full rounded-[5px] px-1.5 py-[3px] text-left text-[11px] font-medium text-accent-text hover:bg-accent/10"
                      >
                        +{extra} más
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
