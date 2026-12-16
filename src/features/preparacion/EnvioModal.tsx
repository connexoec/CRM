import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { Button, Input, Modal } from '@/components/ui';
import { useEnviarPlan, useProgramarPlan } from '@/hooks/usePlanes';
import { fmtDate, fmtTime, toDateTimeInput } from '@/lib/format';
import { AREA_PLAN_LABEL, textoActividades, textoElementos, textoElementosYFechas, validarProgramacion, type Elemento } from '@/lib/planes';
import { notify } from '@/store/uiStore';
import type { CalPlan } from '@/types/domain';

export type ModoEnvio = 'ahora' | 'programar';

const SE_BORRAN: Record<Elemento, string> = {
  tarea: ' (se borran las tareas que nadie haya empezado)',
  video: ' (se borran los videos que nadie haya empezado)',
  publicacion: ' (se borran las publicaciones que Redes no haya trabajado)',
};

interface Props {
  open: boolean;
  modo: ModoEnvio;
  onClose: () => void;
  plan: CalPlan;
  /** Actividades que entrarán al área como tareas o publicaciones nuevas, las que solo son fecha y las que ya tienen la suya. */
  tareas: number;
  /** Qué crea el envío en el área: tareas en el tablero (Diseño, Sistemas, SEO), videos (Audiovisual) o publicaciones (Redes). */
  elemento?: Elemento;
  fechas: number;
  yaEnTablero: number;
  /** Cuántas personas activas tiene el área (las que recibirán el aviso). */
  personas: number;
  /** Actividades que chocan con el horario: se avisa antes de enviar, pero no se impide. */
  choques: { id: string; titulo: string; texto: string }[];
}

/** Mañana a las 8:00, hora local: una fecha de envío razonable para partir. */
function sugerida(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  return toDateTimeInput(d);
}

/** Enviar el calendario ya, o dejarlo programado para que salga solo en la fecha y hora elegidas. */
export function EnvioModal({ open, modo, onClose, plan, tareas, elemento = 'tarea', fechas, yaEnTablero, personas, choques }: Props) {
  const enviar = useEnviarPlan();
  const programar = useProgramarPlan();
  const [cuando, setCuando] = useState('');
  const [error, setError] = useState<string>();
  const area = AREA_PLAN_LABEL[plan.area];
  const cambiando = modo === 'programar' && plan.estado === 'PROGRAMADO';

  useEffect(() => {
    if (!open) return;
    setError(undefined);
    setCuando(plan.programado_para && plan.estado === 'PROGRAMADO' ? toDateTimeInput(plan.programado_para) : sugerida());
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan.id]);

  const aviso = personas === 0 ? 'Ahora mismo esa área no tiene personas activas: se cargará igual, pero puede que no haya a quién avisar.' : `Se avisará a ${personas} ${personas === 1 ? 'persona' : 'personas'} en su campana, con un solo aviso.`;
  const fuerte = (t: string) => <strong className="font-semibold text-ink-primary">{t}</strong>;

  async function confirmar() {
    try {
      if (modo === 'ahora') {
        const r = await enviar.mutateAsync(plan.id);
        const nuevos = elemento === 'publicacion' ? r.publicaciones : r.tareas;
        const cargado = nuevos > 0 || r.conservadas > 0 ? textoElementosYFechas(nuevos, r.eventos, elemento) || 'nada nuevo' : textoActividades(r.eventos);
        const avisadas = r.avisados > 0 ? `; ${r.avisados} ${r.avisados === 1 ? 'persona avisada' : 'personas avisadas'}` : '';
        const ya = [`${textoElementos(1, elemento)} ya estaba`, `${textoElementos(r.conservadas, elemento)} ya estaban`, elemento === 'publicacion' ? 'en Redes' : 'en el tablero'];
        const conservadas = r.conservadas > 0 ? ` ${r.conservadas === 1 ? ya[0] : ya[1]} ${ya[2]} y no se ${r.conservadas === 1 ? 'tocó' : 'tocaron'}.` : '';
        notify(`Calendario enviado a ${area}: ${cargado}${avisadas}.${conservadas}`, 'success');
      } else {
        const err = validarProgramacion(cuando, new Date());
        if (err) return setError(err);
        const iso = new Date(cuando).toISOString();
        await programar.mutateAsync({ id: plan.id, cuando: iso });
        notify(`Programado: saldrá el ${fmtDate(iso)} a las ${fmtTime(iso)}.`, 'success');
      }
      onClose();
    } catch {
      /* el aviso de error ya lo muestra el hook */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modo === 'ahora' ? `Enviar a ${area}` : cambiando ? 'Cambiar la fecha de envío' : `Programar el envío a ${area}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={enviar.isPending || programar.isPending} onClick={() => void confirmar()}>
            <Send className="h-3.5 w-3.5" /> {modo === 'ahora' ? 'Enviar ahora' : cambiando ? 'Guardar la nueva fecha' : 'Programar envío'}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm leading-relaxed text-ink-secondary">
        <p>
          {modo === 'ahora' ? 'Al enviar' : 'Cuando llegue la hora'} «{plan.nombre}» a {fuerte(area)}:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          {tareas > 0 && (
            <li>
              {elemento === 'publicacion' ? (
                <>
                  {fuerte(tareas === 1 ? '1 publicación' : `${tareas} publicaciones`)} {tareas === 1 ? 'se crea' : 'se crean'} en Redes en «Idea», con su copy, sus redes y su fecha de publicación. Redes las trabaja desde ahí.
                </>
              ) : (
                <>
                  {fuerte(textoElementos(tareas, elemento))} {tareas === 1 ? 'entra' : 'entran'} al tablero en «{elemento === 'video' ? 'Guion' : 'Pendiente'}», con su fecha límite en el Calendario. El área mueve su avance; la fecha solo la cambias tú.
                </>
              )}
            </li>
          )}
          {fechas > 0 && (
            <li>
              {fuerte(tareas + yaEnTablero > 0 ? (fechas === 1 ? '1 fecha' : `${fechas} fechas`) : textoActividades(fechas))} {fechas === 1 ? 'queda' : 'quedan'} en su Calendario, solo para esa área y en solo lectura.
            </li>
          )}
          {yaEnTablero > 0 && (
            <li>
              {textoElementos(yaEnTablero, elemento)} {yaEnTablero === 1 ? 'ya está' : 'ya están'} {elemento === 'publicacion' ? 'en Redes' : 'en el tablero'}{' '}
              desde un envío anterior: no se duplican ni se cambian.
            </li>
          )}
        </ul>
        <p>{aviso}</p>
        {choques.length > 0 && (
          <div role="alert" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2">
            <p className="font-semibold text-ink-primary">
              {choques.length === 1 ? 'Ojo: 1 actividad choca con el horario' : `Ojo: ${choques.length} actividades chocan con el horario`}
            </p>
            <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto text-xs">
              {choques.map((c) => (
                <li key={c.id}>
                  <span className="font-medium text-ink-primary">{c.titulo}</span> · {c.texto}
                </li>
              ))}
            </ul>
          </div>
        )}
        {modo === 'programar' && (
          <>
            <Input
              id="envio-cuando"
              type="datetime-local"
              label="Fecha y hora del envío"
              value={cuando}
              onChange={(e) => {
                setCuando(e.target.value);
                setError(undefined);
              }}
              error={error}
            />
            <p className="text-xs text-ink-muted">Sale con unos minutos de margen. Hasta entonces el calendario queda bloqueado: para editarlo, quita la programación.</p>
          </>
        )}
        {modo === 'ahora' && (
          <p className="text-xs text-ink-muted">
            Si algo queda mal, puedes retirarlo y volver a dejarlo en espera{tareas > 0 ? SE_BORRAN[elemento] : ''}.
          </p>
        )}
      </div>
    </Modal>
  );
}
