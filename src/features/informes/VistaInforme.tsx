import { useState } from 'react';
import { ArrowLeft, Check, FileDown, MessageSquare, Undo2 } from 'lucide-react';
import { Button, Spinner, Textarea } from '@/components/ui';
import { EstadoPedidoBadge, TextoDelInforme } from '@/features/informes/pedidoParts';
import { SinDatos } from '@/features/informes/piezas';
import { useImpresion } from '@/features/informes/useImpresion';
import {
  useActividad,
  useBudgets,
  useCampaigns,
  useCandidates,
  useCrmVentas,
  useHorarios,
  useLeads,
  useMetrics,
  usePosts,
  useProfiles,
  useSesiones,
  useSysErrors,
  useTasks,
  useVendedores,
} from '@/hooks/useHub';
import { useAhora } from '@/hooks/useJornada';
import { useRevisarInforme } from '@/hooks/usePedidos';
import { fmtDate, fmtTime } from '@/lib/format';
import { diaEc } from '@/lib/informes';
import { sumarDias } from '@/lib/jornada';
import { ROL_LABEL } from '@/lib/labels';
import { NOTA_REVISION_MAX, cifrasDelArea, estadoDePedido, fmtPeriodoCubierto, llegoTarde } from '@/lib/pedidos';
import { notify } from '@/store/uiStore';
import type { InformeEscrito, Profile, UserTask } from '@/types/domain';

const cuando = (iso: string) => `${fmtDate(iso)} a las ${fmtTime(iso)}`;

interface VistaInformeProps {
  tarea: UserTask;
  /** Nulo mientras no lo haya enviado (el borrador es de quien lo escribe). */
  informe: InformeEscrito | null;
  miTareas: UserTask[];
  onVolver: () => void;
  onConversar: () => void;
}

/** Un informe recibido: lo que escribió la persona y lo que el Hub sabe de su área. Aprobar, devolver y PDF, solo Dirección. */
export function VistaInforme({ tarea, informe, miTareas, onVolver, onConversar }: VistaInformeProps) {
  const ahora = useAhora(60_000);
  const hoy = diaEc(ahora);
  const perfiles = useProfiles();
  const persona = perfiles.data?.find((p) => p.id === tarea.asignado_a) ?? null;
  const revisar = useRevisarInforme();
  const [nota, setNota] = useState('');

  const estado = estadoDePedido(tarea, informe, hoy);
  const periodo = tarea.cubre_desde && tarea.cubre_hasta ? { desde: tarea.cubre_desde, hasta: tarea.cubre_hasta } : null;
  const nombre = persona?.nombre ?? 'Alguien del equipo';

  useImpresion(`Informe de ${nombre} · ${tarea.titulo}`);

  const decidir = (aprobar: boolean) => {
    if (!aprobar && !nota.trim()) {
      notify('Escribe qué falta para devolverlo.', 'error');
      return;
    }
    revisar.mutate(
      { taskId: tarea.id, aprobar, nota: nota.trim() || null },
      {
        onSuccess: () => {
          notify(aprobar ? 'Informe aprobado.' : 'Se lo devolviste con tu nota.', 'success');
          setNota('');
        },
      },
    );
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="ghost" size="sm" onClick={onVolver}>
          <ArrowLeft className="h-4 w-4" /> Volver a los pedidos
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onConversar}>
            <MessageSquare className="h-4 w-4" /> Conversación y fecha
          </Button>
          <Button onClick={() => window.print()} disabled={!informe}>
            <FileDown className="h-4 w-4" /> Descargar PDF
          </Button>
        </div>
      </div>

      <header className="mb-5">
        <p className="eyebrow mb-1 hidden print:block">Connexo · Informe de área · generado el {fmtDate(new Date(ahora))}</p>
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-[22px] font-semibold text-ink-primary">{tarea.titulo}</h2>
          <span className="print:hidden">
            <EstadoPedidoBadge estado={estado} />
          </span>
        </div>
        <p className="mt-1 text-[13px] text-ink-secondary">
          {nombre}
          {persona ? ` · ${ROL_LABEL[persona.rol_principal]}` : ''}
          {periodo ? ` · ${fmtPeriodoCubierto(periodo.desde, periodo.hasta)}` : ''}
        </p>
        <p className="mt-0.5 text-xs text-ink-muted">
          {informe?.enviado_en ? `Enviado el ${cuando(informe.enviado_en)}` : 'Todavía sin enviar'}
          {llegoTarde(tarea) ? ' · llegó después de la fecha' : ''}
        </p>
        {tarea.descripcion && <p className="mt-2 max-w-3xl whitespace-pre-wrap text-xs leading-relaxed text-ink-muted">Lo que pediste: {tarea.descripcion}</p>}
      </header>

      <div className="space-y-6">
        <section className="glass-panel rounded-lg p-4 sm:p-5">
          {informe ? <TextoDelInforme informe={informe} /> : <p className="text-[13px] text-ink-muted">Todavía no te lo ha enviado. Lo que esté escribiendo lo verás cuando lo envíe.</p>}
        </section>

        {persona && periodo && <CifrasDeSuArea persona={persona} desde={periodo.desde} hasta={periodo.hasta} miTareas={miTareas} />}

        {informe && (
          <section className="print:hidden">
            {informe.aprobado_en ? (
              <p className="text-[13px] text-ink-secondary">Aprobado el {cuando(informe.aprobado_en)}.</p>
            ) : informe.enviado_en ? (
              <div className="glass-panel space-y-3 rounded-lg p-4">
                <Textarea id="nota-revision" label="Tu nota (obligatoria si lo devuelves)" maxLength={NOTA_REVISION_MAX} value={nota} onChange={(e) => setNota(e.target.value)} />
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" onClick={() => decidir(false)} disabled={revisar.isPending}>
                    <Undo2 className="h-4 w-4" /> Devolver
                  </Button>
                  <Button onClick={() => decidir(true)} loading={revisar.isPending}>
                    <Check className="h-4 w-4" /> Aprobar
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-ink-secondary">Lo devolviste el {cuando(informe.devuelto_en!)}; todavía no te lo vuelve a enviar.</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

/** Cifras del área en el periodo del informe. Se calculan aquí, en la pantalla de Dirección: quien escribe el informe no las ve. */
function CifrasDeSuArea({ persona, desde, hasta, miTareas }: { persona: Profile; desde: string; hasta: string; miTareas: UserTask[] }) {
  const ahora = useAhora(60_000);
  const rol = persona.rol_principal;
  const redes = rol === 'REDES';
  const comercial = rol === 'MARKETING' || rol === 'VENTAS';
  const resto = rol === 'RRHH' || rol === 'SISTEMAS';

  const perfiles = useProfiles();
  const diseno = useTasks('DISENO');
  const videos = useTasks('AUDIOVISUAL');
  const sistemas = useTasks('SISTEMAS');
  const seo = useTasks('SEO');
  const horarios = useHorarios();
  const sesiones = useSesiones(desde, hasta);
  const actividad = useActividad(`${sumarDias(desde, -1)}T00:00:00Z`, `${sumarDias(hasta, 2)}T00:00:00Z`);
  const posts = usePosts(redes);
  const ventas = useCrmVentas(comercial);
  const leads = useLeads(comercial);
  const vendedores = useVendedores(comercial);
  const campanas = useCampaigns(comercial);
  const metricas = useMetrics(comercial);
  const presupuestos = useBudgets(comercial);
  const candidatos = useCandidates(resto);
  const errores = useSysErrors(resto);

  const necesarias = [
    perfiles,
    diseno,
    videos,
    sistemas,
    seo,
    horarios,
    sesiones,
    actividad,
    ...(redes ? [posts] : []),
    ...(comercial ? [ventas, leads, vendedores, campanas, metricas, presupuestos] : []),
    ...(resto ? [candidatos, errores] : []),
  ];

  const cuerpo = () => {
    if (necesarias.some((q) => q.isError)) return <SinDatos>No se pudieron leer estos datos. Recarga la página para intentarlo de nuevo.</SinDatos>;
    if (necesarias.some((q) => q.isLoading))
      return (
        <div className="grid place-items-center py-8 text-ink-muted">
          <Spinner className="h-5 w-5" />
        </div>
      );
    const cifras = cifrasDelArea(
      persona,
      {
        perfiles: perfiles.data ?? [],
        tareasDiseno: diseno.data,
        tareasVideo: videos.data,
        tareasSistemas: sistemas.data,
        tareasSeo: seo.data,
        miTareas,
        horarios: horarios.data,
        sesiones: sesiones.data,
        actividad: actividad.data,
        posts: posts.data,
        ventas: ventas.data,
        leads: leads.data,
        vendedores: vendedores.data,
        campanas: campanas.data,
        metricas: metricas.data,
        presupuestos: presupuestos.data,
        candidatos: candidatos.data,
        errores: errores.data,
      },
      { desde, hasta },
      ahora,
    );
    return (
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {cifras.map((c) => (
          <div key={c.etiqueta} className="glass-panel informe-junto min-w-0 rounded-lg p-3.5">
            <dt className="eyebrow">{c.etiqueta}</dt>
            <dd className="num mt-2 break-words text-[20px] font-medium leading-none text-ink-primary">{c.valor}</dd>
          </div>
        ))}
      </dl>
    );
  };

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-display text-[17px] font-semibold text-ink-primary">Lo que dice el Hub de ese periodo</h2>
        <p className="mt-0.5 text-xs text-ink-muted">Calculado con los datos del Hub, no con lo que escribió. Quien hace el informe no ve estas cifras aquí.</p>
      </div>
      {cuerpo()}
    </section>
  );
}
