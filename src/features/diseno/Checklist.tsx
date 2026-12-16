import { useState } from 'react';
import { Check, ListChecks, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui';
import { CHECKLIST_MAX_ITEMS, CHECKLIST_TEXTO_MAX, agregarItem, alternarItem, conListaEstandar, progresoChecklist, quitarItem } from '@/lib/checklist';
import type { ItemChecklist } from '@/types/domain';

interface ChecklistProps {
  items: ItemChecklist[];
  /** Solo se ve el avance; no se puede marcar ni editar. */
  readOnly?: boolean;
  /** Se llama con la lista nueva cada vez que cambia algo (el padre la guarda al instante). */
  onChange: (items: ItemChecklist[]) => void;
  /** Otra cabecera y otros topes (el área SEO usa la misma lista para sus pasos). */
  titulo?: string;
  maxItems?: number;
  maxTexto?: number;
  /** Ofrece la lista típica cuando está vacía. */
  conEstandar?: boolean;
  /** La lista típica y su nombre (por defecto, la de Diseño). */
  listaEstandar?: readonly string[];
  nombreEstandar?: string;
}

/**
 * Lista de verificación de un requerimiento: pasos que la persona de Diseño revisa antes de entregar. Es una guía; no impide cambiar el
 * estado del requerimiento. Cada cambio se guarda solo, sin pasar por «Guardar cambios».
 */
export function ChecklistTarea({
  items,
  readOnly = false,
  onChange,
  titulo = 'Lista de verificación',
  maxItems = CHECKLIST_MAX_ITEMS,
  maxTexto = CHECKLIST_TEXTO_MAX,
  conEstandar = true,
  listaEstandar,
  nombreEstandar = 'Diseño',
}: ChecklistProps) {
  const [texto, setTexto] = useState('');
  const p = progresoChecklist(items);
  const lleno = items.length >= maxItems;

  function agregar() {
    const siguiente = agregarItem(items, texto, maxItems, maxTexto);
    if (siguiente !== items) onChange(siguiente);
    setTexto('');
  }

  return (
    <section aria-label={titulo}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="eyebrow inline-flex items-center gap-1.5">
          <ListChecks className="h-3.5 w-3.5" aria-hidden /> {titulo}
        </p>
        {p.total > 0 && (
          <span className={`num text-[12px] ${p.completa ? 'font-medium text-success' : 'text-ink-muted'}`}>
            {p.completa ? 'Completa · ' : ''}
            {p.hechos} de {p.total}
          </span>
        )}
      </div>

      {p.total > 0 && (
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-surface-elevated" role="img" aria-label={`${p.hechos} de ${p.total} pasos revisados`}>
          <div className={`h-full rounded-full transition-[width] duration-200 ${p.completa ? 'bg-success' : 'bg-accent'}`} style={{ width: `${p.ratio * 100}%` }} />
        </div>
      )}

      {items.length > 0 && (
        <ul className="divide-hair rounded-md border border-line">
          {items.map((i) => (
            <li key={i.id} className="group flex items-center gap-2.5 px-3 py-2">
              <button
                type="button"
                role="checkbox"
                aria-checked={i.hecho}
                aria-label={i.texto}
                disabled={readOnly}
                onClick={() => onChange(alternarItem(items, i.id))}
                className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border transition-colors ${
                  i.hecho ? 'border-success bg-success text-surface-base' : 'border-line-strong hover:border-accent/60'
                } ${readOnly ? 'cursor-default' : ''}`}
              >
                {i.hecho && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
              </button>
              <span className={`min-w-0 flex-1 text-[13px] leading-snug ${i.hecho ? 'text-ink-muted line-through' : 'text-ink-primary'}`}>{i.texto}</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onChange(quitarItem(items, i.id))}
                  aria-label={`Quitar «${i.texto}»`}
                  title="Quitar"
                  className="rounded p-1 text-ink-muted opacity-0 transition-opacity hover:text-danger focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!readOnly && (
        <div className={items.length > 0 ? 'mt-2.5' : ''}>
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              agregar();
            }}
          >
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={maxTexto}
              disabled={lleno}
              placeholder={lleno ? `Máximo ${maxItems} pasos` : 'Añade un paso y presiona Enter…'}
              aria-label="Nuevo paso de la lista"
              autoComplete="off"
              className="glass-input h-9 min-w-0 flex-1 rounded-md px-2.5 text-[13px] text-ink-primary outline-none placeholder:text-ink-muted disabled:opacity-60"
            />
            <Button type="submit" size="sm" variant="secondary" disabled={!texto.trim() || lleno}>
              <Plus className="h-3.5 w-3.5" /> Añadir
            </Button>
          </form>
          {items.length === 0 && conEstandar && (
            <button type="button" onClick={() => onChange(conListaEstandar(items, listaEstandar))} className="mt-2 text-[12px] font-medium text-accent-text hover:underline">
              Usar la lista estándar de {nombreEstandar}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
