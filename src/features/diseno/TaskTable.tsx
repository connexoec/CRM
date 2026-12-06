import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown, ListChecks } from 'lucide-react';
import { Avatar, AvatarEmpty } from '@/components/ui';
import { DeadlineChip, PrioridadBadge } from '@/components/shared';
import { checklistDe, progresoChecklist } from '@/lib/checklist';
import { ESTADOS_TAREA } from '@/types/domain';
import { ESTADO_TAREA_LABEL, PRIORIDAD_PESO } from '@/lib/labels';
import { ESTADO_TAREA_STYLE, PRIORIDAD_BAR } from '@/lib/styles';
import type { Profile, Task } from '@/types/domain';

type SortKey = 'prioridad' | 'titulo' | 'estado' | 'limite';

interface TaskTableProps {
  tasks: Task[];
  profiles: Map<string, Profile>;
  onOpen: (id: string) => void;
}

const COLS: { key: SortKey | null; label: string; className?: string }[] = [
  { key: 'prioridad', label: 'Prioridad', className: 'w-[120px]' },
  { key: 'titulo', label: 'Requerimiento' },
  { key: 'estado', label: 'Estado', className: 'w-[170px]' },
  { key: null, label: 'Responsable', className: 'w-[170px]' },
  { key: null, label: 'Formato', className: 'w-[150px]' },
  { key: 'limite', label: 'Fecha límite', className: 'w-[140px]' },
];

/** Vista de lista de alta densidad, ordenable por urgencia o fecha límite. */
export function TaskTable({ tasks, profiles, onOpen }: TaskTableProps) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'limite', dir: 1 });

  const rows = useMemo(() => {
    const cmp = (a: Task, b: Task): number => {
      switch (sort.key) {
        case 'prioridad':
          return PRIORIDAD_PESO[a.prioridad] - PRIORIDAD_PESO[b.prioridad];
        case 'titulo':
          return a.titulo.localeCompare(b.titulo, 'es');
        case 'estado':
          return ESTADOS_TAREA.indexOf(a.estado) - ESTADOS_TAREA.indexOf(b.estado);
        case 'limite':
          return (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9');
      }
    };
    return [...tasks].sort((a, b) => cmp(a, b) * sort.dir);
  }, [tasks, sort]);

  function toggle(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'prioridad' ? -1 : 1 }));
  }

  return (
    <div className="glass-panel overflow-x-auto rounded-lg">
      <table className="w-full min-w-[900px] border-collapse text-left">
        <thead>
          <tr className="border-b border-line-strong">
            {COLS.map((c) => (
              <th key={c.label} className={`px-4 py-3 ${c.className ?? ''}`} aria-sort={c.key && sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                {c.key ? (
                  <button onClick={() => toggle(c.key!)} className="eyebrow inline-flex items-center gap-1.5 transition-colors hover:text-ink-primary">
                    {c.label}
                    {sort.key === c.key ? (
                      sort.dir === 1 ? <ArrowUp className="h-3 w-3 text-accent-text" /> : <ArrowDown className="h-3 w-3 text-accent-text" />
                    ) : (
                      <ChevronsUpDown className="h-3 w-3 opacity-50" />
                    )}
                  </button>
                ) : (
                  <span className="eyebrow">{c.label}</span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-hair">
          {rows.map((t) => {
            const a = t.asignado_a ? profiles.get(t.asignado_a) : undefined;
            const est = ESTADO_TAREA_STYLE[t.estado];
            const lista = progresoChecklist(checklistDe(t));
            return (
              <tr
                key={t.id}
                onClick={() => onOpen(t.id)}
                className="cursor-pointer border-t border-line transition-colors first:border-t-0 hover:bg-veil/[0.04]"
              >
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2.5">
                    <span className={`h-5 w-[3px] rounded-full ${PRIORIDAD_BAR[t.prioridad]}`} />
                    <PrioridadBadge prioridad={t.prioridad} />
                  </span>
                </td>
                <td className="px-4 py-3">
                  <p className="max-w-[420px] truncate text-[13.5px] font-medium text-ink-primary">{t.titulo}</p>
                  {(t.etiquetas.length > 0 || lista.total > 0) && (
                    <p className="mt-0.5 flex items-center gap-2 truncate text-[11.5px] text-ink-muted">
                      {lista.total > 0 && (
                        <span title="Lista de verificación" className={`inline-flex shrink-0 items-center gap-1 ${lista.completa ? 'text-success' : ''}`}>
                          <ListChecks className="h-3 w-3" aria-hidden />
                          <span className="num">
                            {lista.hechos}/{lista.total}
                          </span>
                        </span>
                      )}
                      {t.etiquetas.length > 0 && <span className="truncate">{t.etiquetas.map((x) => `#${x}`).join('  ')}</span>}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-secondary">
                    <span className={`h-2 w-2 rounded-full ${est.dot}`} />
                    {ESTADO_TAREA_LABEL[t.estado]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {a ? (
                    <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-primary">
                      <Avatar name={a.nombre} size="xs" /> {a.nombre}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-[12.5px] text-ink-muted">
                      <AvatarEmpty size="xs" /> Sin asignar
                    </span>
                  )}
                </td>
                <td className="num px-4 py-3 text-[12px] text-ink-secondary">{t.metadata_json.formato ?? '—'}</td>
                <td className="px-4 py-3">
                  <DeadlineChip iso={t.fecha_limite} done={t.estado === 'APROBADO'} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && <p className="px-4 py-12 text-center text-sm text-ink-muted">Ningún requerimiento coincide con los filtros.</p>}
    </div>
  );
}
