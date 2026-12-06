import { Eye, EyeOff, Plus } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { fmtDate, fmtMonthYear, fmtTime } from '@/lib/format';
import { agruparPorArea, AREA_PLAN_LABEL, ESTADO_PLAN_LABEL, estadoVisible, inicioDelPeriodo, textoActividades } from '@/lib/planes';
import { PLAN_COLOR_STYLE } from '@/lib/styles';
import type { CalPlan } from '@/types/domain';

const BADGE = { EN_ESPERA: 'default', PROGRAMADO: 'info', ATRASADO: 'warning', ENVIADO: 'success' } as const;

interface Props {
  planes: CalPlan[];
  /** Cuántas actividades tiene cada calendario. */
  conteo: Map<string, number>;
  activoId: string | null;
  visibles: ReadonlySet<string>;
  ahora: Date;
  mostrarEnviados: boolean;
  onMostrarEnviados: (v: boolean) => void;
  onElegir: (id: string) => void;
  onAlternar: (id: string) => void;
  onNuevo: () => void;
}

/** Los calendarios por área, cada uno con su casilla de capa (ver/ocultar encima del que se está armando). */
export function PlanesLista({ planes, conteo, activoId, visibles, ahora, mostrarEnviados, onMostrarEnviados, onElegir, onAlternar, onNuevo }: Props) {
  const enviados = planes.filter((p) => p.estado === 'ENVIADO');
  // El calendario abierto nunca se esconde, aunque esté enviado.
  const lista = mostrarEnviados ? planes : planes.filter((p) => p.estado !== 'ENVIADO' || p.id === activoId);
  const grupos = agruparPorArea(lista);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="eyebrow">Calendarios por área</h2>
        <Button size="sm" onClick={onNuevo}>
          <Plus className="h-3.5 w-3.5" /> Nuevo
        </Button>
      </div>

      {grupos.length === 0 && <p className="rounded-md border border-line px-3 py-4 text-center text-xs text-ink-muted">Todos los calendarios están enviados.</p>}

      <div className="space-y-4">
        {grupos.map((g) => (
          <section key={g.area} aria-label={AREA_PLAN_LABEL[g.area]}>
            <h3 className="mb-1.5 flex items-center gap-2 text-[12px] font-semibold text-ink-secondary">
              {AREA_PLAN_LABEL[g.area]}
              <span className="num rounded-sm bg-veil/[0.06] px-1.5 text-[10.5px] font-normal text-ink-muted">{g.planes.length}</span>
              {g.planes.length > 1 && <span className="text-[10.5px] font-normal text-ink-muted">· enciende el ojo para superponerlos</span>}
            </h3>
            <ul className="space-y-1.5">
              {g.planes.map((p) => {
                const activo = p.id === activoId;
                const visible = visibles.has(p.id);
                const estado = estadoVisible(p, ahora);
                const n = conteo.get(p.id) ?? 0;
                const color = PLAN_COLOR_STYLE[p.color % PLAN_COLOR_STYLE.length];
                const Icono = visible ? Eye : EyeOff;
                return (
                  <li key={p.id}>
                    <div className={`flex items-stretch overflow-hidden rounded-md border transition-colors ${activo ? 'border-accent/55 bg-accent/10' : 'border-line bg-surface-base/40 hover:border-line-strong'}`}>
                      <button
                        type="button"
                        onClick={() => onAlternar(p.id)}
                        disabled={activo}
                        aria-pressed={visible}
                        aria-label={activo ? `«${p.nombre}» está abierto` : visible ? `Ocultar «${p.nombre}» del calendario` : `Mostrar «${p.nombre}» en el calendario`}
                        title={activo ? 'Es el calendario que estás armando: siempre se ve' : visible ? 'Ocultar de la vista' : 'Mostrar encima del calendario'}
                        className="flex w-10 shrink-0 flex-col items-center justify-center gap-1 text-ink-muted transition-colors enabled:hover:bg-veil/[0.06] enabled:hover:text-ink-primary disabled:cursor-default"
                      >
                        <span className={`h-2.5 w-2.5 rounded-full ${visible ? color.dot : 'border border-ink-muted/60'}`} />
                        <Icono className="h-3.5 w-3.5" aria-hidden />
                      </button>
                      <button type="button" onClick={() => onElegir(p.id)} aria-current={activo ? 'true' : undefined} className="min-w-0 flex-1 px-2.5 py-2 text-left">
                        <span className="block truncate text-[13px] font-medium text-ink-primary">{p.nombre}</span>
                        <span className="mt-0.5 block truncate text-[11.5px] text-ink-muted">
                          {fmtMonthYear(inicioDelPeriodo(p.periodo))} · {textoActividades(n)}
                        </span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge variant={BADGE[estado]}>{ESTADO_PLAN_LABEL[estado]}</Badge>
                          {p.estado === 'PROGRAMADO' && p.programado_para && (
                            <span className="text-[11px] text-ink-muted">
                              {fmtDate(p.programado_para)} · {fmtTime(p.programado_para)}
                            </span>
                          )}
                          {p.estado === 'ENVIADO' && p.enviado_en && <span className="text-[11px] text-ink-muted">{fmtDate(p.enviado_en)}</span>}
                        </span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {enviados.length > 0 && (
        <button
          type="button"
          onClick={() => onMostrarEnviados(!mostrarEnviados)}
          className="mt-4 w-full rounded-md border border-dashed border-line px-3 py-2 text-xs text-ink-muted transition-colors hover:border-line-strong hover:text-ink-secondary"
        >
          {mostrarEnviados ? 'Ocultar los enviados' : `Mostrar los enviados (${enviados.length})`}
        </button>
      )}
    </div>
  );
}
