import type { DragEvent } from 'react';
import { AlertTriangle, Lock, Users } from 'lucide-react';
import { fmtTime } from '@/lib/format';
import { TIPO_EVENTO_STYLE } from '@/lib/styles';
import type { CalItem } from './calendarModel';

/** Chip compacto de un elemento del calendario (vista mensual). */
export function ItemChip({
  item,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  item: CalItem;
  onOpen: (i: CalItem) => void;
  /** Solo para los elementos `movible`. */
  onDragStart?: (e: DragEvent) => void;
  onDragEnd?: () => void;
}) {
  const arrastrable = !!item.movible && !!onDragStart;
  const s = TIPO_EVENTO_STYLE[item.tipo];
  return (
    <button
      draggable={arrastrable}
      onDragStart={arrastrable ? onDragStart : undefined}
      onDragEnd={arrastrable ? onDragEnd : undefined}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(item);
      }}
      title={`${fmtTime(item.inicio)} · ${item.titulo}${item.sub ? ` — ${item.sub}` : ''}${item.aviso ? ` — Ojo: ${item.aviso}` : ''}`}
      className={`flex w-full items-center gap-1.5 truncate rounded-[5px] border-l-2 bg-veil/[0.05] py-[3px] pl-1.5 pr-1.5 text-left text-[11.5px] leading-tight text-ink-primary transition-colors hover:bg-veil/[0.1] ${arrastrable ? 'cursor-grab active:cursor-grabbing' : ''} ${item.barra ?? s.bar} ${
        item.hecho ? 'opacity-55 line-through decoration-ink-muted/60' : item.atenuado ? 'opacity-70' : ''
      }`}
    >
      {item.aviso && <AlertTriangle className="h-3 w-3 shrink-0 text-warning" aria-label="Choca con el horario" />}
      <span className="num shrink-0 text-[10.5px] text-ink-muted">{fmtTime(item.inicio)}</span>
      <span className="truncate">{item.titulo}</span>
      {item.visibilidad === 'PRIVADO' && <Lock className="ml-auto h-2.5 w-2.5 shrink-0 text-ink-muted" aria-label="Privado" />}
      {item.visibilidad === 'AREA' && <Users className="ml-auto h-2.5 w-2.5 shrink-0 text-ink-muted" aria-label="Por área" />}
    </button>
  );
}
