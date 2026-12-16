import { useEffect, useState } from 'react';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useAudiovisualDisponible } from '@/hooks/useHub';
import { useActualizarPlan, useCrearPlan } from '@/hooks/usePlanes';
import { fmtMonthYear } from '@/lib/format';
import { AREA_PLAN_LABEL, colorLibre, inicioDelPeriodo, PLAN_DESCRIPCION_MAX, PLAN_NOMBRE_MAX, validarPlan } from '@/lib/planes';
import { PLAN_COLOR_STYLE } from '@/lib/styles';
import { notify } from '@/store/uiStore';
import { AREAS_PLAN } from '@/types/domain';
import type { AreaPlan, CalPlan } from '@/types/domain';

interface Props {
  open: boolean;
  onClose: () => void;
  /** null = calendario nuevo. */
  plan: CalPlan | null;
  /** Todos los calendarios (para elegir un color que no repita dentro de la misma área). */
  planes: CalPlan[];
  /** Mes con el que arranca un calendario nuevo (YYYY-MM). */
  periodoInicial: string;
  /** Se llama con el calendario creado o guardado, antes de cerrar. */
  onGuardado?: (plan: CalPlan) => void;
}

/**
 * Crear o editar un calendario. El área y el mes se eligen UNA vez, al crearlo (quien lo recibe y el mes que cubre no cambian
 * después); el nombre, la descripción y el color sí.
 */
export function PlanFormModal({ open, onClose, plan, planes, periodoInicial, onGuardado }: Props) {
  const crear = useCrearPlan();
  const actualizar = useActualizarPlan();
  // Sin la 0025 la base no admite calendarios de Audiovisual: no se ofrece.
  const audiovisual = useAudiovisualDisponible(open).data !== false;
  const areas = AREAS_PLAN.filter((a) => a !== 'AUDIOVISUAL' || audiovisual || plan?.area === a);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [area, setArea] = useState<AreaPlan>('DISENO');
  const [periodo, setPeriodo] = useState(periodoInicial);
  const [color, setColor] = useState(0);
  const [colorElegido, setColorElegido] = useState(false);
  const [intento, setIntento] = useState(false);
  const editando = !!plan;

  useEffect(() => {
    if (!open) return;
    setIntento(false);
    if (plan) {
      setNombre(plan.nombre);
      setDescripcion(plan.descripcion ?? '');
      setArea(plan.area);
      setPeriodo(plan.periodo);
      setColor(plan.color);
      setColorElegido(true);
    } else {
      setNombre('');
      setDescripcion('');
      setArea('DISENO');
      setPeriodo(periodoInicial);
      setColor(colorLibre(planes, 'DISENO'));
      setColorElegido(false);
    }
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan?.id]);

  function elegirArea(a: AreaPlan) {
    setArea(a);
    if (!colorElegido) setColor(colorLibre(planes, a));
  }

  const entrada = { nombre, descripcion, area, periodo, color };
  const error = intento ? validarPlan(entrada) : null;
  const ocupado = crear.isPending || actualizar.isPending;

  async function guardar() {
    setIntento(true);
    if (validarPlan(entrada)) return;
    try {
      const guardado = plan
        ? await actualizar.mutateAsync({ id: plan.id, patch: { nombre, descripcion: descripcion.trim() || null, color } })
        : await crear.mutateAsync({ nombre, descripcion: descripcion.trim() || null, area, periodo, color });
      notify(plan ? 'Calendario actualizado.' : 'Calendario creado. Arma sus actividades y envíalo cuando esté listo.', 'success');
      onGuardado?.(guardado);
      onClose();
    } catch {
      /* el aviso de error ya lo muestra el hook */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editando ? 'Editar calendario' : 'Nuevo calendario'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={ocupado} onClick={() => void guardar()}>
            {editando ? 'Guardar cambios' : 'Crear calendario'}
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
        <Input
          id="plan-nombre"
          label="Nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={PLAN_NOMBRE_MAX}
          autoFocus
          placeholder="Ej.: Diseño · diciembre"
          error={error && !nombre.trim() ? error : undefined}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select id="plan-area" label="Área que lo recibirá" value={area} onChange={(e) => elegirArea(e.target.value as AreaPlan)} disabled={editando}>
            {areas.map((a) => (
              <option key={a} value={a}>
                {AREA_PLAN_LABEL[a]}
              </option>
            ))}
          </Select>
          <Input id="plan-mes" type="month" label="Mes" value={periodo} onChange={(e) => setPeriodo(e.target.value)} disabled={editando} />
        </div>
        {editando ? (
          <p className="text-xs text-ink-muted">
            El área ({AREA_PLAN_LABEL[plan.area]}) y el mes ({fmtMonthYear(inicioDelPeriodo(plan.periodo))}) se eligen al crear el calendario y ya no cambian. Si te equivocaste, crea otro y borra este.
          </p>
        ) : (
          <p className="text-xs text-ink-muted">Al enviarlo, solo las personas de esa área verán las actividades en su Calendario, en solo lectura.</p>
        )}
        <Textarea
          id="plan-desc"
          label="Descripción (opcional)"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          maxLength={PLAN_DESCRIPCION_MAX}
          rows={3}
          placeholder="Para qué sirve este calendario, qué cubre…"
        />
        <fieldset>
          <legend className="mb-1.5 text-[12.5px] font-medium text-ink-secondary">Color en la vista</legend>
          <div className="flex flex-wrap gap-2">
            {PLAN_COLOR_STYLE.map((c, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={color === i}
                aria-label={`Color ${i + 1}`}
                onClick={() => {
                  setColor(i);
                  setColorElegido(true);
                }}
                className={`grid h-8 w-8 place-items-center rounded-md border transition-colors ${color === i ? 'border-accent bg-accent/10' : 'border-line hover:border-line-strong'}`}
              >
                <span className={`h-3.5 w-3.5 rounded-full ${c.dot}`} />
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-ink-muted">Sirve para distinguir los calendarios cuando se ven superpuestos.</p>
        </fieldset>
        {/* Enter dentro de un campo envía el formulario. */}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
