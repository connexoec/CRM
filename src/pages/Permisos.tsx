import { useMemo, useState } from 'react';
import { ClipboardPlus, Crown, KeyRound, RotateCcw, UserPlus, X } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Select, Spinner, Switch } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { ClaveTemporalModal, NuevoUsuarioModal } from '@/features/equipo/UsuarioModals';
import { TareaFormModal } from '@/features/miEspacio/TareaFormModal';
import { useAuth } from '@/hooks/useAuth';
import { useAllPermissions, useProfiles, useResetPassword, useSetActive, useSetAreas, useSetPermission, useSetRole } from '@/hooks/useHub';
import type { ClaveEmitida } from '@/lib/data/api';
import { MODULO_LABEL, ROL_CORTO, ROL_LABEL } from '@/lib/labels';
import { MAX_AREAS_EXTRA, ROLES_ADICIONABLES, soportaAreasExtra } from '@/lib/permissions';
import { notify } from '@/store/uiStore';
import { MODULOS, ROLES } from '@/types/domain';
import type { Flags, Modulo, Profile, Rol } from '@/types/domain';

/** Módulos que aún no están construidos (etiqueta bajo su nombre en la tabla). */
const FASE: Partial<Record<Modulo, string>> = {};

const FLAGS: { key: keyof Flags; letra: string; nombre: string }[] = [
  { key: 'puede_ver', letra: 'V', nombre: 'Ver' },
  { key: 'puede_crear', letra: 'C', nombre: 'Crear' },
  { key: 'puede_editar', letra: 'E', nombre: 'Editar' },
  { key: 'puede_eliminar', letra: 'X', nombre: 'Eliminar' },
];

export default function Permisos() {
  const { profile: me } = useAuth();
  const { data: profiles = [], isLoading } = useProfiles();
  const { data: perms = [], isLoading: loadingPerms } = useAllPermissions();
  const setPerm = useSetPermission();
  const setRole = useSetRole();
  const setAreas = useSetAreas();
  const setActive = useSetActive();
  const resetClave = useResetPassword();
  const [pendiente, setPendiente] = useState<{ user: Profile; rol: Rol } | null>(null);
  /** Quitar un área adicional pide confirmación: reinicia los permisos de la persona. */
  const [quitando, setQuitando] = useState<{ user: Profile; area: Rol } | null>(null);
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [reseteando, setReseteando] = useState<Profile | null>(null);
  const [asignandoA, setAsignandoA] = useState<Profile | null>(null);
  /** Clave temporal recién emitida: solo vive aquí, en memoria, hasta que se cierre el aviso. */
  const [emitida, setEmitida] = useState<{ datos: ClaveEmitida; motivo: 'alta' | 'restablecida' } | null>(null);

  const filas = useMemo(
    () =>
      [...profiles].sort((a, b) => {
        const ra = ROLES.indexOf(a.rol_principal);
        const rb = ROLES.indexOf(b.rol_principal);
        return ra - rb || a.nombre.localeCompare(b.nombre, 'es');
      }),
    [profiles],
  );

  const flag = (userId: string, modulo: Modulo, key: keyof Flags) =>
    !!perms.find((p) => p.user_id === userId && p.modulo === modulo)?.[key];

  if (isLoading || loadingPerms) {
    return (
      <div className="grid place-items-center py-24 text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Dirección General"
        title="Equipo y permisos"
        description="Crea cuentas, activa o apaga qué puede hacer cada persona en cada módulo y restablece claves. Los cambios se aplican al instante y la base de datos los hace cumplir."
        actions={
          <Button onClick={() => setNuevoAbierto(true)}>
            <UserPlus className="h-4 w-4" /> Nuevo usuario
          </Button>
        }
      />

      {/* Leyenda */}
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-muted">
        {FLAGS.map((f) => (
          <span key={f.key} className="inline-flex items-center gap-1.5">
            <span className="num grid h-5 w-5 place-items-center rounded border border-line-strong bg-surface-elevated text-[10px] text-ink-secondary">{f.letra}</span>
            {f.nombre}
          </span>
        ))}
        <span className="ml-auto">
          Cambiar el rol de alguien restablece sus permisos a los valores de ese rol. Un área adicional le suma lo de esa área sin quitarle nada.
        </span>
      </div>

      <div className="glass-panel panel-ember overflow-x-auto rounded-lg">
        <table className="w-full min-w-[1300px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line-strong">
              <th className="eyebrow px-4 py-3">Persona</th>
              <th className="eyebrow min-w-[210px] px-4 py-3">Rol principal y áreas</th>
              {MODULOS.map((m) => (
                <th key={m} className="px-2 py-3 text-center">
                  <span className="eyebrow block">{MODULO_LABEL[m]}</span>
                  {FASE[m] && <span className="eyebrow block !text-[9px] opacity-60">{FASE[m]}</span>}
                </th>
              ))}
              <th className="eyebrow w-[80px] px-4 py-3 text-center">Activo</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((u) => {
              const esCeo = u.rol_principal === 'CEO';
              const soyYo = u.id === me?.id;
              return (
                <tr key={u.id} className={`border-t border-line first:border-t-0 ${u.activo ? '' : 'opacity-50'}`}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={u.nombre} size="md" />
                      <div className="min-w-0 flex-1 leading-tight">
                        <p className="truncate text-[13.5px] font-medium text-ink-primary">
                          {u.nombre} {soyYo && <span className="text-ink-muted">(tú)</span>}
                        </p>
                        <p className="truncate text-[11.5px] text-ink-muted">{u.email}</p>
                        {!u.activo && <p className="mt-0.5 text-[10.5px] font-medium text-warning">Pendiente de activar</p>}
                      </div>
                      {!soyYo && u.activo && (
                        <button
                          title="Asignarle una tarea"
                          aria-label={`Asignar una tarea a ${u.nombre}`}
                          onClick={() => setAsignandoA(u)}
                          className="shrink-0 rounded-md p-1.5 text-ink-muted transition-colors hover:bg-veil/[0.08] hover:text-ink-primary"
                        >
                          <ClipboardPlus className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {!esCeo && !soyYo && (
                        <button
                          title="Restablecer clave (genera una clave temporal)"
                          aria-label={`Restablecer clave de ${u.nombre}`}
                          onClick={() => setReseteando(u)}
                          className="shrink-0 rounded-md p-1.5 text-ink-muted transition-colors hover:bg-veil/[0.08] hover:text-ink-primary"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>

                  <td className="min-w-[210px] px-4 py-3 align-top">
                    {esCeo || soyYo ? (
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-primary">
                        {esCeo && <Crown className="h-3.5 w-3.5 text-accent-text" />}
                        {ROL_LABEL[u.rol_principal]}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <Select
                          aria-label={`Rol de ${u.nombre}`}
                          value={u.rol_principal}
                          onChange={(e) => setPendiente({ user: u, rol: e.target.value as Rol })}
                          className="!h-8 !text-[12.5px]"
                        >
                          {ROLES.filter((r) => r !== 'CEO').map((r) => (
                            <option key={r} value={r}>
                              {ROL_CORTO[r]}
                            </option>
                          ))}
                        </Select>
                        <button
                          title="Restablecer a los permisos de su rol"
                          aria-label={`Restablecer permisos de ${u.nombre}`}
                          onClick={() => setPendiente({ user: u, rol: u.rol_principal })}
                          className="shrink-0 rounded-md p-1.5 text-ink-muted transition-colors hover:bg-veil/[0.08] hover:text-ink-primary"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    {!esCeo && soportaAreasExtra(u) && (
                      <div className="mt-1.5 space-y-1.5">
                        {(u.roles_extra ?? []).length > 0 && (
                          <ul className="flex flex-wrap gap-1" aria-label={`Áreas adicionales de ${u.nombre}`}>
                            {(u.roles_extra ?? []).map((a) => (
                              <li key={a} className="inline-flex items-center gap-0.5 rounded-md border border-line-strong bg-surface-elevated py-0.5 pl-1.5 pr-0.5 text-[11.5px] font-medium text-ink-secondary">
                                + {ROL_CORTO[a]}
                                {!soyYo && (
                                  <button
                                    type="button"
                                    title={`Quitar el área ${ROL_CORTO[a]}`}
                                    aria-label={`Quitar el área ${ROL_LABEL[a]} a ${u.nombre}`}
                                    onClick={() => setQuitando({ user: u, area: a })}
                                    className="rounded p-0.5 text-ink-muted hover:bg-veil/[0.1] hover:text-ink-primary"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                        {!soyYo && u.activo && (u.roles_extra ?? []).length < MAX_AREAS_EXTRA && (
                          <Select
                            aria-label={`Añadir un área adicional a ${u.nombre}`}
                            value=""
                            disabled={setAreas.isPending}
                            onChange={(e) => {
                              const area = e.target.value as Rol;
                              if (!area) return;
                              setAreas.mutate(
                                { userId: u.id, areas: [...(u.roles_extra ?? []), area] },
                                { onSuccess: () => notify(`${u.nombre.split(' ')[0]} también lleva ${ROL_LABEL[area]}. Armará su horario de esa área al entrar.`, 'success') },
                              );
                            }}
                            className="!h-7 !text-[11.5px]"
                          >
                            <option value="">+ Añadir un área…</option>
                            {ROLES_ADICIONABLES.filter((r) => r !== u.rol_principal && !(u.roles_extra ?? []).includes(r)).map((r) => (
                              <option key={r} value={r}>
                                {ROL_LABEL[r]}
                              </option>
                            ))}
                          </Select>
                        )}
                      </div>
                    )}
                  </td>

                  {MODULOS.map((m) => (
                    <td key={m} className="px-2 py-3">
                      {esCeo ? (
                        <p className="text-center text-[11px] text-ink-muted">Todo</p>
                      ) : (
                        <div className="flex items-center justify-center gap-1" role="group" aria-label={`${u.nombre} · ${MODULO_LABEL[m]}`}>
                          {FLAGS.map((f) => {
                            const on = flag(u.id, m, f.key);
                            return (
                              <button
                                key={f.key}
                                role="checkbox"
                                aria-checked={on}
                                aria-label={`${f.nombre} en ${MODULO_LABEL[m]} para ${u.nombre}`}
                                title={f.nombre}
                                disabled={!u.activo}
                                onClick={() => setPerm.mutate({ userId: u.id, modulo: m, patch: { [f.key]: !on } })}
                                className={`num grid h-6 w-6 place-items-center rounded-[5px] border text-[10.5px] font-medium transition-all disabled:cursor-not-allowed ${
                                  on
                                    ? 'border-accent bg-accent text-accent-on shadow-[0_0_10px_-2px_rgb(var(--c-accent)/0.6)]'
                                    : 'border-line-strong bg-surface-inset text-ink-muted hover:border-accent/55 hover:text-ink-primary'
                                }`}
                              >
                                {f.letra}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </td>
                  ))}

                  <td className="px-4 py-3">
                    <div className="flex justify-center">
                      <Switch
                        checked={u.activo}
                        disabled={esCeo || soyYo}
                        label={`${u.activo ? 'Desactivar' : 'Activar'} a ${u.nombre}`}
                        onChange={() => setActive.mutate({ userId: u.id, activo: !u.activo })}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-ink-muted">
        La visibilidad de cada evento del calendario (toda la empresa, por área o privado) no se configura aquí: la define quien lo crea, y Dirección General siempre
        puede verlo. Con «Nuevo usuario» creas la cuenta aquí mismo, con su rol y una clave temporal que la persona cambia al entrar. Si alguien olvida su
        contraseña, usa la llave de su fila para generarle otra. Una cuenta que se registre por otra vía queda inactiva hasta que la actives.
      </p>

      <NuevoUsuarioModal
        open={nuevoAbierto}
        onClose={() => setNuevoAbierto(false)}
        onCreada={(datos) => {
          setNuevoAbierto(false);
          setEmitida({ datos, motivo: 'alta' });
        }}
      />
      <TareaFormModal open={!!asignandoA} onClose={() => setAsignandoA(null)} modo="asignar" personaId={asignandoA?.id} />
      <ClaveTemporalModal emitida={emitida?.datos ?? null} motivo={emitida?.motivo ?? 'alta'} onClose={() => setEmitida(null)} />

      <ConfirmModal
        open={!!reseteando}
        title="Restablecer clave"
        message={
          reseteando
            ? `Se generará una clave temporal nueva para ${reseteando.nombre}. La actual dejará de funcionar y tendrá que elegir una propia al entrar. Verás la clave una sola vez.`
            : ''
        }
        confirmLabel="Restablecer"
        loading={resetClave.isPending}
        onClose={() => setReseteando(null)}
        onConfirm={async () => {
          if (!reseteando) return;
          try {
            const datos = await resetClave.mutateAsync(reseteando.id);
            resetClave.reset();
            setReseteando(null);
            setEmitida({ datos, motivo: 'restablecida' });
          } catch {
            /* el aviso de error ya lo muestra el hook */
          }
        }}
      />

      <ConfirmModal
        open={!!quitando}
        title="Quitar un área adicional"
        message={
          quitando
            ? `${quitando.user.nombre} dejará de llevar ${ROL_LABEL[quitando.area]}. Sus permisos se restablecerán a lo que dan su rol principal y las áreas que le queden: los ajustes manuales que tuviera se perderán. Su horario de esa área queda guardado en el historial pero ya no cuenta.`
            : ''
        }
        confirmLabel="Quitar el área"
        loading={setAreas.isPending}
        onClose={() => setQuitando(null)}
        onConfirm={async () => {
          if (!quitando) return;
          await setAreas.mutateAsync({ userId: quitando.user.id, areas: (quitando.user.roles_extra ?? []).filter((r) => r !== quitando.area) });
          notify(`${quitando.user.nombre.split(' ')[0]} ya no lleva ${ROL_LABEL[quitando.area]}.`, 'success');
          setQuitando(null);
        }}
      />

      <ConfirmModal
        open={!!pendiente}
        title="Cambiar rol y restablecer permisos"
        message={
          pendiente
            ? `${pendiente.user.nombre} pasará a «${ROL_LABEL[pendiente.rol]}» y sus permisos se restablecerán a los valores de ese rol${
                (pendiente.user.roles_extra ?? []).filter((r) => r !== pendiente.rol).length > 0 ? ' (más lo de sus áreas adicionales, que conserva)' : ''
              }. Los ajustes manuales que tuviera se perderán.`
            : ''
        }
        confirmLabel="Aplicar"
        loading={setRole.isPending}
        onClose={() => setPendiente(null)}
        onConfirm={async () => {
          if (!pendiente) return;
          await setRole.mutateAsync({ userId: pendiente.user.id, rol: pendiente.rol });
          notify(`Permisos de ${pendiente.user.nombre} restablecidos.`, 'success');
          setPendiente(null);
        }}
      />
    </div>
  );
}
