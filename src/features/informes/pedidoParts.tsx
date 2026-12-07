import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui';
import { ESTADO_PEDIDO_LABEL, enlaceValido, type EstadoPedido } from '@/lib/pedidos';
import type { InformeEscrito, TipoPedido } from '@/types/domain';

const TONO: Record<EstadoPedido, 'default' | 'info' | 'error' | 'warning' | 'primary' | 'success'> = {
  PENDIENTE: 'default',
  EN_CURSO: 'info',
  ATRASADO: 'error',
  DEVUELTO: 'warning',
  ENTREGADO: 'primary',
  APROBADO: 'success',
  HECHA: 'success',
};

export function EstadoPedidoBadge({ estado }: { estado: EstadoPedido }) {
  return <Badge variant={TONO[estado]}>{ESTADO_PEDIDO_LABEL[estado]}</Badge>;
}

export function TipoPedidoBadge({ tipo }: { tipo: TipoPedido }) {
  return <Badge variant={tipo === 'INFORME' ? 'primary' : 'default'}>{tipo === 'INFORME' ? 'Informe' : 'Orden'}</Badge>;
}

/** Lo que escribió la persona, en solo lectura. Los enlaces se muestran enteros (así también salen en el PDF). */
export function TextoDelInforme({ informe }: { informe: InformeEscrito }) {
  const partes = [
    { titulo: 'Qué se hizo', texto: informe.hecho, vacio: 'Sin texto todavía.' },
    { titulo: 'Qué quedó pendiente', texto: informe.pendiente, vacio: 'Nada anotado.' },
    { titulo: 'Qué se necesita', texto: informe.necesito, vacio: 'Nada anotado.' },
  ];
  const enlaces = informe.enlaces.filter(enlaceValido);
  return (
    <div className="space-y-4">
      {partes.map((p) => (
        <section key={p.titulo}>
          <h3 className="eyebrow mb-1">{p.titulo}</h3>
          {p.texto ? (
            <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-ink-primary">{p.texto}</p>
          ) : (
            <p className="text-[13px] text-ink-muted">{p.vacio}</p>
          )}
        </section>
      ))}
      {enlaces.length > 0 && (
        <section>
          <h3 className="eyebrow mb-1">Enlaces</h3>
          <ul className="space-y-1">
            {enlaces.map((e, i) => (
              <li key={`${i}-${e}`}>
                <a href={e} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-start gap-1.5 break-all text-[13px] text-accent-text hover:underline">
                  <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 print:hidden" aria-hidden />
                  {e}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
