import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Table2, LineChart as LineChartIcon } from 'lucide-react';
import { fmtCompact, fmtDay, fmtPct, parseDia } from '@/lib/format';
import { NIVEL_STYLE } from '@/lib/styles';
import type { NivelPresupuesto } from '@/lib/marketing';

/**
 * Gráficos del módulo de Marketing, hechos a mano en SVG/HTML (sin librería):
 *  · línea fina de 2 px, marcas ≥ 8 px con anillo del color de la superficie, cuadrícula de 1 px;
 *  · cruz vertical que se ajusta al día más cercano + un único tooltip con todas las series;
 *  · el mismo detalle con teclado (flechas) que con el puntero;
 *  · todo gráfico tiene su gemelo en tabla (`ChartCard`), así el tooltip nunca es la única vía.
 * Los colores vienen de variables CSS (`--viz-*`), validadas para visión normal y daltonismo.
 */

function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(Math.floor(el.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Techo «redondo» y marcas del eje Y (0, 1, 2, 2,5, 5 × 10ⁿ). */
export function escalaY(max: number, marcas = 4): { techo: number; ticks: number[] } {
  if (!(max > 0)) return { techo: 1, ticks: [0, 1] };
  const crudo = max / marcas;
  const pot = 10 ** Math.floor(Math.log10(crudo));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((s) => s >= crudo) ?? 10 * pot;
  const techo = Math.ceil(max / paso) * paso;
  const ticks: number[] = [];
  for (let v = 0; v <= techo + paso / 1000; v += paso) ticks.push(Number(v.toFixed(6)));
  return { techo, ticks };
}

// ── Contenedor con tabla gemela ─────────────────────────────────────────────

export interface TablaGemela {
  columnas: string[];
  filas: ReactNode[][];
}

interface ChartCardProps {
  titulo: string;
  subtitulo?: string;
  /** Contenido extra a la derecha del título (p. ej. un selector de métrica). */
  acciones?: ReactNode;
  tabla: TablaGemela;
  children: ReactNode;
  className?: string;
}

/** Tarjeta de gráfico: título, subtítulo y alternador gráfico ↔ tabla (el gemelo accesible). */
export function ChartCard({ titulo, subtitulo, acciones, tabla, children, className = '' }: ChartCardProps) {
  const [verTabla, setVerTabla] = useState(false);
  return (
    <section className={`glass-panel rounded-lg p-4 sm:p-5 ${className}`}>
      <header className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="card-title">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 text-xs text-ink-muted">{subtitulo}</p>}
        </div>
        <div className="flex items-center gap-2">
          {acciones}
          <button
            type="button"
            onClick={() => setVerTabla((v) => !v)}
            aria-pressed={verTabla}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-2.5 text-[12px] font-medium text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary print:hidden"
          >
            {verTabla ? <LineChartIcon className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />}
            {verTabla ? 'Ver gráfico' : 'Ver tabla'}
          </button>
        </div>
      </header>
      {verTabla ? (
        <div className="max-h-[320px] overflow-auto rounded-md border border-line">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead className="sticky top-0 bg-surface-elevated">
              <tr>
                {tabla.columnas.map((c, i) => (
                  <th key={c} className={`eyebrow px-3 py-2 ${i > 0 ? 'text-right' : ''}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tabla.filas.map((fila, i) => (
                <tr key={i} className="border-t border-line">
                  {fila.map((celda, j) => (
                    <td key={j} className={`px-3 py-1.5 ${j > 0 ? 'num text-right text-ink-primary' : 'text-ink-secondary'}`}>
                      {celda}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

// ── Leyenda ─────────────────────────────────────────────────────────────────

/** Leyenda con llave de línea (refleja la marca); el texto va en tinta de texto, no en el color de la serie. */
export function Leyenda({ items }: { items: { id: string; nombre: string; color: string }[] }) {
  if (items.length < 2) return null;
  return (
    <ul className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5" aria-label="Leyenda">
      {items.map((s) => (
        <li key={s.id} className="inline-flex items-center gap-2 text-[12px] text-ink-secondary">
          <span aria-hidden className="h-[3px] w-4 rounded-full" style={{ background: s.color }} />
          {s.nombre}
        </li>
      ))}
    </ul>
  );
}

// ── Línea de tiempo ─────────────────────────────────────────────────────────

export interface SerieTiempo {
  id: string;
  nombre: string;
  color: string;
  /** Un valor por día de `dias`; `null` = sin dato (la línea se corta). */
  valores: (number | null)[];
}

interface TimeSeriesProps {
  /** Días `YYYY-MM-DD`, en orden. */
  dias: string[];
  series: SerieTiempo[];
  /** Formato del valor en el tooltip. */
  formato: (n: number) => string;
  /** Formato de las marcas del eje (compacto). */
  formatoEje?: (n: number) => string;
  etiqueta: string;
  alto?: number;
}

export function TimeSeries({ dias, series, formato, formatoEje = fmtCompact, etiqueta, alto = 232 }: TimeSeriesProps) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [idx, setIdx] = useState<number | null>(null);
  const gradId = useId();

  const M = { t: 12, r: 16, b: 28, l: 46 };
  const iw = Math.max(ancho - M.l - M.r, 10);
  const ih = alto - M.t - M.b;
  const n = dias.length;
  const max = Math.max(0, ...series.flatMap((s) => s.valores.filter((v): v is number => v != null)));
  const { techo, ticks } = escalaY(max);
  const x = (i: number) => M.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => M.t + ih - (v / techo) * ih;

  // Etiquetas del eje X: a ≥ 72 px unas de otras.
  const px = n > 1 ? iw / (n - 1) : iw;
  const salto = Math.max(1, Math.ceil(72 / px));

  const trazo = (s: SerieTiempo) => {
    let d = '';
    let abierto = false;
    s.valores.forEach((v, i) => {
      if (v == null) {
        abierto = false;
        return;
      }
      d += `${abierto ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)} `;
      abierto = true;
    });
    return d.trim();
  };

  const mover = (clientX: number, el: HTMLElement) => {
    if (n === 0) return;
    const r = el.getBoundingClientRect();
    const rel = (clientX - r.left - M.l) / iw;
    setIdx(Math.min(n - 1, Math.max(0, Math.round(rel * (n - 1)))));
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (n === 0) return;
    const actual = idx ?? n - 1;
    if (e.key === 'ArrowLeft') setIdx(Math.max(0, actual - 1));
    else if (e.key === 'ArrowRight') setIdx(Math.min(n - 1, actual + 1));
    else if (e.key === 'Home') setIdx(0);
    else if (e.key === 'End') setIdx(n - 1);
    else if (e.key === 'Escape') setIdx(null);
    else return;
    e.preventDefault();
  };

  const unico = series.length === 1 ? series[0] : null;
  const lleno = unico ? `${trazo(unico)} L${x(n - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z` : '';
  const aLaIzquierda = idx != null && x(idx) > ancho * 0.6;

  return (
    <div>
      <Leyenda items={series} />
      <div
        ref={ref}
        tabIndex={0}
        role="group"
        aria-label={`${etiqueta}. Usa las flechas izquierda y derecha para recorrer los días.`}
        onPointerMove={(e) => mover(e.clientX, e.currentTarget)}
        onPointerLeave={() => setIdx(null)}
        onKeyDown={onKey}
        onFocus={() => setIdx((i) => i ?? Math.max(n - 1, 0))}
        onBlur={() => setIdx(null)}
        className="relative touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        style={{ height: alto }}
      >
        {ancho > 0 && (
          <svg width={ancho} height={alto} className="block overflow-visible" aria-hidden>
            {unico && (
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={unico.color} stopOpacity="0.14" />
                  <stop offset="1" stopColor={unico.color} stopOpacity="0" />
                </linearGradient>
              </defs>
            )}
            {/* cuadrícula: hairlines sólidas */}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.l} x2={M.l + iw} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} shapeRendering="crispEdges" />
                <text x={M.l - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10.5} fill="var(--text-muted)" style={{ fontFamily: 'var(--font-mono)' }}>
                  {formatoEje(t)}
                </text>
              </g>
            ))}
            <line x1={M.l} x2={M.l + iw} y1={y(0)} y2={y(0)} stroke="var(--line-strong)" strokeWidth={1} shapeRendering="crispEdges" />
            {dias.map((d, i) =>
              i % salto === 0 ? (
                <text key={d} x={x(i)} y={alto - 8} textAnchor="middle" fontSize={10.5} fill="var(--text-muted)" style={{ fontFamily: 'var(--font-mono)' }}>
                  {fmtDay(parseDia(d))}
                </text>
              ) : null,
            )}

            {unico && lleno && <path d={lleno} fill={`url(#${gradId})`} />}
            {series.map((s) => (
              <path key={s.id} d={trazo(s)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ))}

            {/* punto final de cada serie (anillo del color de la superficie) */}
            {idx == null &&
              series.map((s) => {
                let u = s.valores.length - 1;
                while (u >= 0 && s.valores[u] == null) u--;
                const v = u >= 0 ? s.valores[u] : null;
                return v == null ? null : <circle key={s.id} cx={x(u)} cy={y(v)} r={4} fill={s.color} stroke="rgb(var(--c-raised))" strokeWidth={2} />;
              })}

            {idx != null && (
              <g>
                <line x1={x(idx)} x2={x(idx)} y1={M.t} y2={M.t + ih} stroke="var(--line-strong)" strokeWidth={1} shapeRendering="crispEdges" />
                {series.map((s) => {
                  const v = s.valores[idx];
                  return v == null ? null : <circle key={s.id} cx={x(idx)} cy={y(v)} r={4.5} fill={s.color} stroke="rgb(var(--c-raised))" strokeWidth={2} />;
                })}
              </g>
            )}
          </svg>
        )}

        {idx != null && n > 0 && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 w-max min-w-[132px] max-w-[240px] rounded-md border border-line-strong bg-surface-elevated px-3 py-2 shadow-pop"
            style={{ left: x(idx), top: M.t, transform: `translateX(${aLaIzquierda ? 'calc(-100% - 12px)' : '12px'})` }}
          >
            <p className="mb-1.5 text-[11px] text-ink-muted">{fmtDay(parseDia(dias[idx]))}</p>
            <ul className="space-y-1">
              {series.map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  <span aria-hidden className="h-[3px] w-3 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="num text-[12.5px] font-medium text-ink-primary">{s.valores[idx] == null ? '—' : formato(s.valores[idx] as number)}</span>
                  <span className="truncate text-[11.5px] text-ink-secondary">{s.nombre}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Burbuja (tooltip de barras): hover y foco muestran lo mismo ──────────────

function Burbuja({ children }: { children: ReactNode }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute left-0 top-full z-20 mt-1 hidden w-max max-w-[260px] rounded-md border border-line-strong bg-surface-elevated px-2.5 py-1.5 text-[11.5px] leading-snug text-ink-secondary shadow-pop group-focus-visible:block group-hover:block"
    >
      {children}
    </span>
  );
}

// ── Embudo (etapas ordenadas, rampa de un solo tono) ─────────────────────────

export interface EtapaEmbudo {
  nombre: string;
  valor: number;
  color: string;
}

/**
 * Embudo de adquisición: una barra por etapa (≤ 24 px, 4 px redondeada en el extremo de datos),
 * con el valor al final de la barra y, entre etapas, el paso a la siguiente.
 */
export function Funnel({ etapas, formato }: { etapas: EtapaEmbudo[]; formato: (n: number) => string }) {
  const base = etapas[0]?.valor ?? 0;
  return (
    <ol className="space-y-0.5" aria-label="Embudo de adquisición">
      {etapas.map((e, i) => {
        const ancho = base > 0 ? (e.valor / base) * 100 : 0;
        const previo = i > 0 ? etapas[i - 1].valor : 0;
        const paso = i > 0 && previo > 0 ? e.valor / previo : null;
        return (
          <li key={e.nombre}>
            {i > 0 && (
              <p className="pb-1 pl-[7.5rem] text-[11.5px] text-ink-muted sm:pl-[9.5rem]">
                <span aria-hidden>↓ </span>
                <span className="num text-ink-secondary">{paso == null ? '—' : fmtPct(paso)}</span> pasa a «{e.nombre.toLowerCase()}»
              </p>
            )}
            <div className="group relative flex items-center gap-3 py-1" tabIndex={0} aria-label={`${e.nombre}: ${formato(e.valor)}${base > 0 ? `, ${fmtPct(e.valor / base)} de la primera etapa` : ''}`}>
              <span className="w-[6.5rem] shrink-0 truncate text-[12.5px] text-ink-secondary sm:w-[8.5rem]">{e.nombre}</span>
              <div className="relative h-6 min-w-0 flex-1 pr-24">
                <div className="relative h-6">
                  <div
                    className="absolute inset-y-0 left-0 rounded-r-[4px] transition-[filter] group-hover:brightness-110"
                    style={{ width: `max(${ancho}%, ${e.valor > 0 ? 3 : 0}px)`, background: e.color }}
                  />
                  <span className="num absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-2 text-[13px] font-medium text-ink-primary" style={{ left: `max(${ancho}%, ${e.valor > 0 ? 3 : 0}px)` }}>
                    {formato(e.valor)}
                  </span>
                </div>
              </div>
              <Burbuja>
                <strong className="num font-medium text-ink-primary">{formato(e.valor)}</strong> {e.nombre.toLowerCase()}
                {base > 0 && i > 0 && <> · {fmtPct(e.valor / base)} de «{etapas[0].nombre.toLowerCase()}»</>}
              </Burbuja>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ── Barras ordenadas (comparar magnitudes entre canales / campañas) ──────────

export interface BarraItem {
  id: string;
  nombre: string;
  valor: number;
  color: string;
  /** Línea extra del tooltip. */
  detalle?: string;
}

/** Barras horizontales sobre una misma línea base, de mayor a menor; el valor va al final de cada barra. */
export function RankedBars({ items, formato, etiqueta, anchoEtiqueta = 'w-[6.5rem] sm:w-[8.5rem]' }: { items: BarraItem[]; formato: (n: number) => string; etiqueta: string; /** Clases de ancho de la columna de nombres (más ancha si los nombres son largos). */ anchoEtiqueta?: string }) {
  const max = Math.max(0, ...items.map((i) => i.valor));
  return (
    <ul className="space-y-1" aria-label={etiqueta}>
      {items.map((it) => {
        const ancho = max > 0 ? (it.valor / max) * 100 : 0;
        return (
          <li key={it.id}>
            <div className="group relative flex items-center gap-3 py-1" tabIndex={0} aria-label={`${it.nombre}: ${formato(it.valor)}${it.detalle ? `. ${it.detalle}` : ''}`}>
              <span className={`flex shrink-0 items-center gap-2 truncate text-[12.5px] text-ink-secondary ${anchoEtiqueta}`}>
                <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: it.color }} />
                <span className="truncate">{it.nombre}</span>
              </span>
              <div className="relative h-5 min-w-0 flex-1 pr-24">
                <div className="relative h-5">
                  <div
                    className="absolute inset-y-0 left-0 rounded-r-[4px] transition-[filter] group-hover:brightness-110"
                    style={{ width: `max(${ancho}%, ${it.valor > 0 ? 3 : 0}px)`, background: it.color }}
                  />
                  <span className="num absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-2 text-[13px] font-medium text-ink-primary" style={{ left: `max(${ancho}%, ${it.valor > 0 ? 3 : 0}px)` }}>
                    {formato(it.valor)}
                  </span>
                </div>
              </div>
              <Burbuja>
                <strong className="num font-medium text-ink-primary">{formato(it.valor)}</strong> · {it.nombre}
                {it.detalle && <span className="block text-ink-muted">{it.detalle}</span>}
              </Burbuja>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ── Medidor (una razón contra su límite) ─────────────────────────────────────

/**
 * Una razón frente a su tope. El relleno lleva la severidad (verde → ámbar → rojo) y la pista es un
 * paso más claro del mismo tono. Con un tope superado el relleno llena la pista y se marca el exceso.
 */
export function Meter({ ratio, nivel, alto = 8, etiqueta }: { ratio: number; nivel: NivelPresupuesto; alto?: number; etiqueta: string }) {
  const s = NIVEL_STYLE[nivel];
  const pct = Math.min(Math.max(ratio, 0), 1) * 100;
  return (
    <div
      role="meter"
      aria-label={etiqueta}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.min(ratio, 9.99) * 100)}
      aria-valuetext={`${fmtPct(ratio, 0)} — ${s.label}`}
      className={`relative w-full overflow-hidden rounded-full ${s.track}`}
      style={{ height: alto }}
    >
      <div className={`h-full rounded-full ${s.fill}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ── Miniatura de tendencia (para las fichas de cifras) ───────────────────────

/** Tendencia en miniatura: línea en tono apagado y el punto actual en el acento. */
export function Sparkline({ valores, ancho = 96, alto = 28 }: { valores: (number | null)[]; ancho?: number; alto?: number }) {
  const ok = valores.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null);
  if (ok.length < 2) return <span aria-hidden style={{ width: ancho, height: alto }} className="inline-block" />;
  const mn = Math.min(...ok.map((p) => p[1]));
  const mx = Math.max(...ok.map((p) => p[1]));
  const span = mx - mn || 1;
  const pad = 4;
  const x = (i: number) => pad + (i / (valores.length - 1)) * (ancho - pad * 2);
  const y = (v: number) => pad + (1 - (v - mn) / span) * (alto - pad * 2);
  const d = ok.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const [ui, uv] = ok[ok.length - 1];
  return (
    <svg width={ancho} height={alto} aria-hidden className="shrink-0 overflow-visible">
      <path d={d} fill="none" stroke="var(--text-muted)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(ui)} cy={y(uv)} r={3.5} fill="rgb(var(--c-accent))" stroke="rgb(var(--c-raised))" strokeWidth={2} />
    </svg>
  );
}
