import { useId, useMemo, useRef, useState } from 'react';
import { AtSign, MessageSquare, Send } from 'lucide-react';
import { Avatar, Badge, Button, Spinner, Textarea } from '@/components/ui';
import { relativeTime } from '@/lib/format';
import { ROL_CORTO } from '@/lib/labels';
import { consultaDeMencion, filtrarMencionables, insertarMencion, mencionesDelTexto, partirMenciones } from '@/lib/notificaciones';
import type { Profile } from '@/types/domain';

interface ComentarioLike {
  id: string;
  user_id: string;
  contenido: string;
  creado_en: string;
  /** Personas nombradas con «@» (solo en los comentarios de requerimientos). */
  menciones?: string[];
}

interface HiloComentariosProps {
  comentarios: ComentarioLike[];
  cargando?: boolean;
  perfiles: Profile[];
  meId?: string;
  /** Se llama con el texto ya escrito y las personas mencionadas; el hilo lo limpia cuando la promesa se resuelve. */
  onEnviar: (texto: string, menciones: string[]) => Promise<unknown>;
  enviando?: boolean;
  /** Qué mostrar cuando todavía no hay comentarios. */
  vacio?: string;
  placeholder?: string;
  /** A quién se puede mencionar escribiendo «@». Sin esto (o vacío) el cuadro funciona como siempre, sin menciones. */
  mencionables?: Profile[];
}

/**
 * Hilo de comentarios (lista + caja para escribir). Lo comparten los requerimientos de Diseño, las tareas de Sistemas y
 * las tareas asignadas de «Mi espacio»: cada uno le pasa sus comentarios y cómo enviarlos. Con `mencionables`, al escribir
 * «@» aparece la lista de personas: la elegida queda escrita como «@Nombre» y se le avisa al enviar.
 */
export function HiloComentarios({
  comentarios,
  cargando,
  perfiles,
  meId,
  onEnviar,
  enviando,
  vacio = 'Sin comentarios todavía.',
  placeholder = 'Escribe un comentario… (Ctrl + Enter para enviar)',
  mencionables,
}: HiloComentariosProps) {
  const [text, setText] = useState('');
  // Quienes se eligieron de la lista; al enviar solo cuentan los que siguen nombrados en el texto.
  const [elegidas, setElegidas] = useState<Profile[]>([]);
  const [consulta, setConsulta] = useState<{ inicio: number; consulta: string } | null>(null);
  const [indice, setIndice] = useState(0);
  const area = useRef<HTMLTextAreaElement | null>(null);
  const listaId = useId();

  const opciones = useMemo(() => (consulta && mencionables?.length ? filtrarMencionables(mencionables, consulta.consulta) : []), [consulta, mencionables]);
  const abierta = opciones.length > 0;
  const activa = Math.min(indice, Math.max(opciones.length - 1, 0));

  function revisar(valor: string, el: HTMLTextAreaElement) {
    area.current = el;
    setConsulta(mencionables?.length ? consultaDeMencion(valor, el.selectionStart ?? valor.length) : null);
    setIndice(0);
  }

  function elegir(p: Profile) {
    const el = area.current;
    if (!el || !consulta) return;
    const r = insertarMencion(text, consulta.inicio, el.selectionStart ?? text.length, p.nombre);
    setText(r.texto);
    setElegidas((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));
    setConsulta(null);
    // El valor cambia en el siguiente pintado: el cursor se coloca después de él.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.cursor, r.cursor);
    });
  }

  async function send() {
    if (!text.trim()) return;
    try {
      await onEnviar(text, mencionesDelTexto(text, elegidas));
      setText('');
      setElegidas([]);
      setConsulta(null);
    } catch {
      /* el aviso de error ya lo muestra quien envía; el texto se conserva para reintentar */
    }
  }

  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-ink-muted" />
        <h3 className="card-title">Comentarios</h3>
        <Badge>{comentarios.length}</Badge>
      </div>

      {cargando ? (
        <div className="py-6 text-center text-ink-muted">
          <Spinner className="mx-auto h-4 w-4" />
        </div>
      ) : comentarios.length === 0 ? (
        <p className="rounded-md border border-dashed border-line-strong px-3 py-4 text-center text-xs text-ink-muted">{vacio}</p>
      ) : (
        <ul className="space-y-3">
          {comentarios.map((c) => {
            const autor = perfiles.find((p) => p.id === c.user_id);
            const mine = c.user_id === meId;
            const nombresMencionados = (c.menciones ?? []).map((id) => perfiles.find((p) => p.id === id)?.nombre ?? '').filter(Boolean);
            return (
              <li key={c.id} className="flex gap-3">
                <Avatar name={autor?.nombre ?? '?'} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px]">
                    <span className="font-medium text-ink-primary">{autor?.nombre ?? 'Usuario'}</span>
                    {mine && <span className="ml-1.5 text-ink-muted">(tú)</span>}
                    <span className="ml-2 text-ink-muted">{relativeTime(c.creado_en)}</span>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap rounded-md border border-line bg-surface-base/50 px-3 py-2 text-[13px] leading-relaxed text-ink-secondary">
                    {partirMenciones(c.contenido, nombresMencionados).map((tramo, i) =>
                      tramo.mencion ? (
                        <span key={i} className="rounded bg-accent/15 px-1 font-medium text-accent-text">
                          {tramo.texto}
                        </span>
                      ) : (
                        <span key={i}>{tramo.texto}</span>
                      ),
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="relative mt-4 space-y-2">
        {abierta && (
          <ul
            id={listaId}
            role="listbox"
            aria-label="Personas a las que puedes mencionar"
            className="glass-panel panel-ember absolute inset-x-0 bottom-full z-20 mb-1 bg-surface-raised max-h-56 overflow-y-auto rounded-lg p-1 shadow-pop sm:max-w-xs"
          >
            {opciones.map((p, i) => (
              <li key={p.id} role="option" id={`${listaId}-${i}`} aria-selected={i === activa}>
                <button
                  type="button"
                  // `mousedown` y no `click`: así el cuadro no pierde el foco ni se cierra la lista antes de elegir.
                  onMouseDown={(e) => {
                    e.preventDefault();
                    elegir(p);
                  }}
                  onMouseEnter={() => setIndice(i)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left transition-colors ${i === activa ? 'bg-accent/10' : 'hover:bg-veil/[0.06]'}`}
                >
                  <Avatar name={p.nombre} size="xs" />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-[13px] font-medium text-ink-primary">{p.nombre}</span>
                    <span className="block truncate text-[11px] text-ink-muted">{ROL_CORTO[p.rol_principal]}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Textarea
          aria-label="Nuevo comentario"
          aria-autocomplete={mencionables?.length ? 'list' : undefined}
          aria-controls={abierta ? listaId : undefined}
          aria-activedescendant={abierta ? `${listaId}-${activa}` : undefined}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            revisar(e.target.value, e.target);
          }}
          onClick={(e) => revisar(e.currentTarget.value, e.currentTarget)}
          onKeyUp={(e) => {
            // Mover el cursor con las flechas laterales también puede dejar la «@» atrás o llevarlo a una.
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') revisar(e.currentTarget.value, e.currentTarget);
          }}
          onKeyDown={(e) => {
            if (abierta) {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setIndice((activa + (e.key === 'ArrowDown' ? 1 : -1) + opciones.length) % opciones.length);
                return;
              }
              if ((e.key === 'Enter' && !e.ctrlKey && !e.metaKey) || e.key === 'Tab') {
                e.preventDefault();
                elegir(opciones[activa]);
                return;
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation(); // que no cierre el cajón entero: solo la lista
                setConsulta(null);
                return;
              }
            }
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void send();
          }}
          placeholder={placeholder}
          rows={3}
          className="!min-h-[72px]"
        />
        <div className="flex items-center justify-end gap-3">
          {!!mencionables?.length && (
            <span className="mr-auto inline-flex items-center gap-1 text-[11px] text-ink-muted">
              <AtSign className="h-3 w-3" aria-hidden /> Escribe @ para avisar a alguien
            </span>
          )}
          <Button size="sm" variant="secondary" loading={enviando} disabled={!text.trim()} onClick={() => void send()}>
            <Send className="h-3.5 w-3.5" /> Comentar
          </Button>
        </div>
      </div>
    </section>
  );
}
