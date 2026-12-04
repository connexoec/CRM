import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  eyebrow?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}

/** Panel lateral para detalle/edición sin perder el tablero de fondo. */
export function Drawer({ open, onClose, title, eyebrow, children, footer, width = 'max-w-[560px]' }: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <aside
        className={`glass-panel absolute inset-y-0 right-0 flex w-full animate-slide-in-right flex-col border-l border-line-strong shadow-pop ${width}`}
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            {eyebrow && <p className="eyebrow mb-1.5 text-accent-text/80">{eyebrow}</p>}
            <div className="font-heading text-[17px] font-semibold leading-snug text-ink-primary">{title}</div>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded-md p-1.5 text-ink-muted transition-colors hover:bg-veil/[0.06] hover:text-ink-primary"
            aria-label="Cerrar panel"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <footer className="flex items-center justify-end gap-2 border-t border-line bg-surface-base/60 px-5 py-3.5">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  );
}
