import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, BookOpen, CalendarDays, Link2, Megaphone, Plus, Wallet } from 'lucide-react';
import { Button, Spinner, Tabs } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { PanelVencidas } from '@/components/Vencidas';
import { useAuth } from '@/hooks/useAuth';
import { useBudgets, useCampaigns, useMetrics, useUtmLinks } from '@/hooks/useHub';
import { veCalendarioDeArea } from '@/lib/areasCalendario';
import { parseDia } from '@/lib/format';
import { pendientesDeCampanas } from '@/lib/vencidas';
import { VistaCalendario } from '@/features/calendario/VistaCalendario';
import { WikiDocs } from '@/features/diseno/BrandWiki';
import type { TabMarketing } from '@/features/marketing/alertas';
import { CampaignDrawer } from '@/features/marketing/CampaignDrawer';
import { CampaignFormModal } from '@/features/marketing/CampaignFormModal';
import { CampanasTab } from '@/features/marketing/CampanasTab';
import { DecisionModal } from '@/features/marketing/DecisionModal';
import { MetricFormModal } from '@/features/marketing/MetricFormModal';
import { PresupuestosTab } from '@/features/marketing/PresupuestosTab';
import { ResumenTab } from '@/features/marketing/ResumenTab';
import { UtmTab } from '@/features/marketing/UtmTab';
import type { Campaign, CampanaEstado } from '@/types/domain';

const TABS: TabMarketing[] = ['resumen', 'campanas', 'calendario', 'presupuestos', 'utm', 'guia'];

export default function Marketing() {
  const { can, isCeo, profile, perms } = useAuth();
  const conCalendarioArea = veCalendarioDeArea(profile, perms, 'MARKETING');
  const [params, setParams] = useSearchParams();
  const { data: campanas = [], isLoading } = useCampaigns();
  const { data: metricas = [] } = useMetrics();
  const { data: presupuestos = [] } = useBudgets();
  const { data: utm = [] } = useUtmLinks();

  const tabParam = params.get('tab') as TabMarketing | null;
  const tab: TabMarketing = tabParam && TABS.includes(tabParam) ? tabParam : 'resumen';
  const abiertaId = params.get('campana');
  const abierta = useMemo(() => campanas.find((c) => c.id === abiertaId) ?? null, [campanas, abiertaId]);

  const [estadoFiltro, setEstadoFiltro] = useState<'todos' | CampanaEstado>('todos');
  const [formulario, setFormulario] = useState<{ campana: Campaign | null } | null>(null);
  const [decision, setDecision] = useState<{ campana: Campaign; modo: 'APROBADA' | 'RECHAZADA' } | null>(null);
  const [dia, setDia] = useState<{ campana: Campaign; fecha?: string } | null>(null);
  const [utmCampana, setUtmCampana] = useState<string | null>(null);

  const ir = useCallback(
    (cambios: { tab?: TabMarketing; campana?: string | null }) => {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          if (cambios.tab !== undefined) {
            if (cambios.tab === 'resumen') n.delete('tab');
            else n.set('tab', cambios.tab);
          }
          if (cambios.campana !== undefined) {
            if (cambios.campana) n.set('campana', cambios.campana);
            else n.delete('campana');
          }
          return n;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // La campaña preseleccionada en Enlaces UTM solo vale mientras se está en esa pestaña.
  useEffect(() => {
    if (tab !== 'utm') setUtmCampana(null);
  }, [tab]);

  // Un enlace a una campaña que ya no existe (o sin permiso) se limpia solo.
  useEffect(() => {
    if (abiertaId && !isLoading && !abierta) ir({ campana: null });
  }, [abiertaId, abierta, isLoading, ir]);

  const porAprobar = campanas.filter((c) => c.estado === 'PENDIENTE_APROBACION').length;
  const puedeCrear = can('MARKETING', 'crear');
  const puedeEditar = can('MARKETING', 'editar');

  const abrirCampana = (id: string) => ir({ campana: id });

  const irA = (t: TabMarketing) => {
    if (t === 'campanas' && isCeo && porAprobar > 0) setEstadoFiltro('PENDIENTE_APROBACION');
    ir({ tab: t });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Marketing y campañas"
        title="Marketing"
        description="Presupuesto aprobado por Dirección General, embudos de captación de vendedores y prospectos, y costo por adquisición en un solo lugar."
        actions={
          puedeCrear && (tab === 'resumen' || tab === 'campanas') ? (
            <Button onClick={() => setFormulario({ campana: null })}>
              <Plus className="h-4 w-4" /> Nueva campaña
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
          { value: 'campanas', label: 'Campañas', icon: <Megaphone className="h-3.5 w-3.5" />, count: isCeo && porAprobar > 0 ? porAprobar : undefined },
          ...(conCalendarioArea ? [{ value: 'calendario' as const, label: 'Calendario', icon: <CalendarDays className="h-3.5 w-3.5" /> }] : []),
          { value: 'presupuestos', label: 'Presupuestos', icon: <Wallet className="h-3.5 w-3.5" /> },
          { value: 'utm', label: 'Enlaces UTM', icon: <Link2 className="h-3.5 w-3.5" /> },
          { value: 'guia', label: 'Guía', icon: <BookOpen className="h-3.5 w-3.5" /> },
        ]}
      />

      {isLoading ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <>
          {(tab === 'resumen' || tab === 'campanas') && (
            <PanelVencidas
              filas={pendientesDeCampanas(campanas, metricas).map((f) => ({
                id: f.id,
                titulo: f.campana.nombre,
                detalle: f.motivo,
                desde: parseDia(f.desde).toISOString(),
                onAbrir: () => abrirCampana(f.campana.id),
              }))}
            />
          )}
          {tab === 'resumen' && (
            <ResumenTab
              campanas={campanas}
              metricas={metricas}
              presupuestos={presupuestos}
              esCeo={isCeo}
              puedeEditar={puedeEditar}
              onAbrirCampana={abrirCampana}
              onIrA={irA}
              onRegistrarDia={(id, fecha) => {
                const campana = campanas.find((c) => c.id === id);
                if (campana) setDia({ campana, fecha });
              }}
            />
          )}
          {tab === 'campanas' && (
            <CampanasTab
              campanas={campanas}
              metricas={metricas}
              estado={estadoFiltro}
              onEstado={setEstadoFiltro}
              esCeo={isCeo}
              puedeCrear={puedeCrear}
              onAbrir={abrirCampana}
              onNueva={() => setFormulario({ campana: null })}
              onDecidir={(campana, modo) => setDecision({ campana, modo })}
            />
          )}
          {tab === 'presupuestos' && <PresupuestosTab campanas={campanas} metricas={metricas} presupuestos={presupuestos} esCeo={isCeo} onAbrirCampana={abrirCampana} />}
          {tab === 'calendario' && (
            <VistaCalendario
              area="MARKETING"
              onAbrir={(i) => {
                if (i.origen !== 'campana') return false;
                abrirCampana(i.refId);
                return true;
              }}
            />
          )}
          {tab === 'utm' && <UtmTab campanas={campanas} utm={utm} campanaId={utmCampana} />}
          {tab === 'guia' && <WikiDocs area="MARKETING" titulo="Guía de Marketing" vacio="Todavía no hay documentos en la guía de Marketing." />}
        </>
      )}

      <CampaignDrawer
        campana={abierta}
        metricas={metricas}
        utm={utm}
        onClose={() => ir({ campana: null })}
        onEditar={(c) => setFormulario({ campana: c })}
        onDecidir={(campana, modo) => setDecision({ campana, modo })}
        onRegistrarDia={(campana, fecha) => setDia({ campana, fecha })}
        onVerEnlaces={(c) => {
          setUtmCampana(c.id);
          ir({ tab: 'utm', campana: null });
        }}
      />

      <CampaignFormModal
        open={!!formulario}
        campana={formulario?.campana ?? null}
        campanas={campanas}
        presupuestos={presupuestos}
        onClose={() => setFormulario(null)}
        onGuardada={(c) => {
          if (!formulario?.campana) {
            setEstadoFiltro('todos');
            ir({ tab: 'campanas', campana: c.id });
          }
        }}
      />

      <DecisionModal open={!!decision} campana={decision?.campana ?? null} modo={decision?.modo ?? 'APROBADA'} campanas={campanas} presupuestos={presupuestos} onClose={() => setDecision(null)} />

      {dia && <MetricFormModal open campana={dia.campana} existentes={metricas.filter((m) => m.campaign_id === dia.campana.id)} fechaInicial={dia.fecha} onClose={() => setDia(null)} />}
    </div>
  );
}
