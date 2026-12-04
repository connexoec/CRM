import { useState, type ReactNode } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { Button, Markdown, Spinner } from '@/components/ui';
import { MarcaConnexo } from '@/components/layout/MarcaConnexo';
import { useAuth } from '@/hooks/useAuth';
import { useAceptarPrivacidad, useHorarios, useOnboarding } from '@/hooks/useHub';
import { ZONA_ECUADOR, deLaPersona, fechaLocal, periodoActualEn, registraJornada, zonaDelNavegador } from '@/lib/jornada';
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

/** Primer ingreso, paso 2: armar el horario del mes (mientras no lo arme, no entra al Hub). */
export function HorarioGate() {
  const { profile } = useAuth();
  const horarios = useHorarios(true);
  if (!horarios.data) {
    return (
      <div className="grid min-h-screen place-items-center text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  const mios = deLaPersona(horarios.data, profile?.id ?? '');
  // El mes en curso en la zona de la persona (si ya tuviera horarios, la de ellos; si no, la del navegador).
  const zona = mios[0]?.zona_horaria ?? zonaDelNavegador() ?? ZONA_ECUADOR;
  const periodo = periodoActualEn(Date.now(), zona);
  const hoy = fechaLocal(Date.now(), zona);

  return (
    <Marco ancho="max-w-[1040px]">
      <div className="glass-panel panel-ember rounded-lg p-6">
        <p className="eyebrow mb-2 text-accent-text/80">Primer ingreso · paso 2 de 2</p>
        <h1 className="font-heading text-2xl font-semibold leading-tight text-ink-primary">Arma tu horario de {nombreMes(periodo).toLowerCase()}</h1>
        <p className="mb-5 mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Dime en qué zona trabajas y qué días y a qué horas. Así Dirección General sabe cuándo contar contigo, sin importar el país desde el que trabajes.
          {hoy > periodo ? ' Como el mes ya empezó, tu horario rige desde hoy.' : ''}
        </p>
        <HorarioEditor periodo={periodo} horarios={mios} onGuardado={() => notify('Horario guardado. ¡Bienvenido al Hub!', 'success')} etiquetaGuardar="Guardar y entrar al Hub" />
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
  if (!ob.data.tieneHorario) return <HorarioGate />;
  return <>{children}</>;
}
