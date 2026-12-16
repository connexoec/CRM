import { Clapperboard, Mic, ShieldAlert, Video } from 'lucide-react';
import { llevaVozEnOff } from '@/lib/audiovisual';
import { ETAPA_VIDEO_LABEL, TIPO_VIDEO_LABEL, VOZ_VIDEO_LABEL } from '@/lib/labels';
import { fmtDay, fmtTime } from '@/lib/format';
import type { DatosVideo, EtapaVideo } from '@/types/domain';

/** Color de cada etapa; el nombre siempre va en texto. */
export const ETAPA_STYLE: Record<EtapaVideo, { dot: string; chip: string }> = {
  IDEA: { dot: 'bg-ink-muted', chip: 'border-line-strong bg-veil/[0.06] text-ink-secondary' },
  GUION: { dot: 'bg-cyan', chip: 'border-cyan/30 bg-cyan/10 text-cyan' },
  GRABACION: { dot: 'bg-rose', chip: 'border-rose/30 bg-rose/10 text-rose' },
  EDICION: { dot: 'bg-info', chip: 'border-info/30 bg-info/10 text-info' },
  REVISION: { dot: 'bg-violet', chip: 'border-violet/30 bg-violet/10 text-violet' },
  AJUSTES: { dot: 'bg-warning', chip: 'border-warning/30 bg-warning/10 text-warning' },
  APROBADO: { dot: 'bg-success', chip: 'border-success/30 bg-success/10 text-success' },
  EN_REDES: { dot: 'bg-teal', chip: 'border-teal/30 bg-teal/10 text-teal' },
};

export function EtapaChip({ etapa }: { etapa: EtapaVideo }) {
  const s = ETAPA_STYLE[etapa];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${s.chip}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {ETAPA_VIDEO_LABEL[etapa]}
    </span>
  );
}

/** Lo que distingue a un video de un vistazo: su tipo, su voz, la grabación y lo que falta confirmar. */
export function DatosDeVideo({ video, conGrabacion }: { video: DatosVideo; conGrabacion?: boolean }) {
  const faltaVoz = llevaVozEnOff(video) && !video.voz_lista;
  const faltaPermiso = video.tipo === 'TESTIMONIO' && !video.consentimiento;
  const grabacion = conGrabacion ? video.grabacion_en : null;
  if (!video.tipo && !video.voz && !grabacion && !faltaPermiso) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {video.tipo && (
        <span className="inline-flex items-center gap-1 rounded-sm border border-line bg-veil/[0.05] px-1.5 py-px text-[10.5px] text-ink-secondary">
          <Video className="h-2.5 w-2.5" aria-hidden />
          {TIPO_VIDEO_LABEL[video.tipo]}
          {video.duracion && <span className="text-ink-muted">· {video.duracion}</span>}
        </span>
      )}
      {video.voz && video.voz !== 'SIN_VOZ' && (
        <span
          className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-px text-[10.5px] ${
            faltaVoz ? 'border-warning/30 bg-warning/10 text-warning' : 'border-line bg-veil/[0.05] text-ink-secondary'
          }`}
        >
          <Mic className="h-2.5 w-2.5" aria-hidden />
          {faltaVoz ? 'Falta grabar la voz' : VOZ_VIDEO_LABEL[video.voz]}
        </span>
      )}
      {grabacion && (
        <span className="num inline-flex items-center gap-1 rounded-sm border border-rose/30 bg-rose/10 px-1.5 py-px text-[10.5px] text-rose">
          <Clapperboard className="h-2.5 w-2.5" aria-hidden />
          {fmtDay(grabacion)} · {fmtTime(grabacion)}
        </span>
      )}
      {faltaPermiso && (
        <span className="inline-flex items-center gap-1 rounded-sm border border-danger/30 bg-danger/10 px-1.5 py-px text-[10.5px] text-danger">
          <ShieldAlert className="h-2.5 w-2.5" aria-hidden />
          Sin permiso de imagen
        </span>
      )}
    </div>
  );
}
