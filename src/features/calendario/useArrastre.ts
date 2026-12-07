import { useRef, useState, type DragEvent } from 'react';
import type { CalItem } from './calendarModel';

/**
 * Arrastrar un elemento del calendario de un día a otro (HTML5 nativo, como el Kanban: no funciona en táctil). `origen` va en lo que
 * se arrastra y `destino` en cada día; el día de destino queda marcado con `data-sobre`.
 */
export function useArrastre(onMover?: (item: CalItem, desde: Date, hasta: Date) => void) {
  const actual = useRef<{ item: CalItem; desde: Date } | null>(null);
  const [sobre, setSobre] = useState<number | null>(null);

  const soltar = () => {
    actual.current = null;
    setSobre(null);
  };

  return {
    origen: (item: CalItem, desde: Date) => ({
      onDragStart: (e: DragEvent) => {
        if (!item.movible) return;
        actual.current = { item, desde };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', item.titulo); // sin datos, algunos navegadores no inician el arrastre
      },
      onDragEnd: soltar,
    }),
    destino: (dia: Date) => ({
      'data-sobre': sobre === dia.getTime(),
      onDragOver: (e: DragEvent) => {
        if (!actual.current || !onMover) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (sobre !== dia.getTime()) setSobre(dia.getTime());
      },
      onDragLeave: (e: DragEvent) => {
        // Pasar por encima de un hijo también dispara «leave»: solo cuenta salir de la celda.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre((s) => (s === dia.getTime() ? null : s));
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        const a = actual.current;
        soltar();
        if (a) onMover?.(a.item, a.desde, dia);
      },
    }),
  };
}
