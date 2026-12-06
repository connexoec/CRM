import { useMemo } from 'react';
import { Headset, Plus } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { DeadlineChip } from '@/components/shared';
import { CATEGORIA_SISTEMAS_LABEL, PRIORIDAD_LABEL } from '@/lib/labels';
import { relativeTime } from '@/lib/format';
import { estadoSolicitud } from '@/lib/solicitudes';
import { ESTADO_TAREA_STYLE, PRIORIDAD_BADGE, PRIORIDAD_BAR } from '@/lib/styles';
import type { Profile, Task } from '@/types/domain';

interface Props {
  solicitudes: Task[];
  perfiles: Profile[];
  onAbrir: (id: string) => void;
  onNueva: () => void;
}

/** Lo que pedí a Sistemas: las abiertas arriba, las hechas aparte. Solo se ve el avance; el trabajo lo mueve Sistemas. */
export function SolicitudesTab({ solicitudes, perfiles, onAbrir, onNueva }: Props) {
  const { abiertas, hechas } = useMemo(() => {
    const ab = solicitudes.filter((t) => estadoSolicitud(t).abierta);
    return { abiertas: ab, hechas: solicitudes.filter((t) => !estadoSolicitud(t).abierta) };
  }, [solicitudes]);

  if (solicitudes.length === 0) {
    return (
      <EmptyState
        icon={<Headset className="h-5 w-5" />}
        title="Todavía no has pedido nada a Sistemas"
        hint="Si algo no funciona o necesitas un cambio, un acceso o algo nuevo, pídelo aquí. Sistemas lo recibe y puedes seguir su avance sin salir de Mi espacio."
        action={
          <Button onClick={onNueva}>
            <Plus className="h-4 w-4" /> Pedir a Sistemas
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <Seccion titulo="Abiertas" n={abiertas.length} vacio="No tienes solicitudes abiertas.">
        {abiertas.map((t) => (
          <Fila key={t.id} t={t} perfiles={perfiles} onAbrir={() => onAbrir(t.id)} />
        ))}
      </Seccion>
      {hechas.length > 0 && (
        <Seccion titulo="Hechas" n={hechas.length}>
          {hechas.map((t) => (
            <Fila key={t.id} t={t} perfiles={perfiles} onAbrir={() => onAbrir(t.id)} />
          ))}
        </Seccion>
      )}
    </div>
  );
}

function Seccion({ titulo, n, vacio, children }: { titulo: string; n: number; vacio?: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo}>
      <h2 className="eyebrow mb-2 flex items-baseline gap-2">
        {titulo} <span className="num text-ink-muted">{n}</span>
      </h2>
      {n === 0 && vacio ? <p className="glass-panel rounded-lg px-4 py-6 text-center text-[12.5px] text-ink-muted">{vacio}</p> : <ul className="glass-panel divide-hair overflow-hidden rounded-lg">{children}</ul>}
    </section>
  );
}

function Fila({ t, perfiles, onAbrir }: { t: Task; perfiles: Profile[]; onAbrir: () => void }) {
  const est = estadoSolicitud(t);
  const responsable = t.asignado_a ? perfiles.find((p) => p.id === t.asignado_a)?.nombre : null;
  const categoria = t.metadata_json.categoria;
  return (
    <li>
      <button type="button" onClick={onAbrir} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04] focus-visible:bg-veil/[0.04] focus-visible:outline-none">
        <span aria-hidden className={`h-10 w-[3px] shrink-0 rounded-full ${est.abierta ? PRIORIDAD_BAR[t.prioridad] : 'bg-line-strong'}`} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[13.5px] font-medium ${est.abierta ? 'text-ink-primary' : 'text-ink-muted'}`}>{t.titulo}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${ESTADO_TAREA_STYLE[t.estado].dot}`} />
              <span className={`font-medium ${ESTADO_TAREA_STYLE[t.estado].text}`}>{est.etiqueta}</span>
            </span>
            <span>{responsable ? `Atiende ${responsable.split(/\s+/)[0]}` : 'Sin responsable aún'}</span>
            {categoria && <span>{CATEGORIA_SISTEMAS_LABEL[categoria]}</span>}
            <span>Pedida {relativeTime(t.creado_en)}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1.5">
          {est.abierta && <Badge variant={PRIORIDAD_BADGE[t.prioridad]}>{PRIORIDAD_LABEL[t.prioridad]}</Badge>}
          {est.abierta && t.fecha_limite && <DeadlineChip iso={t.fecha_limite} />}
        </span>
      </button>
    </li>
  );
}
