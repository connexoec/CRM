import { useEffect, useId, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, Check, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { useVistas } from '@/hooks/useVistas';
import { NOMBRE_VISTA_MAX, hayFiltros, sanearValores, vistaActiva, vistaPredeterminada, type ValoresVista, type VistaGuardada } from '@/lib/vistas';

interface VistasGuardadasProps {
  /** Identifica la pantalla: cada una tiene sus propias vistas («diseno», «crm-leads»…). */
  clave: string;
  /** Los filtros que hay puestos ahora (solo los estructurados, no el texto de búsqueda). */
  actuales: ValoresVista;
  /** Cada filtro en su valor «sin filtrar». Define qué claves forman parte de una vista. */
  porDefecto: ValoresVista;
  /** Valores válidos por filtro cuando dependen de los datos (p. ej. las personas elegibles). */
  opciones?: Record<string, readonly string[]>;
  /** Pone esos filtros en la pantalla. */
  onAplicar: (valores: ValoresVista) => void;
}

/**
 * «Vistas»: guarda los filtros de la pantalla con un nombre y los vuelve a poner con un clic. Una vista puede ser la
 * predeterminada (estrella): se aplica sola cada vez que se entra en la pantalla.
 */
export function VistasGuardadas({ clave, actuales, porDefecto, opciones, onAplicar }: VistasGuardadasProps) {
  const { vistas, guardar, borrar, predeterminar } = useVistas(clave, porDefecto);
  const [abierto, setAbierto] = useState(false);
  const [alineacion, setAlineacion] = useState<'izq' | 'der'>('der');
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState<string | null>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const idPanel = useId();

  const activa = vistaActiva(vistas, actuales, porDefecto);
  const puedeGuardar = hayFiltros(actuales, porDefecto) && !activa;

  const aplicar = (v: VistaGuardada) => {
    onAplicar(sanearValores(v.valores, porDefecto, opciones));
    setAbierto(false);
  };

  // Al entrar en la pantalla se aplica la vista predeterminada, una sola vez.
  const yaAplico = useRef(false);
  useEffect(() => {
    if (yaAplico.current) return;
    yaAplico.current = true;
    const v = vistaPredeterminada(vistas);
    if (v) onAplicar(sanearValores(v.valores, porDefecto, opciones));
    // Solo al montar: aplicarla de nuevo después pisaría los filtros que la persona cambió a propósito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cerrar al hacer clic fuera o con Escape.
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setAbierto(false);
        boton.current?.focus();
      }
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla, true);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla, true);
    };
  }, [abierto]);

  function alternar() {
    if (!abierto && boton.current) {
      // El panel se abre hacia donde hay espacio: si el botón está en la mitad izquierda, se alinea a su izquierda.
      const r = boton.current.getBoundingClientRect();
      setAlineacion(r.left + r.width / 2 < window.innerWidth / 2 ? 'izq' : 'der');
    }
    setNombre('');
    setError(null);
    setAbierto((a) => !a);
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const err = guardar(nombre, actuales);
    setError(err);
    if (!err) setNombre('');
  }

  return (
    <div ref={raiz} className="relative">
      <button
        ref={boton}
        type="button"
        onClick={alternar}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-controls={abierto ? idPanel : undefined}
        title="Vistas guardadas"
        className={`inline-flex h-9 max-w-[14rem] items-center gap-1.5 rounded-md border px-2.5 text-[12.5px] font-medium transition-colors ${
          activa ? 'border-accent/45 bg-accent/10 text-accent-text' : 'border-line-strong text-ink-secondary hover:border-accent/45 hover:text-ink-primary'
        }`}
      >
        {activa ? <BookmarkCheck className="h-3.5 w-3.5 shrink-0" aria-hidden /> : <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden />}
        <span className="truncate">{activa ? activa.nombre : 'Vistas'}</span>
        {!activa && vistas.length > 0 && <span className="num text-[11px] text-ink-muted">{vistas.length}</span>}
      </button>

      {abierto && (
        <div
          id={idPanel}
          role="dialog"
          aria-label="Vistas guardadas"
          className={`glass-panel panel-ember absolute top-full z-30 mt-1.5 w-72 max-w-[calc(100vw-2rem)] animate-fade-in-up rounded-lg bg-surface-raised shadow-pop ${alineacion === 'izq' ? 'left-0' : 'right-0'}`}
        >
          <div className="border-b border-line px-3.5 py-2.5">
            <h3 className="card-title">Vistas guardadas</h3>
            <p className="mt-0.5 text-[11.5px] text-ink-muted">Tus combinaciones de filtros de esta pantalla. Solo las ves tú, en este navegador.</p>
          </div>

          {vistas.length === 0 ? (
            <p className="px-3.5 py-4 text-[12.5px] text-ink-muted">Aún no tienes vistas. Ajusta los filtros y guárdalos con un nombre.</p>
          ) : (
            <ul className="max-h-60 overflow-y-auto py-1">
              {vistas.map((v) => (
                <li key={v.id} className="group flex items-center gap-1 px-1.5">
                  <button
                    type="button"
                    onClick={() => aplicar(v)}
                    className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-veil/[0.06] ${v.id === activa?.id ? 'text-accent-text' : 'text-ink-primary'}`}
                  >
                    <span className="grid h-4 w-4 shrink-0 place-items-center">{v.id === activa?.id && <Check className="h-3.5 w-3.5" aria-hidden />}</span>
                    <span className="truncate">{v.nombre}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => predeterminar(v.id)}
                    aria-pressed={v.predeterminada}
                    aria-label={v.predeterminada ? `Quitar «${v.nombre}» como vista inicial` : `Usar «${v.nombre}» al entrar en esta pantalla`}
                    title={v.predeterminada ? 'Es tu vista inicial: quitarla' : 'Usarla al entrar en esta pantalla'}
                    className={`rounded-md p-1.5 transition-colors hover:bg-veil/[0.06] ${v.predeterminada ? 'text-warning' : 'text-ink-muted hover:text-ink-primary'}`}
                  >
                    <Star className="h-3.5 w-3.5" fill={v.predeterminada ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => borrar(v.id)}
                    aria-label={`Borrar la vista «${v.nombre}»`}
                    title="Borrar"
                    className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={enviar} className="border-t border-line px-3.5 py-3">
            {puedeGuardar ? (
              <>
                <label htmlFor={`${idPanel}-nombre`} className="block text-[11.5px] font-medium text-ink-secondary">
                  Guardar los filtros de ahora como…
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id={`${idPanel}-nombre`}
                    value={nombre}
                    onChange={(e) => {
                      setNombre(e.target.value);
                      setError(null);
                    }}
                    maxLength={NOMBRE_VISTA_MAX + 10}
                    placeholder="Ej.: Lo mío, urgente"
                    autoComplete="off"
                    className="glass-input h-9 min-w-0 flex-1 rounded-md px-2.5 text-[13px] text-ink-primary outline-none placeholder:text-ink-muted"
                  />
                  <Button type="submit" size="sm" disabled={!nombre.trim()}>
                    Guardar
                  </Button>
                </div>
                {error && (
                  <p role="alert" className="mt-1.5 text-[11.5px] text-danger">
                    {error}
                  </p>
                )}
              </>
            ) : activa ? (
              <p className="text-[11.5px] text-ink-muted">Estás en «{activa.nombre}». Cambia un filtro para guardar otra vista.</p>
            ) : (
              <p className="text-[11.5px] text-ink-muted">Elige algún filtro en la pantalla y aquí podrás guardarlo como una vista.</p>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
