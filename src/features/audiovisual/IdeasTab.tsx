import { useState } from 'react';
import { ArrowRight, Lightbulb, Plus } from 'lucide-react';
import { Button } from '@/components/ui';
import { PrioridadBadge } from '@/components/shared';
import { fmtDay } from '@/lib/format';
import { videoDe } from '@/lib/audiovisual';
import type { Task } from '@/types/domain';
import { DatosDeVideo } from './parts';

interface Props {
  ideas: Task[];
  canCreate: boolean;
  canEdit: boolean;
  onOpen: (id: string) => void;
  onAnotar: (titulo: string) => Promise<unknown>;
  onProducir: (id: string) => void;
}

/** Las ideas para más adelante: se anotan en una línea y, cuando toca, pasan a producción. */
export function IdeasTab({ ideas, canCreate, canEdit, onOpen, onAnotar, onProducir }: Props) {
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function anotar() {
    const titulo = texto.trim();
    if (!titulo || guardando) return;
    setGuardando(true);
    try {
      await onAnotar(titulo);
      setTexto('');
    } catch {
      /* el aviso de error ya lo muestra la mutación */
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-4">
      {canCreate && (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void anotar();
          }}
        >
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={160}
            aria-label="Nueva idea de video"
            placeholder="Anota una idea y presiona Enter…"
            autoComplete="off"
            className="glass-input h-10 min-w-0 flex-1 rounded-md px-3 text-[13.5px] text-ink-primary outline-none placeholder:text-ink-muted"
          />
          <Button type="submit" loading={guardando} disabled={!texto.trim()}>
            <Plus className="h-4 w-4" /> Anotar
          </Button>
        </form>
      )}

      {ideas.length === 0 ? (
        <div className="glass-panel rounded-lg px-6 py-12 text-center">
          <Lightbulb className="mx-auto mb-3 h-6 w-6 text-ink-muted" aria-hidden />
          <p className="text-sm text-ink-secondary">No hay ideas guardadas. Anota aquí lo que quieras grabar más adelante.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ideas.map((t) => (
            <li key={t.id} className="glass-panel flex min-w-0 flex-col gap-2 rounded-lg p-4">
              <button type="button" onClick={() => onOpen(t.id)} className="text-left text-[14px] font-medium leading-snug text-ink-primary hover:text-accent-text">
                {t.titulo}
              </button>
              {t.descripcion && <p className="line-clamp-3 text-[12.5px] text-ink-secondary">{t.descripcion}</p>}
              <DatosDeVideo video={videoDe(t)} />
              <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                <span className="flex items-center gap-2 text-[11.5px] text-ink-muted">
                  <PrioridadBadge prioridad={t.prioridad} />
                  <span className="num">{fmtDay(t.creado_en)}</span>
                </span>
                {canEdit && (
                  <Button size="sm" variant="secondary" onClick={() => onProducir(t.id)}>
                    Pasar a producción <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
