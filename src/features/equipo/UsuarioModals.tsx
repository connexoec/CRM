import { useState, type FormEvent } from 'react';
import { AlertTriangle, Check, Copy, KeyRound, Mail, User } from 'lucide-react';
import { Button, Input, Modal, Select, Switch } from '@/components/ui';
import { useCreateUser } from '@/hooks/useHub';
import type { ClaveEmitida } from '@/lib/data/api';
import { ROL_LABEL } from '@/lib/labels';
import { ROLES_ASIGNABLES, validarNuevoUsuario } from '@/lib/usuarios';
import { notify } from '@/store/uiStore';
import type { Rol } from '@/types/domain';

/** Alta de una persona: nombre, correo y rol. La cuenta queda lista y se entrega una clave temporal una sola vez. */
export function NuevoUsuarioModal({ open, onClose, onCreada }: { open: boolean; onClose: () => void; onCreada: (c: ClaveEmitida) => void }) {
  const crear = useCreateUser();
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<Rol>('REDES');
  const [activo, setActivo] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function cerrar() {
    if (crear.isPending) return;
    setNombre('');
    setEmail('');
    setRol('REDES');
    setActivo(true);
    setError(null);
    onClose();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const problema = validarNuevoUsuario({ nombre, email, rol, activo });
    if (problema) return setError(problema);
    try {
      const emitida = await crear.mutateAsync({ nombre, email, rol, activo });
      crear.reset();
      setNombre('');
      setEmail('');
      setRol('REDES');
      setActivo(true);
      onCreada(emitida);
    } catch {
      /* el aviso de error ya lo muestra el hook; el formulario conserva lo escrito para corregir */
    }
  }

  return (
    <Modal
      open={open}
      onClose={cerrar}
      title="Nuevo usuario"
      footer={
        <>
          <Button variant="ghost" onClick={cerrar} disabled={crear.isPending}>
            Cancelar
          </Button>
          <Button type="submit" form="form-nuevo-usuario" loading={crear.isPending}>
            Crear cuenta
          </Button>
        </>
      }
    >
      <form id="form-nuevo-usuario" onSubmit={onSubmit} className="space-y-4" noValidate>
        <Input
          id="nu-nombre"
          label="Nombre completo"
          icon={<User className="h-4 w-4" />}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej.: María Pérez"
          autoComplete="off"
          maxLength={80}
          autoFocus
          required
        />
        <Input
          id="nu-email"
          type="email"
          label="Correo"
          icon={<Mail className="h-4 w-4" />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="persona@connexoapp.com"
          autoComplete="off"
          required
        />
        <Select id="nu-rol" label="Rol principal" value={rol} onChange={(e) => setRol(e.target.value as Rol)}>
          {ROLES_ASIGNABLES.map((r) => (
            <option key={r} value={r}>
              {ROL_LABEL[r]}
            </option>
          ))}
        </Select>
        <p className="-mt-2 text-xs leading-relaxed text-ink-muted">
          El rol define sus permisos de partida; después puedes ajustarlos módulo por módulo en la tabla.
        </p>
        <div className="flex items-center justify-between gap-4 rounded-md border border-line bg-surface-inset/50 px-3.5 py-3">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-ink-primary">Activar al crear</p>
            <p className="text-xs text-ink-muted">Si lo apagas, la cuenta queda lista pero sin acceso hasta que la actives.</p>
          </div>
          <Switch checked={activo} onChange={() => setActivo((v) => !v)} label="Activar la cuenta al crearla" />
        </div>
        {error && (
          <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}
        <p className="text-xs leading-relaxed text-ink-muted">
          Al crearla verás una clave temporal una sola vez. La persona entra con ella y el Hub le pide elegir su propia contraseña.
        </p>
      </form>
    </Modal>
  );
}

/**
 * Muestra la clave temporal UNA vez. No se guarda en ningún sitio: al cerrar desaparece. Para no perderla por un clic
 * en el fondo o con Esc, solo se cierra solo si ya se copió; el botón «Listo» siempre cierra.
 */
export function ClaveTemporalModal({
  emitida,
  motivo,
  onClose,
}: {
  emitida: ClaveEmitida | null;
  motivo: 'alta' | 'restablecida';
  onClose: () => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const [aviso, setAviso] = useState(false);

  if (!emitida) return null;

  const mensaje = [
    `Hola ${emitida.nombre.split(' ')[0]},`,
    motivo === 'alta' ? 'Ya tienes acceso al Connexo Hub.' : 'Restablecí tu acceso al Connexo Hub.',
    `Enlace: ${window.location.origin}`,
    `Correo: ${emitida.email}`,
    `Clave temporal: ${emitida.clave_temporal}`,
    'Al entrar te pedirá elegir tu propia contraseña.',
  ].join('\n');

  async function copiar(texto: string, que: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setAviso(false);
      notify(`${que} copiado.`, 'success');
    } catch {
      notify('No se pudo copiar automáticamente. Selecciona el texto y cópialo a mano.', 'warning');
    }
  }

  function cerrar() {
    setCopiado(false);
    setAviso(false);
    onClose();
  }

  return (
    <Modal
      open
      onClose={() => (copiado ? cerrar() : setAviso(true))}
      title={motivo === 'alta' ? 'Cuenta creada' : 'Clave restablecida'}
      footer={
        <Button onClick={cerrar} variant={copiado ? 'primary' : 'secondary'}>
          Listo
        </Button>
      }
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-ink-secondary">
          {motivo === 'alta' ? (
            <>
              La cuenta de <strong className="text-ink-primary">{emitida.nombre}</strong> está creada.
            </>
          ) : (
            <>
              Se generó una clave nueva para <strong className="text-ink-primary">{emitida.nombre}</strong>; la anterior ya no funciona.
            </>
          )}{' '}
          Entrégale estos datos por un canal privado (mensaje directo, no un grupo).
        </p>

        <div className="space-y-2 rounded-md border border-line-strong bg-surface-inset px-4 py-3.5">
          <div>
            <p className="eyebrow !text-[10px]">Correo</p>
            <p className="break-all text-[13.5px] text-ink-primary">{emitida.email}</p>
          </div>
          <div>
            <p className="eyebrow !text-[10px]">Clave temporal</p>
            <p className="num select-all break-all text-lg tracking-wide text-accent-text">{emitida.clave_temporal}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => void copiar(emitida.clave_temporal, 'La clave')}>
            {copiado ? <Check className="h-3.5 w-3.5" /> : <KeyRound className="h-3.5 w-3.5" />} Copiar clave
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void copiar(mensaje, 'El mensaje')}>
            <Copy className="h-3.5 w-3.5" /> Copiar mensaje completo
          </Button>
        </div>

        <div
          className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-[12.5px] leading-relaxed ${
            aviso ? 'border-danger/40 bg-danger/10 text-ink-primary' : 'border-warning/25 bg-warning/[0.07] text-ink-secondary'
          }`}
          role={aviso ? 'alert' : undefined}
        >
          <AlertTriangle className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${aviso ? 'text-danger' : 'text-warning'}`} />
          <p>
            <strong className="font-semibold text-ink-primary">Esta clave no se vuelve a mostrar.</strong> {aviso && 'Cópiala antes de cerrar. '}
            Si se pierde, usa «Restablecer clave» en la fila de la persona para generar otra. Quien entre con ella deberá cambiarla en su primer ingreso.
          </p>
        </div>
      </div>
    </Modal>
  );
}
