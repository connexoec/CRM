import type { ReactNode } from 'react';
import { CalendarClock, Check, CircleAlert, Clock, Lock } from 'lucide-react';
import { Badge } from '@/components/ui';
import { fmtDay } from '@/lib/format';
import { ESTADO_CANDIDATO_LABEL, ETAPA_CORTA, ETAPA_LABEL } from '@/lib/labels';
import { accionParaHoy, accionVencida, diasEnEtapa, estaEstancado, tieneAccion, UMBRAL_ESTANCADO_DIAS } from '@/lib/rrhh';
import { ESTADO_CANDIDATO_BADGE, ETAPA_COLOR } from '@/lib/styles';
import type { Candidate, CandidatoEstado, EtapaVendedor } from '@/types/domain';

/** Etapa con su punto de la rampa ordinal (el mismo color en todo el módulo). */
export function EtapaChip({ etapa, corta = false }: { etapa: EtapaVendedor; corta?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-primary">
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: ETAPA_COLOR[etapa] }} />
      {corta ? ETAPA_CORTA[etapa] : ETAPA_LABEL[etapa]}
    </span>
  );
}

export function EstadoCandidatoBadge({ estado }: { estado: CandidatoEstado }) {
  return <Badge variant={ESTADO_CANDIDATO_BADGE[estado]}>{ESTADO_CANDIDATO_LABEL[estado]}</Badge>;
}

/**
 * Tiempo en la etapa actual. Pasado el umbral se marca como estancado con icono y texto (nunca solo
 * color); en «Vendedor activo» no hay umbral y no se muestra nada.
 */
export function TiempoEnEtapa({ c, ahora }: { c: Pick<Candidate, 'etapa_desde' | 'etapa' | 'estado'>; ahora?: Date }) {
  if (c.estado !== 'EN_CURSO') return null;
  const umbral = UMBRAL_ESTANCADO_DIAS[c.etapa];
  if (umbral == null) return null;
  const d = diasEnEtapa(c, ahora);
  if (estaEstancado(c, ahora)) {
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-warning" title={`Lleva ${d} días en esta etapa; lo habitual es resolverla en ${umbral}.`}>
        <Clock className="h-3 w-3" aria-hidden />
        Estancado · {d} d
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11.5px] text-ink-muted" title={`Lo habitual es resolver esta etapa en ${umbral} días.`}>
      <Clock className="h-3 w-3" aria-hidden />
      {d === 0 ? 'Hoy' : `${d} d`}
    </span>
  );
}

/**
 * Próxima acción pendiente del candidato. El estado (vencida / hoy / con fecha) va siempre con icono y texto, nunca solo con color.
 * No pinta nada sin acción o si la migración 0010 todavía no está aplicada.
 */
export function ProximaAccionChip({ c, ahora, lineas = 1 }: { c: Pick<Candidate, 'estado' | 'proxima_accion' | 'proxima_accion_en'>; ahora?: Date; lineas?: 1 | 2 }) {
  if (!tieneAccion(c)) return null;
  const ref = ahora ?? new Date();
  const vencida = accionVencida(c, ref);
  const hoy = !vencida && accionParaHoy(c, ref);
  const cuando = c.proxima_accion_en ? fmtDay(c.proxima_accion_en) : null;
  const Icono = vencida ? CircleAlert : hoy ? Clock : CalendarClock;
  const tono = vencida ? 'text-danger' : hoy ? 'text-warning' : 'text-ink-muted';
  const etiqueta = vencida ? 'Vencida' : hoy ? 'Hoy' : cuando;
  return (
    <span className={`flex items-start gap-1.5 text-[11.5px] leading-snug ${tono}`} title={`Próxima acción${cuando ? ` · ${cuando}` : ''}: ${c.proxima_accion}`}>
      <Icono className="mt-px h-3 w-3 shrink-0" aria-hidden />
      <span className={`min-w-0 ${lineas === 1 ? 'truncate' : 'line-clamp-2'}`}>
        {etiqueta && <span className="font-medium">{etiqueta} · </span>}
        <span className={vencida || hoy ? 'text-ink-secondary' : ''}>{c.proxima_accion}</span>
      </span>
    </span>
  );
}

/** Avance del checklist de la etapa actual: «3/5» con una barra fina (relleno de acento). */
export function ProgresoMini({ hechos, total }: { hechos: number; total: number }) {
  if (total === 0) return <span className="text-[11px] text-ink-muted">Sin requisitos</span>;
  const completo = hechos >= total;
  return (
    <span className="inline-flex items-center gap-1.5" title={`${hechos} de ${total} requisitos de la etapa`}>
      <span aria-hidden className="relative h-1 w-9 overflow-hidden rounded-full bg-veil/[0.1]">
        <span className={`absolute inset-y-0 left-0 rounded-full ${completo ? 'bg-success' : 'bg-accent'}`} style={{ width: `${(hechos / total) * 100}%` }} />
      </span>
      <span className="num inline-flex items-center gap-0.5 text-[11px] text-ink-secondary">
        {completo && <Check className="h-3 w-3 text-success" aria-hidden />}
        {hechos}/{total}
      </span>
    </span>
  );
}

/** Aviso con candado (permisos o reglas que bloquean una acción). */
export function Aviso({ children, tono = 'warning' }: { children: ReactNode; tono?: 'warning' | 'info' }) {
  const cls = tono === 'warning' ? 'border-warning/25 bg-warning/[0.07]' : 'border-info/25 bg-info/[0.07]';
  const icono = tono === 'warning' ? 'text-warning' : 'text-info';
  return (
    <div className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-[12.5px] leading-snug text-ink-secondary ${cls}`}>
      <Lock className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${icono}`} aria-hidden />
      <span>{children}</span>
    </div>
  );
}

/** Ficha de cifra sencilla (sin comparativa de periodo: el pipeline es una foto de hoy). */
export function KpiRrhh({ etiqueta, valor, nota, alerta }: { etiqueta: string; valor: string; nota?: ReactNode; alerta?: boolean }) {
  return (
    <div className={`glass-panel rounded-lg p-4 ${alerta ? 'panel-ember' : ''}`}>
      <p className="eyebrow">{etiqueta}</p>
      <p className="mt-3 font-sans text-[28px] font-semibold leading-none tracking-tight text-ink-primary">{valor}</p>
      {nota && <p className="mt-3 text-[11.5px] leading-snug text-ink-muted">{nota}</p>}
    </div>
  );
}

/** Teléfono: se limpia para el enlace `tel:` y para WhatsApp (Ecuador: 09… → 593…). */
export function enlaceWhatsApp(telefono: string): string | null {
  let d = telefono.replace(/\D/g, '');
  if (d.length < 7) return null;
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = `593${d.slice(1)}`;
  return `https://wa.me/${d}`;
}
