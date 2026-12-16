import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarClock, CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, ConfirmModal, Modal, Spinner } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { itemsOnDay, type CalItem } from '@/features/calendario/calendarModel';
import { MonthView, type MarcaDia } from '@/features/calendario/MonthView';
import { ActividadModal } from '@/features/preparacion/ActividadModal';
import { EnvioModal, type ModoEnvio } from '@/features/preparacion/EnvioModal';
import { HorarioDelArea, type ActividadQueChoca } from '@/features/preparacion/HorarioDelArea';
import { capasVisibles, guardarCapas, itemsDeCapas, leerCapas } from '@/features/preparacion/modelo';
import { PlanCabecera } from '@/features/preparacion/PlanCabecera';
import { PlanFormModal } from '@/features/preparacion/PlanFormModal';
import { PlanesLista } from '@/features/preparacion/PlanesLista';
import { useHorarios, usePosts, useTasks } from '@/hooks/useHub';
import {
  useActualizarActividad,
  useBorrarPlan,
  usePlanes,
  usePlanesCreanPublicaciones,
  usePlanesCreanTareas,
  usePlanesDisponible,
  usePlanItems,
  useQuitarProgramacion,
  useRetirarPlan,
} from '@/hooks/usePlanes';
import {
  ajustarEntrega,
  choqueDeActividad,
  disponibilidad,
  personasDelArea,
  primerNombre,
  quienesCuentan,
  textoChoque,
  horariosDelArea,
} from '@/lib/disponibilidad';
import { addDays, fmtMonthYear, fmtTime, fmtWeekdayLong, startOfDay, toDateInput } from '@/lib/format';
import { horaLocal, zonaDelNavegador } from '@/lib/jornada';
import {
  actividadesDe,
  AREA_PLAN_LABEL,
  dentroDelMes,
  elementoDeArea,
  inicioDelPeriodo,
  llegaComoElemento,
  periodoDe,
  puedeEditarPlan,
  resumenPlan,
  TABLERO_DE_AREA,
  textoActividades,
  textoElementos,
} from '@/lib/planes';
import { PLAN_COLOR_STYLE } from '@/lib/styles';
import { notify } from '@/store/uiStore';
import type { CalPlan, CalPlanItem, Profile } from '@/types/domain';

interface Props {
  perfiles: Profile[];
  yo: Profile | null;
}

/** «9–17» o «9:30–18:30»: lo que cabe en una celda del mes. */
const rangoCorto = (inicio: string, fin: string) => [inicio, fin].map((h) => h.replace(/^0/, '').replace(/:00$/, '')).join('–');

/**
 * «Mi espacio → Preparación» (solo Dirección General): el taller donde se arma, en privado, el calendario del mes de cada área.
 * Se deja en espera, se envía ya o se programa; al enviar, en Diseño y Sistemas las tareas entran a su tablero y las fechas al
 * Calendario (en las demás áreas todo va al Calendario) y se avisa. Con varios calendarios de un área (o de varias) se superponen con
 * el ojo de cada uno. Reglas: `lib/planes.ts`.
 */
export function PreparacionTab({ perfiles, yo }: Props) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const okQ = usePlanesDisponible();
  const habilitado = okQ.data === true;
  const planesQ = usePlanes(habilitado);
  const itemsQ = usePlanItems(habilitado);
  const quitar = useQuitarProgramacion();
  const borrar = useBorrarPlan();
  const retirar = useRetirarPlan();
  const actualizar = useActualizarActividad();
  const horariosQ = useHorarios(habilitado);

  const planes = useMemo(() => planesQ.data ?? [], [planesQ.data]);
  const actividades = useMemo(() => itemsQ.data ?? [], [itemsQ.data]);

  const planParam = params.get('plan');
  const activo = useMemo(() => planes.find((p) => p.id === planParam) ?? planes.find((p) => p.estado !== 'ENVIADO') ?? planes[0] ?? null, [planes, planParam]);

  // Solo los horarios del área del calendario abierto: quien lleva varias áreas tiene otras horas ocupadas con otro trabajo.
  const horarios = useMemo(() => (activo ? horariosDelArea(horariosQ.data ?? [], activo.area) : (horariosQ.data ?? [])), [horariosQ.data, activo]);

  // En Diseño y Sistemas (con la 0013) las actividades marcadas como tarea van al tablero del área.
  const areaTablero = activo ? TABLERO_DE_AREA[activo.area] : undefined;
  const creaTareas = usePlanesCreanTareas(habilitado).data === true && !!areaTablero;
  const tareasQ = useTasks(areaTablero, creaTareas);
  // En Redes (con la 0020) las actividades marcadas como publicación se crean en Redes, en «Idea».
  const creaPubs = usePlanesCreanPublicaciones(habilitado && activo?.area === 'REDES').data === true && activo?.area === 'REDES';
  const postsQ = usePosts(creaPubs);

  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [encendidos, setEncendidos] = useState<string[]>(() => leerCapas(yo?.id));
  const [mostrarEnviados, setMostrarEnviados] = useState(false);
  const [planModal, setPlanModal] = useState<{ plan: CalPlan | null } | null>(null);
  const [actModal, setActModal] = useState<{ planId: string; actividad: CalPlanItem | null; dia?: Date } | null>(null);
  const [envio, setEnvio] = useState<ModoEnvio | null>(null);
  const [confirmar, setConfirmar] = useState<'borrar' | 'retirar' | null>(null);
  const [diaAbierto, setDiaAbierto] = useState<Date | null>(null);
  /** Con varias personas en el área, de quién se mira el horario (vacío = todo el equipo). */
  const [persona, setPersona] = useState('');
  const [ajustar, setAjustar] = useState(false);
  const [ajustando, setAjustando] = useState(false);

  // Cada persona recuerda qué calendarios tenía encendidos (viven en el navegador).
  useEffect(() => setEncendidos(leerCapas(yo?.id)), [yo?.id]);

  // Al cambiar de calendario, el mes salta al suyo.
  useEffect(() => {
    if (activo) setAnchor(inicioDelPeriodo(activo.periodo));
    // solo al cambiar de calendario, no cuando se vuelve a leer la lista
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo?.id]);

  const elegir = useCallback(
    (id: string) => {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.set('plan', id);
          return n;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // El calendario abierto queda fijado en la URL: así, al enviarlo (deja de ser «el primero sin enviar») la pantalla no salta a otro.
  useEffect(() => {
    if (!planParam && activo) elegir(activo.id);
  }, [planParam, activo, elegir]);

  // Un enlace a un calendario que ya no existe se limpia solo.
  useEffect(() => {
    if (!planParam || !habilitado || planesQ.isLoading) return;
    if (!planes.some((p) => p.id === planParam)) {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.delete('plan');
          return n;
        },
        { replace: true },
      );
    }
  }, [planParam, habilitado, planesQ.isLoading, planes, setParams]);

  const alternar = useCallback(
    (id: string) => {
      setEncendidos((actual) => {
        const siguiente = actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id];
        guardarCapas(yo?.id, siguiente);
        return siguiente;
      });
    },
    [yo?.id],
  );

  const conteo = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of actividades) m.set(a.plan_id, (m.get(a.plan_id) ?? 0) + 1);
    return m;
  }, [actividades]);
  const visibles = useMemo(() => capasVisibles(planes, encendidos, activo?.id ?? null), [planes, encendidos, activo?.id]);
  const items = useMemo(() => itemsDeCapas(planes, actividades, visibles), [planes, actividades, visibles]);
  const actividadPorId = useMemo(() => new Map(actividades.map((a) => [a.id, a])), [actividades]);

  if (okQ.isLoading || (habilitado && (planesQ.isLoading || itemsQ.isLoading))) {
    return (
      <div className="grid place-items-center py-24 text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (!habilitado) {
    return (
      <EmptyState
        icon={<CalendarClock className="h-5 w-5" />}
        title="Preparación aún no está activa"
        hint="Falta aplicar la migración 0011 (calendarios en preparación) en la base de datos. En cuanto se aplique, esta pestaña se enciende sola."
      />
    );
  }

  const ahora = new Date();
  const periodoInicial = periodoDe(activo ? inicioDelPeriodo(activo.periodo) : new Date());
  const delActivo = activo ? actividadesDe(actividades, activo.id) : [];
  const resumen = resumenPlan(delActivo);
  const editable = !!activo && puedeEditarPlan(activo);
  // Lo que este calendario ya tiene vivo en el área: tareas en el tablero o publicaciones en Redes (y cuáles ya se empezaron).
  const enTablero: { plan_item_id: string | null | undefined; empezado: boolean }[] = !activo
    ? []
    : creaTareas
      ? (tareasQ.data ?? []).filter((t) => t.plan_id === activo.id).map((t) => ({ plan_item_id: t.plan_item_id, empezado: t.estado !== 'PENDIENTE' }))
      : creaPubs
        ? (postsQ.data ?? []).filter((p) => p.plan_id === activo.id).map((p) => ({ plan_item_id: p.plan_item_id, empezado: p.estado !== 'IDEA' }))
        : [];
  const conTarea = new Set(enTablero.map((t) => t.plan_item_id));
  const creaElementos = creaTareas || creaPubs;
  const elemento = activo ? elementoDeArea(activo.area) : 'tarea';
  const marcadas = creaElementos && activo ? delActivo.filter((a) => llegaComoElemento(activo.area, a)) : [];
  const yaEnTablero = marcadas.filter((a) => conTarea.has(a.id)).length;
  const tablero = creaElementos
    ? { tareas: marcadas.length, fechas: delActivo.length - marcadas.length, enTablero: enTablero.length, avanzadas: enTablero.filter((t) => t.empezado).length, elemento }
    : null;
  const equipo = activo ? personasDelArea(perfiles, activo.area) : [];
  const personas = equipo.length;
  const actPlan = actModal ? planes.find((p) => p.id === actModal.planId) ?? null : null;

  // El horario con el que se arma: lo que se raya en la cuadrícula y lo que choca con él.
  const seleccion = equipo.some((p) => p.id === persona) ? persona : '';
  const mirados = seleccion ? [seleccion] : equipo.map((p) => p.id);
  const miZona = zonaDelNavegador();
  const choques: (ActividadQueChoca & { ajuste: { fecha_inicio: string; fecha_fin: string } | null })[] =
    !activo || activo.estado === 'ENVIADO' || equipo.length === 0
      ? []
      : delActivo
          .filter((a) => !conTarea.has(a.id))
          .flatMap((a) => {
            const choque = choqueDeActividad(horarios, equipo, a, creaTareas);
            if (!choque) return [];
            const ids = quienesCuentan(a.detalles?.responsable_id, equipo);
            const horas = { inicio: new Date(a.fecha_inicio), fin: new Date(a.fecha_fin) };
            const nuevas = choque.tipo === 'HORA' && editable ? ajustarEntrega(horarios, ids, horas) : null;
            return [
              {
                id: a.id,
                titulo: a.titulo,
                texto: textoChoque(horarios, ids, perfiles, horas, choque),
                ajuste: nuevas ? { fecha_inicio: nuevas.inicio.toISOString(), fecha_fin: nuevas.fin.toISOString() } : null,
              },
            ];
          });
  const ajustables = choques.filter((c) => c.ajuste);
  const avisoPorId = new Map(choques.map((c) => [c.id, c.texto]));
  const itemsConAviso = items.map((it) => (avisoPorId.has(it.refId) ? { ...it, aviso: avisoPorId.get(it.refId) } : it));

  function marcaDe(dia: Date): MarcaDia | null {
    if (mirados.length === 0) return null;
    const d = disponibilidad(horarios, mirados, toDateInput(dia));
    if (d.estado === 'SIN_HORARIO') return null;
    if (d.estado === 'LIBRE') return { libre: true, lineas: ['No trabaja'] };
    // Todo el equipo: solo se anota quién falta (si trabajan todos, no hay nada que decir).
    if (mirados.length > 1) {
      const faltan = d.turnos.filter((t) => t.estado === 'LIBRE').map((t) => primerNombre(equipo.find((p) => p.id === t.userId)?.nombre ?? ''));
      return faltan.length > 0 ? { libre: false, lineas: [`Libre: ${faltan.join(', ')}`] } : null;
    }
    const t = d.turnos.find((x) => x.estado === 'TRABAJA')!;
    const alla = rangoCorto(t.inicio, t.fin);
    const aqui = rangoCorto(horaLocal(t.desde, miZona), horaLocal(t.hasta, miZona));
    return { libre: false, lineas: alla === aqui ? [alla] : [`Allá ${alla}`, `Aquí ${aqui}`] };
  }

  async function ajustarHoras() {
    setAjustando(true);
    try {
      for (const c of ajustables) await actualizar.mutateAsync({ id: c.id, patch: c.ajuste! });
      notify(ajustables.length === 1 ? 'Hora ajustada.' : `Horas ajustadas en ${ajustables.length} tareas.`, 'success');
    } catch {
      /* el aviso de error ya lo muestra el hook */
    } finally {
      setAjustando(false);
      setAjustar(false);
    }
  }

  function verActividad(id: string) {
    const a = actividadPorId.get(id);
    if (a) setActModal({ planId: a.plan_id, actividad: a });
  }

  /** Para «+ Actividad» sin elegir día: hoy (o el primer día del mes del calendario), saltando los que no se trabajan. */
  function diaPorDefecto(plan: CalPlan): Date {
    const hoy = startOfDay(new Date());
    const base = dentroDelMes(plan.periodo, hoy) ? hoy : inicioDelPeriodo(plan.periodo);
    for (let d = base; dentroDelMes(plan.periodo, d); d = addDays(d, 1)) {
      if (disponibilidad(horarios, mirados, toDateInput(d)).estado !== 'LIBRE') return d;
    }
    return base;
  }

  function mover(dir: -1 | 1) {
    setAnchor((a) => new Date(a.getFullYear(), a.getMonth() + dir, 1));
  }

  function abrirItem(item: CalItem) {
    const a = actividadPorId.get(item.refId);
    if (!a) return;
    // Pulsar una actividad de otro calendario superpuesto lo vuelve el calendario abierto.
    if (a.plan_id !== activo?.id) elegir(a.plan_id);
    setActModal({ planId: a.plan_id, actividad: a });
  }

  function nuevaEnDia(dia: Date) {
    if (!activo || !puedeEditarPlan(activo)) return;
    if (!dentroDelMes(activo.periodo, dia)) {
      notify(`Este calendario es de ${fmtMonthYear(inicioDelPeriodo(activo.periodo))}: elige un día de ese mes.`, 'info');
      return;
    }
    setActModal({ planId: activo.id, actividad: null, dia });
  }

  async function quitarProgramacion() {
    if (!activo) return;
    try {
      await quitar.mutateAsync(activo.id);
      notify('Programación quitada: el calendario volvió a «en espera».', 'success');
    } catch {
      /* el aviso de error ya lo muestra el hook */
    }
  }

  async function eliminar() {
    if (!activo) return;
    try {
      await borrar.mutateAsync(activo.id);
      notify('Calendario eliminado.', 'success');
      setConfirmar(null);
    } catch {
      setConfirmar(null);
    }
  }

  async function retirarDelCalendario() {
    if (!activo) return;
    try {
      const n = await retirar.mutateAsync(activo.id);
      const quedan = tablero?.avanzadas ?? 0;
      const donde = elemento === 'publicacion' ? 'En Redes' : 'En el tablero';
      const empezadas = { publicacion: 'ya trabajada', tarea: 'ya empezada', video: 'ya empezado' }[elemento];
      const ya = `${quedan === 1 ? 'queda' : 'quedan'} ${textoElementos(quedan, elemento)} ${empezadas}${quedan === 1 ? '' : 's'}`;
      notify(`Retirado: ${n === 1 ? 'se quitó' : 'se quitaron'} ${textoActividades(n)}. El calendario volvió a «en espera».${quedan > 0 ? ` ${donde} ${ya}.` : ''}`, 'success');
      setConfirmar(null);
    } catch {
      setConfirmar(null);
    }
  }

  const borrarMensaje = activo
    ? `Se borrará «${activo.nombre}»${resumen.total > 0 ? ` con ${textoActividades(resumen.total)}` : ''}.${activo.estado === 'PROGRAMADO' ? ' También se cancela su envío programado.' : ''}${
        enTablero.length === 0
          ? ' Aún no se envió a nadie.'
          : elemento === 'publicacion'
            ? enTablero.length === 1
              ? ' La publicación que ya está en Redes no se borra.'
              : ` Las ${enTablero.length} publicaciones que ya están en Redes no se borran.`
            : enTablero.length === 1
              ? ` ${elemento === 'video' ? 'El video' : 'La tarea'} que ya está en el tablero no se borra.`
              : ` ${elemento === 'video' ? 'Los' : 'Las'} ${textoElementos(enTablero.length, elemento)} que ya están en el tablero no se borran.`
      }`
    : '';
  const retirarMensaje = !activo
    ? ''
    : tablero && tablero.enTablero > 0 && tablero.elemento === 'publicacion'
      ? `Se quitan del Calendario las fechas y de Redes las publicaciones que sigan en «Idea», sin diseño pedido ni enlazado.${
          tablero.avanzadas > 0 ? ` ${tablero.avanzadas === 1 ? '1 publicación ya la trabajó Redes y se queda' : `${tablero.avanzadas} publicaciones ya las trabajó Redes y se quedan`}.` : ''
        } También se retira el aviso. «${activo.nombre}» vuelve a «en espera» para corregirlo y volver a enviarlo.`
      : tablero && tablero.enTablero > 0 && tablero.elemento === 'video'
      ? `Se quitan del Calendario las fechas y del tablero los videos que sigan en «Guion», sin guion escrito, material ni comentarios.${
          tablero.avanzadas > 0 ? ` ${tablero.avanzadas === 1 ? '1 video ya está en marcha y se queda' : `${tablero.avanzadas} videos ya están en marcha y se quedan`}.` : ''
        } También se retira el aviso. «${activo.nombre}» vuelve a «en espera» para corregirlo y volver a enviarlo.`
      : tablero && tablero.enTablero > 0
      ? `Se quitan del Calendario las fechas y del tablero las tareas que sigan en «Pendiente» y sin comentarios.${
          tablero.avanzadas > 0 ? ` ${tablero.avanzadas === 1 ? '1 tarea ya está en marcha y se queda' : `${tablero.avanzadas} tareas ya están en marcha y se quedan`}.` : ''
        } También se retira el aviso. «${activo.nombre}» vuelve a «en espera» para corregirlo y volver a enviarlo.`
      : `Se quitarán ${textoActividades(resumen.total)} del Calendario de ${AREA_PLAN_LABEL[activo.area]} y se retirarán sus avisos. «${activo.nombre}» vuelve a «en espera» para corregirlo y volver a enviarlo.`;

  return (
    <>
      {planes.length === 0 ? (
        <EmptyState
          icon={<CalendarPlus className="h-5 w-5" />}
          title="Arma el calendario de un área"
          hint="Crea un calendario para Diseño, Audiovisual, Redes, Marketing, RR. HH., Ventas, Sistemas o SEO, ponle las actividades del mes y déjalo en espera. Cuando quieras, lo envías (ya o con fecha) y el área lo recibe con un aviso: en Diseño, Audiovisual, Sistemas y SEO las tareas entran a su tablero y, en Redes, las publicaciones se crean en «Idea»."
          action={
            <Button onClick={() => setPlanModal({ plan: null })}>
              <CalendarPlus className="h-4 w-4" /> Crear el primer calendario
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="min-w-0">
            <PlanesLista
              planes={planes}
              conteo={conteo}
              activoId={activo?.id ?? null}
              visibles={visibles}
              ahora={ahora}
              mostrarEnviados={mostrarEnviados}
              onMostrarEnviados={setMostrarEnviados}
              onElegir={elegir}
              onAlternar={alternar}
              onNuevo={() => setPlanModal({ plan: null })}
            />
          </aside>

          <div className="min-w-0 space-y-4">
            {activo && (
              <PlanCabecera
                plan={activo}
                resumen={resumen}
                tablero={tablero}
                personas={personas}
                ahora={ahora}
                ocupado={quitar.isPending}
                onNuevaActividad={() => nuevaEnDia(diaPorDefecto(activo))}
                onEnviar={() => setEnvio('ahora')}
                onProgramar={() => setEnvio('programar')}
                onQuitarProgramacion={() => void quitarProgramacion()}
                onEditar={() => setPlanModal({ plan: activo })}
                onEliminar={() => setConfirmar('borrar')}
                onRetirar={() => setConfirmar('retirar')}
                onVerEnCalendario={() => navigate(`/calendario?mes=${activo.periodo}`)}
                onVerTablero={() =>
                  navigate(activo.area === 'SISTEMAS' ? '/sistemas?tab=tareas' : activo.area === 'SEO' ? '/seo?tab=tareas' : activo.area === 'REDES' ? '/redes' : activo.area === 'AUDIOVISUAL' ? '/audiovisual' : '/diseno')
                }
              />
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="secondary" size="sm" onClick={() => setAnchor(activo ? inicioDelPeriodo(activo.periodo) : startOfDay(new Date()))}>
                {activo ? 'Mes del calendario' : 'Hoy'}
              </Button>
              <button onClick={() => mover(-1)} className="rounded-md border border-line-strong p-1.5 text-ink-secondary transition-colors hover:border-accent/45 hover:text-ink-primary" aria-label="Mes anterior">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button onClick={() => mover(1)} className="rounded-md border border-line-strong p-1.5 text-ink-secondary transition-colors hover:border-accent/45 hover:text-ink-primary" aria-label="Mes siguiente">
                <ChevronRight className="h-4 w-4" />
              </button>
              <h3 className="ml-2 min-w-[150px] font-heading text-[17px] font-semibold text-ink-primary">{fmtMonthYear(anchor)}</h3>
              {visibles.size > 1 && <span className="text-xs text-ink-muted">· viendo {visibles.size} calendarios superpuestos</span>}
            </div>

            {activo && equipo.length > 0 && !horariosQ.isLoading && (
              <HorarioDelArea
                personas={equipo}
                horarios={horarios}
                periodo={periodoDe(anchor)}
                seleccion={seleccion}
                onSeleccion={setPersona}
                choques={choques}
                onVer={verActividad}
                ajustables={ajustables.length}
                onAjustar={() => setAjustar(true)}
              />
            )}

            <MonthView
              anchor={anchor}
              items={itemsConAviso}
              canCreate={editable}
              onCreate={nuevaEnDia}
              onOpen={abrirItem}
              onMore={setDiaAbierto}
              minWidth="min-w-[640px]"
              marcaDe={marcaDe}
            />
          </div>
        </div>
      )}

      <PlanFormModal
        open={!!planModal}
        onClose={() => setPlanModal(null)}
        plan={planModal?.plan ?? null}
        planes={planes}
        periodoInicial={periodoInicial}
        onGuardado={(p) => {
          elegir(p.id);
        }}
      />

      {actPlan && (
        <ActividadModal
          open
          onClose={() => setActModal(null)}
          plan={actPlan}
          actividad={actModal?.actividad ?? null}
          dia={actModal?.dia}
          horarios={horarios}
          paraQuien={seleccion}
        />
      )}

      {activo && envio && (
        <EnvioModal
          open
          modo={envio}
          onClose={() => setEnvio(null)}
          plan={activo}
          tareas={marcadas.length - yaEnTablero}
          elemento={elemento}
          fechas={delActivo.length - marcadas.length}
          yaEnTablero={yaEnTablero}
          personas={personas}
          choques={choques}
        />
      )}

      <ConfirmModal
        open={ajustar}
        title="Ajustar las horas al horario"
        message={`Se cambia solo la hora de ${ajustables.length === 1 ? '1 tarea' : `${ajustables.length} tareas`} para que ${ajustables.length === 1 ? 'se entregue' : 'se entreguen'} dentro del horario. Los días, los textos y todo lo demás quedan igual.`}
        confirmLabel="Ajustar horas"
        variant="primary"
        loading={ajustando}
        onConfirm={() => void ajustarHoras()}
        onClose={() => setAjustar(false)}
      />

      <ConfirmModal
        open={confirmar === 'borrar'}
        title="Eliminar el calendario"
        message={borrarMensaje}
        loading={borrar.isPending}
        onConfirm={() => void eliminar()}
        onClose={() => setConfirmar(null)}
      />
      <ConfirmModal
        open={confirmar === 'retirar'}
        title="Retirar el envío"
        message={retirarMensaje}
        confirmLabel="Retirar"
        loading={retirar.isPending}
        onConfirm={() => void retirarDelCalendario()}
        onClose={() => setConfirmar(null)}
      />

      {/* Todo lo de un día («+N más») */}
      <Modal open={!!diaAbierto} onClose={() => setDiaAbierto(null)} title={diaAbierto ? fmtWeekdayLong(diaAbierto) : ''} size="md">
        <ul className="space-y-1.5">
          {diaAbierto &&
            itemsOnDay(items, diaAbierto).map((it) => {
              const plan = planes.find((p) => p.id === actividadPorId.get(it.refId)?.plan_id);
              return (
                <li key={it.key}>
                  <button
                    onClick={() => {
                      setDiaAbierto(null);
                      abrirItem(it);
                    }}
                    className={`flex w-full items-center gap-3 rounded-md border-l-[3px] bg-veil/[0.05] px-3 py-2.5 text-left transition-colors hover:bg-veil/[0.1] ${it.barra ?? ''}`}
                  >
                    <span className="num shrink-0 text-[11px] text-ink-muted">{fmtTime(it.inicio)}</span>
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink-primary">{it.titulo}</span>
                    {plan && (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-ink-muted">
                        <span className={`h-2 w-2 rounded-full ${PLAN_COLOR_STYLE[plan.color % PLAN_COLOR_STYLE.length].dot}`} />
                        {plan.nombre}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
        </ul>
      </Modal>
    </>
  );
}
