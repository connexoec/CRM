import { useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useProfiles } from '@/hooks/useHub';
import { useCreateMiTarea } from '@/hooks/useMiEspacio';
import { DETALLE_MAX, TITULO_MAX, validarTarea } from '@/lib/miEspacio';
import { PRIORIDAD_LABEL, ROL_CORTO } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import { PRIORIDADES } from '@/types/domain';
import type { Prioridad } from '@/types/domain';
import { primerNombre } from './parts';

interface TareaFormModalProps {
  open: boolean;
  onClose: () => void;
  /** `personal`: la tarea es para quien la crea. `asignar`: Dirección General la asigna a otra persona. */
  modo: 'personal' | 'asignar';
  /** En modo `asignar`, la persona ya elegida (desde su tarjeta o desde «Equipo y permisos»). */
  personaId?: string;
  onCreada?: (id: string) => void;
}

/** Nueva tarea para mí, o tarea que Dirección General asigna a otra persona. */
export function TareaFormModal({ open, onClose, modo, personaId, onCreada }: TareaFormModalProps) {
  const { profile } = useAuth();
  const { data: perfiles = [] } = useProfiles();
  const crear = useCreateMiTarea();

  const [para, setPara] = useState('');
  const [titulo, setTitulo] = useState('');
  const [detalle, setDetalle] = useState('');
  const [prioridad, setPrioridad] = useState<Prioridad>('MEDIA');
  const [fecha, setFecha] = useState('');
  const [intento, setIntento] = useState(false);

  // Cada vez que se abre, el formulario arranca limpio (con la persona ya elegida, si la hay).
  useEffect(() => {
    if (!open) return;
    setPara(personaId ?? '');
    setTitulo('');
    setDetalle('');
    setPrioridad('MEDIA');
    setFecha('');
    setIntento(false);
  }, [open, personaId]);

  const candidatas = useMemo(
    () => perfiles.filter((p) => p.activo && p.id !== profile?.id).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [perfiles, profile?.id],
  );

  const errorTitulo = intento ? validarTarea({ titulo, descripcion: detalle, fecha_limite: fecha || null }) : null;
  const falta = modo === 'asignar' && !para;

  async function guardar() {
    setIntento(true);
    if (validarTarea({ titulo, descripcion: detalle, fecha_limite: fecha || null }) || falta) return;
    try {
      const t = await crear.mutateAsync({
        titulo,
        descripcion: detalle,
        prioridad,
        fecha_limite: fecha || null,
        ...(modo === 'asignar' ? { asignado_a: para } : {}),
      });
      const destino = perfiles.find((p) => p.id === para);
      notify(modo === 'asignar' ? `Tarea asignada a ${destino ? primerNombre(destino.nombre) : 'la persona'}.` : 'Tarea creada.', 'success');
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
      title={modo === 'asignar' ? 'Asignar una tarea' : 'Nueva tarea'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={crear.isPending} onClick={() => void guardar()}>
            {modo === 'asignar' ? 'Asignar tarea' : 'Crear tarea'}
          </Button>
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
        {modo === 'asignar' ? (
          <Select id="mt-para" label="¿A quién se la asignas?" value={para} onChange={(e) => setPara(e.target.value)} error={intento && falta ? 'Elige a una persona.' : undefined}>
            <option value="">Elige a una persona…</option>
            {candidatas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} · {ROL_CORTO[p.rol_principal]}
              </option>
            ))}
          </Select>
        ) : (
          <p className="flex items-center gap-2 rounded-md border border-line bg-surface-base/50 px-3 py-2 text-xs text-ink-muted">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden /> Es solo para ti: nadie más ve esta tarea, ni Dirección General.
          </p>
        )}

        <Input
          id="mt-titulo"
          label="¿Qué hay que hacer?"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          maxLength={TITULO_MAX}
          autoFocus
          placeholder={modo === 'asignar' ? 'Ej.: Entregar las piezas del lunes' : 'Ej.: Llamar a los clientes de la lista'}
          error={errorTitulo ?? undefined}
        />
        <Textarea
          id="mt-detalle"
          label="Detalle (opcional)"
          value={detalle}
          onChange={(e) => setDetalle(e.target.value)}
          maxLength={DETALLE_MAX}
          rows={4}
          placeholder={modo === 'asignar' ? 'Qué se espera, dónde entregarlo, a quién avisar…' : 'Lo que necesites recordar.'}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select id="mt-prio" label="Prioridad" value={prioridad} onChange={(e) => setPrioridad(e.target.value as Prioridad)}>
            {PRIORIDADES.map((p) => (
              <option key={p} value={p}>
                {PRIORIDAD_LABEL[p]}
              </option>
            ))}
          </Select>
          <Input id="mt-fecha" type="date" label="Fecha límite (opcional)" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        {modo === 'asignar' && <p className="text-xs text-ink-muted">La persona la verá en «Mi espacio» y en su Inicio, marcada como nueva. Podrá cambiar su estado y comentarla; el resto lo defines tú.</p>}
        {/* Enter dentro de un campo envía el formulario. */}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
