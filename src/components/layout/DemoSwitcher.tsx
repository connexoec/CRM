import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, RotateCcw, Eye, UserRoundPlus } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { registraJornada } from '@/lib/jornada';
import { repo } from '@/lib/data';
import { useAuth } from '@/hooks/useAuth';
import { ROL_LABEL } from '@/lib/labels';
import { Avatar } from '@/components/ui';
import { notify } from '@/store/uiStore';

/**
 * Solo modo demo: cambia de usuario al vuelo para ver cómo cambia el menú, los datos
 * visibles y las acciones permitidas según el rol. No existe en producción (Supabase).
 */
export function DemoSwitcher() {
  const { profile, signInAs } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const { data: users = [] } = useQuery({ queryKey: ['demo-users'], queryFn: () => repo.demoUsers?.() ?? [] });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  if (!profile) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 items-center gap-2 rounded-md border border-accent/30 bg-accent/[0.07] pl-2.5 pr-2 text-[12.5px] font-medium text-ink-primary transition-colors hover:border-accent/55 hover:bg-accent/10"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <Eye className="h-3.5 w-3.5 text-accent-text" />
        <span className="hidden text-ink-secondary sm:inline">Ver como</span>
        <span className="max-w-[110px] truncate">{profile.nombre.split(' ')[0]}</span>
        <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
      </button>

      {open && (
        <div
          role="listbox"
          className="glass-panel panel-ember absolute right-0 top-11 z-40 w-72 animate-fade-in-up rounded-lg p-1.5 shadow-pop"
        >
          <p className="eyebrow px-2.5 pb-1.5 pt-2">Modo demo · cambiar de usuario</p>
          {users.map((u) => {
            const active = u.id === profile.id;
            return (
              <button
                key={u.id}
                role="option"
                aria-selected={active}
                onClick={() => {
                  void signInAs(u.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors ${
                  active ? 'bg-accent/10' : 'hover:bg-veil/[0.06]'
                }`}
              >
                <Avatar name={u.nombre} size="sm" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[13px] font-medium text-ink-primary">{u.nombre}</span>
                  <span className="block truncate text-[11.5px] text-ink-muted">{ROL_LABEL[u.rol_principal]}</span>
                </span>
                {active && <Check className="h-4 w-4 text-accent-text" />}
              </button>
            );
          })}
          <div className="mt-1 border-t border-line pt-1">
            {registraJornada(profile) && (
              <button
                onClick={async () => {
                  await repo.demoPrimerIngreso?.();
                  setOpen(false);
                  await qc.invalidateQueries();
                  notify('Primer ingreso reiniciado: acepta la privacidad y arma tu horario.', 'success');
                }}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[12.5px] text-ink-secondary transition-colors hover:bg-veil/[0.06] hover:text-ink-primary"
              >
                <UserRoundPlus className="h-3.5 w-3.5" />
                Ver mi primer ingreso (privacidad y horario)
              </button>
            )}
            <button
              onClick={async () => {
                await repo.resetDemo?.();
                setOpen(false);
                notify('Datos de demostración restablecidos.', 'success');
                window.location.reload();
              }}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[12.5px] text-ink-secondary transition-colors hover:bg-veil/[0.06] hover:text-ink-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restablecer datos de ejemplo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
