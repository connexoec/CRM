import { AlarmClockOff, CalendarClock, CalendarSearch, Pencil, Plus, Send, SquareKanban, Trash2, Undo2 } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { fmtDate, fmtMonthYear, fmtTime } from '@/lib/format';
import { AREA_PLAN_LABEL, ESTADO_PLAN_LABEL, estadoVisible, inicioDelPeriodo, textoActividades, textoElementos, textoElementosYFechas, textoFechas, type Elemento, type ResumenPlan } from '@/lib/planes';
import { PLAN_COLOR_STYLE } from '@/lib/styles';
import type { CalPlan } from '@/types/domain';

const BADGE = { EN_ESPERA: 'default', PROGRAMADO: 'info', ATRASADO: 'warning', ENVIADO: 'success' } as const;

interface Props {
  plan: CalPlan;
  resumen: ResumenPlan;
  /** Solo en las áreas con tablero (Diseño, Sistemas) o publicaciones (Redes): cómo se reparten sus actividades y lo que ya hay vivo en el área. */
  tablero: { tareas: number; fechas: number; enTablero: number; avanzadas: number; elemento: Elemento } | null;
  /** Personas activas del área (las que recibirán el aviso). */
  personas: number;
  ahora: Date;
  ocupado: boolean;
  onNuevaActividad: () => void;
  onEnviar: () => void;
  onProgramar: () => void;
  onQuitarProgramacion: () => void;
  onEditar: () => void;
  onEliminar: () => void;
  onRetirar: () => void;
  onVerEnCalendario: () => void;
  onVerTablero: () => void;
}

/** El calendario que se está armando: qué es, en qué estado está y lo que se puede hacer con él según ese estado. */
export function PlanCabecera({ plan, resumen, tablero, personas, ahora, ocupado, onNuevaActividad, onEnviar, onProgramar, onQuitarProgramacion, onEditar, onEliminar, onRetirar, onVerEnCalendario, onVerTablero }: Props) {
  const estado = estadoVisible(plan, ahora);
  const color = PLAN_COLOR_STYLE[plan.color % PLAN_COLOR_STYLE.length];
  const sinActividades = resumen.total === 0;

  return (
    <div className="glass-panel rounded-lg p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`h-3 w-3 shrink-0 rounded-full ${color.dot}`} aria-hidden />
            <h2 className="truncate font-heading text-[19px] font-semibold text-ink-primary">{plan.nombre}</h2>
            <Badge variant={BADGE[estado]}>{ESTADO_PLAN_LABEL[estado]}</Badge>
          </div>
          <p className="mt-1.5 text-[13px] text-ink-secondary">
            Para <strong className="font-semibold text-ink-primary">{AREA_PLAN_LABEL[plan.area]}</strong> · {fmtMonthYear(inicioDelPeriodo(plan.periodo))} · {textoActividades(resumen.total)}
            {resumen.dias > 0 && ` en ${resumen.dias} ${resumen.dias === 1 ? 'día' : 'días'}`}
            {tablero && resumen.total > 0 && plan.estado !== 'ENVIADO' && ` (${textoElementosYFechas(tablero.tareas, tablero.fechas, tablero.elemento)})`}
          </p>
          {plan.descripcion && <p className="mt-1 max-w-2xl text-[12.5px] text-ink-muted">{plan.descripcion}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {plan.estado === 'EN_ESPERA' && (
            <>
              <Button variant="secondary" onClick={onNuevaActividad}>
                <Plus className="h-4 w-4" /> Actividad
              </Button>
              <Button variant="secondary" disabled={sinActividades} title={sinActividades ? 'Agrega al menos una actividad' : undefined} onClick={onProgramar}>
                <CalendarClock className="h-4 w-4" /> Programar envío
              </Button>
              <Button disabled={sinActividades} title={sinActividades ? 'Agrega al menos una actividad' : undefined} onClick={onEnviar}>
                <Send className="h-4 w-4" /> Enviar ahora
              </Button>
            </>
          )}
          {plan.estado === 'PROGRAMADO' && (
            <>
              <Button variant="secondary" loading={ocupado} onClick={onQuitarProgramacion}>
                <AlarmClockOff className="h-4 w-4" /> Quitar programación
              </Button>
              <Button variant="secondary" onClick={onProgramar}>
                <CalendarClock className="h-4 w-4" /> Cambiar fecha
              </Button>
              <Button onClick={onEnviar}>
                <Send className="h-4 w-4" /> Enviar ahora
              </Button>
            </>
          )}
          {plan.estado === 'ENVIADO' && (
            <>
              {tablero && tablero.enTablero > 0 && (
                <Button variant="secondary" onClick={onVerTablero}>
                  <SquareKanban className="h-4 w-4" /> {tablero.elemento === 'publicacion' ? 'Ver en Redes' : 'Ver el tablero'}
                </Button>
              )}
              <Button variant="secondary" onClick={onVerEnCalendario}>
                <CalendarSearch className="h-4 w-4" /> Ver en el Calendario
              </Button>
              <Button variant="danger" onClick={onRetirar}>
                <Undo2 className="h-4 w-4" /> Retirar
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Qué pasa con este calendario ahora */}
      {plan.estado === 'EN_ESPERA' && !plan.error_envio && (
        <p className="mt-3 text-[12.5px] text-ink-muted">
          En espera: nadie más lo ve. Haz clic en un día del calendario para agregar una actividad.
        </p>
      )}
      {plan.error_envio && (
        <p role="alert" className="mt-3 rounded-md border border-danger/35 bg-danger/10 px-3 py-2 text-[12.5px] text-danger">
          No se pudo enviar a la hora programada: {plan.error_envio}
        </p>
      )}
      {estado === 'PROGRAMADO' && plan.programado_para && (
        <p className="mt-3 rounded-md border border-info/30 bg-info/10 px-3 py-2 text-[12.5px] text-info">
          Saldrá solo el {fmtDate(plan.programado_para)} a las {fmtTime(plan.programado_para)}
          {personas > 0 ? ` y se avisará a ${personas} ${personas === 1 ? 'persona' : 'personas'}` : ''}. Mientras tanto no se edita: quita la programación para cambiarlo.
        </p>
      )}
      {estado === 'ATRASADO' && plan.programado_para && (
        <p role="alert" className="mt-3 rounded-md border border-warning/35 bg-warning/10 px-3 py-2 text-[12.5px] text-warning">
          Debía salir el {fmtDate(plan.programado_para)} a las {fmtTime(plan.programado_para)} y todavía no salió. Normalmente sale en pocos minutos; si no, envíalo ahora.
        </p>
      )}
      {plan.estado === 'ENVIADO' && plan.enviado_en && (
        <p className="mt-3 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-[12.5px] text-success">
          Enviado el {fmtDate(plan.enviado_en)} a las {fmtTime(plan.enviado_en)}:{' '}
          {tablero && tablero.enTablero > 0
            ? `${textoElementos(tablero.enTablero, tablero.elemento)} ${tablero.elemento === 'publicacion' ? 'en Redes' : `en el tablero de ${AREA_PLAN_LABEL[plan.area]}`}${tablero.avanzadas > 0 ? (tablero.elemento === 'publicacion' ? ` (${tablero.avanzadas === 1 ? '1 ya trabajada' : `${tablero.avanzadas} ya trabajadas`})` : ` (${tablero.avanzadas} ya en marcha)`) : ''}${tablero.fechas > 0 ? ` y ${textoFechas(tablero.fechas)} en su Calendario` : ''}.`
            : `las actividades ya están en el Calendario de ${AREA_PLAN_LABEL[plan.area]}, solo lectura.`}{' '}
          Para corregirlo, retíralo (vuelve a «en espera»).
        </p>
      )}

      {plan.estado === 'EN_ESPERA' && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button variant="ghost" size="sm" onClick={onEditar}>
            <Pencil className="h-3.5 w-3.5" /> Editar datos
          </Button>
          <Button variant="ghost" size="sm" className="text-danger hover:text-danger" onClick={onEliminar}>
            <Trash2 className="h-3.5 w-3.5" /> Eliminar calendario
          </Button>
        </div>
      )}
      {plan.estado === 'PROGRAMADO' && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button variant="ghost" size="sm" className="text-danger hover:text-danger" onClick={onEliminar}>
            <Trash2 className="h-3.5 w-3.5" /> Eliminar calendario
          </Button>
        </div>
      )}
    </div>
  );
}
