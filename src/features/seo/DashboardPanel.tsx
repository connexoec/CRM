import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { DeadlineChip, Panel, Stat } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useTasks } from '@/hooks/useHub';
import { useSeoBloques, useSeoDisponible } from '@/hooks/useSeo';
import { veCalendarioDeArea } from '@/lib/areasCalendario';
import { ESTADO_TAREA_SEO_LABEL } from '@/lib/labels';
import { camposCambiados, estadoDelBloque, nombreDePagina } from '@/lib/seo';
import { PRIORIDAD_BAR } from '@/lib/styles';
import { ChipBloque } from './parts';

/** Lo que el Inicio necesita de SEO: se lee una sola vez y lo comparten la cifra y el panel. */
function useSeoInicio() {
  const { profile, perms } = useAuth();
  const ver = veCalendarioDeArea(profile, perms, 'SEO');
  const disponible = useSeoDisponible(ver);
  const activo = ver && disponible.data === true;
  const bloques = useSeoBloques(activo);
  const tareas = useTasks('SEO', activo);
  const sistemas = useTasks('SISTEMAS', activo);

  const d = useMemo(() => {
    const envios = new Map((sistemas.data ?? []).filter((t) => t.metadata_json.seo_bloque_id).map((t) => [t.id, t]));
    const filas = (bloques.data ?? []).map((b) => ({ bloque: b, estado: estadoDelBloque(b, b.task_id ? (envios.get(b.task_id) ?? null) : null) }));
    return {
      sinEnviar: filas.filter((f) => f.estado === 'BORRADOR').length,
      enSistemas: filas.filter((f) => f.estado === 'ENVIADO' || f.estado === 'EN_CURSO').length,
      porPublicar: filas.filter((f) => f.estado === 'APLICADO').length,
      // Primero lo que ya está aplicado y falta revisar; después lo que falta enviar.
      pendientes: [...filas.filter((f) => f.estado === 'APLICADO'), ...filas.filter((f) => f.estado === 'BORRADOR')],
      tareas: (tareas.data ?? []).filter((t) => t.estado !== 'APROBADO').sort((a, b) => (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9')),
    };
  }, [bloques.data, tareas.data, sistemas.data]);

  return { activo, ...d };
}

/** Cifra de SEO para la fila de resumen del Inicio. */
export function StatSeo() {
  const s = useSeoInicio();
  if (!s.activo) return null;
  return <Stat label="Textos web sin enviar" value={s.sinEnviar} hint={s.enSistemas > 0 ? `${s.enSistemas} en Sistemas` : 'Nada en Sistemas'} />;
}

export function PanelSeo() {
  const s = useSeoInicio();
  const navigate = useNavigate();
  if (!s.activo) return null;
  return (
    <Panel
      title="SEO · textos de la web"
      action={
        <Link to="/seo" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
          Abrir el mapa <ArrowUpRight className="h-3 w-3" />
        </Link>
      }
    >
      <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
        {[
          { etiqueta: 'Sin enviar', valor: s.sinEnviar },
          { etiqueta: 'En Sistemas', valor: s.enSistemas },
          { etiqueta: 'Por publicar', valor: s.porPublicar },
        ].map((k) => (
          <div key={k.etiqueta} className="px-4 py-4">
            <p className="eyebrow">{k.etiqueta}</p>
            <p className="num mt-1.5 text-[26px] font-medium leading-none text-ink-primary">{k.valor}</p>
          </div>
        ))}
      </div>
      {s.pendientes.length === 0 && s.tareas.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-7 text-sm text-ink-muted">
          <CheckCircle2 className="h-4 w-4 text-success" /> Nada pendiente en SEO.
        </div>
      ) : (
        <ul className="divide-hair">
          {s.pendientes.slice(0, 4).map(({ bloque, estado }) => (
            <li key={bloque.id}>
              <button onClick={() => navigate(`/seo?bloque=${bloque.id}`)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink-primary">{bloque.nombre}</span>
                  <span className="block truncate text-[12px] text-ink-muted">
                    {nombreDePagina(bloque.pagina)} · {camposCambiados(bloque).length} {camposCambiados(bloque).length === 1 ? 'texto cambia' : 'textos cambian'}
                  </span>
                </span>
                <ChipBloque estado={estado} corto />
              </button>
            </li>
          ))}
          {s.tareas.slice(0, 3).map((t) => (
            <li key={t.id}>
              <button onClick={() => navigate(`/seo?tab=tareas&tarea=${t.id}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                <span className={`h-9 w-[3px] shrink-0 rounded-full ${PRIORIDAD_BAR[t.prioridad]}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink-primary">{t.titulo}</span>
                  <span className="mt-1 flex items-center gap-3">
                    <DeadlineChip iso={t.fecha_limite} />
                    <span className="text-[11.5px] text-ink-muted">{ESTADO_TAREA_SEO_LABEL[t.estado]}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
