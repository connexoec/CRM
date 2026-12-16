import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown, Link2 } from 'lucide-react';
import { Avatar, AvatarEmpty } from '@/components/ui';
import { DeadlineChip, PrioridadBadge } from '@/components/shared';
import { etapaDe, videoDe } from '@/lib/audiovisual';
import { fmtDay, fmtTime } from '@/lib/format';
import { PRIORIDAD_PESO, TIPO_VIDEO_LABEL, VOZ_VIDEO_LABEL } from '@/lib/labels';
import { PRIORIDAD_BAR } from '@/lib/styles';
import { ETAPAS_VIDEO } from '@/types/domain';
import type { Profile, Task } from '@/types/domain';
import { EtapaChip } from './parts';

type Orden = 'prioridad' | 'titulo' | 'etapa' | 'grabacion' | 'limite';

const COLS: { key: Orden | null; label: string; className?: string }[] = [
  { key: 'prioridad', label: 'Prioridad', className: 'w-[120px]' },
  { key: 'titulo', label: 'Video' },
  { key: 'etapa', label: 'Va en', className: 'w-[140px]' },
  { key: null, label: 'Tipo y voz', className: 'w-[150px]' },
  { key: 'grabacion', label: 'Grabación', className: 'w-[130px]' },
  { key: null, label: 'Responsable', className: 'w-[160px]' },
  { key: 'limite', label: 'Entrega', className: 'w-[130px]' },
];

export function VideoTable({ tasks, profiles, onOpen }: { tasks: Task[]; profiles: Map<string, Profile>; onOpen: (id: string) => void }) {
  const [sort, setSort] = useState<{ key: Orden; dir: 1 | -1 }>({ key: 'limite', dir: 1 });

  const rows = useMemo(() => {
    const cmp = (a: Task, b: Task): number => {
      switch (sort.key) {
        case 'prioridad':
          return PRIORIDAD_PESO[a.prioridad] - PRIORIDAD_PESO[b.prioridad];
        case 'titulo':
          return a.titulo.localeCompare(b.titulo, 'es');
        case 'etapa':
          return ETAPAS_VIDEO.indexOf(etapaDe(a)) - ETAPAS_VIDEO.indexOf(etapaDe(b));
        case 'grabacion':
          return (videoDe(a).grabacion_en ?? '9').localeCompare(videoDe(b).grabacion_en ?? '9');
        case 'limite':
          return (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9');
      }
    };
    return [...tasks].sort((a, b) => cmp(a, b) * sort.dir);
  }, [tasks, sort]);

  const alternar = (key: Orden) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'prioridad' ? -1 : 1 }));

  return (
    <div className="glass-panel overflow-x-auto rounded-lg">
      <table className="w-full min-w-[980px] border-collapse text-left">
        <thead>
          <tr className="border-b border-line-strong">
            {COLS.map((c) => (
              <th key={c.label} className={`px-4 py-3 ${c.className ?? ''}`} aria-sort={c.key && sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                {c.key ? (
                  <button onClick={() => alternar(c.key!)} className="eyebrow inline-flex items-center gap-1.5 transition-colors hover:text-ink-primary">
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
        <tbody>
          {rows.map((t) => {
            const a = t.asignado_a ? profiles.get(t.asignado_a) : undefined;
            const v = videoDe(t);
            const finales = t.metadata_json.entregables?.length ?? 0;
            return (
              <tr key={t.id} onClick={() => onOpen(t.id)} className="cursor-pointer border-t border-line transition-colors first:border-t-0 hover:bg-veil/[0.04]">
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2.5">
                    <span className={`h-5 w-[3px] rounded-full ${PRIORIDAD_BAR[t.prioridad]}`} />
                    <PrioridadBadge prioridad={t.prioridad} />
                  </span>
                </td>
                <td className="px-4 py-3">
                  <p className="max-w-[360px] truncate text-[13.5px] font-medium text-ink-primary">{t.titulo}</p>
                  <p className="mt-0.5 flex items-center gap-2 truncate text-[11.5px] text-ink-muted">
                    {finales > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-success">
                        <Link2 className="h-3 w-3" aria-hidden /> Material final
                      </span>
                    )}
                    {t.etiquetas.length > 0 && <span className="truncate">{t.etiquetas.map((x) => `#${x}`).join('  ')}</span>}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <EtapaChip etapa={etapaDe(t)} />
                </td>
                <td className="px-4 py-3 text-[12px] text-ink-secondary">
                  {v.tipo ? TIPO_VIDEO_LABEL[v.tipo] : '—'}
                  {v.voz && <span className="block text-ink-muted">{VOZ_VIDEO_LABEL[v.voz]}</span>}
                </td>
                <td className="num px-4 py-3 text-[12px] text-ink-secondary">{v.grabacion_en ? `${fmtDay(v.grabacion_en)} · ${fmtTime(v.grabacion_en)}` : '—'}</td>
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
                <td className="px-4 py-3">
                  <DeadlineChip iso={t.fecha_limite} done={t.estado === 'APROBADO'} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && <p className="px-4 py-12 text-center text-sm text-ink-muted">Ningún video coincide con los filtros.</p>}
    </div>
  );
}
