import { useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { Avatar, Badge, Button, Spinner, Textarea } from '@/components/ui';
import { relativeTime } from '@/lib/format';
import type { Profile } from '@/types/domain';

interface ComentarioLike {
  id: string;
  user_id: string;
  contenido: string;
  creado_en: string;
}

interface HiloComentariosProps {
  comentarios: ComentarioLike[];
  cargando?: boolean;
  perfiles: Profile[];
  meId?: string;
  /** Se llama con el texto ya escrito; el hilo lo limpia cuando la promesa se resuelve. */
  onEnviar: (texto: string) => Promise<unknown>;
  enviando?: boolean;
  /** Qué mostrar cuando todavía no hay comentarios. */
  vacio?: string;
  placeholder?: string;
}

/**
 * Hilo de comentarios (lista + caja para escribir). Lo comparten los requerimientos de Diseño, las tareas de Sistemas y
 * las tareas asignadas de «Mi espacio»: cada uno le pasa sus comentarios y cómo enviarlos.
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
}: HiloComentariosProps) {
  const [text, setText] = useState('');

  async function send() {
    if (!text.trim()) return;
    try {
      await onEnviar(text);
      setText('');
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
                    {c.contenido}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 space-y-2">
        <Textarea
          aria-label="Nuevo comentario"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void send();
          }}
          placeholder={placeholder}
          rows={3}
          className="!min-h-[72px]"
        />
        <div className="flex justify-end">
          <Button size="sm" variant="secondary" loading={enviando} disabled={!text.trim()} onClick={() => void send()}>
            <Send className="h-3.5 w-3.5" /> Comentar
          </Button>
        </div>
      </div>
    </section>
  );
}
