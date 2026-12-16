import type { ReactNode } from 'react';
import { AlarmClock } from 'lucide-react';
import { deadlineInfo } from '@/lib/format';

const TITULO = 'Tareas vencidas';

function Cuenta({ total }: { total: number }) {
  return <span className={`num rounded px-1.5 text-[11px] ${total > 0 ? 'bg-danger/15 font-medium text-danger' : 'bg-veil/[0.08] text-ink-muted'}`}>{total}</span>;
}

/** La primera columna de un tablero: lo que ya pasó su fecha. Se llena sola; no se puede soltar nada en ella. */
export function ColumnaVencidas({ total, ayuda, children }: { total: number; ayuda?: string; children: ReactNode }) {
  return (
    <section aria-label={TITULO} className={`kanban-col flex min-h-[420px] flex-col rounded-lg ${total > 0 ? 'border-danger/45 bg-danger/[0.06]' : ''}`}>
      <header className="px-3 py-3">
        <div className="flex items-center gap-2">
          <AlarmClock className={`h-3.5 w-3.5 shrink-0 ${total > 0 ? 'text-danger' : 'text-ink-muted'}`} aria-hidden />
          <h3 className="text-[12.5px] font-semibold text-ink-primary">{TITULO}</h3>
          <span className="ml-auto">
            <Cuenta total={total} />
          </span>
        </div>
        {ayuda && <p className="mt-1 line-clamp-2 min-h-[2.2em] text-[11px] leading-snug text-ink-muted">{ayuda}</p>}
      </header>
      <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
        {total > 0 ? children : <div className="grid flex-1 place-items-center rounded-md border border-dashed border-line px-3 py-8 text-center text-xs text-ink-muted">Nada vencido</div>}
      </div>
    </section>
  );
}

export interface FilaVencida {
  id: string;
  titulo: string;
  /** Qué falta, en una línea. */
  detalle: string;
  /** Desde cuándo (fecha y hora ISO). */
  desde: string;
  onAbrir: () => void;
}

/** El mismo espacio para las pantallas sin columnas (Redes y Marketing): un recuadro arriba de la lista. */
export function PanelVencidas({ filas }: { filas: FilaVencida[] }) {
  return (
    <section aria-label={TITULO} className={`glass-panel mb-5 overflow-hidden rounded-lg ${filas.length > 0 ? 'border-danger/45' : ''}`}>
      <header className="flex flex-wrap items-center gap-2 px-4 py-3">
        <AlarmClock className={`h-4 w-4 shrink-0 ${filas.length > 0 ? 'text-danger' : 'text-ink-muted'}`} aria-hidden />
        <h2 className="card-title">{TITULO}</h2>
        <Cuenta total={filas.length} />
        {filas.length === 0 && <span className="text-[12px] text-ink-muted">Nada vencido</span>}
      </header>
      {filas.length > 0 && (
        <ul className="divide-hair max-h-[260px] overflow-y-auto border-t border-line">
          {filas.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={f.onAbrir} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-left transition-colors hover:bg-veil/[0.04]">
                <span className="min-w-0 flex-1 basis-[220px] truncate text-[13px] font-medium text-ink-primary">{f.titulo}</span>
                <span className="min-w-0 truncate text-[12px] text-ink-secondary">{f.detalle}</span>
                <span className="num text-[11.5px] font-medium text-danger">{deadlineInfo(f.desde).label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
