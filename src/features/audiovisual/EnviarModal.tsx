import { useEffect, useState } from 'react';
import { ExternalLink, Send, TriangleAlert } from 'lucide-react';
import { SelectorVarias } from '@/components/SelectorVarias';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useEnviarARedes, usePosts, useRedesMultiples } from '@/hooks/useHub';
import { advertencias, COPY_MAX, motivoNoEnviable, NOTA_ENVIO_MAX, vaPorDefecto, videoDe } from '@/lib/audiovisual';
import { enlacesDeDiseno, opcionesDePublicacion } from '@/lib/disenoEnlaces';
import { toDateInput, toDateTimeInput } from '@/lib/format';
import { RED_LABEL, TIPO_RECURSO_LABEL } from '@/lib/labels';
import { hostOf, safeUrl } from '@/lib/url';
import { notify } from '@/store/uiStore';
import { REDES_SOCIALES } from '@/types/domain';
import type { RedSocial, Task } from '@/types/domain';

interface Props {
  /** El video que se envía; `null` = cerrado. */
  task: Task | null;
  onClose: () => void;
}

/** La fecha que se propone: la de entrega si todavía no pasó; si no, mañana. A las 10:00, que se cambia a gusto. */
function fechaPropuesta(t: Task): string {
  const entrega = t.fecha_limite ? new Date(t.fecha_limite) : null;
  const manana = new Date();
  manana.setDate(manana.getDate() + 1);
  const dia = entrega && entrega.getTime() > manana.getTime() ? entrega : manana;
  return `${toDateInput(dia)}T10:00`;
}

/**
 * «Enviar a Redes»: deja el video aprobado en manos de quien publica, con su material final, los recursos que se elijan y una nota.
 * La publicación queda «Programada» (se crea aquí o se usa una que Redes ya tenía).
 */
export function EnviarModal({ task, onClose }: Props) {
  const enviar = useEnviarARedes();
  const posts = usePosts(!!task);
  const { data: variasRedes = true } = useRedesMultiples();
  const [destino, setDestino] = useState<'nueva' | 'existente'>('nueva');
  const [postId, setPostId] = useState('');
  const [titulo, setTitulo] = useState('');
  const [fecha, setFecha] = useState('');
  const [redes, setRedes] = useState<RedSocial[]>(['INSTAGRAM']);
  const [copy, setCopy] = useState('');
  const [nota, setNota] = useState('');
  const [elegidos, setElegidos] = useState<string[]>([]);

  const video = task ? videoDe(task) : {};
  const recursos = video.recursos ?? [];
  const finales = task ? enlacesDeDiseno(task.metadata_json) : [];
  const enlazada = task?.metadata_json.social_post_id;
  const opciones = opcionesDePublicacion(
    (posts.data ?? []).filter((p) => p.estado !== 'PUBLICADO'),
    null,
  );

  // Se rellena al abrir (y cuando llegan las publicaciones), no en cada recarga de la tarea.
  useEffect(() => {
    if (!task) return;
    const v = videoDe(task);
    setTitulo(task.titulo);
    setFecha(fechaPropuesta(task));
    setRedes(v.redes?.length ? v.redes : ['INSTAGRAM']);
    setCopy('');
    setNota('');
    setElegidos((v.recursos ?? []).filter(vaPorDefecto).map((r) => r.url));
    setDestino('nueva');
    setPostId('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id]);

  const yaEnlazada = !!enlazada && opciones.some((o) => o.id === enlazada);
  useEffect(() => {
    if (!yaEnlazada) return;
    setDestino('existente');
    setPostId(enlazada!);
  }, [yaEnlazada, enlazada]);

  if (!task) return null;
  const motivo = motivoNoEnviable(task);
  const avisos = advertencias(task);
  const incompleto = destino === 'existente' ? !postId : !titulo.trim() || !fecha || redes.length === 0;

  async function confirmar() {
    if (!task) return;
    try {
      await enviar.mutateAsync({
        taskId: task.id,
        envio: {
          post_id: destino === 'existente' ? postId : null,
          ...(destino === 'nueva' ? { titulo: titulo.trim(), copy: copy.trim(), redes, fecha_publicacion: new Date(fecha).toISOString() } : {}),
          nota: nota.trim() || undefined,
          recursos: recursos.filter((r) => elegidos.includes(r.url)),
        },
      });
      notify('Enviado a Redes. Ya tiene el material en su publicación.', 'success');
      onClose();
    } catch {
      /* el aviso de error ya lo muestra la mutación */
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Enviar a Redes"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={enviar.isPending} disabled={!!motivo || incompleto} onClick={() => void confirmar()}>
            <Send className="h-3.5 w-3.5" /> Enviar a Redes
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {motivo && <p className="rounded-md border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[12.5px] text-danger">{motivo}</p>}
        {avisos.length > 0 && (
          <ul className="space-y-1 rounded-md border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-[12.5px] text-ink-primary">
            {avisos.map((a) => (
              <li key={a} className="flex items-start gap-2">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden /> {a}
              </li>
            ))}
          </ul>
        )}

        <div>
          <p className="eyebrow mb-2">Material final que recibe Redes</p>
          <ul className="flex flex-wrap gap-2">
            {finales.map((e, i) => (
              <li key={i}>
                <a
                  href={safeUrl(e.url)!}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-2 rounded-md border border-line-strong bg-surface-elevated/60 px-3 py-1.5 text-[12.5px] text-ink-primary hover:border-accent/45"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-accent-text" aria-hidden />
                  {e.titulo}
                  <span className="text-ink-muted">{hostOf(e.url)}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>

        <fieldset className="space-y-3">
          <legend className="eyebrow mb-2">Publicación</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-primary">
            <label className="flex items-center gap-2">
              <input type="radio" name="destino" className="accent-[rgb(var(--c-accent))]" checked={destino === 'nueva'} onChange={() => setDestino('nueva')} />
              Crear una publicación nueva
            </label>
            <label className={`flex items-center gap-2 ${opciones.length === 0 ? 'text-ink-muted' : ''}`}>
              <input
                type="radio"
                name="destino"
                className="accent-[rgb(var(--c-accent))]"
                checked={destino === 'existente'}
                disabled={opciones.length === 0}
                onChange={() => setDestino('existente')}
              />
              Usar una que Redes ya tiene
            </label>
          </div>

          {destino === 'existente' ? (
            <Select id="enviar-post" label="¿Cuál?" value={postId} onChange={(e) => setPostId(e.target.value)}>
              <option value="">Elige una publicación…</option>
              {opciones.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.etiqueta}
                </option>
              ))}
            </Select>
          ) : (
            <>
              <Input id="enviar-titulo" label="Título de la publicación" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={160} />
              <Input id="enviar-fecha" type="datetime-local" label="Cuándo se publica" value={fecha} min={toDateTimeInput(new Date())} onChange={(e) => setFecha(e.target.value)} />
              <SelectorVarias
                etiqueta="Redes"
                opciones={REDES_SOCIALES.map((r) => ({ valor: r, etiqueta: RED_LABEL[r] }))}
                valor={redes}
                onChange={(x) => setRedes(x as RedSocial[])}
                unaSola={!variasRedes}
              />
              <Textarea id="enviar-copy" label="Texto de la publicación (copy)" value={copy} onChange={(e) => setCopy(e.target.value)} rows={3} maxLength={COPY_MAX} placeholder="Opcional: Redes puede escribirlo o ajustarlo." />
            </>
          )}
        </fieldset>

        {recursos.length > 0 && (
          <fieldset>
            <legend className="eyebrow mb-2">Recursos que también van</legend>
            <ul className="space-y-1.5">
              {recursos.map((r) => (
                <li key={r.url}>
                  <label className="flex items-center gap-2.5 text-[13px] text-ink-primary">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[rgb(var(--c-accent))]"
                      checked={elegidos.includes(r.url)}
                      onChange={(e) => setElegidos((x) => (e.target.checked ? [...x, r.url] : x.filter((u) => u !== r.url)))}
                    />
                    <span className="min-w-0 truncate">{r.titulo}</span>
                    <span className="shrink-0 text-[11.5px] text-ink-muted">
                      {TIPO_RECURSO_LABEL[r.tipo]} · {hostOf(r.url)}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}

        <Textarea id="enviar-nota" label="Nota para Redes" value={nota} onChange={(e) => setNota(e.target.value)} rows={2} maxLength={NOTA_ENVIO_MAX} placeholder="Qué portada usar, cuándo conviene, qué etiquetar…" />
        <p className="text-xs text-ink-muted">Redes recibe un aviso y ve el material en su publicación. Asegúrate de que tenga acceso a los archivos en Drive.</p>
      </div>
    </Modal>
  );
}
