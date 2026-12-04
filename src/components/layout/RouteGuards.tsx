import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Lock, LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { canAccess, type AccessRule } from '@/lib/permissions';
import { Button, Spinner } from '@/components/ui';
import { EmptyState } from './PageHeader';
import { CambiarClaveGate } from './CambiarClave';
import { OnboardingGate } from '@/features/jornada/Onboarding';

/** Exige sesión. Sin ella → /login; cuenta inactiva → aviso. */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { loading, profile, signOut, mustChangePassword } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (!profile) return <Navigate to="/login" replace state={{ from: location }} />;
  // Primero la clave: la temporal la conoce quien creó la cuenta, y eso vale también para quien aún espera activación.
  if (mustChangePassword) return <CambiarClaveGate />;
  if (!profile.activo) {
    return (
      <div className="grid min-h-screen place-items-center px-5">
        <div className="w-full max-w-md">
          <EmptyState
            icon={<Lock className="h-5 w-5" />}
            title="Tu cuenta aún no está activa"
            hint="Dirección General debe activarla y asignarte un rol. Cuando lo haga, vuelve a entrar."
            action={
              <Button variant="secondary" onClick={() => void signOut()}>
                <LogOut className="h-4 w-4" /> Cerrar sesión
              </Button>
            }
          />
        </div>
      </div>
    );
  }
  // Primer ingreso: aviso de privacidad y horario del mes (Dirección General no pasa por aquí).
  return <OnboardingGate>{children}</OnboardingGate>;
}

/** Protege una pantalla con la misma regla que oculta su ítem de menú. */
export function RequireAccess({ rule, children }: { rule: AccessRule; children: ReactNode }) {
  const { profile, perms } = useAuth();
  if (!canAccess(profile, perms, rule)) {
    return (
      <EmptyState
        icon={<Lock className="h-5 w-5" />}
        title="No tienes acceso a esta sección"
        hint="Si la necesitas para tu trabajo, pídele a Dirección General que active el permiso."
      />
    );
  }
  return <>{children}</>;
}
