import { ExternalLink } from 'lucide-react';
import { esAreaPlan, filasDeDetalles } from '@/lib/camposActividad';
import { safeUrl } from '@/lib/url';
import type { CalendarEvent, Profile } from '@/types/domain';

/**
 * Las opciones del área de una actividad que llegó desde un calendario en preparación (prioridad, responsable, red social…).
 * Solo lectura: se cambian en «Preparación», retirando el calendario. Un evento sin opciones no dibuja nada.
 */
export function DetallesDeActividad({ event, profiles }: { event: CalendarEvent; profiles: Profile[] }) {
  if (!esAreaPlan(event.tipo_evento)) return null;
  const filas = filasDeDetalles(event.tipo_evento, event.detalles, (id) => profiles.find((p) => p.id === id)?.nombre);
  if (filas.length === 0) return null;

  return (
    <section aria-label="Datos de la actividad" className="rounded-lg border border-line bg-surface-base/50 p-4">
      <p className="eyebrow mb-3">Datos de la actividad</p>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        {filas.map((f) => (
          <div key={f.clave} className={`min-w-0 ${f.enlaces ? 'sm:col-span-2' : ''}`}>
            <dt className="text-[11.5px] text-ink-muted">{f.etiqueta}</dt>
            <dd className="mt-0.5 break-words text-[13px] text-ink-primary">
              {f.enlaces ? (
                <ul className="space-y-1">
                  {f.enlaces.map((e, i) => (
                    <li key={i}>
                      <a href={safeUrl(e.url) ?? undefined} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-accent-text hover:underline">
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        {e.titulo}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                f.texto
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
