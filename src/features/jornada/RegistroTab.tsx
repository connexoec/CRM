import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Avatar, Badge, Button, Drawer, Modal } from '@/components/ui';
import { Panel, Stat } from '@/components/shared';
import { useConcederCambio, useActividad, useSesiones } from '@/hooks/useHub';
import { ventanaActividad } from '@/hooks/useJornada';
import { fmtDate, fmtPct } from '@/lib/format';
import { AREA_HORARIO_LABEL, ROL_CORTO, ROL_LABEL } from '@/lib/labels';
import { rolesDe } from '@/lib/permissions';
import { PRIVACIDAD_VERSION } from '@/lib/privacidad';
import { DIAS_SEMANA, ZONA_ECUADOR, ciudadDeZona, fechaLocal, fechasDelMes, fmtDuracion, fmtHoras } from '@/lib/jornada';
import type { PrivacyAcceptance, Profile, Rol, WorkSchedule } from '@/types/domain';
import { DiasTabla } from './DiasTabla';
import { mesDePersona, personasQueMarcan, proporcionActiva } from './equipo';
import { MesNav, nombreMes, nombreSoloMes, nombreDia, textoDiferencia, zonaConOffset } from './parts';

interface Comunes {
  perfiles: Profile[];
  horarios: WorkSchedule[];
  aceptaciones: PrivacyAcceptance[];
  periodo: string;
  actual: string;
  onPeriodo: (p: string) => void;
  ahora: number;
}

/** Estado de la privacidad de una persona: al día, de una versión anterior o pendiente. */
function EstadoPrivacidad({ aceptaciones }: { aceptaciones: PrivacyAcceptance[] }) {
  const vigente = aceptaciones.find((a) => a.version === PRIVACIDAD_VERSION);
  if (vigente)
    return (
      <span className="inline-flex items-center gap-1 text-success" title={`Aceptó el aviso del ${vigente.version} el ${fmtDate(vigente.aceptada_en)}`}>
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Al día
      </span>
    );
  if (aceptaciones.length > 0)
    return (
      <span className="inline-flex items-center gap-1 text-warning" title="Aceptó una versión anterior del aviso">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Versión anterior
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-ink-muted">
      <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> Pendiente
    </span>
  );
}

/** Resumen del mes de cada persona: días cumplidos, faltas, tardanzas, horas y cuánto del tiempo estuvo activa. */
export function RegistroTab({ perfiles, horarios, aceptaciones, periodo, actual, onPeriodo, ahora, onPersona }: Comunes & { onPersona: (id: string) => void }) {
  const fechas = useMemo(() => fechasDelMes(periodo), [periodo]);
  const sesionesQ = useSesiones(fechas[0], fechas.at(-1)!, true, true);
  const v = ventanaActividad(fechas[0], fechas.at(-1)!);
  const actividadQ = useActividad(v.desde, v.hasta, true, true);
  const personas = useMemo(() => personasQueMarcan(perfiles), [perfiles]);
  const meses = useMemo(
    () => personas.map((p) => mesDePersona(p, horarios, sesionesQ.data ?? [], actividadQ.data ?? [], periodo, ahora)),
    [personas, horarios, sesionesQ.data, actividadQ.data, periodo, ahora],
  );

  const totalTrabajado = meses.reduce((s, m) => s + m.resumen.trabajadoMs, 0);
  const totalActivo = meses.reduce((s, m) => s + m.resumen.activoMs, 0);
  const totalInactivo = meses.reduce((s, m) => s + m.resumen.inactivoMs, 0);
  const sinRegistro = meses.reduce((s, m) => s + m.resumen.diasSinRegistro, 0);
  const tardes = meses.reduce((s, m) => s + m.resumen.diasTarde, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MesNav periodo={periodo} actual={actual} onChange={onPeriodo} maximo={actual} />
        <p className="text-xs text-ink-muted">Cumplido = el día tuvo al menos una jornada. «Activo» es el tiempo usando el Hub.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Horas trabajadas" value={fmtHoras(totalTrabajado / 3_600_000)} hint="Todo el equipo, con la jornada abierta" ember />
        <Stat label="Tiempo activo" value={fmtPct(proporcionActiva(totalActivo, totalInactivo), 0)} hint="Del tiempo con la jornada abierta" />
        <Stat label="Días sin registro" value={sinRegistro} hint="Estaban en el horario y no abrieron" />
        <Stat label="Llegadas tarde" value={tardes} hint="Más de 10 min después de la hora" />
      </div>

      <Panel title={`Resumen · ${nombreMes(periodo)}`} className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-line text-[10.5px] uppercase tracking-wider text-ink-muted">
                <th className="px-4 py-2.5 font-medium">Persona</th>
                <th className="px-2 py-2.5 font-medium">Zona</th>
                <th className="px-2 py-2.5 text-right font-medium">Cumplidos</th>
                <th className="px-2 py-2.5 text-right font-medium">Sin registro</th>
                <th className="px-2 py-2.5 text-right font-medium">Tarde</th>
                <th className="px-2 py-2.5 text-right font-medium">Previstas</th>
                <th className="px-2 py-2.5 text-right font-medium">Trabajadas</th>
                <th className="px-2 py-2.5 text-right font-medium">Activo</th>
                <th className="px-2 py-2.5 font-medium">Horario</th>
                <th className="px-2 py-2.5 pr-4 font-medium">Privacidad</th>
              </tr>
            </thead>
            <tbody>
              {meses.map((m) => {
                const r = m.resumen;
                const ac = aceptaciones.filter((a) => a.user_id === m.perfil.id);
                return (
                  <tr key={m.perfil.id} className="cursor-pointer border-b border-line/60 transition-colors hover:bg-veil/[0.04]" onClick={() => onPersona(m.perfil.id)}>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPersona(m.perfil.id);
                        }}
                        className="flex items-center gap-2.5 text-left"
                      >
                        <Avatar name={m.perfil.nombre} size="sm" />
                        <span className="leading-tight">
                          <span className="block font-medium text-ink-primary">{m.perfil.nombre}</span>
                          <span className="block text-[11.5px] text-ink-muted">
                            {ROL_LABEL[m.perfil.rol_principal]}
                            {rolesDe(m.perfil).length > 1 && ` + ${rolesDe(m.perfil).slice(1).map((a) => ROL_CORTO[a]).join(', ')}`}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="px-2 py-2.5 text-ink-secondary">{m.efectivo ? ciudadDeZona(m.zona) : '—'}</td>
                    <td className="num px-2 py-2.5 text-right">
                      {r.diasCumplidos}/{r.diasProgramados}
                    </td>
                    <td className={`num px-2 py-2.5 text-right ${r.diasSinRegistro > 0 ? 'font-semibold text-danger' : 'text-ink-muted'}`}>{r.diasSinRegistro}</td>
                    <td className={`num px-2 py-2.5 text-right ${r.diasTarde > 0 ? 'font-semibold text-warning' : 'text-ink-muted'}`}>{r.diasTarde}</td>
                    <td className="num px-2 py-2.5 text-right text-ink-secondary">{fmtHoras(r.horasPlan)}</td>
                    <td className="num px-2 py-2.5 text-right">{fmtHoras(r.trabajadoMs / 3_600_000)}</td>
                    <td className="num px-2 py-2.5 text-right">{r.activoMs + r.inactivoMs > 0 ? fmtPct(proporcionActiva(r.activoMs, r.inactivoMs), 0) : '—'}</td>
                    <td className="px-2 py-2.5">
                      {!m.efectivo ? (
                        <Badge variant="error">Sin horario</Badge>
                      ) : m.efectivo.heredado ? (
                        <Badge variant="info">Continúa el anterior</Badge>
                      ) : (
                        <Badge variant={(m.efectivo.propio?.cambios ?? 0) >= 1 ? 'warning' : 'default'}>{(m.efectivo.propio?.cambios ?? 0) >= 1 ? 'Cambio usado' : 'Armado'}</Badge>
                      )}
                    </td>
                    <td className="px-2 py-2.5 pr-4 text-[12px]">
                      <EstadoPrivacidad aceptaciones={ac} />
                    </td>
                  </tr>
                );
              })}
              {meses.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-sm text-ink-muted">
                    Todavía no hay personas del equipo con jornada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

/** Ficha de una persona: su horario, su privacidad y cada día del mes con su línea de actividad. */
export function PersonaDrawer({ perfil, onClose, perfiles: _p, horarios, aceptaciones, periodo, actual, onPeriodo, ahora }: Comunes & { perfil: Profile | null; onClose: () => void }) {
  const fechas = useMemo(() => fechasDelMes(periodo), [periodo]);
  const abierto = !!perfil;
  const sesionesQ = useSesiones(fechas[0], fechas.at(-1)!, abierto, true);
  const v = ventanaActividad(fechas[0], fechas.at(-1)!);
  const actividadQ = useActividad(v.desde, v.hasta, abierto, true);
  const conceder = useConcederCambio();
  // Qué horario (de qué área) se va a devolver; nulo si no se pregunta nada.
  const [confirmando, setConfirmando] = useState<Rol | null>(null);

  const mes = useMemo(
    () => (perfil ? mesDePersona(perfil, horarios, sesionesQ.data ?? [], actividadQ.data ?? [], periodo, ahora) : null),
    [perfil, horarios, sesionesQ.data, actividadQ.data, periodo, ahora],
  );
  const ef = mes?.efectivo ?? null;
  const areasHorario = mes?.horario?.areas ?? [];
  const variasAreas = perfil ? rolesDe(perfil).length > 1 : false;
  const ac = perfil ? aceptaciones.filter((a) => a.user_id === perfil.id) : [];
  const r = mes?.resumen;

  return (
    <Drawer open={abierto} onClose={onClose} eyebrow={perfil ? `${ROL_LABEL[perfil.rol_principal]}${rolesDe(perfil).length > 1 ? ` + ${rolesDe(perfil).slice(1).map((a) => ROL_CORTO[a]).join(', ')}` : ''}` : undefined} title={perfil?.nombre ?? ''} width="max-w-[860px]">
      {perfil && mes && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <MesNav periodo={periodo} actual={actual} onChange={onPeriodo} maximo={actual} />
            <p className="text-xs text-ink-muted">{perfil.email}</p>
          </div>

          {r && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Cumplidos" value={`${r.diasCumplidos}/${r.diasProgramados}`} hint="Días con jornada" />
              <Stat label="Horas" value={fmtHoras(r.trabajadoMs / 3_600_000)} hint={`Previstas: ${fmtHoras(r.horasPlan)}`} />
              <Stat label="Activo" value={r.activoMs + r.inactivoMs > 0 ? fmtPct(proporcionActiva(r.activoMs, r.inactivoMs), 0) : '—'} hint={`${fmtDuracion(r.activoMs)} de ${fmtDuracion(r.activoMs + r.inactivoMs)}`} />
              <Stat label="Tarde / sin registro" value={`${r.diasTarde} / ${r.diasSinRegistro}`} />
            </div>
          )}
          {variasAreas && mes.porArea.length > 0 && (
            <p className="num text-[13px] text-ink-secondary">
              <span className="text-ink-muted">Horas por área:</span> {mes.porArea.map((x) => `${AREA_HORARIO_LABEL[x.area]} ${fmtHoras(x.trabajadoMs / 3_600_000)}`).join(' · ')}
            </p>
          )}

          <section>
            <p className="eyebrow mb-2">Horario de {nombreSoloMes(periodo).toLowerCase()}</p>
            {areasHorario.length > 0 ? (
              <div className="space-y-3">
                {areasHorario.map(({ area, horario: ef }) => {
                  const propio = ef.propio;
                  return (
                    <div key={area} className="rounded-lg border border-line p-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {variasAreas && <Badge variant="default">{AREA_HORARIO_LABEL[area]}</Badge>}
                        <Badge variant={ef.heredado ? 'info' : 'success'}>{ef.heredado ? `Continúa el de ${nombreSoloMes(ef.origenPeriodo).toLowerCase()}` : 'Armado por la persona'}</Badge>
                        {propio && <Badge variant={propio.cambios >= 1 ? 'warning' : 'default'}>{propio.cambios >= 1 ? 'Cambio de este mes usado' : 'Le queda 1 cambio'}</Badge>}
                        {propio && propio.cambios >= 1 && (
                          <Button size="sm" variant="secondary" onClick={() => setConfirmando(area)}>
                            Conceder otro cambio
                          </Button>
                        )}
                      </div>
                      <p className="mt-2 text-[13px] text-ink-secondary">
                        Trabaja desde <strong className="font-medium text-ink-primary">{zonaConOffset(ef.zona_horaria, ahora)}</strong>. {ef.zona_horaria !== ZONA_ECUADOR ? textoDiferencia(ef.zona_horaria, ahora) : ''}
                      </p>
                      <ul className="num mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-[12.5px] sm:grid-cols-2">
                        {DIAS_SEMANA.map(({ dia, largo }) => {
                          const d = ef.patron.find((x) => x.dia === dia)!;
                          return (
                            <li key={dia} className="flex justify-between gap-3 border-b border-line/50 py-1">
                              <span className="text-ink-secondary">{largo}</span>
                              <span className={d.trabaja ? 'text-ink-primary' : 'text-ink-muted'}>{d.trabaja ? `${d.inicio} – ${d.fin}` : 'Libre'}</span>
                            </li>
                          );
                        })}
                      </ul>
                      {ef.excepciones.length > 0 && (
                        <p className="mt-3 text-[12.5px] text-ink-secondary">
                          <span className="text-ink-muted">Por fecha:</span>{' '}
                          {ef.excepciones.map((e) => `${nombreDia(e.fecha)} ${e.trabaja ? `${e.inicio}–${e.fin}` : 'libre'}`).join(' · ')}
                        </p>
                      )}
                    </div>
                  );
                })}
                {variasAreas && rolesDe(perfil).some((a) => !areasHorario.some((x) => x.area === a)) && (
                  <p className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-3 text-[13px] text-danger">
                    Todavía no armó el horario de {rolesDe(perfil).filter((a) => !areasHorario.some((x) => x.area === a)).map((a) => AREA_HORARIO_LABEL[a]).join(' ni ')}.
                  </p>
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-3 text-[13px] text-danger">Todavía no armó su horario.</p>
            )}
          </section>

          <section>
            <p className="eyebrow mb-2">Privacidad</p>
            <p className="text-[13px] text-ink-secondary">
              <EstadoPrivacidad aceptaciones={ac} />
              {ac[0] && <span className="text-ink-muted"> · última aceptación el {fmtDate(ac[0].aceptada_en)} (aviso del {ac[0].version})</span>}
            </p>
          </section>

          <section>
            <p className="eyebrow mb-2">Día por día</p>
            <div className="rounded-lg border border-line">
              {ef ? (
                <DiasTabla dias={mes.dias} zona={mes.zona} zonaVista={ZONA_ECUADOR} tramos={(actividadQ.data ?? []).filter((t) => t.user_id === perfil.id)} hoy={fechaLocal(ahora, mes.zona)} ahora={ahora} />
              ) : (
                <p className="px-4 py-6 text-sm text-ink-muted">Sin horario en este mes.</p>
              )}
            </div>
            <p className="mt-2 text-xs text-ink-muted">Las horas se muestran en tiempo de Ecuador. Abre un día con la flecha para ver su línea de actividad.</p>
          </section>
        </div>
      )}

      <Modal
        open={confirmando !== null}
        onClose={() => setConfirmando(null)}
        title="Conceder otro cambio de horario"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmando(null)}>
              Cancelar
            </Button>
            <Button
              loading={conceder.isPending}
              onClick={() => perfil && conceder.mutate({ userId: perfil.id, periodo, ...(variasAreas && confirmando ? { area: confirmando } : {}) }, { onSuccess: () => setConfirmando(null) })}
            >
              Conceder
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-ink-secondary">
          {perfil?.nombre.split(' ')[0]} podrá volver a editar su horario{variasAreas && confirmando ? ` de ${AREA_HORARIO_LABEL[confirmando]}` : ''} de {nombreSoloMes(periodo).toLowerCase()} una vez más. Úsalo para una emergencia o un cambio de país.
        </p>
      </Modal>
    </Drawer>
  );
}
