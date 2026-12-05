import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Eye, Lock, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { Button, ConfirmModal, Drawer, Markdown, Spinner, Tabs, Textarea } from '@/components/ui';
import { useDeleteMiNota, useGuardarNota } from '@/hooks/useMiEspacio';
import { NOTA_MAX, NOTA_TITULO_MAX } from '@/lib/miEspacio';
import { notify } from '@/store/uiStore';
import type { UserNote } from '@/types/domain';

/** Cuánto se espera tras la última tecla antes de guardar. */
const ESPERA_MS = 700;

type EstadoGuardado = 'guardado' | 'pendiente' | 'guardando' | 'error';

interface NotaDrawerProps {
  nota: UserNote | null;
  onClose: () => void;
}

/** Editor de una nota privada. Se guarda solo mientras escribes y al cerrar; una nota que queda vacía se descarta. */
export function NotaDrawer({ nota, onClose }: NotaDrawerProps) {
  if (!nota) return null;
  // `key`: al abrir otra nota, el editor arranca con su texto.
  return <Editor key={nota.id} nota={nota} onClose={onClose} />;
}

function Editor({ nota, onClose }: { nota: UserNote; onClose: () => void }) {
  const guardar = useGuardarNota();
  const borrar = useDeleteMiNota();
  const [titulo, setTitulo] = useState(nota.titulo);
  const [contenido, setContenido] = useState(nota.contenido);
  const [modo, setModo] = useState<'escribir' | 'ver'>('escribir');
  const [estado, setEstado] = useState<EstadoGuardado>('guardado');
  const [confirmar, setConfirmar] = useState(false);

  // Lo último tecleado y lo último que el servidor confirmó: así un guardado nunca pisa lo que se escribió después.
  const actual = useRef({ titulo, contenido });
  actual.current = { titulo, contenido };
  const persistido = useRef({ titulo: nota.titulo, contenido: nota.contenido });
  const cola = useRef<Promise<void>>(Promise.resolve());
  const avisado = useRef(false);

  /** Guarda lo pendiente. Los guardados van de uno en uno, en orden. */
  const volcar = useCallback(() => {
    cola.current = cola.current.then(async () => {
      const { titulo: t, contenido: c } = actual.current;
      if (t === persistido.current.titulo && c === persistido.current.contenido) return;
      setEstado('guardando');
      try {
        await guardar(nota.id, { titulo: t, contenido: c });
        persistido.current = { titulo: t, contenido: c };
        setEstado(actual.current.titulo === t && actual.current.contenido === c ? 'guardado' : 'pendiente');
      } catch {
        setEstado('error');
      }
    });
    return cola.current;
  }, [guardar, nota.id]);

  // Autoguardado: un instante después de la última tecla.
  useEffect(() => {
    if (titulo === persistido.current.titulo && contenido === persistido.current.contenido) return;
    setEstado('pendiente');
    const id = setTimeout(() => void volcar(), ESPERA_MS);
    return () => clearTimeout(id);
  }, [titulo, contenido, volcar]);

  // Si se sale de la pantalla con algo pendiente, se guarda igual.
  useEffect(
    () => () => {
      void volcar();
    },
    [volcar],
  );

  async function cerrar() {
    await volcar();
    const { titulo: t, contenido: c } = actual.current;
    const alDia = t === persistido.current.titulo && c === persistido.current.contenido;
    if (!alDia && !avisado.current) {
      // No se pudo guardar: se avisa una vez y, si insiste, se cierra igual.
      avisado.current = true;
      notify('No se pudo guardar tu última edición. Revisa la conexión; si cierras otra vez, se pierde.', 'error');
      return;
    }
    if (!t.trim() && !c.trim()) {
      try {
        await borrar.mutateAsync(nota.id);
      } catch {
        /* una nota vacía que no se pudo borrar no estorba */
      }
    }
    onClose();
  }

  const largoCerca = contenido.length > NOTA_MAX * 0.9;

  return (
    <>
      <Drawer
        open
        onClose={() => void cerrar()}
        width="max-w-[640px]"
        eyebrow="Nota privada"
        title={
          <input
            aria-label="Título de la nota"
            value={titulo}
            maxLength={NOTA_TITULO_MAX}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Sin título"
            className="w-full bg-transparent font-heading text-[17px] font-semibold text-ink-primary outline-none placeholder:text-ink-muted"
          />
        }
        footer={
          <>
            <span className="mr-auto inline-flex items-center gap-1.5 text-xs text-ink-muted" role="status" aria-live="polite">
              {estado === 'guardado' && (
                <>
                  <Check className="h-3.5 w-3.5 text-success" aria-hidden /> Guardado
                </>
              )}
              {(estado === 'pendiente' || estado === 'guardando') && (
                <>
                  <Spinner className="h-3.5 w-3.5" /> Guardando…
                </>
              )}
              {estado === 'error' && (
                <span className="inline-flex items-center gap-1.5 text-danger">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> No se pudo guardar
                </span>
              )}
            </span>
            <Button variant="secondary" onClick={() => void cerrar()}>
              Listo
            </Button>
          </>
        }
      >
        <div className="flex h-full flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              value={modo}
              onChange={setModo}
              items={[
                { value: 'escribir', label: 'Escribir', icon: <Pencil className="h-3.5 w-3.5" /> },
                { value: 'ver', label: 'Vista previa', icon: <Eye className="h-3.5 w-3.5" /> },
              ]}
            />
            <div className="ml-auto flex items-center gap-1">
              <button
                onClick={() => void guardar(nota.id, { fijada: !nota.fijada }).catch((e) => notify(e instanceof Error ? e.message : 'No se pudo fijar la nota.', 'error'))}
                aria-pressed={nota.fijada}
                title={nota.fijada ? 'Quitar de las fijadas' : 'Fijar arriba'}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                  nota.fijada ? 'bg-accent/10 text-accent-text' : 'text-ink-secondary hover:bg-veil/[0.06] hover:text-ink-primary'
                }`}
              >
                {nota.fijada ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                {nota.fijada ? 'Fijada' : 'Fijar'}
              </button>
              <button
                onClick={() => setConfirmar(true)}
                title="Eliminar la nota"
                aria-label="Eliminar la nota"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {modo === 'escribir' ? (
            <Textarea
              aria-label="Contenido de la nota"
              value={contenido}
              maxLength={NOTA_MAX}
              autoFocus={!nota.titulo && !nota.contenido}
              onChange={(e) => setContenido(e.target.value)}
              placeholder={'Escribe aquí…\n\nAdmite Markdown: **negrita**, listas con «-», tareas con «- [ ]», títulos con «##».'}
              className="!min-h-[52vh] flex-1 leading-relaxed"
            />
          ) : contenido.trim() ? (
            <div className="min-h-[52vh] rounded-md border border-line bg-surface-base/50 px-4 py-3">
              <Markdown>{contenido}</Markdown>
            </div>
          ) : (
            <p className="rounded-md border border-dashed border-line-strong px-3 py-10 text-center text-sm text-ink-muted">Todavía no hay nada que mostrar.</p>
          )}

          <p className="flex items-center gap-2 text-xs text-ink-muted">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden /> Solo tú ves esta nota: ni Dirección General.
            {largoCerca && <span className="ml-auto text-warning">{contenido.length.toLocaleString('es-EC')} / {NOTA_MAX.toLocaleString('es-EC')}</span>}
          </p>
        </div>
      </Drawer>

      <ConfirmModal
        open={confirmar}
        title="Eliminar nota"
        message="La nota se elimina para siempre. No se puede deshacer."
        loading={borrar.isPending}
        onClose={() => setConfirmar(false)}
        onConfirm={async () => {
          try {
            await borrar.mutateAsync(nota.id);
            // Ya no hay nada que guardar: se marca como persistido para que el cierre no lo reintente.
            persistido.current = actual.current;
            setConfirmar(false);
            onClose();
          } catch {
            /* el aviso de error ya lo muestra el hook */
          }
        }}
      />
    </>
  );
}
