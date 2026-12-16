import { useMemo, useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, CirclePlay, Pencil, Square, Timer } from 'lucide-react';
import { Badge, Button, Modal, Spinner, Tabs } from '@/components/ui';
import { EmptyState, PageHeader } from '@/components/layout/PageHeader';
import { Panel, Stat } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useAbrirJornada, useActividad, useCambiarAreaJornada, useHorarios, useSesiones } from '@/hooks/useHub';
import { useMiJornada, ventanaActividad } from '@/hooks/useJornada';
import { CerrarJornadaModal, SelectorArea, textoPlanDeHoy } from '@/features/jornada/JornadaPill';
import { DiasTabla } from '@/features/jornada/DiasTabla';
import { HorarioEditor } from '@/features/jornada/HorarioEditor';
import { LineaDelDia } from '@/features/jornada/LineaDelDia';
import { PresenciaChip, nombreDia, nombreMes, nombreSoloMes, textoDiferencia, zonaConOffset } from '@/features/jornada/parts';
import { mesDePersona, proporcionActiva } from '@/features/jornada/equipo';
import { AREA_HORARIO_LABEL, ORIGEN_ENTRADA_LABEL, ORIGEN_SALIDA_LABEL, ROL_CORTO } from '@/lib/labels';
import { fmtPct } from '@/lib/format';
import {
  DIAS_SEMANA,
  ZONA_ECUADOR,
  deLaPersonaEnArea,
  fechasDelMes,
  fmtDuracion,
  fmtHoraEn,
  fmtHoras,
  horarioDelMes,
  periodoActualEn,
  presenciaDe,
  reglaEdicion,
  sumarMeses,
} from '@/lib/jornada';
import { notify } from '@/store/uiStore';
import type { Rol } from '@/types/domain';

function HorarioDelMes({ periodo, area, onEditar }: { periodo: string; area: Rol; onEditar: () => void }) {
  const { profile } = useAuth();
  const horarios = useHorarios(true);
  const mios = useMemo(() => (profile ? deLaPersonaEnArea(horarios.data ?? [], profile, area) : []), [horarios.data, profile, area]);
  const ahora = Date.now();
  const ef = horarioDelMes(mios, periodo);
  const zonaActual = ef?.zona_horaria ?? mios[0]?.zona_horaria ?? ZONA_ECUADOR;
  const regla = reglaEdicion(mios, periodo, periodoActualEn(ahora, zonaActual));

  if (!ef) {
    return (
      <div className="space-y-3 p-4">
        <p className="text-sm text-ink-secondary">
          Aún no armaste el horario de {AREA_HORARIO_LABEL[area]} de {nombreSoloMes(periodo).toLowerCase()}.
        </p>
        <Button onClick={onEditar}>
          <Pencil className="h-4 w-4" /> Armar horario
        </Button>
      </div>
    );
  }

  const excepciones = ef.excepciones;
  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={ef.heredado ? 'info' : 'success'}>{ef.heredado ? `Continúa el de ${nombreSoloMes(ef.origenPeriodo).toLowerCase()}` : 'Armado por ti'}</Badge>
        {!ef.heredado && <Badge variant={ef.propio && ef.propio.cambios >= 1 ? 'warning' : 'default'}>{ef.propio && ef.propio.cambios >= 1 ? 'Cambio de este mes usado' : 'Te queda 1 cambio'}</Badge>}
      </div>
      <p className="text-[13px] text-ink-secondary">
        Trabajas desde <strong className="font-medium text-ink-primary">{zonaConOffset(ef.zona_horaria, ahora)}</strong>.{' '}
        {ef.zona_horaria !== ZONA_ECUADOR ? textoDiferencia(ef.zona_horaria, ahora) : ''}
      </p>
      <ul className="divide-y divide-line rounded-md border border-line text-[13px]">
        {DIAS_SEMANA.map(({ dia, largo }) => {
          const d = ef.patron.find((x) => x.dia === dia)!;
          return (
            <li key={dia} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="font-medium text-ink-primary">{largo}</span>
              {d.trabaja ? <span className="num text-ink-secondary">{d.inicio} – {d.fin}</span> : <span className="text-ink-muted">Libre</span>}
            </li>
          );
        })}
      </ul>
      {excepciones.length > 0 && (
        <div>
          <p className="eyebrow mb-1.5">Cambios por fecha</p>
          <ul className="space-y-1 text-[13px] text-ink-secondary">
            {excepciones.map((e) => (
              <li key={e.fecha} className="flex items-center justify-between gap-3">
                <span>{nombreDia(e.fecha)}</span>
                <span className="num">{e.trabaja ? `${e.inicio} – ${e.fin}` : 'Libre'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button variant="secondary" size="sm" onClick={onEditar} disabled={!regla.puede}>
          <Pencil className="h-3.5 w-3.5" /> {ef.heredado ? 'Armar uno distinto' : 'Editar horario'}
        </Button>
        {!regla.puede && regla.motivo && <p className="text-xs text-ink-muted">{regla.motivo}</p>}
        {ef.heredado && regla.puede && <p className="text-xs text-ink-muted">No tienes que hacer nada si sigues igual.</p>}
      </div>
    </div>
  );
}

export default function MiJornada() {
  const { profile } = useAuth();
  const mi = useMiJornada();
  const horarios = useHorarios(mi.registra);
  const abrir = useAbrirJornada();
  const cambiarArea = useCambiarAreaJornada();
  const [cerrando, setCerrando] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  // Quien lleva varias áreas tiene un horario por cada una: aquí elige cuál mira o edita, y en cuál abre la jornada.
  const [areaHorario, setAreaHorario] = useState<Rol | null>(null);
  const [areaAbrir, setAreaAbrir] = useState<Rol | null>(null);
  const [pestana, setPestana] = useState<'actual' | 'siguiente'>('actual');
  const [mesVista, setMesVista] = useState<string | null>(null);

  const mios = useMemo(() => (horarios.data ?? []).filter((h) => h.user_id === profile?.id), [horarios.data, profile?.id]);
  const variasAreas = mi.areas.length > 1;
  const areaDelHorario: Rol = areaHorario && mi.areas.includes(areaHorario) ? areaHorario : mi.areas[0];
  const areaParaAbrir: Rol = areaAbrir && mi.areas.includes(areaAbrir) ? areaAbrir : mi.areaAhora;
  const periodoActual = periodoActualEn(mi.ahora, mi.zona);
  const periodoSiguiente = sumarMeses(periodoActual, 1);
  const periodoHorario = pestana === 'actual' ? periodoActual : periodoSiguiente;
  const periodoVista = mesVista ?? periodoActual;

  // Lo de hoy (con la actividad reciente) y lo del mes que se mira abajo.
  const vHoy = ventanaActividad(mi.hoy, mi.hoy);
  const actHoy = useActividad(vHoy.desde, vHoy.hasta, mi.registra);
  const fechasVista = fechasDelMes(periodoVista);
  const sesMes = useSesiones(fechasVista[0], fechasVista.at(-1)!, mi.registra);
  const vMes = ventanaActividad(fechasVista[0], fechasVista.at(-1)!);
  const actMes = useActividad(vMes.desde, vMes.hasta, mi.registra);

  const mes = useMemo(
    () => (profile ? mesDePersona(profile, mios, sesMes.data ?? [], actMes.data ?? [], periodoVista, mi.ahora) : null),
    [profile, mios, sesMes.data, actMes.data, periodoVista, mi.ahora],
  );

  if (!mi.registra) {
    return (
      <div>
        <PageHeader eyebrow="Equipo" title="Mi jornada" />
        <EmptyState icon={<Timer className="h-5 w-5" />} title="Las jornadas aún no están disponibles" hint="Dirección General debe terminar de activar esta función. Cuando esté lista, aquí abrirás y cerrarás tu día." />
      </div>
    );
  }
  if (!horarios.data) {
    return (
      <div className="grid place-items-center py-24 text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  const tramosHoy = (actHoy.data ?? []).filter((t) => t.user_id === profile?.id);
  const ultima = mi.sesionesHoy.at(-1) ?? null;
  const presencia = presenciaDe(mi.abierta ?? ultima, tramosHoy, mi.ahora);
  const r = mes?.resumen;

  return (
    <div>
      <PageHeader
        eyebrow="Equipo"
        title="Mi jornada"
        description="Abre y cierra tu día de trabajo, mira tu horario del mes y revisa lo que has trabajado."
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* ── Hoy ──────────────────────────────────────────────────── */}
        <Panel
          title="Hoy"
          ember
          action={
            mi.abierta ? (
              <div className="flex items-center gap-2">
                {variasAreas && mi.areaAbierta && (
                  <SelectorArea
                    areas={mi.areas}
                    valor={mi.areaAbierta}
                    deshabilitado={cambiarArea.isPending}
                    onChange={(a) => cambiarArea.mutate(a, { onSuccess: () => notify(`Ahora trabajas en ${ROL_CORTO[a]}. Las horas cuentan para esa área.`, 'success') })}
                  />
                )}
                <Button size="sm" onClick={() => setCerrando(true)}>
                  <Square className="h-3 w-3 fill-current" /> Cerrar jornada
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {variasAreas && <SelectorArea areas={mi.areas} valor={areaParaAbrir} onChange={setAreaAbrir} etiqueta="Abrir la jornada en" />}
                <Button
                  size="sm"
                  loading={abrir.isPending}
                  onClick={() =>
                    abrir.mutate(
                      { zona: mi.zona, origen: 'MANUAL', ...(variasAreas ? { area: areaParaAbrir } : {}) },
                      { onSuccess: () => notify('Jornada abierta. ¡Buen día!', 'success') },
                    )
                  }
                >
                  <CirclePlay className="h-4 w-4" /> Abrir jornada
                </Button>
              </div>
            )
          }
        >
          <div className="space-y-4 p-4">
            <div>
              <p className="font-heading text-lg font-semibold text-ink-primary">{nombreDia(mi.hoy)}</p>
              <p className="mt-0.5 text-[13px] text-ink-secondary">
                {textoPlanDeHoy(mi.plan)} <span className="text-ink-muted">· hora de {zonaConOffset(mi.zona, mi.ahora)}</span>
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border border-line bg-surface-base/60 px-3 py-2.5">
                <p className="eyebrow !text-[10px]">Estado</p>
                <div className="mt-1">
                  <PresenciaChip estado={presencia.estado} />
                </div>
              </div>
              <div className="rounded-md border border-line bg-surface-base/60 px-3 py-2.5">
                <p className="eyebrow !text-[10px]">Entraste</p>
                <p className="num mt-1 text-[15px] font-semibold text-ink-primary">{mi.sesionesHoy[0] ? fmtHoraEn(mi.sesionesHoy[0].entrada, mi.zona) : '—'}</p>
              </div>
              <div className="rounded-md border border-line bg-surface-base/60 px-3 py-2.5">
                <p className="eyebrow !text-[10px]">Llevas hoy</p>
                <p className="num mt-1 text-[15px] font-semibold text-ink-primary">
                  {fmtDuracion(mi.sesionesHoy.reduce((s, x) => s + ((x.salida ? Date.parse(x.salida) : mi.ahora) - Date.parse(x.entrada)), 0))}
                </p>
              </div>
            </div>
            {mi.sesionesHoy.length > 0 ? (
              <>
                <LineaDelDia zona={mi.zona} zonaVista={mi.zona} plan={mi.plan} sesiones={mi.sesionesHoy} tramos={tramosHoy} ahora={mi.ahora} />
                <ul className="space-y-1 text-[12.5px] text-ink-secondary">
                  {mi.sesionesHoy.map((s) => (
                    <li key={s.id} className="num">
                      {fmtHoraEn(s.entrada, mi.zona)} → {s.salida ? fmtHoraEn(s.salida, mi.zona) : 'abierta'}
                      <span className="text-ink-muted">
                        {variasAreas && s.area ? ` · ${ROL_CORTO[s.area]}` : ''} · {ORIGEN_ENTRADA_LABEL[s.entrada_origen]}{s.salida_origen ? ` · ${ORIGEN_SALIDA_LABEL[s.salida_origen]}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="rounded-md border border-line bg-surface-base/60 px-3.5 py-3 text-[13px] text-ink-secondary">
                {mi.plan?.trabaja
                  ? 'Todavía no abriste tu jornada de hoy. Se abre sola la primera vez que entras al Hub en un día de trabajo; también puedes abrirla con el botón.'
                  : 'Hoy no es un día de trabajo en tu horario, así que no se abrió sola. Si trabajas igual, abre la jornada con el botón.'}
              </p>
            )}
            <p className="text-xs leading-relaxed text-ink-muted">
              «Activo» significa que estás usando el Hub. Después de unos minutos sin tocarlo figuras «inactivo», y si cierras la pestaña, «sin señal».
            </p>
          </div>
        </Panel>

        {/* ── Horario ───────────────────────────────────────────────── */}
        <Panel
          title="Mi horario"
          action={
            <Tabs
              value={pestana}
              onChange={setPestana}
              items={[
                { value: 'actual', label: nombreSoloMes(periodoActual) },
                { value: 'siguiente', label: nombreSoloMes(periodoSiguiente) },
              ]}
            />
          }
        >
          {variasAreas && (
            <div className="border-b border-line px-4 pt-3">
              <Tabs
                value={areaDelHorario}
                onChange={setAreaHorario}
                items={mi.areas.map((a) => ({ value: a, label: ROL_CORTO[a] }))}
              />
              <p className="pb-3 pt-2 text-xs leading-relaxed text-ink-muted">
                Tienes un horario por cada una de tus áreas. Las horas no pueden cruzarse entre ellas.
              </p>
            </div>
          )}
          <HorarioDelMes key={`${periodoHorario}-${areaDelHorario}`} periodo={periodoHorario} area={areaDelHorario} onEditar={() => setEditando(periodoHorario)} />
        </Panel>
      </div>

      {/* ── El mes ─────────────────────────────────────────────────── */}
      <div className="mt-5">
        <Panel
          title={`Mis jornadas · ${nombreMes(periodoVista)}`}
          action={
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" aria-label="Mes anterior" onClick={() => setMesVista(sumarMeses(periodoVista, -1))}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" aria-label="Mes siguiente" disabled={periodoVista >= periodoActual} onClick={() => setMesVista(sumarMeses(periodoVista, 1))}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          }
        >
          {r && (
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
              <Stat label="Días trabajados" value={`${r.diasCumplidos}/${r.diasProgramados}`} hint="De los días de tu horario" />
              <Stat label="Horas" value={fmtHoras(r.trabajadoMs / 3_600_000)} hint={`Previstas: ${fmtHoras(r.horasPlan)}`} />
              <Stat label="Tiempo activo" value={fmtPct(proporcionActiva(r.activoMs, r.inactivoMs), 0)} hint="Del tiempo con la jornada abierta" />
              <Stat label="Llegadas tarde" value={r.diasTarde} hint="Más de 10 min después de la hora" />
            </div>
          )}
          {variasAreas && mes && mes.porArea.length > 0 && (
            <p className="num border-t border-line px-4 py-2.5 text-[12.5px] text-ink-secondary">
              <span className="text-ink-muted">Por área:</span> {mes.porArea.map((x) => `${ROL_CORTO[x.area]} ${fmtHoras(x.trabajadoMs / 3_600_000)}`).join(' · ')}
            </p>
          )}
          {mes && mes.efectivo ? (
            <DiasTabla dias={mes.dias} zona={mes.zona} zonaVista={mes.zona} tramos={actMes.data ?? []} hoy={mi.hoy} ahora={mi.ahora} />
          ) : (
            <p className="flex items-center gap-2 px-4 py-6 text-sm text-ink-muted">
              <CalendarClock className="h-4 w-4" /> No hay horario en este mes.
            </p>
          )}
        </Panel>
      </div>

      {mi.abierta && <CerrarJornadaModal open={cerrando} onClose={() => setCerrando(false)} sesion={mi.abierta} zona={mi.zona} plan={mi.plan} ahora={mi.ahora} />}

      <Modal
        open={!!editando}
        onClose={() => setEditando(null)}
        title={editando ? `Horario${variasAreas ? ` de ${AREA_HORARIO_LABEL[areaDelHorario]}` : ''} de ${nombreMes(editando).toLowerCase()}` : ''}
        size="lg"
      >
        {editando && (
          <HorarioEditor
            key={`${editando}-${areaDelHorario}`}
            periodo={editando}
            area={areaDelHorario}
            horarios={mios}
            onCancelar={() => setEditando(null)}
            onGuardado={() => {
              setEditando(null);
              notify('Horario guardado.', 'success');
            }}
          />
        )}
      </Modal>
    </div>
  );
}
