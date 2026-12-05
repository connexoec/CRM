import { useMemo, useState } from 'react';
import { Lock, NotebookPen, Pin, Plus, Search } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { relativeTime } from '@/lib/format';
import { cuerpoDeNota, filtrarNotas, ordenarNotas, tituloDeNota } from '@/lib/miEspacio';
import type { UserNote } from '@/types/domain';

interface NotasTabProps {
  notas: UserNote[];
  onAbrir: (id: string) => void;
  onNueva: () => void;
  creando: boolean;
}

/** Mis notas: tarjetas con lo fijado arriba, búsqueda y una nota nueva a un clic. Son privadas. */
export function NotasTab({ notas, onAbrir, onNueva, creando }: NotasTabProps) {
  const [consulta, setConsulta] = useState('');
  const visibles = useMemo(() => ordenarNotas(filtrarNotas(notas, consulta)), [notas, consulta]);
  const fijadas = visibles.filter((n) => n.fijada);
  const otras = visibles.filter((n) => !n.fijada);

  if (notas.length === 0) {
    return (
      <EmptyState
        icon={<NotebookPen className="h-5 w-5" />}
        title="Tu primera nota"
        hint="Guiones, ideas, datos que no quieres olvidar. Se guardan solas mientras escribes y solo tú las ves: ni Dirección General."
        action={
          <Button loading={creando} onClick={onNueva}>
            <Plus className="h-4 w-4" /> Nueva nota
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[220px] max-w-md flex-1">
          <Input aria-label="Buscar en mis notas" icon={<Search className="h-4 w-4" />} placeholder="Buscar en mis notas…" value={consulta} onChange={(e) => setConsulta(e.target.value)} />
        </div>
        <p className="hidden items-center gap-1.5 text-xs text-ink-muted md:inline-flex">
          <Lock className="h-3.5 w-3.5" aria-hidden /> Solo tú las ves
        </p>
        <Button className="ml-auto" loading={creando} onClick={onNueva}>
          <Plus className="h-4 w-4" /> Nueva nota
        </Button>
      </div>

      {visibles.length === 0 ? (
        <p className="glass-panel rounded-lg px-4 py-10 text-center text-sm text-ink-muted">Ninguna nota coincide con «{consulta.trim()}».</p>
      ) : (
        <>
          {fijadas.length > 0 && <Rejilla titulo={otras.length > 0 ? 'Fijadas' : undefined} notas={fijadas} onAbrir={onAbrir} />}
          {otras.length > 0 && <Rejilla titulo={fijadas.length > 0 ? 'Otras notas' : undefined} notas={otras} onAbrir={onAbrir} />}
        </>
      )}
    </div>
  );
}

function Rejilla({ titulo, notas, onAbrir }: { titulo?: string; notas: UserNote[]; onAbrir: (id: string) => void }) {
  return (
    <section aria-label={titulo ?? 'Notas'}>
      {titulo && <h2 className="eyebrow mb-2 px-1">{titulo}</h2>}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {notas.map((n) => {
          const previa = cuerpoDeNota(n);
          return (
            <li key={n.id}>
              <button
                onClick={() => onAbrir(n.id)}
                className="glass-panel group flex h-[150px] w-full flex-col rounded-lg p-4 text-left transition-colors hover:border-accent/45"
              >
                <span className="flex items-start gap-2">
                  <span className="min-w-0 flex-1 truncate font-heading text-[14.5px] font-semibold text-ink-primary">{tituloDeNota(n)}</span>
                  {n.fijada && <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-label="Fijada" />}
                </span>
                <span className="mt-2 line-clamp-3 flex-1 text-[12.5px] leading-relaxed text-ink-secondary">{previa || <span className="text-ink-muted">Nota vacía</span>}</span>
                <span className="mt-2 text-[11px] text-ink-muted">Editada {relativeTime(n.actualizado_en)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
