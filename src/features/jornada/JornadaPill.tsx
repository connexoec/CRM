import { useState } from 'react';
import { ArrowRightLeft, CirclePlay, LogOut, Square } from 'lucide-react';
import { Button, Modal, Textarea } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useAbrirJornada, useActividad, useCambiarAreaJornada, useCerrarJornada } from '@/hooks/useHub';
import { useJornadaRuntime, useJornadasLive, useMiJornada, ventanaActividad } from '@/hooks/useJornada';
import { fmtDuracion, fmtHoraEn, ciudadDeZona, minutosDe, tiempoDeSesion, ZONA_ECUADOR, type DiaPlan } from '@/lib/jornada';
import { ROL_CORTO } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import type { Rol, WorkSession } from '@/types/domain';

/**
 * No pinta nada: mantiene vivo el motor de la jornada (entrada automática y latidos de quien trabaja) y, para
 * Dirección General, el canal en tiempo real con los avisos de entradas y salidas del equipo.
 */
export function JornadaLive() {
  useJornadaRuntime();
  useJornadasLive();
  return null;
}

/** Línea corta con lo que le toca hoy («09:00–18:00» o «día libre»). */
export function textoPlanDeHoy(plan: DiaPlan | null): string {
  if (!plan || plan.sinHorario) return 'Sin horario para hoy';
  if (plan.trabaja && plan.tramos && plan.tramos.length > 1) return `Hoy te toca: ${plan.tramos.map((t) => `${ROL_CORTO[t.area]} ${t.inicio}–${t.fin}`).join(' · ')}`;
  return plan.trabaja ? `Hoy te toca de ${plan.inicio} a ${plan.fin}` : 'Hoy es tu día libre';
}

function Resumen({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="rounded-md border border-line bg-surface-base/60 px-3 py-2.5">
      <p className="eyebrow !text-[10px]">{etiqueta}</p>
      <p className="num mt-1 text-[15px] font-semibold text-ink-primary">{valor}</p>
    </div>
  );
}

interface CerrarProps {
  open: boolean;
  onClose: () => void;
  sesion: WorkSession;
  zona: string;
  plan: DiaPlan | null;
  ahora: number;
  /** Después de cerrarla (por ejemplo, para cerrar sesión). */
  onCerrada?: () => void;
  etiquetaConfirmar?: string;
}

/** Cierra la jornada con un resumen de lo trabajado y una nota opcional. */
export function CerrarJornadaModal({ open, onClose, sesion, zona, plan, ahora, onCerrada, etiquetaConfirmar = 'Cerrar jornada' }: CerrarProps) {
  const { profile } = useAuth();
  const [nota, setNota] = useState('');
  const cerrar = useCerrarJornada();
  const v = ventanaActividad(sesion.dia, sesion.dia);
  const actividad = useActividad(v.desde, v.hasta, open);
  const tramos = (actividad.data ?? []).filter((t) => t.user_id === profile?.id);
  const t = tiempoDeSesion(sesion, tramos, ahora);
  const sale = plan?.trabaja ? plan.fin : null;
  // Cerrar bastante antes de la hora prevista merece una pregunta (no un bloqueo).
  const temprano = !!sale && /^\d{2}:\d{2}$/.test(sale) && minutosDe(sale) - minutosDe(fmtHoraEn(ahora, zona)) > 45;

  const confirmar = () =>
    cerrar.mutate(nota.trim() || undefined, {
      onSuccess: () => {
        notify('Jornada cerrada. ¡Buen descanso!', 'success');
        setNota('');
        onClose();
        onCerrada?.();
      },
    });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cerrar tu jornada"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Seguir trabajando
          </Button>
          <Button onClick={confirmar} loading={cerrar.isPending}>
            {etiquetaConfirmar}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          <Resumen etiqueta="Entraste" valor={fmtHoraEn(sesion.entrada, zona)} />
          <Resumen etiqueta="Llevas" valor={fmtDuracion(t.totalMs)} />
          <Resumen etiqueta="Activo" valor={fmtDuracion(t.activoMs)} />
        </div>
        {zona !== ZONA_ECUADOR && (
          <p className="text-xs text-ink-muted">
            Horas de {ciudadDeZona(zona)}. Dirección General también las ve en hora de Ecuador.
          </p>
        )}
        {temprano && (
          <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-[13px] text-warning">
            Tu horario de hoy termina a las {sale}. Puedes cerrar igual: Dirección General verá la hora real.
          </p>
        )}
        <Textarea
          id="nota-cierre"
          label="¿Algo que quieras dejar anotado? (opcional)"
          value={nota}
          maxLength={300}
          onChange={(e) => setNota(e.target.value)}
          placeholder="Lo que quedó pendiente, un permiso, una novedad…"
          className="!min-h-[80px]"
        />
        <p className="text-xs leading-relaxed text-ink-muted">
          Al cerrar, el Hub deja de anotar tu actividad. Si vuelves a trabajar hoy, abre la jornada de nuevo.
        </p>
      </div>
    </Modal>
  );
}

/** Elige en qué área se trabaja (solo lo muestra quien lleva más de una). */
export function SelectorArea({ areas, valor, onChange, etiqueta = 'Trabajando en', deshabilitado }: { areas: Rol[]; valor: Rol; onChange: (a: Rol) => void; etiqueta?: string; deshabilitado?: boolean }) {
  return (
    <select
      aria-label={etiqueta}
      title={etiqueta}
      value={valor}
      disabled={deshabilitado}
      onChange={(e) => onChange(e.target.value as Rol)}
      className="glass-input h-7 max-w-[92px] cursor-pointer sm:max-w-[120px] rounded-md px-1.5 text-[12px] font-medium text-ink-primary outline-none disabled:cursor-not-allowed disabled:opacity-60"
    >
      {areas.map((a) => (
        <option key={a} value={a}>
          {ROL_CORTO[a]}
        </option>
      ))}
    </select>
  );
}

/** Botón de la barra superior: abre y cierra la jornada, y muestra cuánto va. Solo para cuentas que marcan jornada. */
export function JornadaPill() {
  const mi = useMiJornada();
  const abrir = useAbrirJornada();
  const cambiar = useCambiarAreaJornada();
  const [cerrando, setCerrando] = useState(false);
  const [elegida, setElegida] = useState<Rol | null>(null);
  if (!mi.registra || !mi.listo) return null;

  const { abierta, plan, zona, ahora, areas, areaAhora, areaAbierta, areaEnCurso } = mi;
  const variasAreas = areas.length > 1;

  if (!abierta) {
    const cierre = mi.sesionesHoy.filter((s) => s.salida).at(-1);
    // Quien lleva varias áreas elige en cuál abre (por defecto, la que le toca ahora según su horario).
    const areaAbrir = elegida && areas.includes(elegida) ? elegida : areaAhora;
    return (
      <div className="flex items-center gap-1.5">
        {variasAreas && <SelectorArea areas={areas} valor={areaAbrir} onChange={setElegida} etiqueta="Abrir la jornada en" />}
        <Button
          size="sm"
          variant="secondary"
          loading={abrir.isPending}
          onClick={() =>
            abrir.mutate(
              { zona, origen: 'MANUAL', ...(variasAreas ? { area: areaAbrir } : {}) },
              { onSuccess: () => notify(variasAreas ? `Jornada abierta en ${ROL_CORTO[areaAbrir]}. ¡Buen día!` : 'Jornada abierta. ¡Buen día!', 'success') },
            )
          }
          title={cierre?.salida ? `Cerraste a las ${fmtHoraEn(cierre.salida, zona)}. ${textoPlanDeHoy(plan)}` : textoPlanDeHoy(plan)}
        >
          <CirclePlay className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Abrir jornada</span>
          <span className="sm:hidden">Abrir</span>
        </Button>
      </div>
    );
  }

  // Según su horario le toca otra área que la de la jornada abierta: se sugiere el cambio (no se hace solo).
  const sugerida = variasAreas && areaEnCurso && areaAbierta && areaEnCurso !== areaAbierta ? areaEnCurso : null;

  return (
    <>
      <div className="flex items-center gap-1 rounded-md border border-success/30 bg-success/[0.08] py-0.5 pl-2.5 pr-0.5">
        <span className="relative flex h-2 w-2" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success/60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
        </span>
        <span className={`num mx-1.5 text-[12.5px] font-medium text-ink-primary ${variasAreas ? 'hidden sm:inline' : ''}`} title={`Entraste a las ${fmtHoraEn(abierta.entrada, zona)}`}>
          <span className="hidden sm:inline">Jornada · </span>
          {/* Con varias áreas, lo de todo el día (pasar de un área a otra no reinicia la cuenta). */}
          {fmtDuracion(variasAreas ? mi.sesionesHoy.reduce((t, x) => t + ((x.salida ? Date.parse(x.salida) : ahora) - Date.parse(x.entrada)), 0) : ahora - Date.parse(abierta.entrada))}
        </span>
        {variasAreas && areaAbierta && (
          <SelectorArea
            areas={areas}
            valor={areaAbierta}
            deshabilitado={cambiar.isPending}
            onChange={(a) => cambiar.mutate(a, { onSuccess: () => notify(`Ahora trabajas en ${ROL_CORTO[a]}. Las horas cuentan para esa área.`, 'success') })}
          />
        )}
        {sugerida && (
          <button
            type="button"
            onClick={() => cambiar.mutate(sugerida, { onSuccess: () => notify(`Ahora trabajas en ${ROL_CORTO[sugerida]}. Las horas cuentan para esa área.`, 'success') })}
            title={`Según tu horario, ahora te toca ${ROL_CORTO[sugerida]}`}
            aria-label={`Pasar a ${ROL_CORTO[sugerida]}`}
            className="mx-0.5 hidden items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] font-medium text-accent-text hover:bg-accent/10 md:inline-flex"
          >
            <ArrowRightLeft className="h-3 w-3" aria-hidden /> <span className="hidden xl:inline">Pasar a {ROL_CORTO[sugerida]}</span>
          </button>
        )}
        <Button size="sm" variant="ghost" onClick={() => setCerrando(true)} className="!h-7 !px-2" aria-label="Cerrar jornada">
          <Square className="h-3 w-3 fill-current" aria-hidden />
          <span className={variasAreas ? 'hidden sm:inline' : undefined}>Cerrar</span>
        </Button>
      </div>
      <CerrarJornadaModal open={cerrando} onClose={() => setCerrando(false)} sesion={abierta} zona={zona} plan={plan} ahora={ahora} />
    </>
  );
}

/**
 * Al cerrar sesión con la jornada abierta: se pregunta, porque si no, Dirección General ve a la persona «sin señal»
 * hasta que la jornada se cierre sola.
 */
export function SalirModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signOut } = useAuth();
  const cerrar = useCerrarJornada();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tu jornada sigue abierta"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="secondary" onClick={() => void signOut()}>
            Salir sin cerrarla
          </Button>
          <Button loading={cerrar.isPending} onClick={() => cerrar.mutate(undefined, { onSuccess: () => void signOut() })}>
            <LogOut className="h-4 w-4" aria-hidden /> Cerrar jornada y salir
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink-secondary">
        Si sales sin cerrarla, Dirección General te verá «sin señal» y la jornada se cerrará sola más tarde, a la hora de tu última actividad.
      </p>
    </Modal>
  );
}
