import { useEffect, useState } from 'react';
import { CalendarDays, SquareCheckBig, Trash2 } from 'lucide-react';
import { Button, ConfirmModal, Input, Modal, Textarea } from '@/components/ui';
import { useProfiles, useSysApps } from '@/hooks/useHub';
import { useActualizarActividad, useBorrarActividad, useCrearActividad, usePlanesCreanTareas } from '@/hooks/usePlanes';
import {
  borradorDe,
  detallesDeBorrador,
  detallesIniciales,
  FORMULARIO_POR_AREA,
  sanearDetalles,
  validarDetalles,
  type BorradorDetalles,
} from '@/lib/camposActividad';
import { fmtMonthYear, toDateTimeInput } from '@/lib/format';
import {
  ACTIVIDAD_DESCRIPCION_MAX,
  ACTIVIDAD_TITULO_MAX,
  AREA_PLAN_LABEL,
  areaConTablero,
  dentroDelMes,
  esTareaDeActividad,
  inicioDelPeriodo,
  puedeEditarPlan,
  validarActividad,
} from '@/lib/planes';
import { notify } from '@/store/uiStore';
import type { CalPlan, CalPlanItem } from '@/types/domain';
import { CamposDeArea } from './CamposDeArea';

interface Props {
  open: boolean;
  onClose: () => void;
  plan: CalPlan;
  /** null = actividad nueva. */
  actividad: CalPlanItem | null;
  /** Día en el que se pulsó (para una actividad nueva). */
  dia?: Date;
}

/**
 * Una actividad del calendario: título, texto, inicio, fin y, en las áreas que las tienen, sus opciones (`lib/camposActividad.ts`).
 * En Diseño y Sistemas se elige además si llega como tarea al tablero o solo como fecha del Calendario. Solo se edita mientras el
 * calendario está en espera.
 */
export function ActividadModal({ open, onClose, plan, actividad, dia }: Props) {
  const crear = useCrearActividad();
  const actualizar = useActualizarActividad();
  const borrar = useBorrarActividad();
  const { data: profiles = [] } = useProfiles();
  const { data: apps = [] } = useSysApps(open && plan.area === 'SISTEMAS');
  const formulario = FORMULARIO_POR_AREA[plan.area];
  const conTablero = usePlanesCreanTareas(open && areaConTablero(plan.area)).data === true && areaConTablero(plan.area);
  const [esTarea, setEsTarea] = useState(true);
  const [opciones, setOpciones] = useState<BorradorDetalles>(() => borradorDe(plan.area, detallesIniciales(plan.area)));
  const [titulo, setTitulo] = useState('');
  const [detalle, setDetalle] = useState('');
  const [inicio, setInicio] = useState('');
  const [fin, setFin] = useState('');
  const [error, setError] = useState<string>();
  const [confirmar, setConfirmar] = useState(false);

  const editando = !!actividad;
  const soloLectura = !puedeEditarPlan(plan);
  const dis = soloLectura ? { disabled: true } : {};

  useEffect(() => {
    if (!open) return;
    setError(undefined);
    setOpciones(borradorDe(plan.area, { ...detallesIniciales(plan.area), ...sanearDetalles(plan.area, actividad?.detalles) }));
    if (actividad) {
      setTitulo(actividad.titulo);
      setDetalle(actividad.descripcion ?? '');
      setInicio(toDateTimeInput(actividad.fecha_inicio));
      setFin(toDateTimeInput(actividad.fecha_fin));
      setEsTarea(esTareaDeActividad(plan.area, actividad));
    } else {
      const s = dia ? new Date(dia) : inicioDelPeriodo(plan.periodo);
      s.setHours(9, 0, 0, 0);
      setTitulo('');
      setDetalle('');
      setInicio(toDateTimeInput(s));
      // En un área con tablero la actividad vence al terminar: arranca ocupando la jornada (9:00 a 18:00).
      setFin(toDateTimeInput(new Date(s.getTime() + (areaConTablero(plan.area) ? 9 : 1) * 3_600_000)));
      setEsTarea(true);
    }
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, actividad?.id]);

  /** Mover el inicio arrastra el fin (se conserva la duración), como en cualquier agenda. */
  function cambiarInicio(nuevo: string) {
    const antes = inicio ? Date.parse(inicio) : NaN;
    const despues = nuevo ? Date.parse(nuevo) : NaN;
    const finActual = fin ? Date.parse(fin) : NaN;
    setInicio(nuevo);
    if (!Number.isNaN(antes) && !Number.isNaN(despues) && !Number.isNaN(finActual) && finActual > antes) {
      setFin(toDateTimeInput(new Date(despues + (finActual - antes))));
    }
    setError(undefined);
  }

  async function guardar() {
    const tecleado = detallesDeBorrador(plan.area, opciones);
    const errorOpciones = validarDetalles(plan.area, tecleado);
    const entrada = {
      titulo,
      descripcion: detalle.trim() || null,
      fecha_inicio: inicio ? new Date(inicio).toISOString() : '',
      fecha_fin: fin ? new Date(fin).toISOString() : '',
      detalles: sanearDetalles(plan.area, tecleado),
      ...(conTablero ? { es_tarea: esTarea } : {}),
    };
    const err = validarActividad(entrada) ?? errorOpciones;
    if (err) return setError(err);
    // La base no limita las fechas; la pantalla sí: el calendario es de UN mes.
    if (!dentroDelMes(plan.periodo, entrada.fecha_inicio)) {
      return setError(`Este calendario es de ${fmtMonthYear(inicioDelPeriodo(plan.periodo))}: la actividad debe empezar dentro de ese mes.`);
    }
    try {
      if (actividad) await actualizar.mutateAsync({ id: actividad.id, patch: entrada });
      else await crear.mutateAsync({ plan_id: plan.id, ...entrada });
      notify(actividad ? 'Actividad actualizada.' : 'Actividad agregada.', 'success');
      onClose();
    } catch {
      /* el aviso de error ya lo muestra el hook */
    }
  }

  async function eliminar() {
    if (!actividad) return;
    try {
      await borrar.mutateAsync(actividad.id);
      notify('Actividad eliminada.', 'success');
      setConfirmar(false);
      onClose();
    } catch {
      setConfirmar(false);
    }
  }

  const campoDetalle = (
    <Textarea
      id="act-detalle"
      label={`${formulario?.detalleEtiqueta ?? 'Detalle'} (opcional)`}
      value={detalle}
      onChange={(e) => setDetalle(e.target.value)}
      maxLength={ACTIVIDAD_DESCRIPCION_MAX}
      rows={4}
      placeholder={formulario?.detallePlaceholder ?? 'Qué hay que hacer, con qué formato, a quién se entrega…'}
      {...dis}
    />
  );

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={`${soloLectura ? 'Actividad' : editando ? 'Editar actividad' : 'Nueva actividad'}${formulario ? ` · ${AREA_PLAN_LABEL[plan.area]}` : ''}`}
        size={formulario ? 'lg' : undefined}
        footer={
          <>
            {editando && !soloLectura && (
              <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmar(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              {soloLectura ? 'Cerrar' : 'Cancelar'}
            </Button>
            {!soloLectura && (
              <Button loading={crear.isPending || actualizar.isPending} onClick={() => void guardar()}>
                {editando ? 'Guardar cambios' : 'Agregar actividad'}
              </Button>
            )}
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          {soloLectura && (
            <p className="rounded-md border border-line bg-surface-base/50 px-3 py-2 text-xs leading-snug text-ink-muted">
              Este calendario ya no está en espera, así que no se edita. Para cambiarlo, quita la programación o retíralo del Calendario.
            </p>
          )}
          <Input
            id="act-titulo"
            label="Actividad"
            value={titulo}
            onChange={(e) => {
              setTitulo(e.target.value);
              setError(undefined);
            }}
            maxLength={ACTIVIDAD_TITULO_MAX}
            autoFocus={!soloLectura}
            placeholder={formulario?.tituloPlaceholder ?? 'Ej.: Entrega de banners de Navidad'}
            {...dis}
          />
          {conTablero && (
            <fieldset>
              <legend className="eyebrow mb-1.5">¿Qué es?</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    [true, SquareCheckBig, 'Tarea', `Entra al tablero de ${AREA_PLAN_LABEL[plan.area]}. Vence cuando termina y solo tú cambias la fecha.`],
                    [false, CalendarDays, 'Solo fecha', 'Se ve en el Calendario del área, sin poder moverla (reuniones, avisos).'],
                  ] as const
                ).map(([valor, Icono, nombre, ayuda]) => (
                  <button
                    key={nombre}
                    type="button"
                    aria-pressed={esTarea === valor}
                    disabled={soloLectura}
                    onClick={() => setEsTarea(valor)}
                    className={`rounded-md border px-3 py-2.5 text-left transition-colors disabled:cursor-default ${
                      esTarea === valor ? 'border-accent/60 bg-accent/10' : 'border-line enabled:hover:border-line-strong'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-[13px] font-semibold text-ink-primary">
                      <Icono className="h-3.5 w-3.5" aria-hidden /> {nombre}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-ink-muted">{ayuda}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {formulario && campoDetalle}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input id="act-ini" type="datetime-local" label="Empieza" value={inicio} onChange={(e) => cambiarInicio(e.target.value)} {...dis} />
            <Input
              id="act-fin"
              type="datetime-local"
              label="Termina"
              value={fin}
              onChange={(e) => {
                setFin(e.target.value);
                setError(undefined);
              }}
              {...dis}
            />
          </div>
          {formulario ? (
            <CamposDeArea
              area={plan.area}
              borrador={opciones}
              onChange={(s) => {
                setOpciones(s);
                setError(undefined);
              }}
              profiles={profiles}
              apps={apps}
              readOnly={soloLectura}
            />
          ) : (
            campoDetalle
          )}
          {formulario?.aviso && (
            <p className="rounded-md border border-line bg-surface-base/50 px-3 py-2 text-xs leading-snug text-ink-muted">{formulario.aviso}</p>
          )}
          {error && (
            <p role="alert" className="text-[12.5px] text-danger">
              {error}
            </p>
          )}
          {/* Enter dentro de un campo envía el formulario. */}
          <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
        </form>
      </Modal>
      <ConfirmModal
        open={confirmar}
        title="Eliminar la actividad"
        message={`Se quitará «${actividad?.titulo ?? ''}» de este calendario.${conTablero ? ' Si ya había llegado como tarea al tablero, esa tarea no se borra.' : ' Aún no se ha enviado a nadie.'}`}
        loading={borrar.isPending}
        onConfirm={() => void eliminar()}
        onClose={() => setConfirmar(false)}
      />
    </>
  );
}
