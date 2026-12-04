import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, ClipboardList, Radio, Timer } from 'lucide-react';
import { Spinner, Tabs } from '@/components/ui';
import { EmptyState, PageHeader } from '@/components/layout/PageHeader';
import { useAceptaciones, useHorarios, useProfiles } from '@/hooks/useHub';
import { useAhora, useJornadasRecientes } from '@/hooks/useJornada';
import { CalendarioEquipoTab } from '@/features/jornada/CalendarioEquipoTab';
import { AvisosNavegador, EnVivoTab } from '@/features/jornada/EnVivoTab';
import { PersonaDrawer, RegistroTab } from '@/features/jornada/RegistroTab';
import { ZONA_ECUADOR, periodoActualEn } from '@/lib/jornada';

type TabJornadas = 'envivo' | 'calendario' | 'registro';
const TABS: TabJornadas[] = ['envivo', 'calendario', 'registro'];

/** Panel de Dirección General: quién trabaja, cuándo y cuánto. Todo se actualiza en tiempo real. */
export default function Jornadas() {
  const [params, setParams] = useSearchParams();
  const ahora = useAhora(15_000);
  const perfilesQ = useProfiles();
  const horariosQ = useHorarios(true);
  const aceptQ = useAceptaciones(true);
  const { sesiones, actividad } = useJornadasRecientes(true);
  const actual = periodoActualEn(ahora, ZONA_ECUADOR);
  const [periodo, setPeriodo] = useState(actual);

  const tabParam = params.get('tab') as TabJornadas | null;
  const tab: TabJornadas = tabParam && TABS.includes(tabParam) ? tabParam : 'envivo';
  const personaId = params.get('persona');

  const perfiles = perfilesQ.data ?? [];
  const horarios = horariosQ.data ?? [];
  const persona = useMemo(() => perfiles.find((p) => p.id === personaId) ?? null, [perfiles, personaId]);

  const ir = useCallback(
    (cambios: { tab?: TabJornadas; persona?: string | null }) =>
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          if (cambios.tab !== undefined) {
            if (cambios.tab === 'envivo') n.delete('tab');
            else n.set('tab', cambios.tab);
          }
          if (cambios.persona !== undefined) {
            if (cambios.persona) n.set('persona', cambios.persona);
            else n.delete('persona');
          }
          return n;
        },
        { replace: true },
      ),
    [setParams],
  );

  if (horariosQ.isError) {
    return (
      <div>
        <PageHeader eyebrow="Equipo" title="Horarios y jornadas" />
        <EmptyState
          icon={<Timer className="h-5 w-5" />}
          title="Falta activar las jornadas en la base de datos"
          hint="Aplica la migración 0007_hub_jornadas.sql en el SQL Editor de Supabase y recarga. Mientras tanto, nadie queda bloqueado al entrar."
        />
      </div>
    );
  }
  if (perfilesQ.isLoading || horariosQ.isLoading) {
    return (
      <div className="grid place-items-center py-24 text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Equipo"
        title="Horarios y jornadas"
        description="Los días y horas que arma cada persona, cuándo abre y cierra su jornada y cuándo está activa, en tiempo real y en la hora de Ecuador o la de su país."
        actions={<AvisosNavegador />}
      />

      <Tabs
        className="mb-5"
        value={tab}
        onChange={(t) => ir({ tab: t })}
        items={[
          { value: 'envivo', label: 'En vivo', icon: <Radio className="h-3.5 w-3.5" /> },
          { value: 'calendario', label: 'Calendario del mes', icon: <CalendarDays className="h-3.5 w-3.5" /> },
          { value: 'registro', label: 'Registro', icon: <ClipboardList className="h-3.5 w-3.5" /> },
        ]}
      />

      {tab === 'envivo' && (
        <EnVivoTab
          perfiles={perfiles}
          horarios={horarios}
          sesiones={sesiones.data ?? []}
          actividad={actividad.data ?? []}
          ahora={ahora}
          onPersona={(id) => ir({ persona: id })}
        />
      )}
      {tab === 'calendario' && (
        <CalendarioEquipoTab perfiles={perfiles} horarios={horarios} periodo={periodo} actual={actual} onPeriodo={setPeriodo} ahora={ahora} onPersona={(id) => ir({ persona: id })} />
      )}
      {tab === 'registro' && (
        <RegistroTab
          perfiles={perfiles}
          horarios={horarios}
          aceptaciones={aceptQ.data ?? []}
          periodo={periodo}
          actual={actual}
          onPeriodo={setPeriodo}
          ahora={ahora}
          onPersona={(id) => ir({ persona: id })}
        />
      )}

      <PersonaDrawer
        perfil={persona}
        onClose={() => ir({ persona: null })}
        perfiles={perfiles}
        horarios={horarios}
        aceptaciones={aceptQ.data ?? []}
        periodo={periodo}
        actual={actual}
        onPeriodo={setPeriodo}
        ahora={ahora}
      />
    </div>
  );
}
