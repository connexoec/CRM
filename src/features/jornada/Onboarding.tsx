import { useState, type ReactNode } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { Button, Markdown, Spinner } from '@/components/ui';
import { MarcaConnexo } from '@/components/layout/MarcaConnexo';
import { useAuth } from '@/hooks/useAuth';
import { useAceptarPrivacidad, useHorarios, useOnboarding } from '@/hooks/useHub';
import { ZONA_ECUADOR, fechaLocal, periodoActualEn, registraJornada, zonaDePersona } from '@/lib/jornada';
import { AREA_HORARIO_LABEL } from '@/lib/labels';
import { rolesDe } from '@/lib/permissions';
import type { Rol } from '@/types/domain';
import { AVISO_PRIVACIDAD_EQUIPO, PRIVACIDAD_VERSION } from '@/lib/privacidad';
import { notify } from '@/store/uiStore';
import { HorarioEditor } from './HorarioEditor';
import { nombreMes } from './parts';

/** Marco de las pantallas de primer ingreso (misma marca que el cambio de contraseña). */
function Marco({ ancho, children }: { ancho: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center px-5 py-10">
      <div className={`w-full ${ancho}`}>
        <div className="mb-6 flex flex-col items-center text-center">
          <MarcaConnexo tamano="md" />
          <p className="mt-3 font-heading text-lg font-semibold tracking-[0.25em] text-ink-primary">CONNEXO</p>
        </div>
        {children}
      </div>
    </div>
  );
}

function CerrarSesion() {
  const { signOut } = useAuth();
  return (
    <button
      type="button"
      onClick={() => void signOut()}
      className="inline-flex items-center gap-1.5 text-xs text-ink-muted transition-colors hover:text-ink-primary"
    >
      <LogOut className="h-3.5 w-3.5" /> Cerrar sesión
    </button>
  );
}

/** Primer ingreso, paso 1: leer y aceptar el aviso de privacidad del equipo. Se vuelve a pedir si cambia la versión. */
export function PrivacidadGate() {
  const { profile } = useAuth();
  const aceptar = useAceptarPrivacidad();
  const [acepto, setAcepto] = useState(false);

  return (
    <Marco ancho="max-w-[680px]">
      <div className="glass-panel panel-ember rounded-lg p-6">
        <p className="eyebrow mb-2 text-accent-text/80">Primer ingreso · paso 1 de 2</p>
        <h1 className="font-heading text-2xl font-semibold leading-tight text-ink-primary">Tu privacidad en Connexo</h1>
        <p className="mb-4 mt-2 text-sm leading-relaxed text-ink-secondary">
          {profile?.nombre ? `${profile.nombre.split(' ')[0]}, ` : ''}antes de empezar, lee cómo se tratan tus datos en el Hub y acepta las reglas de privacidad de Connexo.
        </p>

        <div
          tabIndex={0}
          role="region"
          aria-label="Aviso de privacidad del equipo"
          className="max-h-[46vh] overflow-y-auto rounded-md border border-line bg-surface-base/60 px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          <Markdown>{AVISO_PRIVACIDAD_EQUIPO}</Markdown>
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[13px] leading-relaxed text-ink-secondary">
          <input
            type="checkbox"
            checked={acepto}
            onChange={(e) => setAcepto(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[rgb(var(--c-accent))]"
          />
          <span>He leído el aviso de privacidad del equipo y lo acepto.</span>
        </label>

        <div className="mt-5 flex items-center justify-between gap-3">
          <CerrarSesion />
          <Button
            disabled={!acepto}
            loading={aceptar.isPending}
            onClick={() => aceptar.mutate(PRIVACIDAD_VERSION, { onSuccess: () => notify('Gracias. Quedó registrada tu aceptación.', 'success') })}
          >
            <ShieldCheck className="h-4 w-4" /> Aceptar y continuar
          </Button>
        </div>
      </div>
    </Marco>
  );
}

/**
 * Primer ingreso, paso 2: armar el horario del mes (mientras no lo arme, no entra al Hub). Con áreas adicionales (migración 0024)
 * se pide uno por cada área que todavía no lo tiene, de una en una; el de cada área no puede cruzarse con los demás.
 * `area` es la que se arma ahora y `faltan` cuántas faltan en total (la que se arma incluida).
 */
export function HorarioGate({ area, faltan = 1 }: { area?: Rol; faltan?: number }) {
  const { profile } = useAuth();
  const horarios = useHorarios(true);
  if (!horarios.data) {
    return (
      <div className="grid min-h-screen place-items-center text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  const mios = horarios.data.filter((h) => h.user_id === profile?.id);
  // El mes en curso en la zona de la persona (si ya tuviera horarios, la de ellos; si no, la del navegador).
  const zona = profile ? zonaDePersona(mios, profile) : ZONA_ECUADOR;
  const periodo = periodoActualEn(Date.now(), zona);
  const hoy = fechaLocal(Date.now(), zona);
  const areaActual = area ?? profile?.rol_principal ?? 'SISTEMAS';
  const otrasAreas = rolesDe(profile).filter((r) => r !== areaActual);
  // Un área nueva (la persona ya tenía horario en otra): se explica de dónde sale y que no puede cruzarse.
  const esAdicional = mios.length > 0 && otrasAreas.length > 0;

  return (
    <Marco ancho="max-w-[1040px]">
      <div className="glass-panel panel-ember rounded-lg p-6">
        <p className="eyebrow mb-2 text-accent-text/80">
          {esAdicional ? `Nueva área${faltan > 1 ? ` · te faltan ${faltan} horarios` : ''}` : 'Primer ingreso · paso 2 de 2'}
        </p>
        <h1 className="font-heading text-2xl font-semibold leading-tight text-ink-primary">
          {esAdicional ? `Arma tu horario de ${AREA_HORARIO_LABEL[areaActual]} de ${nombreMes(periodo).toLowerCase()}` : `Arma tu horario de ${nombreMes(periodo).toLowerCase()}`}
        </h1>
        <p className="mb-5 mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary">
          {esAdicional ? (
            <>
              Dirección General te asignó también el área de {AREA_HORARIO_LABEL[areaActual]}. Dime a qué horas trabajarás en ella: no pueden cruzarse con las que ya tienes en{' '}
              {otrasAreas.map((r) => AREA_HORARIO_LABEL[r]).join(' y ')} (aparecen bloqueadas), porque una misma hora no puede estar en dos áreas.
            </>
          ) : (
            'Dime en qué zona trabajas y qué días y a qué horas. Así Dirección General sabe cuándo contar contigo, sin importar el país desde el que trabajes.'
          )}
          {hoy > periodo ? ' Como el mes ya empezó, tu horario rige desde hoy.' : ''}
        </p>
        <HorarioEditor
          key={areaActual}
          periodo={periodo}
          horarios={mios}
          area={areaActual}
          onGuardado={() => notify(faltan > 1 ? 'Horario guardado. Te falta el de otra de tus áreas.' : esAdicional ? `Horario de ${AREA_HORARIO_LABEL[areaActual]} guardado.` : 'Horario guardado. ¡Bienvenido al Hub!', 'success')}
          etiquetaGuardar={faltan > 1 ? 'Guardar y seguir' : 'Guardar y entrar al Hub'}
        />
        <div className="mt-5 border-t border-line pt-4">
          <CerrarSesion />
        </div>
      </div>
    </Marco>
  );
}

/**
 * Lo que hay que hacer la primera vez (y cada vez que cambie el aviso): aceptar la privacidad y armar el horario.
 * Dirección General no pasa por aquí. Si la base todavía no tiene la migración de jornadas, no se bloquea a nadie.
 */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const ob = useOnboarding(profile?.id);
  if (!registraJornada(profile)) return <>{children}</>;
  if (ob.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (ob.isError || !ob.data || !ob.data.disponible) return <>{children}</>;
  if (!ob.data.versionesAceptadas.includes(PRIVACIDAD_VERSION)) return <PrivacidadGate />;
  // Con la migración 0024 la base dice qué áreas faltan; sin ella, basta con tener algún horario (solo hay un área).
  const faltan = ob.data.areasSinHorario ?? (ob.data.tieneHorario ? [] : [profile?.rol_principal ?? 'SISTEMAS']);
  if (faltan.length > 0) return <HorarioGate area={faltan[0]} faltan={faltan.length} />;
  return <>{children}</>;
}
