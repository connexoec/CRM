import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, BookOpen, CalendarDays, GraduationCap, Plus, Users } from 'lucide-react';
import { Button, Spinner, Tabs } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useCandidateChecks, useCandidateEvents, useCandidates, useChecklistItems, useEvents, useProfiles } from '@/hooks/useHub';
import { veCalendarioDeArea } from '@/lib/areasCalendario';
import { addDays } from '@/lib/format';
import { estaEstancado } from '@/lib/rrhh';
import { WikiDocs } from '@/features/diseno/BrandWiki';
import { EventModal } from '@/features/calendario/EventModal';
import { VistaCalendario } from '@/features/calendario/VistaCalendario';
import type { TabRrhh } from '@/features/rrhh/alertas';
import { CandidateDrawer } from '@/features/rrhh/CandidateDrawer';
import { CandidateFormModal } from '@/features/rrhh/CandidateFormModal';
import { FormacionTab } from '@/features/rrhh/FormacionTab';
import { ItemFormModal } from '@/features/rrhh/ItemFormModal';
import { PipelineTab } from '@/features/rrhh/PipelineTab';
import { ResumenTab } from '@/features/rrhh/ResumenTab';
import { SalidaModal } from '@/features/rrhh/SalidaModal';
import type { Candidate, ChecklistItem, EtapaVendedor, TipoItem } from '@/types/domain';

const TABS: TabRrhh[] = ['resumen', 'pipeline', 'calendario', 'formacion', 'guia'];

export default function RRHH() {
  const { can, profile, perms } = useAuth();
  const conCalendarioArea = veCalendarioDeArea(profile, perms, 'RRHH');
  const [params, setParams] = useSearchParams();
  const { data: candidatos = [], isLoading } = useCandidates();
  const { data: items = [] } = useChecklistItems();
  const { data: checks = [] } = useCandidateChecks();
  const { data: eventos = [] } = useCandidateEvents();
  const { data: perfiles = [] } = useProfiles();
  const verCalendario = can('CALENDARIO', 'ver');
  const { data: calendario = [] } = useEvents(verCalendario);

  const tabParam = params.get('tab') as TabRrhh | null;
  const tab: TabRrhh = tabParam && TABS.includes(tabParam) ? tabParam : 'resumen';
  const abiertoId = params.get('candidato');
  const abierto = useMemo(() => candidatos.find((c) => c.id === abiertoId) ?? null, [candidatos, abiertoId]);

  const [formulario, setFormulario] = useState<{ candidato: Candidate | null } | null>(null);
  const [salida, setSalida] = useState<Candidate | null>(null);
  const [item, setItem] = useState<{ item: ChecklistItem | null; etapa: EtapaVendedor; tipo: TipoItem } | null>(null);
  const [jornada, setJornada] = useState(false);

  const ir = useCallback(
    (cambios: { tab?: TabRrhh; candidato?: string | null }) => {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          if (cambios.tab !== undefined) {
            if (cambios.tab === 'resumen') n.delete('tab');
            else n.set('tab', cambios.tab);
          }
          if (cambios.candidato !== undefined) {
            if (cambios.candidato) n.set('candidato', cambios.candidato);
            else n.delete('candidato');
          }
          return n;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // Un enlace a un candidato que ya no existe (o sin permiso) se limpia solo.
  useEffect(() => {
    if (abiertoId && !isLoading && !abierto) ir({ candidato: null });
  }, [abiertoId, abierto, isLoading, ir]);

  const hoy = useMemo(() => new Date(), []);
  const estancados = candidatos.filter((c) => estaEstancado(c, hoy)).length;
  const puedeCrear = can('RRHH', 'crear');
  const puedeEditar = can('RRHH', 'editar');
  const puedeEliminar = can('RRHH', 'eliminar');

  // Mañana a las 10:00 para «Programar jornada».
  const inicioJornada = useMemo(() => {
    const d = addDays(new Date(), 1);
    d.setHours(10, 0, 0, 0);
    return d;
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="RR.HH. y onboarding"
        title="RR.HH."
        description="Del postulante al vendedor activo: etapas, requisitos de cada una, material de capacitación y alertas cuando alguien se queda atascado."
        actions={
          puedeCrear && (tab === 'resumen' || tab === 'pipeline') ? (
            <Button onClick={() => setFormulario({ candidato: null })}>
              <Plus className="h-4 w-4" /> Nuevo postulante
            </Button>
          ) : undefined
        }
      />

      <Tabs
        className="mb-5"
        value={tab}
        onChange={(t) => ir({ tab: t })}
        items={[
          { value: 'resumen', label: 'Resumen', icon: <BarChart3 className="h-3.5 w-3.5" /> },
          { value: 'pipeline', label: 'Pipeline', icon: <Users className="h-3.5 w-3.5" />, count: estancados > 0 ? estancados : undefined },
          ...(conCalendarioArea ? [{ value: 'calendario' as const, label: 'Calendario', icon: <CalendarDays className="h-3.5 w-3.5" /> }] : []),
          { value: 'formacion', label: 'Formación y listas', icon: <GraduationCap className="h-3.5 w-3.5" /> },
          { value: 'guia', label: 'Guía', icon: <BookOpen className="h-3.5 w-3.5" /> },
        ]}
      />

      {isLoading ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <>
          {tab === 'resumen' && (
            <ResumenTab
              candidatos={candidatos}
              items={items}
              checks={checks}
              eventos={eventos}
              jornadas={verCalendario ? calendario : null}
              puedeProgramar={can('CALENDARIO', 'crear')}
              onAbrirCandidato={(id) => ir({ candidato: id })}
              onIrA={(t) => ir({ tab: t })}
              onProgramar={() => setJornada(true)}
            />
          )}
          {tab === 'pipeline' && (
            <PipelineTab
              candidatos={candidatos}
              items={items}
              checks={checks}
              perfiles={perfiles}
              puedeCrear={puedeCrear}
              puedeMover={puedeEditar}
              onAbrir={(id) => ir({ candidato: id })}
              onNuevo={() => setFormulario({ candidato: null })}
            />
          )}
          {tab === 'calendario' && (
            <VistaCalendario
              area="RRHH"
              onAbrir={(i) => {
                if (i.origen !== 'candidato') return false;
                ir({ candidato: i.refId });
                return true;
              }}
            />
          )}
          {tab === 'formacion' && (
            <FormacionTab
              items={items}
              checks={checks}
              candidatos={candidatos}
              puedeCrear={puedeCrear}
              puedeEditar={puedeEditar}
              puedeEliminar={puedeEliminar}
              onNuevo={(etapa, tipo) => setItem({ item: null, etapa, tipo })}
              onEditar={(i) => setItem({ item: i, etapa: i.etapa, tipo: i.tipo })}
            />
          )}
          {tab === 'guia' && <WikiDocs area="RRHH" titulo="Guía de RR.HH." vacio="Todavía no hay documentos en la guía de RR.HH." />}
        </>
      )}

      <CandidateDrawer
        candidato={abierto}
        items={items}
        checks={checks}
        eventos={eventos}
        onClose={() => ir({ candidato: null })}
        onEditar={(c) => setFormulario({ candidato: c })}
        onSalida={setSalida}
      />

      <CandidateFormModal
        open={!!formulario}
        candidato={formulario?.candidato ?? null}
        onClose={() => setFormulario(null)}
        onGuardado={(c) => {
          // Un postulante nuevo se abre al guardarlo, para seguir con su checklist.
          if (!formulario?.candidato) ir({ tab: tab === 'resumen' ? 'pipeline' : tab, candidato: c.id });
        }}
      />

      <SalidaModal candidato={salida} onClose={() => setSalida(null)} />

      <ItemFormModal open={!!item} item={item?.item ?? null} etapa={item?.etapa ?? 'POSTULANTE'} tipoInicial={item?.tipo} items={items} onClose={() => setItem(null)} />

      <EventModal open={jornada} onClose={() => setJornada(false)} event={null} access={[]} start={inicioJornada} tipoInicial="CAPACITACION" tituloInicial="Jornada de onboarding" />
    </div>
  );
}
