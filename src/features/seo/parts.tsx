import { CheckCircle2, CircleDashed, Hammer, PenLine, Send } from 'lucide-react';
import { ESTADO_BLOQUE_LABEL, type EstadoBloque } from '@/lib/seo';

const ESTILO: Record<EstadoBloque, { clase: string; punto: string; icono: typeof Send }> = {
  SIN_CAMBIOS: { clase: 'border-line text-ink-muted', punto: 'bg-ink-muted/50', icono: CircleDashed },
  BORRADOR: { clase: 'border-warning/40 bg-warning/10 text-warning', punto: 'bg-warning', icono: PenLine },
  ENVIADO: { clase: 'border-info/40 bg-info/10 text-info', punto: 'bg-info', icono: Send },
  EN_CURSO: { clase: 'border-violet/40 bg-violet/10 text-violet', punto: 'bg-violet', icono: Hammer },
  APLICADO: { clase: 'border-success/40 bg-success/10 text-success', punto: 'bg-success', icono: CheckCircle2 },
};

export const PUNTO_BLOQUE = (e: EstadoBloque) => ESTILO[e].punto;

/** Estado de un bloque: siempre con icono y texto, no solo color. */
export function ChipBloque({ estado, corto }: { estado: EstadoBloque; corto?: boolean }) {
  const { clase, icono: Icono } = ESTILO[estado];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11.5px] font-medium ${clase}`}>
      <Icono className="h-3 w-3" aria-hidden />
      {corto && estado === 'EN_CURSO' ? 'En Sistemas' : ESTADO_BLOQUE_LABEL[estado]}
    </span>
  );
}
