import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Clapperboard } from 'lucide-react';
import { DeadlineChip, Panel, Stat } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useAudiovisualDisponible, useTasks } from '@/hooks/useHub';
import { veCalendarioDeArea } from '@/lib/areasCalendario';
import { esIdea, etapaDe, proximasGrabaciones, resumenAudiovisual, videoDe } from '@/lib/audiovisual';
import { fmtDay, fmtTime } from '@/lib/format';
import { PRIORIDAD_BAR } from '@/lib/styles';
import { EtapaChip } from './parts';

/** Lo que el Inicio necesita de Audiovisual: se lee una sola vez y lo comparten la cifra y el panel. */
function useVideosInicio() {
  const { profile, perms } = useAuth();
  const ver = veCalendarioDeArea(profile, perms, 'AUDIOVISUAL');
  const disponible = useAudiovisualDisponible(ver);
  const activo = ver && disponible.data === true;
  const { data: tareas = [] } = useTasks('AUDIOVISUAL', activo);

  const d = useMemo(
    () => ({
      resumen: resumenAudiovisual(tareas),
      grabaciones: proximasGrabaciones(tareas).slice(0, 2),
      // Primero lo que vence antes; las ideas no son trabajo pendiente.
      abiertos: tareas.filter((t) => t.estado !== 'APROBADO' && !esIdea(t)).sort((a, b) => (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9')),
      porEnviar: tareas.filter((t) => etapaDe(t) === 'APROBADO'),
    }),
    [tareas],
  );

  return { activo, ...d };
}

/** Cifra de Audiovisual para la fila de resumen del Inicio. */
export function StatVideos() {
  const s = useVideosInicio();
  if (!s.activo) return null;
  const { enCurso, vencidos, porEnviar } = s.resumen;
  return <Stat label="Videos en producción" value={enCurso} hint={vencidos > 0 ? `${vencidos} con la entrega vencida` : porEnviar > 0 ? `${porEnviar} listos para Redes` : 'Entregas al día'} />;
}

export function PanelVideos() {
  const s = useVideosInicio();
  const navigate = useNavigate();
  if (!s.activo) return null;
  const abrir = (id: string) => navigate(`/audiovisual?tarea=${id}`);
  return (
    <Panel
      title="Audiovisual"
      action={
        <Link to="/audiovisual" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
          Abrir tablero <ArrowUpRight className="h-3 w-3" />
        </Link>
      }
    >
      <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
        {[
          { etiqueta: 'En producción', valor: s.resumen.enCurso },
          { etiqueta: 'En revisión', valor: s.resumen.porEtapa.REVISION },
          { etiqueta: 'Para Redes', valor: s.resumen.porEnviar },
        ].map((k) => (
          <div key={k.etiqueta} className="px-4 py-4">
            <p className="eyebrow">{k.etiqueta}</p>
            <p className="num mt-1.5 text-[26px] font-medium leading-none text-ink-primary">{k.valor}</p>
          </div>
        ))}
      </div>
      {s.abiertos.length === 0 && s.porEnviar.length === 0 && s.grabaciones.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-7 text-sm text-ink-muted">
          <CheckCircle2 className="h-4 w-4 text-success" /> Ningún video pendiente.
        </div>
      ) : (
        <ul className="divide-hair">
          {s.grabaciones.map((t) => (
            <li key={`g-${t.id}`}>
              <button onClick={() => abrir(t.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                <Clapperboard className="h-4 w-4 shrink-0 text-rose" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink-primary">{t.titulo}</span>
                  <span className="num block truncate text-[12px] text-ink-muted">
                    Grabación {fmtDay(videoDe(t).grabacion_en!)} · {fmtTime(videoDe(t).grabacion_en!)}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {[...s.porEnviar.slice(0, 2), ...s.abiertos.slice(0, 4)].map((t) => (
            <li key={t.id}>
              <button onClick={() => abrir(t.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
                <span className={`h-9 w-[3px] shrink-0 rounded-full ${PRIORIDAD_BAR[t.prioridad]}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink-primary">{t.titulo}</span>
                  <span className="mt-1 flex items-center gap-3">
                    <DeadlineChip iso={t.fecha_limite} done={t.estado === 'APROBADO'} />
                    <EtapaChip etapa={etapaDe(t)} />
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
