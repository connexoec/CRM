import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Bug,
  Building2,
  CalendarDays,
  Clapperboard,
  CornerDownLeft,
  CornerDownRight,
  History,
  LayoutTemplate,
  ListTodo,
  Megaphone,
  Palette,
  Search,
  SearchCheck,
  Server,
  Share2,
  StickyNote,
  Target,
  UserCog,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Spinner } from '@/components/ui';
import { useIndiceBusqueda, useRecientesBusqueda } from '@/hooks/useBusqueda';
import {
  TIPO_BUSQUEDA_GRUPO,
  TIPO_BUSQUEDA_SINGULAR,
  agrupar,
  buscar,
  comoReciente,
  partirCoincidencias,
  type EntradaIndexada,
  type Reciente,
  type TipoBusqueda,
} from '@/lib/busqueda';
import { useUIStore } from '@/store/uiStore';

const ICONO: Record<TipoBusqueda, LucideIcon> = {
  PAGINA: CornerDownRight,
  MI_TAREA: ListTodo,
  MI_NOTA: StickyNote,
  REQUERIMIENTO: Palette,
  VIDEO: Clapperboard,
  PUBLICACION: Share2,
  EVENTO: CalendarDays,
  CAMPANA: Megaphone,
  CANDIDATO: Users,
  PROSPECTO: Target,
  CLIENTE: Building2,
  VENDEDOR: UserCog,
  BLOQUE_WEB: LayoutTemplate,
  TAREA_SEO: SearchCheck,
  TAREA_SISTEMAS: Wrench,
  APLICACION: Server,
  ERROR: Bug,
};

interface ItemPaleta {
  clave: string;
  tipo: TipoBusqueda;
  titulo: string;
  detalle: string;
  ruta: string;
}

interface GrupoPaleta {
  id: string;
  titulo: string;
  items: ItemPaleta[];
}

const comoItem = (e: Pick<EntradaIndexada, 'clave' | 'tipo' | 'titulo' | 'detalle' | 'ruta'> | Reciente): ItemPaleta => ({
  clave: e.clave,
  tipo: e.tipo,
  titulo: e.titulo,
  detalle: e.detalle,
  ruta: e.ruta,
});

/** Mac e iPad muestran ⌘; el resto, Ctrl. */
export const esMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

/** ¿La persona está escribiendo en un campo? Entonces las teclas sueltas no son atajos. */
function escribiendoEnCampo(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/**
 * Se monta una sola vez en el layout: escucha Ctrl + K (⌘ K en Mac) y «/» desde cualquier pantalla y, solo cuando está
 * abierto, monta el buscador (así no se arma el índice ni se piden datos con la paleta cerrada).
 */
export function PaletaBusqueda() {
  const abierta = useUIStore((s) => s.paletaAbierta);
  const setAbierta = useUIStore((s) => s.setPaletaAbierta);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAbierta(!useUIStore.getState().paletaAbierta);
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !escribiendoEnCampo(e.target) && !useUIStore.getState().paletaAbierta) {
        e.preventDefault();
        setAbierta(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setAbierta]);

  return abierta ? <Paleta onCerrar={() => setAbierta(false)} /> : null;
}

function Paleta({ onCerrar }: { onCerrar: () => void }) {
  const navigate = useNavigate();
  const { indice, cargando } = useIndiceBusqueda(true);
  const { recientes, recordar, olvidar } = useRecientesBusqueda();
  const [consulta, setConsulta] = useState('');
  const [activa, setActiva] = useState(0);
  const diferida = useDeferredValue(consulta);
  const entrada = useRef<HTMLInputElement>(null);
  const idLista = useId();

  // Al abrir: foco en el campo y sin desplazamiento de fondo; al cerrar se devuelve el foco a donde estaba.
  useEffect(() => {
    const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    entrada.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      previo?.focus?.();
    };
  }, []);

  const buscando = diferida.trim().length > 0;

  const grupos = useMemo<GrupoPaleta[]>(() => {
    if (buscando) {
      return agrupar(buscar(indice, diferida)).map((g) => ({
        id: g.tipo,
        titulo: TIPO_BUSQUEDA_GRUPO[g.tipo],
        items: g.resultados.map((r) => comoItem(r.entrada)),
      }));
    }
    // Sin escribir nada: lo último que abrió y las páginas principales.
    const visibles = new Set(recientes.map((r) => r.clave));
    const paginas = indice.filter((e) => e.tipo === 'PAGINA' && !e.ruta.includes('?') && !visibles.has(e.clave)).map(comoItem);
    const lista: GrupoPaleta[] = [];
    if (recientes.length > 0) lista.push({ id: 'recientes', titulo: 'Recientes', items: recientes.map(comoItem) });
    if (paginas.length > 0) lista.push({ id: 'paginas', titulo: 'Ir a', items: paginas });
    return lista;
  }, [buscando, diferida, indice, recientes]);

  const items = useMemo(() => grupos.flatMap((g) => g.items), [grupos]);
  const indiceActivo = Math.min(activa, Math.max(items.length - 1, 0));

  // Al cambiar lo que se ve, la selección vuelve al primero.
  useEffect(() => setActiva(0), [diferida]);

  // La opción activa siempre queda a la vista.
  useEffect(() => {
    document.getElementById(`${idLista}-${indiceActivo}`)?.scrollIntoView({ block: 'nearest' });
  }, [indiceActivo, idLista]);

  const abrir = useCallback(
    (item: ItemPaleta | undefined) => {
      if (!item) return;
      recordar(comoReciente(item));
      onCerrar();
      navigate(item.ruta);
    },
    [navigate, onCerrar, recordar],
  );

  function teclas(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length > 0) setActiva((indiceActivo + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      abrir(items[indiceActivo]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onCerrar();
    } else if (e.key === 'Tab') {
      // Es lo único enfocable: el foco se queda en el campo.
      e.preventDefault();
    }
  }

  const mac = esMac();
  let posicion = -1;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-3 sm:px-4 sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label="Buscar en el Hub">
      <div className="absolute inset-0 animate-fade-in bg-black/65 backdrop-blur-sm" onClick={onCerrar} />
      <div className="glass-panel panel-ember relative flex max-h-[min(34rem,calc(100dvh-1.5rem))] w-full max-w-xl animate-fade-in-up flex-col overflow-hidden rounded-xl bg-surface-raised shadow-pop">
        {/* Campo */}
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
          <input
            ref={entrada}
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
            onKeyDown={teclas}
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls={idLista}
            aria-activedescendant={items.length > 0 ? `${idLista}-${indiceActivo}` : undefined}
            aria-autocomplete="list"
            aria-label="Buscar en el Hub"
            autoComplete="off"
            spellCheck={false}
            placeholder="Buscar tareas, clientes, páginas…"
            className="h-12 min-w-0 flex-1 bg-transparent text-[15px] text-ink-primary outline-none placeholder:text-ink-muted"
          />
          {consulta && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => {
                setConsulta('');
                entrada.current?.focus();
              }}
              className="rounded-md p-1 text-ink-muted transition-colors hover:bg-veil/[0.06] hover:text-ink-primary"
              aria-label="Borrar búsqueda"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="hidden rounded border border-line-strong px-1.5 py-0.5 font-mono text-[10.5px] text-ink-muted sm:inline">Esc</kbd>
        </div>

        {/* Resultados */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1.5">
          {items.length === 0 ? (
            <div className="px-4 py-9 text-center text-sm text-ink-muted" role="status">
              {cargando ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner className="h-4 w-4" /> Buscando en tus módulos…
                </span>
              ) : buscando ? (
                <>
                  <p>
                    Nada coincide con «<span className="text-ink-secondary">{diferida.trim()}</span>».
                  </p>
                  <p className="mt-1 text-[12px]">Prueba con otra palabra o con menos palabras. Solo se busca en lo que tienes permitido ver.</p>
                </>
              ) : (
                'No hay nada que mostrar todavía.'
              )}
            </div>
          ) : (
            <ul id={idLista} role="listbox" aria-label="Resultados">
              {grupos.map((g) => (
                <li key={g.id} role="presentation">
                  <div className="flex items-center justify-between px-4 pb-1 pt-2.5">
                    <h3 className="eyebrow !text-[10px]">{g.titulo}</h3>
                    {g.id === 'recientes' && (
                      <button type="button" tabIndex={-1} onClick={olvidar} className="text-[11px] text-ink-muted transition-colors hover:text-ink-primary">
                        Borrar recientes
                      </button>
                    )}
                  </div>
                  <ul role="presentation">
                    {g.items.map((item) => {
                      posicion += 1;
                      const pos = posicion;
                      const activo = pos === indiceActivo;
                      const Icono = g.id === 'recientes' ? History : ICONO[item.tipo];
                      return (
                        <li key={item.clave} id={`${idLista}-${pos}`} role="option" aria-selected={activo}>
                          <button
                            type="button"
                            tabIndex={-1}
                            onMouseMove={() => activa !== pos && setActiva(pos)}
                            onClick={() => abrir(item)}
                            className={`mx-1.5 flex w-[calc(100%-0.75rem)] items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors ${activo ? 'bg-accent/10' : ''}`}
                          >
                            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-md border ${activo ? 'border-accent/40 bg-accent/10 text-accent-text' : 'border-line bg-surface-elevated text-ink-muted'}`}>
                              <Icono className="h-4 w-4" aria-hidden />
                            </span>
                            <span className="min-w-0 flex-1 leading-tight">
                              <span className="block truncate text-[13.5px] font-medium text-ink-primary">
                                <Resaltado texto={item.titulo} consulta={buscando ? diferida : ''} />
                              </span>
                              {item.detalle && (
                                <span className="mt-0.5 block truncate text-[12px] text-ink-muted">
                                  <Resaltado texto={item.detalle} consulta={buscando ? diferida : ''} />
                                </span>
                              )}
                            </span>
                            {activo ? (
                              <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden />
                            ) : (
                              <span className="hidden shrink-0 text-[10.5px] text-ink-muted sm:inline">{TIPO_BUSQUEDA_SINGULAR[item.tipo]}</span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Pie */}
        <div className="hidden items-center gap-4 border-t border-line bg-surface-base/60 px-4 py-2 text-[11px] text-ink-muted sm:flex">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-line-strong px-1 font-mono">↑</kbd>
            <kbd className="rounded border border-line-strong px-1 font-mono">↓</kbd> moverse
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-line-strong px-1 font-mono">↵</kbd> abrir
          </span>
          <span className="ml-auto">
            {mac ? '⌘' : 'Ctrl'} K o / en cualquier pantalla
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** El texto con lo que coincide marcado. */
function Resaltado({ texto, consulta }: { texto: string; consulta: string }) {
  const tramos = useMemo(() => partirCoincidencias(texto, consulta), [texto, consulta]);
  if (tramos.length === 1 && !tramos[0].coincide) return <>{texto}</>;
  return (
    <>
      {tramos.map((t, i) =>
        t.coincide ? (
          <mark key={i} className="rounded-sm bg-accent/20 text-inherit">
            {t.texto}
          </mark>
        ) : (
          <span key={i}>{t.texto}</span>
        ),
      )}
    </>
  );
}
