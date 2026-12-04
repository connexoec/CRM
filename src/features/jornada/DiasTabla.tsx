import { Fragment, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui';
import { fmtDuracion, fmtHoraEn, rangoEn, type ResumenDia } from '@/lib/jornada';
import type { WorkActivity } from '@/types/domain';
import { LineaDelDia } from './LineaDelDia';
import { nombreDia, nombreDiaCorto } from './parts';

interface Props {
  dias: ResumenDia[];
  /** Zona de la persona. */
  zona: string;
  /** Zona en la que se leen las horas. */
  zonaVista: string;
  tramos: WorkActivity[];
  hoy: string;
  ahora: number;
  /** Mostrar también lo que viene (días futuros del mes). */
  conFuturo?: boolean;
}

/**
 * Los días de un mes: lo previsto frente a lo real. Cada día con jornada se abre para ver su línea del día
 * (activo / inactivo / sin señal).
 */
export function DiasTabla({ dias, zona, zonaVista, tramos, hoy, ahora, conFuturo = true }: Props) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const filas = dias.filter((d) => !d.plan.sinHorario && (conFuturo || d.fecha <= hoy) && (d.plan.trabaja || d.sesiones.length > 0 || d.fecha === hoy));

  if (filas.length === 0) return <p className="px-4 py-6 text-sm text-ink-muted">Nada que mostrar en este mes.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[12.5px]">
        <thead>
          <tr className="border-b border-line text-[10.5px] uppercase tracking-wider text-ink-muted">
            <th className="w-6 py-2 pl-3" aria-label="Detalle" />
            <th className="px-2 py-2 font-medium">Día</th>
            <th className="px-2 py-2 font-medium">Previsto</th>
            <th className="px-2 py-2 font-medium">Entró</th>
            <th className="px-2 py-2 font-medium">Salió</th>
            <th className="px-2 py-2 text-right font-medium">Trabajó</th>
            <th className="px-2 py-2 text-right font-medium">Activo</th>
            <th className="px-2 py-2 pr-3 font-medium">Nota</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((d) => {
            const primera = d.sesiones[0];
            const ultima = d.sesiones.at(-1);
            const futuro = d.fecha > hoy;
            const puedeAbrir = d.sesiones.length > 0;
            const notas = d.sesiones.map((s) => s.nota_cierre).filter(Boolean) as string[];
            const abiertoAhora = abierto === d.fecha;
            return (
              <Fragment key={d.fecha}>
                <tr className={`border-b border-line/60 ${futuro ? 'opacity-55' : ''} ${d.fecha === hoy ? 'bg-accent/[0.05]' : ''}`}>
                  <td className="py-2 pl-3">
                    {puedeAbrir && (
                      <button
                        type="button"
                        onClick={() => setAbierto(abiertoAhora ? null : d.fecha)}
                        aria-expanded={abiertoAhora}
                        aria-label={`Ver la línea del ${nombreDia(d.fecha)}`}
                        className="rounded p-0.5 text-ink-muted hover:text-ink-primary"
                      >
                        <ChevronRight className={`h-3.5 w-3.5 transition-transform ${abiertoAhora ? 'rotate-90' : ''}`} />
                      </button>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 font-medium capitalize text-ink-primary">{nombreDiaCorto(d.fecha)}</td>
                  <td className="num whitespace-nowrap px-2 py-2 text-ink-secondary">{d.plan.trabaja ? rangoEn(d.plan, zona, zonaVista) : <span className="text-ink-muted">Libre</span>}</td>
                  <td className="num px-2 py-2">{primera ? fmtHoraEn(primera.entrada, zonaVista) : <span className="text-ink-muted">—</span>}</td>
                  <td className="num px-2 py-2">
                    {ultima ? (ultima.salida ? fmtHoraEn(ultima.salida, zonaVista) : <span className="text-success">abierta</span>) : <span className="text-ink-muted">—</span>}
                    {d.sesiones.length > 1 && <span className="ml-1 text-[10.5px] text-ink-muted">({d.sesiones.length} jornadas)</span>}
                  </td>
                  <td className="num px-2 py-2 text-right">{d.sesiones.length ? fmtDuracion(d.trabajadoMs) : <span className="text-ink-muted">—</span>}</td>
                  <td className="num px-2 py-2 text-right">{d.sesiones.length ? fmtDuracion(d.activoMs) : <span className="text-ink-muted">—</span>}</td>
                  <td className="px-2 py-2 pr-3">
                    <div className="flex flex-wrap items-center gap-1">
                      {d.tarde && <Badge variant="warning">Tarde</Badge>}
                      {d.sinRegistro && <Badge variant="error">Sin registro</Badge>}
                      {d.extra && <Badge variant="info">Día extra</Badge>}
                      {notas.map((n, i) => (
                        <span key={i} className="max-w-[220px] truncate text-ink-secondary" title={n}>
                          «{n}»
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
                {abiertoAhora && (
                  <tr className="border-b border-line/60 bg-surface-base/50">
                    <td />
                    <td colSpan={7} className="px-2 py-4 pr-4">
                      <LineaDelDia zona={zona} zonaVista={zonaVista} plan={d.plan} sesiones={d.sesiones} tramos={tramos} ahora={ahora} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
