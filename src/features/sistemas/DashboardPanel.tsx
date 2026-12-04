import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Inbox, Info, OctagonAlert } from 'lucide-react';
import { DeadlineChip, Panel, PrioridadBadge, Stat } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useSysApps, useSysErrors, useTasks } from '@/hooks/useHub';
import { ESTADO_TAREA_SISTEMAS_LABEL } from '@/lib/labels';
import { contarSinAtender, saludActivo, sinAtender, tareaHecha, tareaVencida } from '@/lib/sistemas';
import { ESTADO_TAREA_STYLE, PRIORIDAD_BAR } from '@/lib/styles';
import { calcularAlertasSistemas, type AlertaSistemas } from './alertas';

/** Lo que el Inicio necesita de Sistemas: se lee una sola vez y lo comparten la cifra y los paneles. */
function useSistemasInicio() {
  const { can } = useAuth();
  const ver = can('SISTEMAS', 'ver');
  const apps = useSysApps(ver);
  const errores = useSysErrors(ver);
  const tareas = useTasks('SISTEMAS', ver);

  const d = useMemo(() => {
    const hoy = new Date();
    const activos = apps.data ?? [];
    const errs = errores.data ?? [];
    const ts = tareas.data ?? [];
    const vigentes = activos.filter((a) => !a.archivada);
    return {
      alertas: calcularAlertasSistemas({ activos, errores: errs, tareas: ts, hoy }),
      conFallas: vigentes.filter((a) => saludActivo(a, errs, hoy).nivel === 'falla').length,
      sinAtender: contarSinAtender(errs),
      criticos: errs.filter((e) => sinAtender(e) && e.nivel === 'CRITICO').length,
      vencidas: ts.filter((t) => tareaVencida(t, hoy)).length,
      abiertas: ts.filter((t) => !tareaHecha(t)),
    };
  }, [apps.data, errores.data, tareas.data]);

  return { ver, cargando: apps.isLoading || errores.isLoading || tareas.isLoading, ...d };
}

/** Cifra de Sistemas para la fila de resumen del Inicio. */
export function StatSistemas() {
  const s = useSistemasInicio();
  if (!s.ver) return null;
  return <Stat label="Errores sin atender" value={s.sinAtender} hint={s.criticos > 0 ? `${s.criticos} ${s.criticos === 1 ? 'crítico' : 'críticos'}` : 'Ninguno crítico'} ember={s.criticos > 0} />;
}

const ICONO = { danger: OctagonAlert, warning: AlertTriangle, info: Info } as const;
const TONO = { danger: 'text-danger', warning: 'text-warning', info: 'text-info' } as const;

function destino(a: AlertaSistemas): string {
  if (a.errorId) return `/sistemas?tab=errores&error=${a.errorId}`;
  if (a.activoId) return `/sistemas?tab=aplicaciones&app=${a.activoId}`;
  if (a.tareaId) return `/sistemas?tab=tareas&tarea=${a.tareaId}`;
  return `/sistemas?tab=${a.tab ?? 'resumen'}`;
}

/** Panel de Sistemas del Inicio: caídas, errores sin atender y tareas vencidas, con lo más urgente debajo. */
export function PanelSistemas() {
  const s = useSistemasInicio();
  const navigate = useNavigate();
  if (!s.ver) return null;
  return (
    <Panel
      title="Sistemas"
      ember={s.alertas.some((a) => a.tono === 'danger')}
      action={
        <Link to="/sistemas" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
          Abrir Sistemas <ArrowUpRight className="h-3 w-3" />
        </Link>
      }
    >
      <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
        {[
          { etiqueta: 'Con fallas o caídos', valor: s.conFallas },
          { etiqueta: 'Errores sin atender', valor: s.sinAtender },
          { etiqueta: 'Tareas vencidas', valor: s.vencidas },
        ].map((k) => (
          <div key={k.etiqueta} className="px-4 py-4">
            <p className="eyebrow">{k.etiqueta}</p>
            <p className="num mt-1.5 text-[26px] font-medium leading-none text-ink-primary">{k.valor}</p>
          </div>
        ))}
      </div>
      {s.alertas.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-7 text-sm text-ink-muted">
          <CheckCircle2 className="h-4 w-4 text-success" /> Todo en pie: sin caídas ni errores pendientes.
        </div>
      ) : (
        <ul className="divide-hair">
          {s.alertas.slice(0, 4).map((a) => {
            const Icono = ICONO[a.tono];
            return (
              <li key={a.id}>
                <button onClick={() => navigate(destino(a))} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                  <Icono className={`mt-0.5 h-4 w-4 shrink-0 ${TONO[a.tono]}`} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium leading-snug text-ink-primary">{a.titulo}</span>
                    <span className="mt-0.5 block truncate text-[12px] text-ink-muted">{a.detalle}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/** Las tareas de Sistemas asignadas a la persona que mira el Inicio. */
export function PanelMisTareasSistemas() {
  const s = useSistemasInicio();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const mias = useMemo(
    () => s.abiertas.filter((t) => t.asignado_a === profile?.id).sort((a, b) => (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9')),
    [s.abiertas, profile?.id],
  );
  if (!s.ver) return null;
  return (
    <Panel
      title="Mis tareas de Sistemas"
      action={
        <Link to="/sistemas?tab=tareas" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
          Abrir tablero <ArrowUpRight className="h-3 w-3" />
        </Link>
      }
    >
      {mias.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-9 text-sm text-ink-muted">
          <Inbox className="h-4 w-4" /> No tienes tareas de Sistemas asignadas.
        </div>
      ) : (
        <ul className="divide-hair">
          {mias.slice(0, 6).map((t) => (
            <li key={t.id}>
              <button onClick={() => navigate(`/sistemas?tab=tareas&tarea=${t.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                <span className={`h-9 w-[3px] shrink-0 rounded-full ${PRIORIDAD_BAR[t.prioridad]}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-ink-primary">{t.titulo}</span>
                  <span className="mt-1 flex items-center gap-3">
                    <DeadlineChip iso={t.fecha_limite} />
                    <span className={`text-[11.5px] ${ESTADO_TAREA_STYLE[t.estado].text}`}>{ESTADO_TAREA_SISTEMAS_LABEL[t.estado]}</span>
                  </span>
                </span>
                <PrioridadBadge prioridad={t.prioridad} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
