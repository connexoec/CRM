import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button, ConfirmModal, Input, Modal, Textarea } from '@/components/ui';
import { useActualizarActividad, useBorrarActividad, useCrearActividad } from '@/hooks/usePlanes';
import { fmtMonthYear, toDateTimeInput } from '@/lib/format';
import { ACTIVIDAD_DESCRIPCION_MAX, ACTIVIDAD_TITULO_MAX, dentroDelMes, inicioDelPeriodo, puedeEditarPlan, validarActividad } from '@/lib/planes';
import { notify } from '@/store/uiStore';
import type { CalPlan, CalPlanItem } from '@/types/domain';

interface Props {
  open: boolean;
  onClose: () => void;
  plan: CalPlan;
  /** null = actividad nueva. */
  actividad: CalPlanItem | null;
  /** Día en el que se pulsó (para una actividad nueva). */
  dia?: Date;
}

/** Una actividad del calendario: título, detalle, inicio y fin. Solo se edita mientras el calendario está en espera. */
export function ActividadModal({ open, onClose, plan, actividad, dia }: Props) {
  const crear = useCrearActividad();
  const actualizar = useActualizarActividad();
  const borrar = useBorrarActividad();
  const [titulo, setTitulo] = useState('');
  const [detalle, setDetalle] = useState('');
  const [inicio, setInicio] = useState('');
  const [fin, setFin] = useState('');
  const [error, setError] = useState<string>();
  const [confirmar, setConfirmar] = useState(false);

  const editando = !!actividad;
  const soloLectura = !puedeEditarPlan(plan);
  const dis = soloLectura ? { disabled: true } : {};

  useEffect(() => {
    if (!open) return;
    setError(undefined);
    if (actividad) {
      setTitulo(actividad.titulo);
      setDetalle(actividad.descripcion ?? '');
      setInicio(toDateTimeInput(actividad.fecha_inicio));
      setFin(toDateTimeInput(actividad.fecha_fin));
    } else {
      const s = dia ? new Date(dia) : inicioDelPeriodo(plan.periodo);
      s.setHours(9, 0, 0, 0);
      setTitulo('');
      setDetalle('');
      setInicio(toDateTimeInput(s));
      setFin(toDateTimeInput(new Date(s.getTime() + 3_600_000)));
    }
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, actividad?.id]);

  /** Mover el inicio arrastra el fin (se conserva la duración), como en cualquier agenda. */
  function cambiarInicio(nuevo: string) {
    const antes = inicio ? Date.parse(inicio) : NaN;
    const despues = nuevo ? Date.parse(nuevo) : NaN;
    const finActual = fin ? Date.parse(fin) : NaN;
    setInicio(nuevo);
    if (!Number.isNaN(antes) && !Number.isNaN(despues) && !Number.isNaN(finActual) && finActual > antes) {
      setFin(toDateTimeInput(new Date(despues + (finActual - antes))));
    }
    setError(undefined);
  }

  async function guardar() {
    const entrada = {
      titulo,
      descripcion: detalle.trim() || null,
      fecha_inicio: inicio ? new Date(inicio).toISOString() : '',
      fecha_fin: fin ? new Date(fin).toISOString() : '',
    };
    const err = validarActividad(entrada);
    if (err) return setError(err);
    // La base no limita las fechas; la pantalla sí: el calendario es de UN mes.
    if (!dentroDelMes(plan.periodo, entrada.fecha_inicio)) {
      return setError(`Este calendario es de ${fmtMonthYear(inicioDelPeriodo(plan.periodo))}: la actividad debe empezar dentro de ese mes.`);
    }
    try {
      if (actividad) await actualizar.mutateAsync({ id: actividad.id, patch: entrada });
      else await crear.mutateAsync({ plan_id: plan.id, ...entrada });
      notify(actividad ? 'Actividad actualizada.' : 'Actividad agregada.', 'success');
      onClose();
    } catch {
      /* el aviso de error ya lo muestra el hook */
    }
  }

  async function eliminar() {
    if (!actividad) return;
    try {
      await borrar.mutateAsync(actividad.id);
      notify('Actividad eliminada.', 'success');
      setConfirmar(false);
      onClose();
    } catch {
      setConfirmar(false);
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={soloLectura ? 'Actividad' : editando ? 'Editar actividad' : 'Nueva actividad'}
        footer={
          <>
            {editando && !soloLectura && (
              <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmar(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              {soloLectura ? 'Cerrar' : 'Cancelar'}
            </Button>
            {!soloLectura && (
              <Button loading={crear.isPending || actualizar.isPending} onClick={() => void guardar()}>
                {editando ? 'Guardar cambios' : 'Agregar actividad'}
              </Button>
            )}
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          {soloLectura && (
            <p className="rounded-md border border-line bg-surface-base/50 px-3 py-2 text-xs leading-snug text-ink-muted">
              Este calendario ya no está en espera, así que no se edita. Para cambiarlo, quita la programación o retíralo del Calendario.
            </p>
          )}
          <Input
            id="act-titulo"
            label="Actividad"
            value={titulo}
            onChange={(e) => {
              setTitulo(e.target.value);
              setError(undefined);
            }}
            maxLength={ACTIVIDAD_TITULO_MAX}
            autoFocus={!soloLectura}
            placeholder="Ej.: Entrega de banners de Navidad"
            {...dis}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input id="act-ini" type="datetime-local" label="Empieza" value={inicio} onChange={(e) => cambiarInicio(e.target.value)} {...dis} />
            <Input
              id="act-fin"
              type="datetime-local"
              label="Termina"
              value={fin}
              onChange={(e) => {
                setFin(e.target.value);
                setError(undefined);
              }}
              {...dis}
            />
          </div>
          <Textarea
            id="act-detalle"
            label="Detalle (opcional)"
            value={detalle}
            onChange={(e) => setDetalle(e.target.value)}
            maxLength={ACTIVIDAD_DESCRIPCION_MAX}
            rows={4}
            placeholder="Qué hay que hacer, con qué formato, a quién se entrega…"
            {...dis}
          />
          {error && (
            <p role="alert" className="text-[12.5px] text-danger">
              {error}
            </p>
          )}
          {/* Enter dentro de un campo envía el formulario. */}
          <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
        </form>
      </Modal>
      <ConfirmModal
        open={confirmar}
        title="Eliminar la actividad"
        message={`Se quitará «${actividad?.titulo ?? ''}» de este calendario. Aún no se ha enviado a nadie.`}
        loading={borrar.isPending}
        onConfirm={() => void eliminar()}
        onClose={() => setConfirmar(false)}
      />
    </>
  );
}
