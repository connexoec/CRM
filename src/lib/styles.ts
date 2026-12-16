import type { CampanaEstado, CandidatoEstado, CanalPauta, EstadoMiTarea, EstadoLead, EstadoPago, EstadoSync, EtapaLead, EtapaVendedor, PlanCrm, PostEstado, Prioridad, RedSocial, TaskEstado, TipoEvento } from '@/types/domain';
import type { NivelPresupuesto } from '@/lib/marketing';

/**
 * Clases de Tailwind por categoría. Van como cadenas completas (no armadas con
 * plantillas) para que el compilador de Tailwind las detecte.
 */

export type BadgeVariant = 'default' | 'success' | 'warning' | 'error' | 'info' | 'primary';

export const PRIORIDAD_BADGE: Record<Prioridad, BadgeVariant> = {
  BAJA: 'default',
  MEDIA: 'info',
  ALTA: 'warning',
  URGENTE: 'error',
};

export const PRIORIDAD_BAR: Record<Prioridad, string> = {
  BAJA: 'bg-ink-muted/50',
  MEDIA: 'bg-info',
  ALTA: 'bg-warning',
  URGENTE: 'bg-danger',
};

/** Estado de una tarea de «Mi espacio»: siempre con texto además del color. */
export const ESTADO_MI_TAREA_STYLE: Record<EstadoMiTarea, { dot: string; text: string; chip: string }> = {
  PENDIENTE: { dot: 'bg-ink-muted', text: 'text-ink-secondary', chip: 'border-line-strong bg-veil/[0.06] text-ink-secondary' },
  EN_CURSO: { dot: 'bg-info', text: 'text-info', chip: 'border-info/30 bg-info/10 text-info' },
  HECHA: { dot: 'bg-success', text: 'text-success', chip: 'border-success/30 bg-success/10 text-success' },
};

/** Color de columna / segmento por estado del flujo de Diseño. */
export const ESTADO_TAREA_STYLE: Record<TaskEstado, { dot: string; bar: string; text: string }> = {
  PENDIENTE: { dot: 'bg-ink-muted', bar: 'bg-ink-muted/60', text: 'text-ink-secondary' },
  EN_DISENO: { dot: 'bg-info', bar: 'bg-info', text: 'text-info' },
  EN_REVISION: { dot: 'bg-violet', bar: 'bg-violet', text: 'text-violet' },
  AJUSTES: { dot: 'bg-warning', bar: 'bg-warning', text: 'text-warning' },
  APROBADO: { dot: 'bg-success', bar: 'bg-success', text: 'text-success' },
};

export const ESTADO_POST_BADGE: Record<PostEstado, BadgeVariant> = {
  IDEA: 'default',
  GUION: 'info',
  ESPERANDO_DISENO: 'warning',
  PROGRAMADO: 'primary',
  PUBLICADO: 'success',
};

export const TIPO_EVENTO_STYLE: Record<TipoEvento, { dot: string; chip: string; bar: string }> = {
  DISENO: { dot: 'bg-accent', chip: 'border-accent/30 bg-accent/10 text-accent-text', bar: 'border-l-accent' },
  AUDIOVISUAL: { dot: 'bg-cyan', chip: 'border-cyan/30 bg-cyan/10 text-cyan', bar: 'border-l-cyan' },
  REDES: { dot: 'bg-info', chip: 'border-info/30 bg-info/10 text-info', bar: 'border-l-info' },
  CAMPANA: { dot: 'bg-violet', chip: 'border-violet/30 bg-violet/10 text-violet', bar: 'border-l-violet' },
  CAPACITACION: { dot: 'bg-success', chip: 'border-success/30 bg-success/10 text-success', bar: 'border-l-success' },
  SISTEMAS: { dot: 'bg-warning', chip: 'border-warning/30 bg-warning/10 text-warning', bar: 'border-l-warning' },
  MARKETING: { dot: 'bg-rose', chip: 'border-rose/30 bg-rose/10 text-rose', bar: 'border-l-rose' },
  RRHH: { dot: 'bg-teal', chip: 'border-teal/30 bg-teal/10 text-teal', bar: 'border-l-teal' },
  VENTAS: { dot: 'bg-lime', chip: 'border-lime/30 bg-lime/10 text-lime', bar: 'border-l-lime' },
  SEO: { dot: 'bg-fucsia', chip: 'border-fucsia/30 bg-fucsia/10 text-fucsia', bar: 'border-l-fucsia' },
  GENERAL: { dot: 'bg-ink-muted', chip: 'border-line-strong bg-veil/[0.06] text-ink-secondary', bar: 'border-l-ink-muted' },
};

/**
 * Color de capa de cada calendario en preparación (índice 0–5 = `CalPlan.color`). Dentro de un área cada calendario tiene el suyo
 * para poder superponerlos; el nombre y el estado siempre van en texto, nunca solo el color.
 */
export const PLAN_COLOR_STYLE: { dot: string; bar: string; chip: string }[] = [
  { dot: 'bg-accent', bar: 'border-l-accent', chip: 'border-accent/30 bg-accent/10 text-accent-text' },
  { dot: 'bg-info', bar: 'border-l-info', chip: 'border-info/30 bg-info/10 text-info' },
  { dot: 'bg-violet', bar: 'border-l-violet', chip: 'border-violet/30 bg-violet/10 text-violet' },
  { dot: 'bg-success', bar: 'border-l-success', chip: 'border-success/30 bg-success/10 text-success' },
  { dot: 'bg-warning', bar: 'border-l-warning', chip: 'border-warning/30 bg-warning/10 text-warning' },
  { dot: 'bg-rose', bar: 'border-l-rose', chip: 'border-rose/30 bg-rose/10 text-rose' },
];

export const ESTADO_CAMPANA_BADGE: Record<CampanaEstado, BadgeVariant> = {
  BORRADOR: 'default',
  PENDIENTE_APROBACION: 'warning',
  APROBADA: 'info',
  RECHAZADA: 'error',
  ACTIVA: 'success',
  PAUSADA: 'default',
  FINALIZADA: 'primary',
};

/**
 * Color de cada canal de pauta en TODA la pantalla de Marketing (puntos, líneas, barras): el color
 * sigue a la entidad, no a su posición. Son los tres primeros tonos categóricos validados
 * (azul / naranja / aguamarina) y cambian con el tema vía `--viz-*` en index.css.
 */
export const CANAL_COLOR: Record<CanalPauta, string> = {
  META_ADS: 'rgb(var(--viz-meta))',
  TIKTOK_ADS: 'rgb(var(--viz-tiktok))',
  GOOGLE_ADS: 'rgb(var(--viz-google))',
};

/** Semáforo de presupuesto: el relleno lleva la severidad y la pista es un paso más claro del mismo tono. */
export const NIVEL_STYLE: Record<NivelPresupuesto, { fill: string; track: string; text: string; label: string }> = {
  sin: { fill: 'bg-ink-muted/50', track: 'bg-veil/[0.08]', text: 'text-ink-muted', label: 'Sin presupuesto' },
  ok: { fill: 'bg-success', track: 'bg-success/15', text: 'text-success', label: 'En rango' },
  cerca: { fill: 'bg-warning', track: 'bg-warning/15', text: 'text-warning', label: 'Cerca del tope' },
  excedido: { fill: 'bg-danger', track: 'bg-danger/15', text: 'text-danger', label: 'Excedido' },
};

/** Rampa ordinal del embudo (etapa 1 → 3, de claro a oscuro). */
export const EMBUDO_PASOS = ['rgb(var(--viz-step-1))', 'rgb(var(--viz-step-2))', 'rgb(var(--viz-step-3))'] as const;

export const RED_COLOR: Record<RedSocial, string> = {
  INSTAGRAM: '#e4405f',
  TIKTOK: '#25f4ee',
  FACEBOOK: '#1877f2',
  LINKEDIN: '#0a66c2',
  WHATSAPP: '#25d366',
};

/**
 * Color de cada etapa del pipeline de vendedores (RR.HH.): rampa ordinal de un solo tono, de claro
 * (postulante) a oscuro (vendedor activo). El orden lo dice la posición; el color solo lo refuerza.
 */
export const ETAPA_COLOR: Record<EtapaVendedor, string> = {
  POSTULANTE: 'rgb(var(--viz-etapa-1))',
  VALIDACION_DOCS: 'rgb(var(--viz-etapa-2))',
  CAPACITACION: 'rgb(var(--viz-etapa-3))',
  PRACTICA: 'rgb(var(--viz-etapa-4))',
  PRIMERA_VENTA: 'rgb(var(--viz-etapa-5))',
  ACTIVO: 'rgb(var(--viz-etapa-6))',
};

export const ESTADO_CANDIDATO_BADGE: Record<CandidatoEstado, BadgeVariant> = {
  EN_CURSO: 'info',
  DESCARTADO: 'default',
  BAJA: 'error',
};

// ── CRM de ventas (Fase 4) ──────────────────────────────────────────────────

/** Color de cada plan en las gráficas del CRM (los tres tonos categóricos validados, uno fijo por plan). */
export const PLAN_COLOR: Record<PlanCrm, string> = {
  PRO: 'rgb(var(--viz-meta))',
  ULTRA: 'rgb(var(--viz-tiktok))',
  CONNECTA: 'rgb(var(--viz-google))',
};

export const PLAN_BADGE: Record<PlanCrm, BadgeVariant> = {
  PRO: 'info',
  ULTRA: 'primary',
  CONNECTA: 'default',
};

/** Rampa ordinal del embudo de leads (Nuevo → Cierre): el mismo tono violeta de RR.HH., de claro a oscuro. */
export const ETAPA_LEAD_COLOR: Record<EtapaLead, string> = {
  NUEVO: 'rgb(var(--viz-etapa-1))',
  CONTACTADO: 'rgb(var(--viz-etapa-2))',
  CALIFICADO: 'rgb(var(--viz-etapa-3))',
  PRUEBA: 'rgb(var(--viz-etapa-4))',
  CIERRE: 'rgb(var(--viz-etapa-5))',
};

export const ESTADO_LEAD_BADGE: Record<EstadoLead, BadgeVariant> = {
  EN_CURSO: 'info',
  GANADO: 'success',
  PERDIDO: 'default',
};

export const ESTADO_PAGO_BADGE: Record<EstadoPago, BadgeVariant> = {
  PENDIENTE: 'warning',
  FACTURADA: 'info',
  PAGADA: 'success',
};

export const ESTADO_SYNC_BADGE: Record<EstadoSync, BadgeVariant> = {
  OK: 'success',
  PARCIAL: 'warning',
  ERROR: 'error',
};
