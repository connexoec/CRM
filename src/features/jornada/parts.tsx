import { Activity, CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, PauseCircle, WifiOff, type LucideIcon } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { ZONA_ECUADOR, ciudadDeZona, etiquetaOffset, sumarMeses, type EstadoDia, type Presencia } from '@/lib/jornada';
import { capitalize } from '@/lib/format';

type Variante = 'default' | 'success' | 'warning' | 'error' | 'info' | 'primary';

// ── Fechas legibles (sobre `YYYY-MM-DD`, sin desfase de zona) ────────────────

const mesAnio = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const diaLargo = new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const diaCorto = new Intl.DateTimeFormat('es-EC', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const soloMes = new Intl.DateTimeFormat('es-EC', { month: 'long', timeZone: 'UTC' });

const utc = (fecha: string) => new Date(`${fecha}T00:00:00Z`);

/** «Diciembre de 2026» a partir de `2026-12-01`. */
export const nombreMes = (periodo: string): string => capitalize(mesAnio.format(utc(periodo)));
export const nombreSoloMes = (periodo: string): string => capitalize(soloMes.format(utc(periodo)));
/** «Martes 15 de diciembre». */
export const nombreDia = (fecha: string): string => capitalize(diaLargo.format(utc(fecha)));
/** «mar 15». */
export const nombreDiaCorto = (fecha: string): string => diaCorto.format(utc(fecha)).replace('.', '');

/** «Roma (UTC+1)»: la zona de una persona, con su desfase de hoy. */
export const zonaConOffset = (zona: string, ms = Date.now()): string => `${ciudadDeZona(zona)} (${etiquetaOffset(ms, zona)})`;

/** Cuántas horas está una zona por delante (+) o por detrás (−) de Ecuador. */
export function horasRespectoDeEcuador(zona: string, ms = Date.now()): number {
  const f = (z: string) => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms));
    const g = (t: string) => Number(parts.find((p) => p.type === t)!.value);
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'));
  };
  return (f(zona) - f(ZONA_ECUADOR)) / 3_600_000;
}

/** «6 h por delante de Ecuador», «igual que Ecuador». */
export function textoDiferencia(zona: string, ms = Date.now()): string {
  const h = horasRespectoDeEcuador(zona, ms);
  if (h === 0) return 'Es la misma hora que en Ecuador.';
  const n = String(Math.abs(h)).replace('.', ',');
  return `${n} h por ${h > 0 ? 'delante' : 'detrás'} de Ecuador.`;
}

// ── Presencia ahora mismo (activo / inactivo / sin señal) ────────────────────

const PRESENCIA_UI: Record<Presencia, { etiqueta: string; icono: LucideIcon; texto: string; punto: string }> = {
  ACTIVO: { etiqueta: 'Activo', icono: Activity, texto: 'text-success', punto: 'bg-success' },
  INACTIVO: { etiqueta: 'Inactivo', icono: PauseCircle, texto: 'text-warning', punto: 'bg-warning' },
  SIN_SENAL: { etiqueta: 'Sin señal', icono: WifiOff, texto: 'text-danger', punto: 'bg-danger' },
  CERRADA: { etiqueta: 'Jornada cerrada', icono: CheckCircle2, texto: 'text-ink-secondary', punto: 'bg-ink-muted' },
  NO_INICIADA: { etiqueta: 'Sin abrir', icono: CircleDashed, texto: 'text-ink-muted', punto: 'bg-ink-muted' },
};

/** Siempre icono + texto: el color solo acompaña. */
export function PresenciaChip({ estado, detalle }: { estado: Presencia; detalle?: string }) {
  const { etiqueta, icono: Icono, texto } = PRESENCIA_UI[estado];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium ${texto}`}>
      <Icono className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {etiqueta}
      {detalle && <span className="font-normal text-ink-muted">· {detalle}</span>}
    </span>
  );
}

export const presenciaPunto = (e: Presencia): string => PRESENCIA_UI[e].punto;
export const presenciaEtiqueta = (e: Presencia): string => PRESENCIA_UI[e].etiqueta;

// ── Estado del día frente al horario ─────────────────────────────────────────

const ESTADO_DIA_UI: Record<EstadoDia, { etiqueta: string; variante: Variante }> = {
  EN_JORNADA: { etiqueta: 'En jornada', variante: 'success' },
  CERRADA: { etiqueta: 'Ya cerró', variante: 'default' },
  PENDIENTE: { etiqueta: 'Aún no empieza', variante: 'default' },
  TARDE: { etiqueta: 'Aún no entra', variante: 'warning' },
  AUSENTE: { etiqueta: 'No se conectó', variante: 'error' },
  LIBRE: { etiqueta: 'Día libre', variante: 'info' },
  SIN_HORARIO: { etiqueta: 'Sin horario', variante: 'default' },
};

export function EstadoDiaBadge({ estado }: { estado: EstadoDia }) {
  const { etiqueta, variante } = ESTADO_DIA_UI[estado];
  return <Badge variant={variante}>{etiqueta}</Badge>;
}

export const estadoDiaEtiqueta = (e: EstadoDia): string => ESTADO_DIA_UI[e].etiqueta;

// ── Navegación por mes ───────────────────────────────────────────────────────

/** «‹ Diciembre de 2026 ›» con atajo a «Este mes». `maximo` limita hasta dónde se avanza (por defecto, el mes en curso). */
export function MesNav({ periodo, actual, onChange, maximo }: { periodo: string; actual: string; onChange: (p: string) => void; maximo?: string }) {
  const tope = maximo ?? actual;
  return (
    <div className="flex items-center gap-1">
      <Button variant="secondary" size="sm" aria-label="Mes anterior" onClick={() => onChange(sumarMeses(periodo, -1))}>
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <span className="min-w-[150px] px-2 text-center font-heading text-[14px] font-semibold text-ink-primary">{nombreMes(periodo)}</span>
      <Button variant="secondary" size="sm" aria-label="Mes siguiente" disabled={periodo >= tope} onClick={() => onChange(sumarMeses(periodo, 1))}>
        <ChevronRight className="h-4 w-4" />
      </Button>
      {periodo !== actual && (
        <Button variant="ghost" size="sm" onClick={() => onChange(actual)}>
          Este mes
        </Button>
      )}
    </div>
  );
}
