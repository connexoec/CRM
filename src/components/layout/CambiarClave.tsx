import { useState, type FormEvent } from 'react';
import { KeyRound, Lock, LogOut } from 'lucide-react';
import { Button, Input, Modal } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { notify } from '@/store/uiStore';
import { CLAVE_MIN, validarClaveNueva } from '@/lib/usuarios';

/** Formulario de contraseña nueva (dos campos). Lo comparten el bloqueo del primer ingreso y el cambio voluntario. */
function FormularioClave({ etiqueta, onListo, extra }: { etiqueta: string; onListo: () => void; extra?: React.ReactNode }) {
  const { profile, changePassword } = useAuth();
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const problema = validarClaveNueva(nueva, profile?.email);
    if (problema) return setError(problema);
    if (nueva !== repetida) return setError('Las dos contraseñas no coinciden.');
    setEnviando(true);
    try {
      await changePassword(nueva);
      onListo();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña. Intenta de nuevo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Input
        id="clave-nueva"
        type="password"
        label="Contraseña nueva"
        autoComplete="new-password"
        icon={<Lock className="h-4 w-4" />}
        value={nueva}
        onChange={(e) => setNueva(e.target.value)}
        placeholder={`Mínimo ${CLAVE_MIN} caracteres`}
        autoFocus
        required
      />
      <Input
        id="clave-repetida"
        type="password"
        label="Repite la contraseña"
        autoComplete="new-password"
        icon={<Lock className="h-4 w-4" />}
        value={repetida}
        onChange={(e) => setRepetida(e.target.value)}
        required
      />
      <p className="text-xs leading-relaxed text-ink-muted">
        Usa al menos {CLAVE_MIN} caracteres, con letras y números. Un gestor de contraseñas te ayuda a crear una larga y única.
      </p>
      {error && (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-3 pt-1">
        {extra ?? <span />}
        <Button type="submit" loading={enviando}>
          {etiqueta}
        </Button>
      </div>
    </form>
  );
}

/**
 * Pantalla que bloquea el Hub hasta que la persona cambie la clave temporal con la que Dirección General creó
 * o restableció su cuenta. La clave temporal la vio otra persona: no debe quedar como contraseña definitiva.
 */
export function CambiarClaveGate() {
  const { profile, signOut } = useAuth();
  return (
    <div className="grid min-h-screen place-items-center px-5 py-12">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/connexo-mark.png"
            alt="Connexo"
            className="h-12 w-auto select-none object-contain [filter:drop-shadow(0_0_20px_rgb(var(--c-accent)/0.45))]"
            draggable={false}
          />
          <p className="mt-3 font-heading text-lg font-semibold tracking-[0.25em] text-ink-primary">CONNEXO</p>
        </div>
        <div className="glass-panel panel-ember rounded-lg p-6">
          <p className="eyebrow mb-2 text-accent-text/80">Primer ingreso</p>
          <h1 className="font-heading text-2xl font-semibold leading-tight text-ink-primary">Elige tu contraseña</h1>
          <p className="mb-5 mt-2 text-sm leading-relaxed text-ink-secondary">
            {profile?.nombre ? `Hola, ${profile.nombre.split(' ')[0]}. ` : ''}
            Entraste con una clave temporal que conoce quien creó tu cuenta. Cámbiala por una que solo sepas tú para continuar.
          </p>
          <FormularioClave
            etiqueta="Guardar y continuar"
            onListo={() => notify('Contraseña actualizada.', 'success')}
            extra={
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1.5 text-xs text-ink-muted transition-colors hover:text-ink-primary"
              >
                <LogOut className="h-3.5 w-3.5" /> Cerrar sesión
              </button>
            }
          />
        </div>
      </div>
    </div>
  );
}

/** Cambio voluntario desde el menú de la barra lateral. */
export function CambiarClaveModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Cambiar mi contraseña" size="sm">
      <FormularioClave
        etiqueta="Cambiar contraseña"
        onListo={() => {
          notify('Contraseña actualizada.', 'success');
          onClose();
        }}
        extra={
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        }
      />
    </Modal>
  );
}

/** Botón de la barra lateral que abre el cambio voluntario. */
export function BotonCambiarClave({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-veil/[0.08] hover:text-ink-primary"
      aria-label="Cambiar mi contraseña"
      title="Cambiar mi contraseña"
    >
      <KeyRound className="h-4 w-4" />
    </button>
  );
}
