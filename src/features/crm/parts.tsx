import type { ReactNode } from 'react';
import { Clock, Mail, MessageCircle, Phone } from 'lucide-react';
import { Badge } from '@/components/ui';
import { enlaceWhatsApp } from '@/features/rrhh/parts';
import { diasEnEtapaLead, horasSinContacto, leadEstancado, UMBRAL_LEAD_DIAS, type EstadoCliente } from '@/lib/crm';
import { ESTADO_LEAD_LABEL, ETAPA_LEAD_LABEL, FRECUENCIA_LABEL, PLAN_LABEL } from '@/lib/labels';
import { ESTADO_LEAD_BADGE, ESTADO_SYNC_BADGE, ETAPA_LEAD_COLOR, PLAN_BADGE } from '@/lib/styles';
import type { BadgeVariant } from '@/lib/styles';
import type { EstadoLead, EstadoSync, EtapaLead, FrecuenciaPlan, Lead, PlanCrm } from '@/types/domain';

export { Aviso, enlaceWhatsApp } from '@/features/rrhh/parts';

/** Etapa del lead con su punto de la rampa ordinal (el mismo color en todo el módulo). */
export function EtapaLeadChip({ etapa }: { etapa: EtapaLead }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-primary">
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: ETAPA_LEAD_COLOR[etapa] }} />
      {ETAPA_LEAD_LABEL[etapa]}
    </span>
  );
}

export function EstadoLeadBadge({ estado }: { estado: EstadoLead }) {
  return <Badge variant={ESTADO_LEAD_BADGE[estado]}>{ESTADO_LEAD_LABEL[estado]}</Badge>;
}

export function PlanBadge({ plan, frecuencia }: { plan: PlanCrm; frecuencia?: FrecuenciaPlan | null }) {
  return (
    <Badge variant={PLAN_BADGE[plan]}>
      {PLAN_LABEL[plan]}
      {frecuencia && plan !== 'CONNECTA' ? ` · ${FRECUENCIA_LABEL[frecuencia]}` : ''}
    </Badge>
  );
}

export function EstadoSyncBadge({ estado }: { estado: EstadoSync }) {
  const label = estado === 'OK' ? 'Correcta' : estado === 'PARCIAL' ? 'Parcial' : 'Con error';
  return <Badge variant={ESTADO_SYNC_BADGE[estado]}>{label}</Badge>;
}

export const ESTADO_CLIENTE_LABEL: Record<EstadoCliente, string> = {
  ACTIVO: 'Al día',
  POR_RENOVAR: 'Por renovar',
  VENCIDO: 'Vencido',
  EN_PRUEBA: 'En prueba',
  PRUEBA_VENCIDA: 'Prueba terminada',
  SIN_COMPRAS: 'Sin compras',
};

const ESTADO_CLIENTE_BADGE: Record<EstadoCliente, BadgeVariant> = {
  ACTIVO: 'success',
  POR_RENOVAR: 'warning',
  VENCIDO: 'error',
  EN_PRUEBA: 'info',
  PRUEBA_VENCIDA: 'warning',
  SIN_COMPRAS: 'default',
};

export function EstadoClienteBadge({ estado }: { estado: EstadoCliente }) {
  return <Badge variant={ESTADO_CLIENTE_BADGE[estado]}>{ESTADO_CLIENTE_LABEL[estado]}</Badge>;
}

/**
 * Tiempo del lead en su etapa. «Nuevo» sin contacto cuenta en horas (es lo que mide el plazo de respuesta);
 * pasado el umbral se marca con icono y texto, nunca solo con color.
 */
export function TiempoLead({ l, ahora, sla }: { l: Pick<Lead, 'estado' | 'etapa' | 'etapa_desde' | 'primer_contacto_en' | 'creado_en'>; ahora?: Date; sla: number }) {
  if (l.estado !== 'EN_CURSO') return null;
  const h = horasSinContacto(l, ahora);
  if (h != null) {
    const tarde = h > sla;
    const txt = h < 1 ? 'Hace menos de 1 h' : h < 48 ? `Hace ${Math.floor(h)} h` : `Hace ${Math.floor(h / 24)} d`;
    return (
      <span className={`inline-flex items-center gap-1 text-[11.5px] ${tarde ? 'font-medium text-danger' : 'text-ink-muted'}`} title={tarde ? `Pasó el plazo de ${sla} h para el primer contacto.` : `Plazo de primer contacto: ${sla} h.`}>
        <Clock className="h-3 w-3" aria-hidden />
        {tarde ? `Sin contacto · ${txt.replace('Hace ', '')}` : txt}
      </span>
    );
  }
  const d = diasEnEtapaLead(l, ahora);
  const umbral = UMBRAL_LEAD_DIAS[l.etapa];
  if (leadEstancado(l, ahora)) {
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

/** Ficha de cifra sencilla (una foto de hoy; sin comparativa). */
export function KpiCrm({ etiqueta, valor, nota, alerta }: { etiqueta: string; valor: string; nota?: ReactNode; alerta?: boolean }) {
  return (
    <div className={`glass-panel rounded-lg p-4 ${alerta ? 'panel-ember' : ''}`}>
      <p className="eyebrow">{etiqueta}</p>
      <p className="mt-3 font-sans text-[28px] font-semibold leading-none tracking-tight text-ink-primary">{valor}</p>
      {nota && <p className="mt-3 text-[11.5px] leading-snug text-ink-muted">{nota}</p>}
    </div>
  );
}

/** Teléfono (con WhatsApp) y correo de una persona, como enlaces. */
export function Contacto({ telefono, email, compacto = false }: { telefono: string | null; email: string | null; compacto?: boolean }) {
  const wa = telefono ? enlaceWhatsApp(telefono) : null;
  if (!telefono && !email) return <span className="text-ink-muted">—</span>;
  return (
    <span className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${compacto ? 'text-[12.5px]' : ''}`}>
      {telefono && (
        <a href={`tel:${telefono.replace(/[^0-9+]/g, '')}`} onClick={(e) => e.stopPropagation()} className="num inline-flex items-center gap-1.5 hover:text-accent-text">
          <Phone className="h-3.5 w-3.5 text-ink-muted" aria-hidden /> {telefono}
        </a>
      )}
      {wa && (
        <a href={wa} onClick={(e) => e.stopPropagation()} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[12px] text-accent-text hover:underline">
          <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
        </a>
      )}
      {email && (
        <a href={`mailto:${email}`} onClick={(e) => e.stopPropagation()} className="inline-flex min-w-0 items-center gap-1.5 hover:text-accent-text">
          <Mail className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden /> <span className="truncate">{email}</span>
        </a>
      )}
    </span>
  );
}

/** Texto sin tildes y en minúsculas, para buscar. */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
