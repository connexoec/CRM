import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { repo } from '@/lib/data';
import { queryClient } from '@/lib/queryClient';
import { canDo, isCeo } from '@/lib/permissions';
import type { Accion, Modulo, ModulePermission, Profile } from '@/types/domain';

interface AuthState {
  loading: boolean;
  profile: Profile | null;
  /** Permisos del usuario actual (el CEO recibe toda la matriz). */
  perms: ModulePermission[];
  isCeo: boolean;
  mode: 'demo' | 'supabase';
  can: (modulo: Modulo, accion: Accion) => boolean;
  /** La cuenta entró con una clave temporal: debe elegir la suya antes de usar el Hub. */
  mustChangePassword: boolean;
  /** Cambia la contraseña de esta sesión (y quita la marca de clave temporal). */
  changePassword: (nueva: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  /** Solo demo. */
  signInAs: (userId: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [perms, setPerms] = useState<ModulePermission[]>([]);
  const [mustChangePassword, setMustChange] = useState(false);
  const lastId = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const p = await repo.getSession();
      // Al cambiar de usuario se descarta todo lo cacheado: cada rol ve datos distintos.
      if ((p?.id ?? null) !== lastId.current) {
        lastId.current = p?.id ?? null;
        queryClient.clear();
      }
      setProfile(p);
      setMustChange(p ? await repo.debeCambiarClave() : false);
      setPerms(p && p.activo ? await repo.listPermissions() : []);
    } catch {
      setProfile(null);
      setPerms([]);
      setMustChange(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return repo.onAuthChange(() => void refresh());
  }, [refresh]);

  const value = useMemo<AuthState>(
    () => ({
      loading,
      profile,
      perms,
      isCeo: isCeo(profile),
      mode: repo.mode,
      can: (modulo, accion) => canDo(profile, perms, modulo, accion),
      mustChangePassword,
      changePassword: async (nueva) => {
        await repo.cambiarMiClave(nueva);
        setMustChange(false);
        void refresh();
      },
      signIn: (email, password) => repo.signIn(email, password),
      signOut: () => repo.signOut(),
      signInAs: async (userId) => {
        await repo.signInAs?.(userId);
      },
    }),
    [loading, profile, perms, mustChangePassword, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
