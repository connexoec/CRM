import { CalendarX2, Lock, Users } from 'lucide-react';
import { addDays, fmtTime, fmtWeekdayLong, sameDay, startOfDay } from '@/lib/format';
import { TIPO_EVENTO_LABEL } from '@/lib/labels';
import { TIPO_EVENTO_STYLE } from '@/lib/styles';
import { itemsOnDay, type CalItem } from './calendarModel';

interface AgendaViewProps {
  anchor: Date;
  items: CalItem[];
  onOpen: (item: CalItem) => void;
}

const ORIGEN: Record<CalItem['origen'], string> = { evento: 'Evento', tarea: 'Diseño', post: 'Redes', campana: 'Mkt', 'tarea-sistemas': 'Sistemas', activo: 'Vence', candidato: 'RR.HH.', lead: 'Ventas', plan: 'Plan', 'tarea-seo': 'SEO', 'envio-seo': 'Web', video: 'Video', grabacion: 'Grabar' };

/** Agenda cronológica unificada del mes mostrado; omite los días sin actividad. */
export function AgendaView({ anchor, items, onOpen }: AgendaViewProps) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  const days: Date[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);
  const withItems = days.map((d) => ({ d, list: itemsOnDay(items, d) })).filter((x) => x.list.length > 0);
  const today = new Date();

  if (withItems.length === 0) {
    return (
      <div className="glass-panel flex items-center justify-center gap-2 rounded-lg px-6 py-16 text-sm text-ink-muted">
        <CalendarX2 className="h-4 w-4" /> No hay actividad este mes con las capas activas.
      </div>
    );
  }

  return (
    <div className="glass-panel divide-hair rounded-lg">
      {withItems.map(({ d, list }) => {
        const isToday = sameDay(d, today);
        const past = startOfDay(d) < startOfDay(today);
        return (
          <section key={d.toISOString()} className={`grid gap-x-6 gap-y-2 px-5 py-4 sm:grid-cols-[170px_1fr] ${past ? 'opacity-70' : ''}`}>
            <h3 className="flex items-start gap-2 text-[13px] font-medium text-ink-primary">
              <span className="num">{fmtWeekdayLong(d)}</span>
              {isToday && <span className="rounded-sm bg-accent px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-accent-on">Hoy</span>}
            </h3>
            <ul className="space-y-1.5">
              {list.map((it) => {
                const s = TIPO_EVENTO_STYLE[it.tipo];
                return (
                  <li key={it.key}>
                    <button
                      onClick={() => onOpen(it)}
                      className={`flex w-full items-center gap-3 rounded-md border-l-[3px] bg-veil/[0.04] px-3 py-2 text-left transition-colors hover:bg-veil/[0.09] ${s.bar} ${it.hecho ? 'opacity-60' : ''}`}
                    >
                      <span className="num w-[92px] shrink-0 text-[12px] text-ink-secondary">
                        {fmtTime(it.inicio)}
                        {it.origen === 'evento' && ` – ${fmtTime(it.fin)}`}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink-primary">{it.titulo}</span>
                      {it.visibilidad === 'PRIVADO' && <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-label="Privado" />}
                      {it.visibilidad === 'AREA' && <Users className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-label="Por área" />}
                      <span className={`hidden shrink-0 rounded-sm border px-1.5 py-px text-[10.5px] sm:inline ${s.chip}`}>{TIPO_EVENTO_LABEL[it.tipo]}</span>
                      <span className="eyebrow hidden w-12 shrink-0 text-right !text-[9.5px] md:block">{ORIGEN[it.origen]}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
