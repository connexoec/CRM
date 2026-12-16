import { useMemo, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Copy, FileDown } from 'lucide-react';
import { Badge, Button, Spinner, Tabs } from '@/components/ui';
import { SeccionComercial, SeccionJornadas, SeccionPersonasSistemas, SeccionTrabajo } from '@/features/informes/Secciones';
import { Bloque, SinDatos } from '@/features/informes/piezas';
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
  useProfiles,
  useSesiones,
  useSyncRuns,
  useSysErrors,
  useTasks,
  useVendedores,
} from '@/hooks/useHub';
import { useAhora } from '@/hooks/useJornada';
import { useMiEspacio } from '@/hooks/useMiEspacio';
import { fmtDate, fmtDay, parseDia } from '@/lib/format';
import {
  comparacionDe,
  diaEc,
  enCurso,
  haySiguiente,
  informeComercial,
  informeJornadas,
  informePersonasSistemas,
  informeTrabajo,
  moverPeriodo,
  nombreDeArchivo,
  periodoInicial,
  periodoQueContiene,
  resumenEnLineas,
  textoDelResumen,
  tituloPeriodo,
  type Cadencia,
} from '@/lib/informes';
import { sumarDias } from '@/lib/jornada';
import { notify } from '@/store/uiStore';

const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;

/** La semana o el mes de la empresa en una página, calculado con lo que ya hay en el Hub. */
export function CifrasTab() {
  const [params, setParams] = useSearchParams();
  const ahora = useAhora(60_000);
  const hoy = diaEc(ahora);

  const cadencia: Cadencia = params.get('ver') === 'mes' ? 'MES' : 'SEMANA';
  const dia = params.get('dia');
  const periodo = useMemo(
    () => (dia && RE_DIA.test(dia) && dia <= hoy ? periodoQueContiene(cadencia, dia) : periodoInicial(cadencia, hoy)),
    [cadencia, dia, hoy],
  );
  const previo = useMemo(() => comparacionDe(periodo, hoy), [periodo, hoy]);
  const parcial = enCurso(periodo, hoy);

  const ir = (ver: Cadencia, desde: string | null) => {
    const n = new URLSearchParams();
    if (ver === 'MES') n.set('ver', 'mes');
    if (desde) n.set('dia', desde);
    setParams(n, { replace: true });
  };

  const perfiles = useProfiles();
  const diseno = useTasks('DISENO');
  const videos = useTasks('AUDIOVISUAL');
  const sistemas = useTasks('SISTEMAS');
  const seo = useTasks('SEO');
  const mias = useMiEspacio();
  const horarios = useHorarios();
  const sesiones = useSesiones(previo.desde, periodo.hasta);
  // Los tramos se piden por instantes: un día de margen a cada lado cubre cualquier zona horaria.
  const actividad = useActividad(`${sumarDias(previo.desde, -1)}T00:00:00Z`, `${sumarDias(periodo.hasta, 2)}T00:00:00Z`);
  const ventas = useCrmVentas();
  const leads = useLeads();
  const vendedores = useVendedores();
  const lecturas = useSyncRuns();
  const campanas = useCampaigns();
  const metricas = useMetrics();
  const presupuestos = useBudgets();
  const candidatos = useCandidates();
  const errores = useSysErrors();

  const grupos = {
    trabajo: [perfiles, diseno, videos, sistemas, seo],
    jornadas: [perfiles, horarios, sesiones, actividad],
    comercial: [ventas, leads, vendedores, lecturas, campanas, metricas, presupuestos],
    resto: [candidatos, errores, sistemas],
  };
  const cargando = mias.cargando || Object.values(grupos).some((g) => g.some((q) => q.isLoading));
  const falla = (g: { isError: boolean }[]) => g.some((q) => q.isError);

  const informe = {
    trabajo: informeTrabajo({ perfiles: perfiles.data ?? [], tareasDiseno: diseno.data ?? [], tareasVideo: videos.data ?? [], tareasSistemas: sistemas.data ?? [], tareasSeo: seo.data ?? [], miTareas: mias.tareas }, periodo, previo, ahora),
    jornadas: informeJornadas({ perfiles: perfiles.data ?? [], horarios: horarios.data ?? [], sesiones: sesiones.data ?? [], actividad: actividad.data ?? [] }, periodo, previo, ahora),
    comercial: informeComercial(
      {
        ventas: ventas.data ?? [],
        leads: leads.data ?? [],
        vendedores: vendedores.data ?? [],
        campanas: campanas.data ?? [],
        metricas: metricas.data ?? [],
        presupuestos: presupuestos.data ?? [],
        lecturas: lecturas.data ?? [],
      },
      periodo,
      previo,
      ahora,
    ),
    resto: informePersonasSistemas({ candidatos: candidatos.data ?? [], errores: errores.data ?? [], tareasSistemas: sistemas.data ?? [] }, periodo, previo, ahora),
  };

  // Un área que no se pudo leer no se resume: mejor callar que decir «0».
  const lineas = resumenEnLineas(informe).filter((l) => {
    if (l.area === 'Equipo') return !falla(grupos.trabajo);
    if (l.area === 'Jornadas') return !falla(grupos.jornadas);
    if (l.area === 'Ventas' || l.area === 'Marketing') return !falla(grupos.comercial);
    return !falla(grupos.resto);
  });

  useImpresion(nombreDeArchivo(periodo));

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(textoDelResumen(periodo, lineas, hoy));
      notify('Resumen copiado.', 'success');
    } catch {
      notify('El navegador no dejó copiar. Selecciona el texto de «En pocas líneas».', 'error');
    }
  };

  const anterior = cadencia === 'SEMANA' ? 'la semana anterior' : 'el mes anterior';
  const delAnterior = cadencia === 'SEMANA' ? 'de la semana anterior' : 'del mes anterior';
  const comparado = `${fmtDay(parseDia(previo.desde))}${previo.hasta !== previo.desde ? ` al ${fmtDay(parseDia(previo.hasta))}` : ''}`;

  const seccion = (g: { isError: boolean }[], titulo: string, contenido: ReactNode) =>
    falla(g) ? (
      <Bloque titulo={titulo}>
        <SinDatos>No se pudieron leer estos datos. Recarga la página para intentarlo de nuevo.</SinDatos>
      </Bloque>
    ) : (
      contenido
    );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
        <Tabs
          value={cadencia}
          onChange={(v) => ir(v, null)}
          items={[
            { value: 'SEMANA', label: 'Semana' },
            { value: 'MES', label: 'Mes' },
          ]}
        />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" aria-label={cadencia === 'SEMANA' ? 'Semana anterior' : 'Mes anterior'} onClick={() => ir(cadencia, moverPeriodo(periodo, -1).desde)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" aria-label={cadencia === 'SEMANA' ? 'Semana siguiente' : 'Mes siguiente'} disabled={!haySiguiente(periodo, hoy)} onClick={() => ir(cadencia, moverPeriodo(periodo, 1).desde)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="secondary" onClick={copiar} disabled={cargando || lineas.length === 0}>
            <Copy className="h-4 w-4" /> Copiar resumen
          </Button>
          <Button onClick={() => window.print()} disabled={cargando}>
            <FileDown className="h-4 w-4" /> Descargar PDF
          </Button>
        </div>
      </div>

      <div className="mb-5">
        <p className="eyebrow mb-1 hidden print:block">Connexo · Informe de Dirección · generado el {fmtDate(new Date(ahora))}</p>
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-display text-[22px] font-semibold text-ink-primary">{tituloPeriodo(periodo)}</h2>
          {parcial && <Badge variant="warning">En curso</Badge>}
        </div>
        <p className="mt-0.5 text-xs text-ink-muted">
          Los cambios se comparan con {parcial ? `los mismos días ${delAnterior}` : anterior} ({comparado}). Días en hora de Ecuador.
        </p>
      </div>

      {cargando ? (
        <div className="grid place-items-center py-24 text-ink-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : (
        <div className="space-y-8 print:space-y-6">
          {lineas.length > 0 && (
            <section className="glass-panel panel-ember informe-junto rounded-lg p-4 sm:p-5">
              <h2 className="card-title mb-3">En pocas líneas</h2>
              <ul className="space-y-2">
                {lineas.map((l) => (
                  <li key={l.area} className="grid grid-cols-1 gap-x-3 text-[13.5px] sm:grid-cols-[6.5rem_1fr]">
                    <span className="eyebrow pt-0.5">{l.area}</span>
                    <span className="text-ink-primary">{l.texto}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {seccion(grupos.trabajo, 'Trabajo del equipo', <SeccionTrabajo d={informe.trabajo} />)}
          {seccion(grupos.jornadas, 'Horas y jornadas', <SeccionJornadas d={informe.jornadas} />)}
          {seccion(grupos.comercial, 'Ventas y Marketing', <SeccionComercial d={informe.comercial} />)}
          {seccion(grupos.resto, 'RR. HH. y Sistemas', <SeccionPersonasSistemas d={informe.resto} />)}
        </div>
      )}
    </>
  );
}
