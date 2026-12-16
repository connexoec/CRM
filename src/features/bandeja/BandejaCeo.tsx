import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Info, OctagonAlert, Users } from 'lucide-react';
import { Avatar } from '@/components/ui';
import { Panel } from '@/components/shared';
import { useCampaigns, useLeads, useProfiles, useSysErrors, useTasks } from '@/hooks/useHub';
import { useMiEspacio } from '@/hooks/useMiEspacio';
import { useInformesEscritos, usePedidosDisponibles } from '@/hooks/usePedidos';
import { bandejaDelCeo, cargaDelEquipo } from '@/lib/bandeja';
import { ROL_LABEL } from '@/lib/labels';

const MAX_PERSONAS = 7;

/** Datos que comparten los dos paneles de Dirección. Todo sale de listas que el CEO ya puede leer. */
function useDatosCeo() {
  const campanasQ = useCampaigns();
  const leadsQ = useLeads();
  const erroresQ = useSysErrors();
  const disenoQ = useTasks('DISENO');
  const videosQ = useTasks('AUDIOVISUAL');
  const sistemasQ = useTasks('SISTEMAS');
  const seoQ = useTasks('SEO');
  const perfilesQ = useProfiles();
  const { tareas: miTareas } = useMiEspacio();
  return {
    campanas: campanasQ.data ?? [],
    leads: leadsQ.data ?? [],
    errores: erroresQ.data ?? [],
    tareasDiseno: disenoQ.data ?? [],
    tareasVideo: videosQ.data ?? [],
    tareasSistemas: sistemasQ.data ?? [],
    tareasSeo: seoQ.data ?? [],
    perfiles: perfilesQ.data ?? [],
    miTareas,
  };
}

/** «Bandeja de Dirección»: lo que está esperando una decisión o un empujón, con el enlace directo a donde se resuelve. */
export function PanelBandeja() {
  const navigate = useNavigate();
  const d = useDatosCeo();
  const pedidosOk = usePedidosDisponibles();
  const { data: informes } = useInformesEscritos(pedidosOk.data === true);
  const pendientes = useMemo(
    () => bandejaDelCeo({ campanas: d.campanas, leads: d.leads, errores: d.errores, tareasDiseno: d.tareasDiseno, tareasVideo: d.tareasVideo, tareasSistemas: d.tareasSistemas, miTareas: d.miTareas, informes }),
    [d.campanas, d.leads, d.errores, d.tareasDiseno, d.tareasVideo, d.tareasSistemas, d.miTareas, informes],
  );

  return (
    <Panel title="Bandeja de Dirección" ember={pendientes.some((p) => p.tono === 'danger')}>
      {pendientes.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-ink-muted">
          <CheckCircle2 className="h-4 w-4 text-success" /> Nada espera tu decisión ahora.
        </div>
      ) : (
        <ul className="divide-hair">
          {pendientes.map((p) => {
            const Icono = p.tono === 'danger' ? OctagonAlert : p.tono === 'warning' ? AlertTriangle : Info;
            const color = p.tono === 'danger' ? 'text-danger' : p.tono === 'warning' ? 'text-warning' : 'text-info';
            return (
              <li key={p.id}>
                <button onClick={() => navigate(p.enlace)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                  <Icono className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium leading-snug text-ink-primary">{p.titulo}</span>
                    <span className="mt-0.5 block truncate text-[12px] text-ink-muted">{p.detalle}</span>
                  </span>
                  <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/** «Carga del equipo»: el trabajo abierto de cada persona entre las áreas con tablero y lo que Dirección le asignó. */
export function PanelCarga() {
  const d = useDatosCeo();
  const filas = useMemo(
    () => cargaDelEquipo({ perfiles: d.perfiles, tareasDiseno: d.tareasDiseno, tareasVideo: d.tareasVideo, tareasSistemas: d.tareasSistemas, tareasSeo: d.tareasSeo, miTareas: d.miTareas }),
    [d.perfiles, d.tareasDiseno, d.tareasVideo, d.tareasSistemas, d.tareasSeo, d.miTareas],
  );
  const conCarga = filas.filter((f) => f.total > 0);
  const libres = filas.length - conCarga.length;
  const visibles = conCarga.slice(0, MAX_PERSONAS);
  const maximo = Math.max(1, ...conCarga.map((f) => f.total));

  return (
    <Panel
      title="Carga del equipo"
      action={
        <Link to="/mi-espacio?tab=equipo" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
          Ver equipo <ArrowUpRight className="h-3 w-3" />
        </Link>
      }
    >
      {conCarga.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-ink-muted">
          <Users className="h-4 w-4" /> Nadie tiene trabajo abierto asignado.
        </div>
      ) : (
        <ul className="divide-hair">
          {visibles.map((f) => (
            <li key={f.persona.id} className="px-4 py-3">
              <div className="flex items-center gap-3">
                <Avatar name={f.persona.nombre} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13px] font-medium text-ink-primary">{f.persona.nombre}</span>
                    <span className="num shrink-0 text-[13px] text-ink-primary">{f.total}</span>
                  </div>
                  <p className="truncate text-[11.5px] text-ink-muted" title={ROL_LABEL[f.persona.rol_principal]}>
                    {[f.diseno > 0 && `Diseño ${f.diseno}`, f.videos > 0 && `Videos ${f.videos}`, f.sistemas > 0 && `Sistemas ${f.sistemas}`, f.seo > 0 && `SEO ${f.seo}`, f.asignadas > 0 && `Asignadas ${f.asignadas}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-elevated" role="img" aria-label={`${f.total} abiertas de un máximo de ${maximo} en el equipo`}>
                  <div className={`h-full rounded-full ${f.vencidas > 0 ? 'bg-warning' : 'bg-accent'}`} style={{ width: `${(f.total / maximo) * 100}%` }} />
                </div>
                {f.vencidas > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-danger">
                    <AlertTriangle className="h-3 w-3" aria-hidden /> {f.vencidas} {f.vencidas === 1 ? 'vencida' : 'vencidas'}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {(conCarga.length > visibles.length || libres > 0) && (
        <p className="border-t border-line px-4 py-2.5 text-center text-[11.5px] text-ink-muted">
          {conCarga.length > visibles.length && `${conCarga.length - visibles.length} personas más con trabajo abierto`}
          {conCarga.length > visibles.length && libres > 0 && ' · '}
          {libres > 0 && `${libres} ${libres === 1 ? 'persona sin trabajo asignado' : 'personas sin trabajo asignado'}`}
        </p>
      )}
    </Panel>
  );
}
