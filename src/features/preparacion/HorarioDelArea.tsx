import { AlertTriangle, Clock } from 'lucide-react';
import { Button } from '@/components/ui';
import { diferenciaHoraria, primerNombre, semanaEnTramos } from '@/lib/disponibilidad';
import { fmtMes } from '@/lib/format';
import { ciudadDeZona, deLaPersona, horarioDelMes, zonaDelNavegador } from '@/lib/jornada';
import { inicioDelPeriodo } from '@/lib/planes';
import type { Profile, WorkSchedule } from '@/types/domain';

export interface ActividadQueChoca {
  id: string;
  titulo: string;
  texto: string;
}

interface Props {
  personas: Profile[];
  horarios: WorkSchedule[];
  /** Mes del calendario abierto (`YYYY-MM`). */
  periodo: string;
  /** Persona que se está mirando; vacío = todo el equipo. */
  seleccion: string;
  onSeleccion: (id: string) => void;
  choques: ActividadQueChoca[];
  onVer: (id: string) => void;
  /** Tareas cuya hora de entrega se puede acomodar al horario sin moverlas de día (0 = no se ofrece). */
  ajustables: number;
  onAjustar: () => void;
}

/** El horario con el que se está armando el calendario: sus horas y las mías, y lo que choca con él. */
export function HorarioDelArea({ personas, horarios, periodo, seleccion, onSeleccion, choques, onVer, ajustables, onAjustar }: Props) {
  const miZona = zonaDelNavegador();
  const mes = `${periodo}-01`;
  const mirados = seleccion ? personas.filter((p) => p.id === seleccion) : personas;
  const nombreMes = fmtMes(inicioDelPeriodo(periodo)).toLowerCase();

  return (
    <section className="glass-panel space-y-2.5 rounded-lg px-4 py-3" aria-label="Horario con el que se arma el calendario">
      <div className="flex flex-wrap items-center gap-2">
        <Clock className="h-4 w-4 text-ink-muted" aria-hidden />
        <h4 className="text-[13px] font-semibold text-ink-primary">Horario del equipo</h4>
        {personas.length > 1 && (
          <select
            aria-label="Ver el horario de"
            value={seleccion}
            onChange={(e) => onSeleccion(e.target.value)}
            className="glass-input ml-auto rounded-md px-2 py-1 text-[12.5px]"
          >
            <option value="">Todo el equipo</option>
            {personas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        )}
      </div>

      <ul className="space-y-1.5">
        {mirados.map((p) => {
          const h = horarioDelMes(deLaPersona(horarios, p.id), mes);
          const nombre = primerNombre(p.nombre);
          if (!h) {
            return (
              <li key={p.id} className="text-[12.5px] leading-snug text-ink-muted">
                <strong className="font-semibold text-ink-secondary">{nombre}</strong> aún no armó su horario: no se bloquea ningún día.
              </li>
            );
          }
          const diferencia = diferenciaHoraria(h.zona_horaria, miZona, Date.parse(`${mes}T12:00:00Z`));
          const tramos = semanaEnTramos(h.patron, h.zona_horaria, miZona, h.desde);
          return (
            <li key={p.id} className="text-[12.5px] leading-snug text-ink-secondary">
              <strong className="font-semibold text-ink-primary">{nombre}</strong>
              {diferencia && (
                <span className="text-ink-muted">
                  {' '}
                  · {ciudadDeZona(h.zona_horaria)}, {diferencia}
                </span>
              )}
              {tramos.map((t) => (
                <span key={t.dias} className="block">
                  {t.dias}: <span className="num">{t.inicio}–{t.fin}</span>
                  {diferencia && (
                    <span className="text-ink-muted">
                      {' '}
                      allá = <span className="num">{t.inicioAqui}–{t.finAqui}</span> aquí
                    </span>
                  )}
                </span>
              ))}
              {h.heredado && <span className="block text-ink-muted">Provisional: todavía no armó {nombreMes}; se usa su semana anterior.</span>}
            </li>
          );
        })}
      </ul>

      {choques.length > 0 && (
        <div className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2">
          <p className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-primary">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
            {choques.length === 1 ? '1 actividad choca con el horario' : `${choques.length} actividades chocan con el horario`}
          </p>
          <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
            {choques.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => onVer(c.id)} className="w-full rounded px-1 py-0.5 text-left text-[12px] leading-snug text-ink-secondary hover:bg-veil/[0.08]">
                  <span className="font-medium text-ink-primary">{c.titulo}</span> · {c.texto}
                </button>
              </li>
            ))}
          </ul>
          {ajustables > 0 && (
            <Button variant="secondary" size="sm" className="mt-2" onClick={onAjustar}>
              {ajustables === 1 ? 'Ajustar la hora de 1 tarea' : `Ajustar las horas de ${ajustables} tareas`}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
