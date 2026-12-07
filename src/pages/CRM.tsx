import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, BookOpen, CalendarDays, Plus, Receipt, Target, UserCog, Users, Wallet, Workflow } from 'lucide-react';
import { Button, Spinner, Tabs } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useCandidates, useCrmClientes, useCrmConfig, useCrmPagos, useCrmVentas, useLeadEvents, useLeads, useOutbox, useSedes, useSyncRuns, useVendedores } from '@/hooks/useHub';
import { veCalendarioDeArea } from '@/lib/areasCalendario';
import { horasSinContacto, resumenClientes } from '@/lib/crm';
import { VistaCalendario } from '@/features/calendario/VistaCalendario';
import { WikiDocs } from '@/features/diseno/BrandWiki';
import { calcularAlertasCrm, type TabCrm } from '@/features/crm/alertas';
import { ClienteDrawer } from '@/features/crm/ClienteDrawer';
import { ClienteFormModal } from '@/features/crm/ClienteFormModal';
import { ClientesTab } from '@/features/crm/ClientesTab';
import { ComisionesTab } from '@/features/crm/ComisionesTab';
import { LeadDrawer } from '@/features/crm/LeadDrawer';
import { LeadFormModal, PerdidaModal, VincularVentaModal } from '@/features/crm/LeadModals';
import { LeadsTab } from '@/features/crm/LeadsTab';
import { PuenteTab } from '@/features/crm/PuenteTab';
import { ResumenTab } from '@/features/crm/ResumenTab';
import { VendedorDrawer } from '@/features/crm/VendedorDrawer';
import { VendedoresTab } from '@/features/crm/VendedoresTab';
import { VentasTab } from '@/features/crm/VentasTab';
import type { Cliente, Lead } from '@/types/domain';

const TABS: TabCrm[] = ['resumen', 'leads', 'calendario', 'clientes', 'ventas', 'vendedores', 'comisiones', 'puente', 'guia'];

type Panel = 'lead' | 'cliente' | 'vendedor';

export default function CRM() {
  const { can, isCeo, profile, perms } = useAuth();
  const conCalendarioArea = veCalendarioDeArea(profile, perms, 'VENTAS');
  const [params, setParams] = useSearchParams();
  const { data: leads = [], isLoading } = useLeads();
  const { data: leadEvents = [] } = useLeadEvents();
  const { data: vendedores = [] } = useVendedores();
  const { data: clientes = [] } = useCrmClientes();
  const { data: ventas = [] } = useCrmVentas();
  const { data: pagos = [] } = useCrmPagos();
  const { data: config } = useCrmConfig();
  const { data: runs = [] } = useSyncRuns();
  const { data: outbox = [] } = useOutbox();
  const { data: sedes = [] } = useSedes();
  const { data: candidatos = [] } = useCandidates(can('RRHH', 'ver'));

  const tabParam = params.get('tab') as TabCrm | null;
  const tab: TabCrm = tabParam && TABS.includes(tabParam) ? tabParam : 'resumen';
  const leadId = params.get('lead');
  const clienteId = params.get('cliente');
  const vendedorId = params.get('vendedor');

  const hoy = useMemo(() => new Date(), []);
  const resumenes = useMemo(() => resumenClientes(clientes, ventas, hoy), [clientes, ventas, hoy]);
  const lead = useMemo(() => leads.find((l) => l.id === leadId) ?? null, [leads, leadId]);
  const resumenCliente = useMemo(() => resumenes.find((r) => r.cliente.id === clienteId) ?? null, [resumenes, clienteId]);
  const vendedor = useMemo(() => vendedores.find((v) => v.id === vendedorId) ?? null, [vendedores, vendedorId]);
  const alertas = useMemo(() => calcularAlertasCrm({ leads, vendedores, clientes, ventas, config, runs, hoy }), [leads, vendedores, clientes, ventas, config, runs, hoy]);

  const [formLead, setFormLead] = useState<{ lead: Lead | null } | null>(null);
  const [formCliente, setFormCliente] = useState<{ cliente: Cliente | null } | null>(null);
  const [perdida, setPerdida] = useState<Lead | null>(null);
  const [vincular, setVincular] = useState<Lead | null>(null);

  const ir = useCallback(
    (cambios: { tab?: TabCrm; abrir?: { panel: Panel; id: string } | null }) => {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          if (cambios.tab !== undefined) {
            if (cambios.tab === 'resumen') n.delete('tab');
            else n.set('tab', cambios.tab);
          }
          if (cambios.abrir !== undefined) {
            // Un solo cajón a la vez: abrir uno cierra los demás.
            for (const k of ['lead', 'cliente', 'vendedor']) n.delete(k);
            if (cambios.abrir) n.set(cambios.abrir.panel, cambios.abrir.id);
          }
          return n;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const abrirLead = useCallback((id: string) => ir({ abrir: { panel: 'lead', id } }), [ir]);
  const abrirCliente = useCallback((id: string) => ir({ abrir: { panel: 'cliente', id } }), [ir]);
  const abrirVendedor = useCallback((id: string) => ir({ abrir: { panel: 'vendedor', id } }), [ir]);
  const cerrar = useCallback(() => ir({ abrir: null }), [ir]);

  // Un enlace a algo que ya no existe (o sin permiso) se limpia solo.
  useEffect(() => {
    if (isLoading) return;
    if ((leadId && !lead) || (clienteId && !resumenCliente && clientes.length > 0) || (vendedorId && !vendedor && vendedores.length > 0)) cerrar();
  }, [isLoading, leadId, lead, clienteId, resumenCliente, clientes.length, vendedorId, vendedor, vendedores.length, cerrar]);

  const puedeCrear = can('VENTAS', 'crear');
  const puedeEditar = can('VENTAS', 'editar');

  const desatendidos = leads.filter((l) => {
    const h = horasSinContacto(l, hoy);
    return h != null && h > (config?.sla_contacto_horas ?? 24);
  }).length;
  const avisosPuente = alertas.filter((a) => a.id.startsWith('sync-')).length;
  const porRenovar = resumenes.filter((r) => r.estado === 'POR_RENOVAR' || r.estado === 'PRUEBA_VENCIDA').length;

  return (
    <div>
      <PageHeader
        eyebrow="CRM de ventas"
        title="CRM de ventas"
        description="Prospectos que llegan solos, repartidos entre los vendedores certificados y conectados con Connexo Sellers: cada venta, cliente y comisión se actualiza sin cargar nada dos veces."
        actions={
          puedeCrear && (tab === 'resumen' || tab === 'leads') ? (
            <Button onClick={() => setFormLead({ lead: null })}>
              <Plus className="h-4 w-4" /> Nuevo prospecto
            </Button>
          ) : puedeCrear && tab === 'clientes' ? (
            <Button onClick={() => setFormCliente({ cliente: null })}>
              <Plus className="h-4 w-4" /> Nuevo cliente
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
          { value: 'leads', label: 'Prospectos', icon: <Target className="h-3.5 w-3.5" />, count: desatendidos > 0 ? desatendidos : undefined },
          ...(conCalendarioArea ? [{ value: 'calendario' as const, label: 'Calendario', icon: <CalendarDays className="h-3.5 w-3.5" /> }] : []),
          { value: 'clientes', label: 'Clientes', icon: <Users className="h-3.5 w-3.5" />, count: porRenovar > 0 ? porRenovar : undefined },
          { value: 'ventas', label: 'Ventas', icon: <Receipt className="h-3.5 w-3.5" /> },
          { value: 'vendedores', label: 'Vendedores', icon: <UserCog className="h-3.5 w-3.5" /> },
          { value: 'comisiones', label: 'Comisiones', icon: <Wallet className="h-3.5 w-3.5" /> },
          { value: 'puente', label: 'Puente Sellers', icon: <Workflow className="h-3.5 w-3.5" />, count: avisosPuente > 0 ? avisosPuente : undefined },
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
              leads={leads}
              leadEvents={leadEvents}
              vendedores={vendedores}
              clientes={clientes}
              ventas={ventas}
              config={config}
              alertas={alertas}
              onAbrirLead={abrirLead}
              onAbrirCliente={abrirCliente}
              onAbrirVendedor={abrirVendedor}
              onIrA={(t) => ir({ tab: t })}
            />
          )}
          {tab === 'leads' && <LeadsTab leads={leads} vendedores={vendedores} config={config} puedeCrear={puedeCrear} puedeEditar={puedeEditar} onAbrir={abrirLead} onNuevo={() => setFormLead({ lead: null })} onPerdido={setPerdida} onGanar={setVincular} />}
          {tab === 'calendario' && (
            <VistaCalendario
              area="VENTAS"
              onAbrir={(i) => {
                if (i.origen !== 'lead') return false;
                abrirLead(i.refId);
                return true;
              }}
            />
          )}
          {tab === 'clientes' && <ClientesTab clientes={clientes} ventas={ventas} vendedores={vendedores} puedeCrear={puedeCrear} esCeo={isCeo} onAbrir={abrirCliente} onNuevo={() => setFormCliente({ cliente: null })} />}
          {tab === 'ventas' && <VentasTab ventas={ventas} clientes={clientes} vendedores={vendedores} leads={leads} esCeo={isCeo} onAbrirCliente={abrirCliente} onAbrirVendedor={abrirVendedor} onAbrirLead={abrirLead} />}
          {tab === 'vendedores' && <VendedoresTab vendedores={vendedores} ventas={ventas} leads={leads} candidatos={candidatos} sedes={sedes} puedeEditar={puedeEditar} onAbrir={abrirVendedor} />}
          {tab === 'comisiones' && <ComisionesTab vendedores={vendedores} ventas={ventas} pagos={pagos} config={config} esCeo={isCeo} onAbrirVendedor={abrirVendedor} onIrAPuente={() => ir({ tab: 'puente' })} />}
          {tab === 'puente' && <PuenteTab config={config} runs={runs} outbox={outbox} vendedores={vendedores} esCeo={isCeo} puedeEditar={puedeEditar} puedeCrear={puedeCrear} />}
          {tab === 'guia' && <WikiDocs area="VENTAS" titulo="Guía del CRM de ventas" vacio="Todavía no hay documentos en la guía del CRM." />}
        </>
      )}

      <LeadDrawer
        lead={lead}
        vendedores={vendedores}
        ventas={ventas}
        clientes={clientes}
        eventos={leadEvents}
        config={config}
        onClose={cerrar}
        onEditar={(l) => setFormLead({ lead: l })}
        onPerdido={setPerdida}
        onGanar={setVincular}
        onAbrirCliente={abrirCliente}
        onAbrirVendedor={abrirVendedor}
      />
      <ClienteDrawer resumen={resumenCliente} vendedores={vendedores} leads={leads} onClose={cerrar} onEditar={(id) => setFormCliente({ cliente: clientes.find((c) => c.id === id) ?? null })} onAbrirLead={abrirLead} onAbrirVendedor={abrirVendedor} />
      <VendedorDrawer vendedor={vendedor} vendedores={vendedores} ventas={ventas} leads={leads} candidatos={candidatos} sedes={sedes} puedeEditar={puedeEditar} onClose={cerrar} onAbrirLead={abrirLead} onAbrirVendedor={abrirVendedor} />

      <LeadFormModal
        open={!!formLead}
        lead={formLead?.lead ?? null}
        onClose={() => setFormLead(null)}
        onGuardado={(l) => {
          // Un prospecto nuevo se abre al guardarlo, para seguir con su primer contacto.
          if (!formLead?.lead) ir({ tab: tab === 'resumen' ? 'leads' : tab, abrir: { panel: 'lead', id: l.id } });
        }}
      />
      <ClienteFormModal open={!!formCliente} cliente={formCliente?.cliente ?? null} onClose={() => setFormCliente(null)} onGuardado={(c) => !formCliente?.cliente && abrirCliente(c.id)} />
      <PerdidaModal lead={perdida} onClose={() => setPerdida(null)} />
      <VincularVentaModal lead={vincular} ventas={ventas} leads={leads} onClose={() => setVincular(null)} />
    </div>
  );
}
