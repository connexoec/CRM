import { useEffect, useState } from 'react';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useSolicitarSistemas } from '@/hooks/useHub';
import { CATEGORIA_SISTEMAS_LABEL, PRIORIDAD_LABEL } from '@/lib/labels';
import { SOLICITUD_DESCRIPCION_MAX, SOLICITUD_TITULO_MAX, validarSolicitud } from '@/lib/solicitudes';
import { notify } from '@/store/uiStore';
import { CATEGORIAS_SISTEMAS, PRIORIDADES } from '@/types/domain';
import type { CategoriaSistemas, Prioridad } from '@/types/domain';

/** La fecha deseada es un día: se pide para el cierre de la jornada (igual que las tareas de Sistemas). */
const limiteIso = (dia: string) => (dia ? new Date(`${dia}T18:00:00`).toISOString() : null);

interface Props {
  open: boolean;
  onClose: () => void;
  /** Se llama con el id de la tarea creada, antes de cerrar. */
  onCreada?: (id: string) => void;
}

/**
 * «Pedir a Sistemas»: cualquier persona del Hub puede pedir trabajo al equipo de Sistemas desde su propio módulo, sin necesitar
 * permiso sobre Sistemas. Queda como una tarea suya en el tablero de Sistemas; quien pide ve el avance y puede comentarla.
 */
export function SolicitudFormModal({ open, onClose, onCreada }: Props) {
  const pedir = useSolicitarSistemas();
  const [titulo, setTitulo] = useState('');
  const [detalle, setDetalle] = useState('');
  const [prioridad, setPrioridad] = useState<Prioridad>('MEDIA');
  const [categoria, setCategoria] = useState<'' | CategoriaSistemas>('');
  const [fecha, setFecha] = useState('');
  const [intento, setIntento] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitulo('');
    setDetalle('');
    setPrioridad('MEDIA');
    setCategoria('');
    setFecha('');
    setIntento(false);
  }, [open]);

  const entrada = { titulo, descripcion: detalle, prioridad, categoria: categoria || null, fecha_limite: limiteIso(fecha) };
  const error = intento ? validarSolicitud(entrada) : null;

  async function enviar() {
    setIntento(true);
    if (validarSolicitud(entrada)) return;
    try {
      const t = await pedir.mutateAsync(entrada);
      notify('Solicitud enviada a Sistemas.', 'success');
      onCreada?.(t.id);
      onClose();
    } catch {
      /* el aviso de error ya lo muestra el hook */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pedir a Sistemas"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={pedir.isPending} onClick={() => void enviar()}>
            Enviar solicitud
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void enviar();
        }}
      >
        <p className="rounded-md border border-line bg-surface-base/50 px-3 py-2 text-xs leading-snug text-ink-muted">
          Cuéntale al equipo de Sistemas qué necesitas: un error, un cambio, un acceso, algo nuevo. Verás cómo avanza en «Mi espacio» y te avisamos en la campana cuando haya novedades.
        </p>
        <Input
          id="sol-titulo"
          label="¿Qué necesitas?"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          maxLength={SOLICITUD_TITULO_MAX}
          autoFocus
          placeholder="Ej.: El reporte de ventas no carga desde el lunes"
          error={error ?? undefined}
        />
        <Textarea
          id="sol-detalle"
          label="Detalle (opcional)"
          value={detalle}
          onChange={(e) => setDetalle(e.target.value)}
          maxLength={SOLICITUD_DESCRIPCION_MAX}
          rows={5}
          placeholder="Qué pasó o qué esperas, en qué pantalla, desde cuándo, a quién afecta…"
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select id="sol-prio" label="Prioridad" value={prioridad} onChange={(e) => setPrioridad(e.target.value as Prioridad)}>
            {PRIORIDADES.map((p) => (
              <option key={p} value={p}>
                {PRIORIDAD_LABEL[p]}
              </option>
            ))}
          </Select>
          <Select id="sol-cat" label="Tipo (opcional)" value={categoria} onChange={(e) => setCategoria(e.target.value as '' | CategoriaSistemas)}>
            <option value="">No sé</option>
            {CATEGORIAS_SISTEMAS.map((c) => (
              <option key={c} value={c}>
                {CATEGORIA_SISTEMAS_LABEL[c]}
              </option>
            ))}
          </Select>
          <Input id="sol-fecha" type="date" label="Lo necesito para (opcional)" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        {/* Enter dentro de un campo envía el formulario. */}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
