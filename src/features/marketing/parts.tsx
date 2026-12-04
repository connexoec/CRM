import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Badge } from '@/components/ui';
import { fmtPct } from '@/lib/format';
import { CANAL_LABEL, ESTADO_CAMPANA_LABEL } from '@/lib/labels';
import { CANAL_COLOR, ESTADO_CAMPANA_BADGE } from '@/lib/styles';
import type { CampanaEstado, CanalPauta } from '@/types/domain';
import { Sparkline } from './charts';

/** Canal de pauta con su punto de color (el mismo color en todas las pantallas del módulo). */
export function CanalChip({ canal }: { canal: CanalPauta }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-primary">
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: CANAL_COLOR[canal] }} />
      {CANAL_LABEL[canal]}
    </span>
  );
}

export function EstadoCampanaBadge({ estado }: { estado: CampanaEstado }) {
  return <Badge variant={ESTADO_CAMPANA_BADGE[estado]}>{ESTADO_CAMPANA_LABEL[estado]}</Badge>;
}

interface KpiProps {
  etiqueta: string;
  valor: string;
  /** Variación frente al periodo anterior (proporción; `null` = sin base de comparación). */
  variacion: number | null;
  /** ¿Subir es bueno? `null` = neutro (p. ej. el gasto). */
  subeEsBueno: boolean | null;
  tendencia: (number | null)[];
  nota?: string;
}

/** Ficha de cifra: etiqueta · valor · variación (con flecha y signo, nunca solo color) · miniatura. */
export function Kpi({ etiqueta, valor, variacion, subeEsBueno, tendencia, nota }: KpiProps) {
  const casiCero = variacion != null && Math.abs(variacion) < 0.005;
  let delta: ReactNode;
  if (variacion == null) {
    delta = <span className="text-ink-muted">Sin periodo previo</span>;
  } else if (casiCero) {
    delta = (
      <span className="inline-flex items-center gap-1 text-ink-muted">
        <Minus className="h-3 w-3" /> Sin cambio
      </span>
    );
  } else {
    const sube = variacion > 0;
    const bueno = subeEsBueno == null ? null : sube === subeEsBueno;
    const tono = bueno == null ? 'text-ink-secondary' : bueno ? 'text-success' : 'text-danger';
    const Icono = sube ? ArrowUpRight : ArrowDownRight;
    delta = (
      <span className={`inline-flex items-center gap-1 font-medium ${tono}`}>
        <Icono className="h-3.5 w-3.5" />
        {sube ? '+' : '−'}
        {Math.abs(variacion) >= 10 ? '> 1.000 %' : fmtPct(Math.abs(variacion))}
      </span>
    );
  }
  return (
    <div className="glass-panel rounded-lg p-4">
      <p className="eyebrow">{etiqueta}</p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <p className="font-sans text-[28px] font-semibold leading-none tracking-tight text-ink-primary">{valor}</p>
        <Sparkline valores={tendencia} />
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-1.5 text-[11.5px]">
        {delta}
        {variacion != null && <span className="text-ink-muted">vs. periodo anterior</span>}
      </p>
      {nota && <p className="mt-1 text-[11px] text-ink-muted">{nota}</p>}
    </div>
  );
}

/** Fila de filtros única, encima de todo lo que acota. */
export function BarraFiltros({ children }: { children: ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-center gap-2">{children}</div>;
}

/** Botón-pastilla de un grupo de opciones (rango de fechas, estados…). */
export function Pastilla({ activa, onClick, children, conteo }: { activa: boolean; onClick: () => void; children: ReactNode; conteo?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={`inline-flex h-8 items-center gap-2 rounded-md border px-3 text-[12.5px] font-medium transition-colors ${
        activa ? 'border-accent/50 bg-accent/10 text-ink-primary' : 'border-line bg-surface-base/60 text-ink-secondary hover:border-line-strong hover:text-ink-primary'
      }`}
    >
      {children}
      {typeof conteo === 'number' && <span className="num text-[11px] text-ink-muted">{conteo}</span>}
    </button>
  );
}
