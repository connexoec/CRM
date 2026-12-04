import type { ReactNode } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, CircleSlash, Info, OctagonAlert, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui';
import {
  CRITICIDAD_LABEL,
  ESTADO_ACTIVO_LABEL,
  ESTADO_ERROR_LABEL,
  NIVEL_ERROR_LABEL,
  TIPO_ACTIVO_CORTO,
  VENCIMIENTO_LABEL,
} from '@/lib/labels';
import { diasParaVencer, nivelVencimiento, textoVencimiento, type NivelSalud, type Salud } from '@/lib/sistemas';
import type { Criticidad, EstadoActivo, EstadoError, NivelError, SysApp, TipoActivo } from '@/types/domain';

type Variante = 'default' | 'success' | 'warning' | 'error' | 'info' | 'primary';

/** Gravedad del error: siempre icono + texto, nunca solo color. */
const NIVEL_ERROR_UI: Record<NivelError, { variante: Variante; icono: typeof Info; texto: string }> = {
  AVISO: { variante: 'info', icono: Info, texto: 'text-info' },
  ERROR: { variante: 'warning', icono: AlertTriangle, texto: 'text-warning' },
  CRITICO: { variante: 'error', icono: OctagonAlert, texto: 'text-danger' },
};

export function NivelErrorBadge({ nivel }: { nivel: NivelError }) {
  const { variante, icono: Icono } = NIVEL_ERROR_UI[nivel];
  return (
    <Badge variant={variante}>
      <Icono className="mr-1 h-3 w-3" aria-hidden />
      {NIVEL_ERROR_LABEL[nivel]}
    </Badge>
  );
}

export const nivelErrorTexto = (n: NivelError) => NIVEL_ERROR_UI[n].texto;

const ESTADO_ERROR_VARIANTE: Record<EstadoError, Variante> = {
  NUEVO: 'error',
  RECONOCIDO: 'info',
  RESUELTO: 'success',
  IGNORADO: 'default',
};

export function EstadoErrorBadge({ estado }: { estado: EstadoError }) {
  return <Badge variant={ESTADO_ERROR_VARIANTE[estado]}>{ESTADO_ERROR_LABEL[estado]}</Badge>;
}

const SALUD_UI: Record<NivelSalud, { punto: string; texto: string; icono: typeof CheckCircle2 }> = {
  ok: { punto: 'bg-success', texto: 'text-success', icono: CheckCircle2 },
  aviso: { punto: 'bg-warning', texto: 'text-warning', icono: AlertTriangle },
  falla: { punto: 'bg-danger', texto: 'text-danger', icono: OctagonAlert },
  mantenimiento: { punto: 'bg-info', texto: 'text-info', icono: Wrench },
};

/** Semáforo de una aplicación: punto de color + icono + etiqueta («Con fallas»), para no depender del color. */
export function SaludChip({ salud, compacto = false }: { salud: Salud; compacto?: boolean }) {
  const { texto, icono: Icono } = SALUD_UI[salud.nivel];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium ${texto}`} title={salud.motivo ?? undefined}>
      <Icono className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {!compacto && salud.etiqueta}
      {compacto && <span className="sr-only">{salud.etiqueta}</span>}
    </span>
  );
}

export function SaludPunto({ nivel }: { nivel: NivelSalud }) {
  return <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${SALUD_UI[nivel].punto}`} />;
}

const ESTADO_ACTIVO_VARIANTE: Record<EstadoActivo, Variante> = {
  OPERATIVO: 'success',
  DEGRADADO: 'warning',
  CAIDO: 'error',
  MANTENIMIENTO: 'info',
};

export function EstadoActivoBadge({ estado }: { estado: EstadoActivo }) {
  return <Badge variant={ESTADO_ACTIVO_VARIANTE[estado]}>{ESTADO_ACTIVO_LABEL[estado]}</Badge>;
}

const CRITICIDAD_VARIANTE: Record<Criticidad, Variante> = { BAJA: 'default', MEDIA: 'info', ALTA: 'warning', CRITICA: 'error' };

export function CriticidadBadge({ criticidad }: { criticidad: Criticidad }) {
  return <Badge variant={CRITICIDAD_VARIANTE[criticidad]}>{CRITICIDAD_LABEL[criticidad]}</Badge>;
}

export function TipoActivoChip({ tipo }: { tipo: TipoActivo }) {
  return <span className="rounded-sm border border-line bg-veil/[0.05] px-1.5 py-px text-[10.5px] text-ink-secondary">{TIPO_ACTIVO_CORTO[tipo]}</span>;
}

const VENCE_TONO = { vencido: 'text-danger', urgente: 'text-danger', proximo: 'text-warning', ok: 'text-ink-secondary' } as const;

/** Vencimiento de un dominio, licencia o clave: «Vence en 9 días», con tono según la urgencia. */
export function VenceChip({ app, hoy }: { app: Pick<SysApp, 'vence_en' | 'tipo'>; hoy?: Date }) {
  const dias = diasParaVencer(app.vence_en, hoy);
  const nivel = nivelVencimiento(dias);
  if (!nivel) return <span className="text-[12px] text-ink-muted">—</span>;
  return (
    <span className={`inline-flex items-center gap-1 text-[12px] font-medium ${VENCE_TONO[nivel]}`} title={VENCIMIENTO_LABEL[app.tipo]}>
      <CalendarClock className="h-3 w-3" aria-hidden />
      {textoVencimiento(dias)}
    </span>
  );
}

/** Aviso con icono (permisos o reglas que bloquean una acción). */
export function AvisoSis({ children, tono = 'info', icono }: { children: ReactNode; tono?: 'warning' | 'info' | 'danger'; icono?: ReactNode }) {
  const cls = { warning: 'border-warning/25 bg-warning/[0.07]', info: 'border-info/25 bg-info/[0.07]', danger: 'border-danger/25 bg-danger/[0.07]' }[tono];
  const color = { warning: 'text-warning', info: 'text-info', danger: 'text-danger' }[tono];
  return (
    <div className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-[12.5px] leading-snug text-ink-secondary ${cls}`}>
      <span className={`mt-0.5 shrink-0 ${color}`}>{icono ?? <CircleSlash className="h-3.5 w-3.5" aria-hidden />}</span>
      <span>{children}</span>
    </div>
  );
}

/** Ficha de cifra sencilla del Resumen. */
export function KpiSis({ etiqueta, valor, nota, alerta }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; alerta?: boolean }) {
  return (
    <div className={`glass-panel rounded-lg p-4 ${alerta ? 'panel-ember' : ''}`}>
      <p className="eyebrow">{etiqueta}</p>
      <p className="num mt-3 text-[28px] font-medium leading-none tracking-tight text-ink-primary">{valor}</p>
      {nota && <p className="mt-3 text-[11.5px] leading-snug text-ink-muted">{nota}</p>}
    </div>
  );
}
