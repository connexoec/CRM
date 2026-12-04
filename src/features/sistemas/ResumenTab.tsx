import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CalendarPlus, CheckCircle2, Info, OctagonAlert } from 'lucide-react';
import { Button } from '@/components/ui';
import { buildItems } from '@/features/calendario/calendarModel';
import { addDays, fmtDay, fmtInt, fmtTime, relativeTime, startOfDay } from '@/lib/format';
import { ORDEN_SALUD, contarSinAtender, diasParaVencer, esAbierto, saludActivo, sinAtender, tareaHecha, tareaVencida, RANGO_NIVEL } from '@/lib/sistemas';
import { CRITICIDADES } from '@/types/domain';
import type { CalendarEvent, SysApp, SysError, Task } from '@/types/domain';
import { calcularAlertasSistemas, type AlertaSistemas, type TabSistemas } from './alertas';
import { NivelErrorBadge, KpiSis, SaludChip, SaludPunto, TipoActivoChip } from './parts';

interface ResumenTabProps {
  activos: SysApp[];
  errores: SysError[];
  /** Tareas del área de Sistemas. */
  tareas: Task[];
  /** Eventos del calendario; `null` = sin acceso al Calendario. */
  eventos: CalendarEvent[] | null;
  puedeProgramar: boolean;
  onAbrirError: (id: string) => void;
  onAbrirActivo: (id: string) => void;
  onAbrirTarea: (id: string) => void;
  onIrA: (tab: TabSistemas) => void;
  onProgramar: () => void;
}

const DIAS_AGENDA = 14;
const PESO_CRITICIDAD = Object.fromEntries(CRITICIDADES.map((c, i) => [c, i])) as Record<(typeof CRITICIDADES)[number], number>;

export function ResumenTab({ activos, errores, tareas, eventos, puedeProgramar, onAbrirError, onAbrirActivo, onAbrirTarea, onIrA, onProgramar }: ResumenTabProps) {
  const hoy = useMemo(() => new Date(), []);

  const vigentes = useMemo(() => activos.filter((a) => !a.archivada), [activos]);
  const estados = useMemo(
    () =>
      vigentes
        .map((a) => ({ a, salud: saludActivo(a, errores, hoy) }))
        .sort((x, y) => ORDEN_SALUD[x.salud.nivel] - ORDEN_SALUD[y.salud.nivel] || PESO_CRITICIDAD[y.a.criticidad] - PESO_CRITICIDAD[x.a.criticidad] || x.a.nombre.localeCompare(y.a.nombre, 'es')),
    [vigentes, errores, hoy],
  );
  const alertas = useMemo(() => calcularAlertasSistemas({ activos, errores, tareas, hoy }), [activos, errores, tareas, hoy]);

  const k = useMemo(() => {
    const operativos = estados.filter((e) => e.salud.nivel === 'ok').length;
    const conFallas = estados.filter((e) => e.salud.nivel === 'falla').length;
    const abiertas = tareas.filter((t) => !tareaHecha(t));
    const vencidas = abiertas.filter((t) => tareaVencida(t, hoy)).length;
    const vencen = vigentes
      .map((a) => ({ a, dias: diasParaVencer(a.vence_en, hoy) }))
      .filter((x): x is { a: SysApp; dias: number } => x.dias !== null && x.dias <= 30)
      .sort((x, y) => x.dias - y.dias);
    const sin = errores.filter(sinAtender);
    return {
      operativos,
      conFallas,
      total: estados.length,
      sinAtender: contarSinAtender(errores),
      criticos: sin.filter((e) => e.nivel === 'CRITICO').length,
      abiertas: abiertas.length,
      vencidas,
      vencen,
    };
  }, [estados, tareas, vigentes, errores, hoy]);

  const recientes = useMemo(
    () =>
      errores
        .filter(esAbierto)
        .sort((a, b) => Number(sinAtender(b)) - Number(sinAtender(a)) || RANGO_NIVEL[b.nivel] - RANGO_NIVEL[a.nivel] || b.ultima_vez.localeCompare(a.ultima_vez))
        .slice(0, 5),
    [errores],
  );
  const nombreApp = useMemo(() => new Map(activos.map((a) => [a.id, a.nombre])), [activos]);

  // Agenda del área en el Calendario general: eventos de Sistemas, tareas con fecha y vencimientos de los próximos días.
  const agenda = useMemo(() => {
    const desde = startOfDay(hoy).getTime();
    const hasta = addDays(startOfDay(hoy), DIAS_AGENDA + 1).getTime();
    return buildItems({ events: eventos ?? [], tasks: [], posts: [], tareasSistemas: tareas, activos: vigentes, capas: new Set(['SISTEMAS']) })
      .filter((i) => i.fin.getTime() >= desde && i.inicio.getTime() < hasta)
      .slice(0, 7);
  }, [eventos, tareas, vigentes, hoy]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiSis
          etiqueta="Sistemas operativos"
          valor={
            <>
              {fmtInt(k.operativos)}
              <span className="text-[16px] text-ink-muted"> / {fmtInt(k.total)}</span>
            </>
          }
          alerta={k.conFallas > 0}
          nota={k.conFallas > 0 ? `${k.conFallas} ${k.conFallas === 1 ? 'con fallas o caído' : 'con fallas o caídos'}` : k.operativos === k.total ? 'Todo en pie' : 'Algunos con avisos o en mantenimiento'}
        />
        <KpiSis
          etiqueta="Errores sin atender"
          valor={fmtInt(k.sinAtender)}
          alerta={k.criticos > 0}
          nota={k.sinAtender === 0 ? 'Nadie tiene nada pendiente de ver' : k.criticos > 0 ? `${k.criticos} ${k.criticos === 1 ? 'crítico' : 'críticos'}` : 'Ninguno crítico'}
        />
        <KpiSis etiqueta="Tareas abiertas" valor={fmtInt(k.abiertas)} alerta={k.vencidas > 0} nota={k.vencidas > 0 ? `${k.vencidas} ${k.vencidas === 1 ? 'vencida' : 'vencidas'}` : 'Ninguna vencida'} />
        <KpiSis
          etiqueta="Vencen en 30 días"
          valor={fmtInt(k.vencen.length)}
          alerta={k.vencen.some((v) => v.dias <= 7)}
          nota={k.vencen.length > 0 ? `El más cercano: ${k.vencen[0].a.nombre}` : 'Dominios, licencias y claves al día'}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="glass-panel rounded-lg lg:col-span-2">
          <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="card-title">Estado de los sistemas</h2>
            <button type="button" onClick={() => onIrA('aplicaciones')} className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline">
              Inventario <ArrowRight className="h-3 w-3" />
            </button>
          </header>
          {estados.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">Aún no hay aplicaciones en el inventario.</p>
          ) : (
            <ul className="divide-hair">
              {estados.slice(0, 10).map(({ a, salud }) => (
                <li key={a.id}>
                  <button type="button" onClick={() => onAbrirActivo(a.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-veil/[0.04]">
                    <SaludPunto nivel={salud.nivel} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink-primary">{a.nombre}</span>
                      {salud.motivo && <span className="block truncate text-[11.5px] text-ink-muted">{salud.motivo}</span>}
                    </span>
                    <TipoActivoChip tipo={a.tipo} />
                    <span className="w-[130px] shrink-0 text-right">
                      <SaludChip salud={salud} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {estados.length > 10 && <p className="border-t border-line px-4 py-2.5 text-[11.5px] text-ink-muted">y {estados.length - 10} más en el inventario…</p>}
        </section>

        <PanelAlertasSis alertas={alertas} onAbrirError={onAbrirError} onAbrirActivo={onAbrirActivo} onAbrirTarea={onAbrirTarea} onIrA={onIrA} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="glass-panel rounded-lg lg:col-span-2">
          <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="card-title">Errores abiertos</h2>
            <button type="button" onClick={() => onIrA('errores')} className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline">
              Ver todos <ArrowRight className="h-3 w-3" />
            </button>
          </header>
          {recientes.length === 0 ? (
            <div className="grid place-items-center px-4 py-10 text-center">
              <div>
                <CheckCircle2 className="mx-auto h-5 w-5 text-success" aria-hidden />
                <p className="mt-2 text-sm text-ink-secondary">Sin errores abiertos. Cuando una aplicación falle, aparecerá aquí al instante.</p>
              </div>
            </div>
          ) : (
            <ul className="divide-hair">
              {recientes.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => onAbrirError(e.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                    <NivelErrorBadge nivel={e.nivel} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink-primary">{e.mensaje}</span>
                      <span className="block truncate text-[11.5px] text-ink-muted">{nombreApp.get(e.app_id) ?? 'Aplicación'}</span>
                    </span>
                    <span className="num shrink-0 text-right text-[11.5px] text-ink-muted">
                      ×{e.ocurrencias}
                      <br />
                      {relativeTime(e.ultima_vez)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="glass-panel flex flex-col rounded-lg">
          <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="card-title">Próximos {DIAS_AGENDA} días</h2>
            {eventos && (
              <Link to="/calendario" className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline">
                Calendario <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </header>
          {agenda.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">Nada agendado: ni tareas con fecha, ni vencimientos, ni ventanas de mantenimiento.</p>
          ) : (
            <ul className="divide-hair flex-1">
              {agenda.map((i) => {
                const abrir = i.origen === 'tarea-sistemas' ? () => onAbrirTarea(i.refId) : i.origen === 'activo' ? () => onAbrirActivo(i.refId) : null;
                const cuerpo = (
                  <>
                    <span className="block text-[13px] font-medium leading-snug text-ink-primary">{i.titulo}</span>
                    <span className="mt-0.5 block text-[12px] text-ink-muted">
                      {fmtDay(i.inicio)} · <span className="num">{fmtTime(i.inicio.toISOString())}</span>
                      {i.sub ? ` · ${i.sub}` : ''}
                    </span>
                  </>
                );
                return (
                  <li key={i.key}>
                    {abrir ? (
                      <button type="button" onClick={abrir} className="block w-full px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                        {cuerpo}
                      </button>
                    ) : (
                      <div className="px-4 py-3">{cuerpo}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {eventos == null && <p className="border-t border-line px-4 py-2.5 text-[11.5px] leading-snug text-ink-muted">No tienes acceso al Calendario: solo ves tareas y vencimientos.</p>}
          {eventos && puedeProgramar && (
            <div className="border-t border-line p-3">
              <Button variant="secondary" size="sm" className="w-full" onClick={onProgramar}>
                <CalendarPlus className="h-3.5 w-3.5" /> Programar mantenimiento
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ── Panel de atención ───────────────────────────────────────────────────────

const ICONO = { danger: OctagonAlert, warning: AlertTriangle, info: Info } as const;
const TONO = { danger: 'text-danger', warning: 'text-warning', info: 'text-info' } as const;

interface PanelAlertasProps {
  alertas: AlertaSistemas[];
  onAbrirError: (id: string) => void;
  onAbrirActivo: (id: string) => void;
  onAbrirTarea: (id: string) => void;
  onIrA: (t: TabSistemas) => void;
}

function PanelAlertasSis({ alertas, onAbrirError, onAbrirActivo, onAbrirTarea, onIrA }: PanelAlertasProps) {
  const visibles = alertas.slice(0, 7);
  return (
    <section className="glass-panel flex flex-col rounded-lg">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 className="card-title">Requiere atención</h2>
        {alertas.length > 0 && <span className="num rounded bg-veil/[0.08] px-1.5 text-[11px] text-ink-muted">{alertas.length}</span>}
      </header>
      {visibles.length === 0 ? (
        <div className="grid flex-1 place-items-center px-4 py-10 text-center">
          <div>
            <CheckCircle2 className="mx-auto h-5 w-5 text-success" aria-hidden />
            <p className="mt-2 text-sm text-ink-secondary">Todo en orden: sin caídas, errores pendientes ni vencimientos cercanos.</p>
          </div>
        </div>
      ) : (
        <ul className="divide-hair">
          {visibles.map((a) => {
            const Icono = ICONO[a.tono];
            const ir = () => {
              if (a.errorId) onAbrirError(a.errorId);
              else if (a.activoId) onAbrirActivo(a.activoId);
              else if (a.tareaId) onAbrirTarea(a.tareaId);
              else if (a.tab) onIrA(a.tab);
            };
            return (
              <li key={a.id}>
                <button type="button" onClick={ir} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                  <Icono className={`mt-0.5 h-4 w-4 shrink-0 ${TONO[a.tono]}`} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium leading-snug text-ink-primary">{a.titulo}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ink-muted">{a.detalle}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {alertas.length > visibles.length && <p className="border-t border-line px-4 py-2.5 text-[11.5px] text-ink-muted">y {alertas.length - visibles.length} más…</p>}
    </section>
  );
}
