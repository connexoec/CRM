import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { LogOut, X } from 'lucide-react';
import { navGroups } from './nav';
import { MarcaConnexo } from './MarcaConnexo';
import { BotonCambiarClave, CambiarClaveModal } from './CambiarClave';
import { useAuth } from '@/hooks/useAuth';
import { useSinAtender } from '@/hooks/useSistemasLive';
import { useMiJornada } from '@/hooks/useJornada';
import { useTareasNuevas } from '@/hooks/useMiEspacio';
import { SalirModal } from '@/features/jornada/JornadaPill';
import { canAccess } from '@/lib/permissions';
import { ROL_CORTO, ROL_LABEL } from '@/lib/labels';
import { initials } from '@/lib/format';
import { useUIStore } from '@/store/uiStore';

export function Sidebar() {
  const { profile, perms, signOut, mode } = useAuth();
  const [cambiandoClave, setCambiandoClave] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const { abierta } = useMiJornada();
  const sidebarOpen = useUIStore((s) => s.sidebarOpen);
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen);

  const displayName = profile?.nombre || profile?.email || 'Usuario';
  // Errores graves de Sistemas que nadie ha visto: insignia roja en su entrada del menú.
  const erroresSinAtender = useSinAtender();
  // Tareas que me asignaron y todavía no abrí: insignia en «Mi espacio».
  const tareasNuevas = useTareasNuevas();

  return (
    <>
      {/* Backdrop móvil */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 animate-fade-in bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-line bg-surface-base/95 backdrop-blur transition-transform duration-200 lg:translate-x-0 print:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Marca */}
        <div className="relative flex h-16 items-center justify-between border-b border-line px-4">
          <div className="flex items-center gap-3">
            <MarcaConnexo tamano="sm" alt="" />
            <div className="leading-none">
              <p className="font-heading text-[16px] font-semibold tracking-[0.2em] text-ink-primary">CONNEXO</p>
              <p className="eyebrow mt-1.5 !text-[9px] !tracking-[0.22em]">Hub operativo</p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1.5 text-ink-muted hover:bg-veil/[0.06] hover:text-ink-primary lg:hidden"
            aria-label="Cerrar menú"
          >
            <X className="h-5 w-5" />
          </button>
          {/* Línea de brasa bajo la marca */}
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-px left-4 h-px w-16 bg-gradient-to-r from-accent to-transparent"
          />
        </div>

        {/* Navegación */}
        <nav className="flex-1 space-y-6 overflow-y-auto px-2 py-5">
          {navGroups.map((group, gi) => {
            const visible = group.items.filter((it) => canAccess(profile, perms, it));
            if (visible.length === 0) return null;
            return (
              <div key={gi} className="space-y-0.5">
                {group.label && <p className="eyebrow px-3 pb-2 !text-[10px]">{group.label}</p>}
                {visible.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setSidebarOpen(false)}
                      className="nav-link"
                    >
                      <Icon className="h-[17px] w-[17px]" strokeWidth={1.75} />
                      {item.label}
                      {item.phase && (
                        <span className="eyebrow ml-auto !text-[9px] !tracking-[0.1em] opacity-80">{item.phase}</span>
                      )}
                      {item.to === '/mi-espacio' && tareasNuevas > 0 && (
                        <span className="num ml-auto min-w-[20px] rounded-full bg-accent px-1.5 py-px text-center text-[10.5px] font-semibold leading-4 text-accent-on">
                          {tareasNuevas}
                          <span className="sr-only"> {tareasNuevas === 1 ? 'tarea nueva' : 'tareas nuevas'}</span>
                        </span>
                      )}
                      {item.to === '/sistemas' && erroresSinAtender > 0 && (
                        <span className="num ml-auto min-w-[20px] rounded-full bg-danger px-1.5 py-px text-center text-[10.5px] font-semibold leading-4 text-white">
                          {erroresSinAtender}
                          <span className="sr-only"> {erroresSinAtender === 1 ? 'error sin atender' : 'errores sin atender'}</span>
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Usuario */}
        <div className="border-t border-line p-3">
          <div className="flex items-center gap-3 rounded-md p-1.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-accent/30 bg-accent/10 font-heading text-sm font-semibold text-accent-text">
              {initials(displayName)}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13px] font-medium text-ink-primary">{displayName}</p>
              {profile && <p className="eyebrow mt-0.5 !text-[9.5px] !tracking-[0.12em]">{ROL_LABEL[profile.rol_principal]}{(profile.roles_extra ?? []).length > 0 && ` + ${(profile.roles_extra ?? []).map((a) => ROL_CORTO[a]).join(', ')}`}</p>}
            </div>
            {mode === 'supabase' && <BotonCambiarClave onClick={() => setCambiandoClave(true)} />}
            <button
              onClick={() => (abierta ? setSaliendo(true) : void signOut())}
              className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger"
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <CambiarClaveModal open={cambiandoClave} onClose={() => setCambiandoClave(false)} />
      <SalirModal open={saliendo} onClose={() => setSaliendo(false)} />
    </>
  );
}
