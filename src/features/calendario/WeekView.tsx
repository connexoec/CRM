import { Lock, Users } from 'lucide-react';
import { fmtTime, sameDay, startOfDay } from '@/lib/format';
import { TIPO_EVENTO_STYLE } from '@/lib/styles';
import { itemsOnDay, layoutDay, weekDays, type CalItem } from './calendarModel';
import { useArrastre } from './useArrastre';

const START_H = 7;
const END_H = 22;
const ROW = 52; // px por hora
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

interface WeekViewProps {
  anchor: Date;
  items: CalItem[];
  canCreate: boolean;
  onCreate: (day: Date, hour: number) => void;
  onOpen: (item: CalItem) => void;
  /** Arrastrar un elemento `movible` a otro día (la hora se conserva). */
  onMover?: (item: CalItem, desde: Date, hasta: Date) => void;
}

/** Planificación semanal por bloques horarios (07:00–22:00). */
export function WeekView({ anchor, items, canCreate, onCreate, onOpen, onMover }: WeekViewProps) {
  const { origen, destino } = useArrastre(onMover);
  const days = weekDays(anchor);
  const now = new Date();
  const hours = Array.from({ length: END_H - START_H }, (_, i) => START_H + i);
  const height = (END_H - START_H) * ROW;

  return (
    <div className="glass-panel overflow-hidden rounded-lg">
      <div className="overflow-x-auto">
        <div className="min-w-[860px]">
          {/* Cabecera de días */}
          <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-line-strong bg-surface-base/60">
            <div />
            {days.map((d, i) => {
              const today = sameDay(d, now);
              return (
                <div key={i} className="px-3 py-2.5">
                  <p className="eyebrow">{DIAS[i]}</p>
                  <p className={`num mt-1 inline-grid h-7 min-w-7 place-items-center rounded-md px-1 text-[15px] ${today ? 'bg-accent font-semibold text-accent-on' : 'text-ink-primary'}`}>
                    {d.getDate()}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="max-h-[640px] overflow-y-auto">
            <div className="relative grid grid-cols-[56px_repeat(7,1fr)]" style={{ height }}>
              {/* Escala de horas */}
              <div className="relative">
                {hours.map((h) => (
                  <div key={h} className="num absolute right-2 -translate-y-1/2 text-[10.5px] text-ink-muted" style={{ top: (h - START_H) * ROW }}>
                    {h > START_H ? `${String(h).padStart(2, '0')}:00` : ''}
                  </div>
                ))}
              </div>

              {days.map((d, di) => {
                const placed = layoutDay(itemsOnDay(items, d));
                const today = sameDay(d, now);
                const dayStart = startOfDay(d).getTime();
                return (
                  <div key={di} {...destino(d)} className={`relative border-l border-line data-[sobre=true]:bg-accent/10 ${today ? 'bg-accent/[0.03]' : ''}`}>
                    {/* Líneas y celdas de hora (clic = crear evento a esa hora) */}
                    {hours.map((h) => (
                      <button
                        key={h}
                        disabled={!canCreate}
                        onClick={() => onCreate(d, h)}
                        aria-label={`Crear evento ${d.getDate()} a las ${h}:00`}
                        className="absolute inset-x-0 block border-t border-line transition-colors enabled:hover:bg-veil/[0.04] disabled:pointer-events-none"
                        style={{ top: (h - START_H) * ROW, height: ROW }}
                      />
                    ))}

                    {placed.map(({ item, lane, lanes }) => {
                      const s = TIPO_EVENTO_STYLE[item.tipo];
                      const startMin = Math.max((item.inicio.getTime() - dayStart) / 60_000, START_H * 60);
                      const endMin = Math.min(Math.max((item.fin.getTime() - dayStart) / 60_000, startMin + 30), END_H * 60);
                      if (endMin <= START_H * 60 || startMin >= END_H * 60) return null;
                      const top = ((startMin - START_H * 60) / 60) * ROW;
                      const h = Math.max(((endMin - startMin) / 60) * ROW - 2, 22);
                      return (
                        <button
                          key={item.key}
                          {...(onMover && item.movible ? { draggable: true, ...origen(item, d) } : {})}
                          onClick={() => onOpen(item)}
                          title={`${fmtTime(item.inicio)} – ${fmtTime(item.fin)} · ${item.titulo}`}
                          className={`absolute overflow-hidden rounded-md border-l-[3px] bg-surface-elevated px-1.5 py-1 text-left text-[11.5px] leading-tight text-ink-primary shadow-panel ring-1 ring-line transition hover:ring-accent/50 ${onMover && item.movible ? 'cursor-grab active:cursor-grabbing' : ''} ${s.bar} ${item.hecho ? 'opacity-55' : ''}`}
                          style={{ top, height: h, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
                        >
                          <span className="flex items-center gap-1">
                            <span className="num text-[10px] text-ink-muted">{fmtTime(item.inicio)}</span>
                            {item.visibilidad === 'PRIVADO' && <Lock className="h-2.5 w-2.5 text-ink-muted" />}
                            {item.visibilidad === 'AREA' && <Users className="h-2.5 w-2.5 text-ink-muted" />}
                          </span>
                          <span className="line-clamp-2 font-medium">{item.titulo}</span>
                        </button>
                      );
                    })}

                    {/* Línea de «ahora» */}
                    {today && now.getHours() >= START_H && now.getHours() < END_H && (
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                        style={{ top: ((now.getHours() * 60 + now.getMinutes() - START_H * 60) / 60) * ROW }}
                      >
                        <span className="-ml-1 h-2 w-2 rounded-full bg-accent shadow-[0_0_8px_rgb(var(--c-accent))]" />
                        <span className="h-px flex-1 bg-accent/80" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
