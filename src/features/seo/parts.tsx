import { CheckCheck, CheckCircle2, CircleDashed, Hammer, PenLine, Send } from 'lucide-react';
import { SelectorVarias } from '@/components/SelectorVarias';
import { ESTADO_BLOQUE_LABEL, TRABAJO_LABEL, type EstadoBloque } from '@/lib/seo';
import { SEO_TRABAJOS } from '@/types/domain';
import type { SeoTrabajo } from '@/types/domain';

const ESTILO: Record<EstadoBloque, { clase: string; punto: string; icono: typeof Send }> = {
  SIN_CAMBIOS: { clase: 'border-line text-ink-muted', punto: 'bg-ink-muted/50', icono: CircleDashed },
  BORRADOR: { clase: 'border-warning/40 bg-warning/10 text-warning', punto: 'bg-warning', icono: PenLine },
  ENVIADO: { clase: 'border-info/40 bg-info/10 text-info', punto: 'bg-info', icono: Send },
  EN_CURSO: { clase: 'border-violet/40 bg-violet/10 text-violet', punto: 'bg-violet', icono: Hammer },
  APLICADO: { clase: 'border-accent/40 bg-accent/10 text-accent-text', punto: 'bg-accent', icono: CheckCircle2 },
  HECHO: { clase: 'border-success/40 bg-success/10 text-success', punto: 'bg-success', icono: CheckCheck },
};

/** Estado de un trabajo: siempre con icono y texto, no solo color. */
export function ChipBloque({ estado, corto, seccion }: { estado: EstadoBloque; corto?: boolean; seccion?: boolean }) {
  const { clase, icono: Icono } = ESTILO[estado];
  const texto = seccion && estado === 'SIN_CAMBIOS' ? 'Sin cambios' : corto && estado === 'EN_CURSO' ? 'En Sistemas' : ESTADO_BLOQUE_LABEL[estado];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11.5px] font-medium ${clase}`}>
      <Icono className="h-3 w-3" aria-hidden />
      {texto}
    </span>
  );
}

/** De qué es el trabajo (se pueden marcar varias). */
export function SelectorTrabajos({ valor, onChange, disabled }: { valor: SeoTrabajo[]; onChange: (v: SeoTrabajo[]) => void; disabled?: boolean }) {
  return (
    <SelectorVarias
      etiqueta="Tipo de trabajo"
      opciones={SEO_TRABAJOS.map((t) => ({ valor: t, etiqueta: TRABAJO_LABEL[t] }))}
      valor={valor}
      disabled={disabled}
      onChange={(v) => onChange(v as SeoTrabajo[])}
    />
  );
}

export function EtiquetasTrabajo({ trabajos }: { trabajos: SeoTrabajo[] }) {
  if (!trabajos.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {trabajos.map((t) => (
        <span key={t} className="rounded border border-line bg-veil/[0.04] px-1.5 py-px text-[11px] text-ink-secondary">
          {TRABAJO_LABEL[t]}
        </span>
      ))}
    </span>
  );
}
