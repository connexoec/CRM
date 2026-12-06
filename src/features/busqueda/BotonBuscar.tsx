import { Search } from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { esMac } from './PaletaBusqueda';

/**
 * El acceso al buscador desde la barra superior. En pantallas anchas es un campo con el atajo a la vista; en las angostas,
 * solo la lupa (un teléfono no tiene Ctrl + K).
 */
export function BotonBuscar() {
  const abrir = useUIStore((s) => s.setPaletaAbierta);
  return (
    <>
      <button
        type="button"
        onClick={() => abrir(true)}
        className="hidden h-9 items-center gap-2 rounded-md border border-line-strong bg-surface-elevated/40 pl-2.5 pr-2 text-[12.5px] text-ink-muted transition-colors hover:border-accent/45 hover:text-ink-primary md:inline-flex lg:w-52"
        aria-label="Buscar en el Hub"
        title="Buscar (Ctrl + K)"
      >
        <Search className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="hidden flex-1 text-left lg:inline">Buscar…</span>
        <kbd className="rounded border border-line-strong px-1.5 py-px font-mono text-[10.5px]">{esMac() ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>
      <button
        type="button"
        onClick={() => abrir(true)}
        className="rounded-md p-2 text-ink-secondary transition-colors hover:bg-veil/[0.06] hover:text-ink-primary md:hidden"
        aria-label="Buscar en el Hub"
        title="Buscar"
      >
        <Search className="h-4 w-4" />
      </button>
    </>
  );
}
