import { useMemo } from 'react';
import { fmtDuracion, fmtHoraEn, intervaloUtc, localAUtc, tiempoDeSesion, type DiaPlan } from '@/lib/jornada';
import { ROL_CORTO } from '@/lib/labels';
import type { Rol, WorkActivity, WorkSession } from '@/types/domain';

interface Props {
  /** Zona de la persona (de ahí salen el día y el horario previsto). */
  zona: string;
  /** Zona en la que se leen las horas. */
  zonaVista: string;
  plan: DiaPlan | null;
  /** Las jornadas de ese día de la persona. */
  sesiones: WorkSession[];
  tramos: WorkActivity[];
  ahora: number;
}

const HORA = 3_600_000;

interface Segmento {
  estado: 'ACTIVO' | 'INACTIVO';
  desde: number;
  hasta: number;
}

/**
 * Una jornada a lo largo del día: arriba el horario previsto, abajo lo real (activo, inactivo y los huecos sin
 * señal). Debajo, el mismo dato en texto: la gráfica no es la única forma de leerlo.
 */
export function LineaDelDia({ zona, zonaVista, plan, sesiones, tramos, ahora }: Props) {
  const m = useMemo(() => {
    // Con varias áreas el plan trae un tramo por área; con una sola, el intervalo de siempre.
    const previstos: { area: Rol | null; inicio: number; fin: number }[] =
      plan?.trabaja && plan.tramos && plan.tramos.length > 1
        ? plan.tramos.map((t) => ({ area: t.area, inicio: localAUtc(plan.fecha, t.inicio, zona), fin: localAUtc(plan.fecha, t.fin, zona) }))
        : (() => {
            const iv = plan ? intervaloUtc(plan, zona) : null;
            return iv ? [{ area: null, inicio: iv.inicio, fin: iv.fin }] : [];
          })();
    const reales = sesiones.map((s) => {
      const t = tiempoDeSesion(s, tramos, ahora);
      const ini = Date.parse(s.entrada);
      // Una jornada abierta llega hasta su último latido (o hasta ahora si hay señal).
      const fin = s.salida ? Date.parse(s.salida) : Math.max(t.ultimaSenal, ini);
      return { s, ini, fin, t };
    });
    const puntos = [...previstos.flatMap((p) => [p.inicio, p.fin]), ...reales.flatMap((r) => [r.ini, r.fin])];
    if (puntos.length === 0) return null;
    let ini = Math.floor((Math.min(...puntos) - HORA) / HORA) * HORA;
    let fin = Math.ceil((Math.max(...puntos) + HORA) / HORA) * HORA;
    if (fin - ini < 6 * HORA) {
      const falta = 6 * HORA - (fin - ini);
      ini -= Math.floor(falta / 2 / HORA) * HORA;
      fin = ini + 6 * HORA;
    }
    const segmentos: Segmento[] = [];
    for (const r of reales) {
      for (const t of tramos) {
        if (t.session_id !== r.s.id) continue;
        const d = Math.max(Date.parse(t.desde), r.ini);
        const h = Math.min(Date.parse(t.hasta), r.fin);
        if (h > d) segmentos.push({ estado: t.estado, desde: d, hasta: h });
      }
    }
    segmentos.sort((a, b) => a.desde - b.desde);
    // Tramos contiguos del mismo estado se leen como uno.
    const unidos: Segmento[] = [];
    for (const s of segmentos) {
      const u = unidos.at(-1);
      if (u && u.estado === s.estado && s.desde - u.hasta <= 150_000) u.hasta = Math.max(u.hasta, s.hasta);
      else unidos.push({ ...s });
    }
    const marcas: number[] = [];
    // Pocas marcas: en un panel angosto, una por hora se amontonan.
    const largo = fin - ini;
    const paso = largo <= 8 * HORA ? HORA : largo <= 16 * HORA ? 2 * HORA : 3 * HORA;
    for (let t = Math.ceil(ini / paso) * paso; t <= fin; t += paso) marcas.push(t);
    return { previstos, reales, ini, fin, unidos, marcas };
  }, [zona, plan, sesiones, tramos, ahora]);

  if (!m) return <p className="text-sm text-ink-muted">No hay horario ni jornada para mostrar este día.</p>;

  const pos = (t: number) => `${((Math.min(Math.max(t, m.ini), m.fin) - m.ini) / (m.fin - m.ini)) * 100}%`;
  const ancho = (d: number, h: number) => `${(Math.max(0, Math.min(h, m.fin) - Math.max(d, m.ini)) / (m.fin - m.ini)) * 100}%`;
  const hora = (t: number) => fmtHoraEn(t, zonaVista);

  return (
    <div>
      <div className="space-y-1.5" role="img" aria-label="Línea del día: horario previsto y actividad real. El detalle en texto está debajo.">
        {/* Previsto */}
        <div className="flex items-center gap-2">
          <span className="w-12 shrink-0 text-[10.5px] uppercase tracking-wider text-ink-muted">Plan</span>
          <div className={`relative flex-1 rounded-sm bg-veil/[0.04] ${m.previstos.some((p) => p.area) ? 'h-[18px]' : 'h-3.5'}`}>
            {m.previstos.map((p, i) => (
              <span
                key={i}
                className="absolute inset-y-0 overflow-hidden rounded-sm border border-dashed border-accent/50 bg-accent/10"
                style={{ left: pos(p.inicio), width: ancho(p.inicio, p.fin) }}
                title={`Horario previsto${p.area ? ` de ${ROL_CORTO[p.area]}` : ''} ${hora(p.inicio)}–${hora(p.fin)}`}
              >
                {p.area && <span className="block truncate px-1 text-[9.5px] font-medium leading-4 text-ink-secondary">{ROL_CORTO[p.area]}</span>}
              </span>
            ))}
          </div>
        </div>
        {/* Real */}
        <div className="flex items-center gap-2">
          <span className="w-12 shrink-0 text-[10.5px] uppercase tracking-wider text-ink-muted">Real</span>
          <div className="relative h-3.5 flex-1 rounded-sm bg-veil/[0.04]">
            {m.reales.map((r) => (
              <span
                key={r.s.id}
                className="absolute inset-y-0 rounded-sm bg-danger/45"
                style={{ left: pos(r.ini), width: ancho(r.ini, r.fin) }}
                title={`Jornada${r.s.area ? ` de ${ROL_CORTO[r.s.area]}` : ''} ${hora(r.ini)}–${r.s.salida ? hora(r.fin) : 'abierta'}`}
              />
            ))}
            {m.unidos.map((s, i) => (
              <span
                key={i}
                className={`absolute inset-y-0 ${s.estado === 'ACTIVO' ? 'bg-success' : 'bg-warning'}`}
                style={{ left: pos(s.desde), width: ancho(s.desde, s.hasta) }}
                title={`${s.estado === 'ACTIVO' ? 'Activo' : 'Inactivo'} ${hora(s.desde)}–${hora(s.hasta)} (${fmtDuracion(s.hasta - s.desde)})`}
              />
            ))}
          </div>
        </div>
        {/* Eje */}
        <div className="flex items-start gap-2">
          <span className="w-12 shrink-0" />
          <div className="relative h-4 flex-1">
            {m.marcas.map((t) => (
              <span key={t} className="num absolute -translate-x-1/2 text-[10px] text-ink-muted" style={{ left: pos(t) }}>
                {hora(t)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-ink-secondary">
        <li className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-success" aria-hidden /> Activo
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-warning" aria-hidden /> Inactivo
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-danger/45" aria-hidden /> Con la jornada abierta pero sin señal
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-accent/50 bg-accent/10" aria-hidden /> Horario previsto
        </li>
      </ul>

      <details className="mt-3 text-[12.5px] text-ink-secondary">
        <summary className="cursor-pointer select-none text-ink-muted hover:text-ink-primary">Ver el detalle en texto</summary>
        <ul className="mt-2 space-y-1">
          {m.reales.map((r) => (
            <li key={r.s.id} className="num">
              Jornada{r.s.area ? ` de ${ROL_CORTO[r.s.area]}` : ''} {hora(r.ini)} → {r.s.salida ? hora(r.fin) : 'abierta'} · activo {fmtDuracion(r.t.activoMs)} · inactivo {fmtDuracion(r.t.inactivoMs)}
              {r.t.sinSenalMs > 120_000 ? ` · sin señal ${fmtDuracion(r.t.sinSenalMs)}` : ''}
            </li>
          ))}
          {m.unidos.map((s, i) => (
            <li key={`t${i}`} className="num text-ink-muted">
              {hora(s.desde)}–{hora(s.hasta)} · {s.estado === 'ACTIVO' ? 'Activo' : 'Inactivo'} ({fmtDuracion(s.hasta - s.desde)})
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
