import { useMemo, useState } from 'react';
import { ClipboardPlus, Users } from 'lucide-react';
import { Avatar, Button } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { Stat } from '@/components/shared';
import { useUpdateMiTarea } from '@/hooks/useMiEspacio';
import { ROL_CORTO, ROL_LABEL } from '@/lib/labels';
import { estaAbierta, resumenEquipo, type ResumenPersona } from '@/lib/miEspacio';
import type { Profile, UserTask } from '@/types/domain';
import { TareaFila } from './parts';

const VISIBLES = 4;

interface EquipoTabProps {
  tareas: UserTask[];
  perfiles: Profile[];
  yo: Profile | null;
  onAbrir: (id: string) => void;
  onAsignar: (personaId: string) => void;
}

/** Solo Dirección General: qué tiene asignada cada persona del equipo, quién va atrasada y quién aún no abrió lo suyo. */
export function EquipoTab({ tareas, perfiles, yo, onAbrir, onAsignar }: EquipoTabProps) {
  const resumen = useMemo(() => resumenEquipo(tareas, perfiles, yo?.id), [tareas, perfiles, yo?.id]);
  const abiertas = resumen.reduce((s, r) => s + r.abiertas.length, 0);
  const vencidas = resumen.reduce((s, r) => s + r.vencidas, 0);
  const sinAbrir = resumen.reduce((s, r) => s + r.nuevas, 0);

  if (resumen.length === 0) {
    return <EmptyState icon={<Users className="h-5 w-5" />} title="Todavía no hay equipo" hint="Crea cuentas desde «Equipo y permisos» y aquí podrás asignarles tareas." />;
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Asignadas abiertas" value={abiertas} hint="Entre todo el equipo" ember={vencidas > 0} />
        <Stat label="Vencidas" value={vencidas} hint={vencidas > 0 ? 'Pasaron su fecha límite' : 'Nada atrasado'} />
        <Stat label="Sin abrir" value={sinAbrir} hint={sinAbrir > 0 ? 'Aún no las ve quien las recibió' : 'Todo el equipo está al tanto'} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {resumen.map((r) => (
          <TarjetaPersona key={r.persona.id} r={r} perfiles={perfiles} yo={yo} onAbrir={onAbrir} onAsignar={() => onAsignar(r.persona.id)} />
        ))}
      </div>

      <p className="max-w-3xl text-xs leading-relaxed text-ink-muted">Aquí solo aparece lo que tú o Dirección General asignaron. Las tareas y notas personales de cada quien son privadas: no se ven desde aquí.</p>
    </div>
  );
}

function TarjetaPersona({ r, perfiles, yo, onAbrir, onAsignar }: { r: ResumenPersona; perfiles: Profile[]; yo: Profile | null; onAbrir: (id: string) => void; onAsignar: () => void }) {
  const actualizar = useUpdateMiTarea();
  const [todas, setTodas] = useState(false);
  const lista = todas ? r.abiertas : r.abiertas.slice(0, VISIBLES);
  const resto = r.abiertas.length - lista.length;

  return (
    <article className={`glass-panel overflow-hidden rounded-lg ${r.vencidas > 0 ? 'panel-ember' : ''}`}>
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Avatar name={r.persona.nombre} size="md" />
        <div className="min-w-0 flex-1 leading-tight">
          <h3 className="truncate text-[14px] font-medium text-ink-primary">{r.persona.nombre}</h3>
          <p className="eyebrow mt-1 !text-[9.5px]">{ROL_LABEL[r.persona.rol_principal]}{(r.persona.roles_extra ?? []).length > 0 && ` + ${(r.persona.roles_extra ?? []).map((a) => ROL_CORTO[a]).join(', ')}`}</p>
        </div>
        <Button size="sm" variant="secondary" onClick={onAsignar}>
          <ClipboardPlus className="h-3.5 w-3.5" /> Asignar
        </Button>
      </header>

      <dl className="grid grid-cols-4 divide-x divide-line border-b border-line text-center">
        {[
          { k: 'Abiertas', v: r.abiertas.length, tono: '' },
          { k: 'Vencidas', v: r.vencidas, tono: r.vencidas > 0 ? 'text-danger' : '' },
          { k: 'Sin abrir', v: r.nuevas, tono: r.nuevas > 0 ? 'text-warning' : '' },
          { k: 'Hechas', v: r.hechas, tono: '' },
        ].map((c) => (
          <div key={c.k} className="px-2 py-2.5">
            <dd className={`num text-[18px] font-medium leading-none ${c.tono || 'text-ink-primary'}`}>{c.v}</dd>
            <dt className="eyebrow mt-1.5 !text-[9px]">{c.k}</dt>
          </div>
        ))}
      </dl>

      {r.abiertas.length === 0 ? (
        <p className="px-4 py-6 text-center text-[13px] text-ink-muted">{r.todas.length === 0 ? 'Todavía no le has asignado nada.' : 'Está al día: no tiene tareas abiertas.'}</p>
      ) : (
        <>
          <ul className="divide-hair">
            {lista.map((t) => (
              <TareaFila
                key={t.id}
                tarea={t}
                perfiles={perfiles}
                yo={yo}
                contexto="persona"
                onAbrir={() => onAbrir(t.id)}
                onAlternar={() => actualizar.mutate({ id: t.id, patch: { estado: estaAbierta(t) ? 'HECHA' : 'PENDIENTE' } })}
              />
            ))}
          </ul>
          {(resto > 0 || todas) && (
            <button onClick={() => setTodas((v) => !v)} className="w-full border-t border-line px-4 py-2.5 text-center text-xs font-medium text-accent-text transition-colors hover:bg-veil/[0.04]">
              {todas ? 'Ver menos' : `Ver ${resto} más`}
            </button>
          )}
        </>
      )}
    </article>
  );
}
