import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Megaphone, SquareCheckBig, Trash2, type LucideIcon, Clapperboard } from 'lucide-react';
import { Button, ConfirmModal, Input, Modal, Textarea } from '@/components/ui';
import { useProfiles, useSysApps } from '@/hooks/useHub';
import { useActualizarActividad, useBorrarActividad, useCrearActividad, usePlanesCreanPublicaciones, usePlanesCreanTareas } from '@/hooks/usePlanes';
import {
  borradorDe,
  detallesDeBorrador,
  detallesIniciales,
  FORMULARIO_POR_AREA,
  sanearDetalles,
  validarDetalles,
  type BorradorDetalles,
} from '@/lib/camposActividad';
import {
  ajustarEntrega,
  horariosDelArea,
  choqueDe,
  disponibilidad,
  horasSugeridas,
  nombreDelDia,
  personasDelArea,
  primerNombre,
  quienesCuentan,
  textoChoque,
} from '@/lib/disponibilidad';
import { fmtMonthYear, toDateInput, toDateTimeInput } from '@/lib/format';
import { ciudadDeZona, fechaLocal, horaLocal, zonaDelNavegador } from '@/lib/jornada';
import {
  ACTIVIDAD_DESCRIPCION_MAX,
  ACTIVIDAD_TITULO_MAX,
  AREA_PLAN_LABEL,
  areaConTablero,
  areaCreaPublicaciones,
  dentroDelMes,
  inicioDelPeriodo,
  llegaComoElemento,
  puedeEditarPlan,
  validarActividad,
} from '@/lib/planes';
import { notify } from '@/store/uiStore';
import type { CalPlan, CalPlanItem, WorkSchedule } from '@/types/domain';
import { CamposDeArea } from './CamposDeArea';

interface Props {
  open: boolean;
  onClose: () => void;
  plan: CalPlan;
  /** null = actividad nueva. */
  actividad: CalPlanItem | null;
  /** Día en el que se pulsó (para una actividad nueva). */
  dia?: Date;
  /** Horarios del equipo: con ellos arrancan las horas y se avisa lo que choca. */
  horarios: WorkSchedule[];
  /** Persona cuyo horario se está mirando: una actividad nueva ya sale a su nombre. */
  paraQuien?: string;
}

/**
 * Una actividad del calendario: título, texto, inicio, fin y, en las áreas que las tienen, sus opciones (`lib/camposActividad.ts`).
 * En Diseño y Sistemas se elige además si llega como tarea al tablero o solo como fecha del Calendario; en Redes, si llega como
 * publicación (en «Idea») o solo como fecha. Solo se edita mientras el calendario está en espera.
 */
export function ActividadModal({ open, onClose, plan, actividad, dia, horarios: todosLosHorarios, paraQuien }: Props) {
  // Solo las horas de esta área: quien lleva varias tiene el resto ocupado con otro trabajo.
  const horarios = useMemo(() => horariosDelArea(todosLosHorarios, plan.area), [todosLosHorarios, plan.area]);
  const crear = useCrearActividad();
  const actualizar = useActualizarActividad();
  const borrar = useBorrarActividad();
  const { data: profiles = [] } = useProfiles();
  const { data: apps = [] } = useSysApps(open && plan.area === 'SISTEMAS');
  const formulario = FORMULARIO_POR_AREA[plan.area];
  const conTablero = usePlanesCreanTareas(open && areaConTablero(plan.area)).data === true && areaConTablero(plan.area);
  const conPubs = usePlanesCreanPublicaciones(open && areaCreaPublicaciones(plan.area)).data === true && areaCreaPublicaciones(plan.area);
  /** Con «¿Qué es?»: llega como algo propio del área (tarea o publicación) o solo como fecha. */
  const conElemento = conTablero || conPubs;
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
    const nueva = !actividad && paraQuien ? sanearDetalles(plan.area, { responsable_id: paraQuien }) : {};
    setOpciones(borradorDe(plan.area, { ...detallesIniciales(plan.area), ...nueva, ...sanearDetalles(plan.area, actividad?.detalles) }));
    if (actividad) {
      setTitulo(actividad.titulo);
      setDetalle(actividad.descripcion ?? '');
      setInicio(toDateTimeInput(actividad.fecha_inicio));
      setFin(toDateTimeInput(actividad.fecha_fin));
      setEsTarea(llegaComoElemento(plan.area, actividad));
    } else {
      const s = dia ? new Date(dia) : inicioDelPeriodo(plan.periodo);
      s.setHours(9, 0, 0, 0);
      setTitulo('');
      setDetalle('');
      // Con horario, arranca en sus horas. Sin él: en un área con tablero vence al terminar, así que ocupa la jornada (9:00 a 18:00).
      const ids = quienesCuentan(paraQuien, personasDelArea(profiles, plan.area));
      const suyas = horasSugeridas(horarios, ids, s, areaConTablero(plan.area));
      setInicio(toDateTimeInput(suyas?.inicio ?? s));
      setFin(toDateTimeInput(suyas?.fin ?? new Date(s.getTime() + (areaConTablero(plan.area) ? 9 : 1) * 3_600_000)));
      // En un día que no se trabaja no se pone una tarea: queda como «solo fecha».
      setEsTarea(disponibilidad(horarios, ids, toDateInput(s)).estado !== 'LIBRE');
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

  // ── El horario: lo que choca y cómo lo ve la otra persona ──
  const equipo = personasDelArea(profiles, plan.area);
  const responsableId = opciones.valores.responsable_id ?? '';
  const ids = quienesCuentan(responsableId, equipo);
  const horas = inicio && fin ? { inicio: new Date(inicio), fin: new Date(fin) } : null;
  const entrega = conTablero && esTarea;
  const choque = horas && (!conTablero || esTarea) ? choqueDe(horarios, ids, horas, entrega) : null;
  const textoDelChoque = horas && choque ? textoChoque(horarios, ids, profiles, horas, choque) : null;
  /** Una tarea no se pone en un día que no se trabaja. */
  const diaVetado = entrega && choque?.tipo === 'DIA';
  const ajuste = horas && choque?.tipo === 'HORA' ? ajustarEntrega(horarios, ids, horas) : null;
  const unica = ids.length === 1 ? profiles.find((p) => p.id === ids[0]) : undefined;
  const suDia = horas && !Number.isNaN(horas.inicio.getTime()) ? disponibilidad(horarios, ids, toDateInput(horas.inicio)) : null;
  const zonaSuya = suDia?.turnos.length === 1 ? suDia.turnos[0].zona : '';
  const enSuHora = (d: Date) => `${nombreDelDia(fechaLocal(d.getTime(), zonaSuya))}, ${horaLocal(d.getTime(), zonaSuya)}`;
  const comoLoVe =
    unica && zonaSuya && zonaSuya !== zonaDelNavegador() && horas && !Number.isNaN(horas.fin.getTime())
      ? `Para ${primerNombre(unica.nombre)} (${ciudadDeZona(zonaSuya)}): empieza ${enSuHora(horas.inicio)} · ${entrega ? 'vence' : 'termina'} ${enSuHora(horas.fin)}.`
      : null;
  const soloFechaPorLibre = !soloLectura && conTablero && !esTarea && suDia?.estado === 'LIBRE';

  /** Lo que ya estaba guardado se puede seguir editando aunque choque; se frena al ponerlo o moverlo. */
  const cambiaCuando =
    !actividad ||
    inicio !== toDateTimeInput(actividad.fecha_inicio) ||
    fin !== toDateTimeInput(actividad.fecha_fin) ||
    responsableId !== (actividad.detalles?.responsable_id ?? '') ||
    esTarea !== llegaComoElemento(plan.area, actividad);

  async function guardar() {
    const tecleado = detallesDeBorrador(plan.area, opciones);
    const errorOpciones = validarDetalles(plan.area, tecleado);
    const entrada = {
      titulo,
      descripcion: detalle.trim() || null,
      fecha_inicio: inicio ? new Date(inicio).toISOString() : '',
      fecha_fin: fin ? new Date(fin).toISOString() : '',
      detalles: sanearDetalles(plan.area, tecleado),
      ...(conElemento ? { es_tarea: esTarea } : {}),
    };
    const err = validarActividad(entrada) ?? errorOpciones;
    if (err) return setError(err);
    if (diaVetado && cambiaCuando) {
      // El porqué está junto a las fechas: se trae a la vista (el formulario es largo).
      document.getElementById('act-horario')?.scrollIntoView({ block: 'center' });
      return setError('No se guardó: ese día no se trabaja.');
    }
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

  const opcionesDeQueEs: ReadonlyArray<readonly [boolean, LucideIcon, string, string]> = [
    conPubs
      ? [true, Megaphone, 'Publicación', 'Se crea en Redes como «Idea», con su copy, redes y fecha de publicación. Redes la trabaja desde ahí.']
      : plan.area === 'AUDIOVISUAL'
        ? [true, Clapperboard, 'Video', 'Entra al tablero de Audiovisual en «Guion». Vence cuando termina y solo tú cambias la fecha.']
        : [true, SquareCheckBig, 'Tarea', `Entra al tablero de ${AREA_PLAN_LABEL[plan.area]}. Vence cuando termina y solo tú cambias la fecha.`],
    [false, CalendarDays, 'Solo fecha', 'Se ve en el Calendario del área, sin poder moverla (reuniones, avisos).'],
  ];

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
          {conElemento && (
            <fieldset>
              <legend className="eyebrow mb-1.5">¿Qué es?</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {opcionesDeQueEs.map(([valor, Icono, nombre, ayuda]) => (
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
          {(comoLoVe || textoDelChoque || soloFechaPorLibre) && (
            <div
              id="act-horario"
              className={`space-y-1 rounded-md border px-3 py-2 text-[12.5px] leading-snug ${
                textoDelChoque ? 'border-warning/40 bg-warning/10 text-ink-primary' : 'border-line bg-surface-base/50 text-ink-secondary'
              }`}
            >
              {textoDelChoque && (
                <p role="alert">
                  {textoDelChoque}
                  {diaVetado && ' Elige otro día o márcalo como «Solo fecha».'}
                </p>
              )}
              {soloFechaPorLibre && horas && (
                <p>
                  {unica ? `${primerNombre(unica.nombre)} no trabaja` : 'Nadie del área trabaja'} el {nombreDelDia(toDateInput(horas.inicio))}: ahí solo va una fecha. Para ponerle una tarea, elige otro día.
                </p>
              )}
              {comoLoVe && !textoDelChoque && !soloFechaPorLibre && <p>{comoLoVe}</p>}
              {ajuste && !soloLectura && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setInicio(toDateTimeInput(ajuste.inicio));
                    setFin(toDateTimeInput(ajuste.fin));
                    setError(undefined);
                  }}
                >
                  Usar su horario
                </Button>
              )}
            </div>
          )}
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
        message={`Se quitará «${actividad?.titulo ?? ''}» de este calendario.${conPubs ? ' Si ya había llegado como publicación a Redes, esa publicación no se borra.' : conTablero ? (plan.area === 'AUDIOVISUAL' ? ' Si ya había llegado como video al tablero, ese video no se borra.' : ' Si ya había llegado como tarea al tablero, esa tarea no se borra.') : ' Aún no se ha enviado a nadie.'}`}
        loading={borrar.isPending}
        onConfirm={() => void eliminar()}
        onClose={() => setConfirmar(false)}
      />
    </>
  );
}
