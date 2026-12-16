import { Clapperboard, MapPin, ShieldAlert, User } from 'lucide-react';
import { esIdea, etapaDe, proximasGrabaciones, videoDe } from '@/lib/audiovisual';
import { fmtTime, fmtWeekdayLong, fmtDate, sameDay, startOfDay } from '@/lib/format';
import type { Task } from '@/types/domain';
import { EtapaChip } from './parts';

function Fila({ t, onOpen, conFecha }: { t: Task; onOpen: (id: string) => void; conFecha?: 'hora' | 'dia' }) {
  const v = videoDe(t);
  return (
    <li>
      <button type="button" onClick={() => onOpen(t.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-veil/[0.04]">
        {conFecha && v.grabacion_en && (
          <span className="num w-[88px] shrink-0 text-[13px] font-medium text-rose">{conFecha === 'hora' ? fmtTime(v.grabacion_en) : fmtDate(v.grabacion_en)}</span>
        )}
        <span className="min-w-0 flex-1 basis-[220px]">
          <span className="block truncate text-[13.5px] font-medium text-ink-primary">{t.titulo}</span>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-ink-muted">
            {v.grabacion_lugar && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" aria-hidden /> {v.grabacion_lugar}
              </span>
            )}
            {v.persona && (
              <span className="inline-flex items-center gap-1">
                <User className="h-3 w-3" aria-hidden /> {v.persona}
              </span>
            )}
            {v.tipo === 'TESTIMONIO' && !v.consentimiento && (
              <span className="inline-flex items-center gap-1 text-danger">
                <ShieldAlert className="h-3 w-3" aria-hidden /> Sin permiso de imagen
              </span>
            )}
          </span>
        </span>
        <EtapaChip etapa={etapaDe(t)} />
      </button>
    </li>
  );
}

function Bloque({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo}>
      <h2 className="eyebrow mb-2">{titulo}</h2>
      {ayuda && <p className="-mt-1 mb-2 text-xs text-ink-muted">{ayuda}</p>}
      <div className="glass-panel rounded-lg">
        <ul className="divide-hair">{children}</ul>
      </div>
    </section>
  );
}

/** La agenda de grabación: qué se graba, cuándo, dónde y con quién; y lo que todavía no tiene fecha. */
export function GrabacionesTab({ tasks, onOpen }: { tasks: Task[]; onOpen: (id: string) => void }) {
  const hoy = startOfDay(new Date());
  const proximas = proximasGrabaciones(tasks, hoy);
  const dias: { dia: Date; videos: Task[] }[] = [];
  for (const t of proximas) {
    const fecha = new Date(videoDe(t).grabacion_en!);
    const ultimo = dias[dias.length - 1];
    if (ultimo && sameDay(ultimo.dia, fecha)) ultimo.videos.push(t);
    else dias.push({ dia: startOfDay(fecha), videos: [t] });
  }
  const enGrabacion = tasks.filter((t) => !esIdea(t) && etapaDe(t) === 'GRABACION');
  const porAgendar = enGrabacion.filter((t) => !videoDe(t).grabacion_en);
  const atrasadas = enGrabacion.filter((t) => {
    const en = videoDe(t).grabacion_en;
    return !!en && new Date(en) < hoy;
  });

  if (dias.length === 0 && porAgendar.length === 0 && atrasadas.length === 0) {
    return (
      <div className="glass-panel rounded-lg px-6 py-12 text-center">
        <Clapperboard className="mx-auto mb-3 h-6 w-6 text-ink-muted" aria-hidden />
        <p className="text-sm text-ink-secondary">No hay grabaciones agendadas. Pon el día y la hora en el video (sección «Grabación»).</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {atrasadas.length > 0 && (
        <Bloque titulo="Con la fecha pasada" ayuda="Siguen en «Grabación»: cambia la fecha o pásalos a edición.">
          {atrasadas.map((t) => (
            <Fila key={t.id} t={t} onOpen={onOpen} conFecha="dia" />
          ))}
        </Bloque>
      )}
      {dias.map(({ dia, videos }) => (
        <Bloque key={dia.getTime()} titulo={sameDay(dia, hoy) ? 'Hoy' : fmtWeekdayLong(dia)}>
          {videos.map((t) => (
            <Fila key={t.id} t={t} onOpen={onOpen} conFecha="hora" />
          ))}
        </Bloque>
      ))}
      {porAgendar.length > 0 && (
        <Bloque titulo="Por agendar">
          {porAgendar.map((t) => (
            <Fila key={t.id} t={t} onOpen={onOpen} />
          ))}
        </Bloque>
      )}
    </div>
  );
}
