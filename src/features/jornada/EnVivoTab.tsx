import { useMemo, useState } from 'react';
import { ArrowRightLeft, Bell, BellOff, LogIn, LogOut, WifiOff } from 'lucide-react';
import { Avatar, Button } from '@/components/ui';
import { Panel, Stat } from '@/components/shared';
import { avisosNavegadorDisponibles, pedirAvisosNavegador } from '@/hooks/useSistemasLive';
import { ROL_CORTO, ROL_LABEL } from '@/lib/labels';
import { ZONA_ECUADOR, ciudadDeZona, fechaLocal, fmtDuracion, fmtHoraEn, rangoEn, textoTramos } from '@/lib/jornada';
import type { Profile, WorkActivity, WorkSchedule, WorkSession } from '@/types/domain';
import { construirEquipo, movimientos, type FilaEquipo } from './equipo';
import { EstadoDiaBadge, PresenciaChip, nombreDia } from './parts';

/** «11:41 allá» solo si la persona no está en la hora de Ecuador. */
const horaAlla = (instante: number | string, zona: string) => (zona === ZONA_ECUADOR ? '' : ` (${fmtHoraEn(instante, zona)} en ${ciudadDeZona(zona)})`);

function Tarjeta({ f, ahora, onAbrir }: { f: FilaEquipo; ahora: number; onAbrir: () => void }) {
  const { perfil, zona, plan, presencia } = f;
  const enJornada = f.estadoDia === 'EN_JORNADA';
  const desde = presencia.desde ? `desde ${fmtHoraEn(presencia.desde, ZONA_ECUADOR)}` : undefined;
  return (
    <button
      type="button"
      onClick={onAbrir}
      className="glass-panel group w-full rounded-lg p-4 text-left transition-colors hover:border-accent/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
    >
      <div className="flex items-start gap-3">
        <Avatar name={perfil.nombre} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold text-ink-primary">{perfil.nombre}</p>
          <p className="truncate text-[12px] text-ink-muted">
            {ROL_LABEL[perfil.rol_principal]}
            {f.areas.length > 1 && ` + ${f.areas.slice(1).map((a) => ROL_CORTO[a]).join(', ')}`}
            {zona !== ZONA_ECUADOR && ` · ${ciudadDeZona(zona)}, ahora ${fmtHoraEn(ahora, zona)}`}
          </p>
        </div>
        <EstadoDiaBadge estado={f.estadoDia} />
      </div>

      <div className="mt-3 space-y-1.5 text-[12.5px]">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <PresenciaChip estado={enJornada || f.sesionesHoy.length > 0 ? presencia.estado : 'NO_INICIADA'} detalle={enJornada ? desde : undefined} />
            {f.areas.length > 1 && enJornada && f.areaActual && (
              <span className="inline-flex items-center rounded-md border border-line bg-veil/[0.05] px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary" title="Área en la que trabaja ahora">
                en {ROL_CORTO[f.areaActual]}
              </span>
            )}
          </span>
          {presencia.estado === 'SIN_SENAL' && presencia.ultimaSenal && (
            <span className="inline-flex items-center gap-1 text-[11.5px] text-danger">
              <WifiOff className="h-3 w-3" aria-hidden /> última señal {fmtHoraEn(presencia.ultimaSenal, ZONA_ECUADOR)}
            </span>
          )}
        </div>
        <p className="num text-ink-secondary">
          <span className="text-ink-muted">Plan:</span>{' '}
          {plan?.trabaja ? (
            <>
              {rangoEn(plan, zona, ZONA_ECUADOR)} <span className="text-ink-muted">Ecuador</span>
              {zona !== ZONA_ECUADOR && <span className="text-ink-muted"> · {rangoEn(plan, zona, zona)} {ciudadDeZona(zona)}</span>}
              {textoTramos(plan, zona, ZONA_ECUADOR, (a) => ROL_CORTO[a]) && (
                <span className="mt-0.5 block text-[11.5px] text-ink-muted">{textoTramos(plan, zona, ZONA_ECUADOR, (a) => ROL_CORTO[a])}</span>
              )}
            </>
          ) : plan && !plan.sinHorario ? (
            'Día libre'
          ) : (
            'Sin horario'
          )}
        </p>
        <p className="num text-ink-secondary">
          <span className="text-ink-muted">Entró:</span> {f.entrada ? `${fmtHoraEn(f.entrada, ZONA_ECUADOR)}${horaAlla(f.entrada, zona)}` : '—'}
          {f.totalMs > 0 && (
            <span className="text-ink-muted">
              {' '}
              · {fmtDuracion(f.totalMs)} hoy, {fmtDuracion(f.activoMs)} activo
            </span>
          )}
        </p>
      </div>
    </button>
  );
}

/** Pedir permiso para los avisos del navegador (con la pestaña de Connexo oculta). */
export function AvisosNavegador() {
  const [permiso, setPermiso] = useState<NotificationPermission | 'no-disponible'>(() => (avisosNavegadorDisponibles() ? Notification.permission : 'no-disponible'));
  if (permiso === 'no-disponible') return null;
  if (permiso === 'granted')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-success">
        <Bell className="h-3.5 w-3.5" aria-hidden /> Avisos del navegador activados
      </span>
    );
  if (permiso === 'denied')
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted" title="Cámbialo en los permisos del sitio, en tu navegador">
        <BellOff className="h-3.5 w-3.5" aria-hidden /> Avisos del navegador bloqueados
      </span>
    );
  return (
    <Button variant="secondary" size="sm" onClick={() => void pedirAvisosNavegador().then(setPermiso)}>
      <Bell className="h-3.5 w-3.5" /> Avisarme en el navegador
    </Button>
  );
}

interface Props {
  perfiles: Profile[];
  horarios: WorkSchedule[];
  sesiones: WorkSession[];
  actividad: WorkActivity[];
  ahora: number;
  onPersona: (id: string) => void;
}

/** Quién está trabajando ahora, quién debería estar y no está, y cada entrada y salida del día. */
export function EnVivoTab({ perfiles, horarios, sesiones, actividad, ahora, onPersona }: Props) {
  const equipo = useMemo(() => construirEquipo(perfiles, horarios, sesiones, actividad, ahora), [perfiles, horarios, sesiones, actividad, ahora]);
  const movs = useMemo(() => movimientos(sesiones, perfiles, ahora, 24).slice(0, 14), [sesiones, perfiles, ahora]);

  const enJornada = equipo.filter((f) => f.estadoDia === 'EN_JORNADA');
  const activos = enJornada.filter((f) => f.presencia.estado === 'ACTIVO').length;
  const inactivos = enJornada.filter((f) => f.presencia.estado === 'INACTIVO').length;
  const sinSenal = enJornada.filter((f) => f.presencia.estado === 'SIN_SENAL').length;
  const faltan = equipo.filter((f) => f.estadoDia === 'TARDE' || f.estadoDia === 'AUSENTE').length;
  const trabajanHoy = equipo.filter((f) => f.plan?.trabaja || f.sesionesHoy.length > 0).length;

  if (equipo.length === 0) {
    return <p className="glass-panel rounded-lg px-6 py-12 text-center text-sm text-ink-secondary">Todavía no hay personas del equipo con jornada. Crea sus cuentas en «Equipo y permisos».</p>;
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="En jornada" value={`${enJornada.length}/${trabajanHoy}`} hint="De quienes trabajan hoy" ember />
        <Stat label="Activos ahora" value={activos} hint="Usando el Hub" />
        <Stat label="Inactivos" value={inactivos} hint={sinSenal > 0 ? `${sinSenal} sin señal` : 'Con el Hub abierto, sin tocarlo'} />
        <Stat label="Por atender" value={faltan + sinSenal} hint="Sin entrar a su hora o sin señal" />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
          {equipo.map((f) => (
            <Tarjeta key={f.perfil.id} f={f} ahora={ahora} onAbrir={() => onPersona(f.perfil.id)} />
          ))}
        </div>

        <Panel title="Entradas y salidas · 24 h" className="h-fit">
          {movs.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-muted">Todavía no hay movimientos hoy.</p>
          ) : (
            <ul className="divide-y divide-line">
              {movs.map((m) => {
                const cambio = m.tipo === 'CAMBIO_AREA';
                const entra = m.tipo === 'ENTRADA';
                const auto = !entra && !cambio && m.sesion.salida_origen !== 'MANUAL';
                const zona = m.sesion.zona_horaria;
                return (
                  <li key={`${m.tipo}-${m.sesion.id}`} className="flex items-start gap-2.5 px-4 py-2.5">
                    <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md ${entra ? 'bg-success/15 text-success' : cambio ? 'bg-info/15 text-info' : auto ? 'bg-warning/15 text-warning' : 'bg-veil/[0.08] text-ink-secondary'}`}>
                      {entra ? <LogIn className="h-3.5 w-3.5" aria-hidden /> : cambio ? <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden /> : <LogOut className="h-3.5 w-3.5" aria-hidden />}
                    </span>
                    <div className="min-w-0 flex-1 text-[12.5px]">
                      <p className="text-ink-primary">
                        <strong className="font-semibold">{m.perfil?.nombre ?? 'Alguien'}</strong>{' '}
                        {entra ? 'entró' : cambio ? `pasó a ${m.sesion.area ? ROL_CORTO[m.sesion.area] : 'otra área'}` : auto ? 'se desconectó' : 'cerró su jornada'}
                        {entra && m.sesion.area && m.perfil && m.perfil.rol_principal !== m.sesion.area && ` en ${ROL_CORTO[m.sesion.area]}`}
                      </p>
                      <p className="num text-ink-muted">
                        {fmtHoraEn(m.instante, ZONA_ECUADOR)} Ecuador{horaAlla(m.instante, zona)} · hace {fmtDuracion(ahora - m.instante)}
                      </p>
                      {!entra && m.sesion.nota_cierre && <p className="mt-0.5 truncate text-ink-secondary" title={m.sesion.nota_cierre}>«{m.sesion.nota_cierre}»</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
      <p className="text-xs text-ink-muted">Hoy es {nombreDia(fechaLocal(ahora, ZONA_ECUADOR)).toLowerCase()} en Ecuador. «Activo» quiere decir que la persona está usando el Hub: si trabaja en otra aplicación, el Hub no lo ve.</p>
    </div>
  );
}
