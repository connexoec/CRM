import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { AvisoFechaDireccion } from '@/components/AvisoFechaDireccion';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useCreateTask } from '@/hooks/useHub';
import { toDateInput } from '@/lib/format';
import { CATEGORIA_SISTEMAS_LABEL, ESTADO_TAREA_SISTEMAS_LABEL, PRIORIDAD_LABEL, ROL_CORTO } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import { CATEGORIAS_SISTEMAS, ESTADOS_TAREA, PRIORIDADES } from '@/types/domain';
import type { CategoriaSistemas, NewTask, Prioridad, Profile, SysApp, Task, TaskEstado } from '@/types/domain';
import { tieneRol } from '@/lib/permissions';

/** Valores editables de una tarea de Sistemas (tal como los maneja el formulario). */
export interface TareaValues {
  titulo: string;
  descripcion: string;
  categoria: CategoriaSistemas;
  prioridad: Prioridad;
  estado: TaskEstado;
  asignado_a: string;
  activo_id: string;
  fecha_inicio: string; // YYYY-MM-DD
  fecha_limite: string; // YYYY-MM-DD
  etiquetas: string; // separadas por coma
}

export const TAREA_VACIA: TareaValues = {
  titulo: '',
  descripcion: '',
  categoria: 'MANTENIMIENTO',
  prioridad: 'MEDIA',
  estado: 'PENDIENTE',
  asignado_a: '',
  activo_id: '',
  fecha_inicio: '',
  fecha_limite: '',
  etiquetas: '',
};

export function tareaAValores(t: Task): TareaValues {
  return {
    titulo: t.titulo,
    descripcion: t.descripcion ?? '',
    categoria: t.metadata_json.categoria ?? 'MANTENIMIENTO',
    prioridad: t.prioridad,
    estado: t.estado,
    asignado_a: t.asignado_a ?? '',
    activo_id: t.metadata_json.activo_id ?? '',
    fecha_inicio: toDateInput(t.fecha_inicio),
    fecha_limite: toDateInput(t.fecha_limite),
    etiquetas: t.etiquetas.join(', '),
  };
}

/** El trabajo empieza a las 9:00 del día de inicio y vence a las 18:00 del día límite (hora local). */
const inicioIso = (dia: string) => (dia ? new Date(`${dia}T09:00:00`).toISOString() : null);
const limiteIso = (dia: string) => (dia ? new Date(`${dia}T18:00:00`).toISOString() : null);

export function validarTarea(v: TareaValues): string | null {
  if (!v.titulo.trim()) return 'Escribe un título para la tarea.';
  if (v.fecha_inicio && v.fecha_limite && v.fecha_inicio > v.fecha_limite) return 'La fecha de inicio no puede ser posterior a la fecha límite.';
  return null;
}

/** Convierte el formulario en la entrada de dominio, conservando lo que la tarea ya traía en `metadata_json`. */
export function valoresATarea(v: TareaValues, base?: Task): NewTask {
  return {
    area: 'SISTEMAS',
    titulo: v.titulo.trim(),
    descripcion: v.descripcion.trim() || null,
    prioridad: v.prioridad,
    estado: v.estado,
    asignado_a: v.asignado_a || null,
    fecha_inicio: inicioIso(v.fecha_inicio),
    fecha_limite: limiteIso(v.fecha_limite),
    etiquetas: v.etiquetas
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    metadata_json: {
      ...(base?.metadata_json ?? {}),
      categoria: v.categoria,
      activo_id: v.activo_id || undefined,
    },
  };
}

interface TareaCamposProps {
  values: TareaValues;
  onChange: (patch: Partial<TareaValues>) => void;
  profiles: Profile[];
  activos: SysApp[];
  readOnly?: boolean;
  /** Las fechas las manda Dirección General: se ven pero no se cambian. */
  fechaBloqueada?: boolean;
  /** Mostrar el selector de estado (al crear empieza siempre en «Por hacer»). */
  showEstado?: boolean;
  error?: string;
}

export function TareaCampos({ values: v, onChange, profiles, activos, readOnly, fechaBloqueada, showEstado, error }: TareaCamposProps) {
  const dis = readOnly ? { disabled: true } : {};
  const disFecha = readOnly || fechaBloqueada ? { disabled: true } : {};
  return (
    <div className="space-y-4">
      <Input
        id="sis-titulo"
        label="Título"
        required
        value={v.titulo}
        onChange={(e) => onChange({ titulo: e.target.value })}
        placeholder="Ej. Rotar el token de WhatsApp Business API"
        error={error && !v.titulo.trim() ? error : undefined}
        {...dis}
      />
      <Textarea
        id="sis-desc"
        label="Detalle"
        value={v.descripcion}
        onChange={(e) => onChange({ descripcion: e.target.value })}
        placeholder="Qué hay que hacer, cómo saber que quedó listo, enlaces útiles…"
        rows={5}
        {...dis}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Select id="sis-cat" label="Tipo de trabajo" value={v.categoria} onChange={(e) => onChange({ categoria: e.target.value as CategoriaSistemas })} {...dis}>
          {CATEGORIAS_SISTEMAS.map((c) => (
            <option key={c} value={c}>
              {CATEGORIA_SISTEMAS_LABEL[c]}
            </option>
          ))}
        </Select>
        <Select id="sis-prio" label="Prioridad" value={v.prioridad} onChange={(e) => onChange({ prioridad: e.target.value as Prioridad })} {...dis}>
          {PRIORIDADES.map((p) => (
            <option key={p} value={p}>
              {PRIORIDAD_LABEL[p]}
            </option>
          ))}
        </Select>
        {showEstado && (
          <Select id="sis-estado" label="Estado" value={v.estado} onChange={(e) => onChange({ estado: e.target.value as TaskEstado })} {...dis}>
            {ESTADOS_TAREA.map((s) => (
              <option key={s} value={s}>
                {ESTADO_TAREA_SISTEMAS_LABEL[s]}
              </option>
            ))}
          </Select>
        )}
        <Select id="sis-resp" label="Responsable" value={v.asignado_a} onChange={(e) => onChange({ asignado_a: e.target.value })} {...dis}>
          <option value="">Sin asignar</option>
          {profiles
            .filter((p) => p.activo && (tieneRol(p, 'SISTEMAS') || p.rol_principal === 'CEO' || p.id === v.asignado_a))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} · {ROL_CORTO[p.rol_principal]}
              </option>
            ))}
        </Select>
        <Select id="sis-activo" label="Aplicación o servicio" value={v.activo_id} onChange={(e) => onChange({ activo_id: e.target.value })} {...dis}>
          <option value="">Ninguno en particular</option>
          {activos
            .filter((a) => !a.archivada || a.id === v.activo_id)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
        </Select>
        <Input id="sis-inicio" type="date" label="Inicio (opcional)" value={v.fecha_inicio} onChange={(e) => onChange({ fecha_inicio: e.target.value })} {...disFecha} />
        <Input
          id="sis-limite"
          type="date"
          label="Fecha límite"
          value={v.fecha_limite}
          onChange={(e) => onChange({ fecha_limite: e.target.value })}
          error={error && v.fecha_inicio && v.fecha_limite && v.fecha_inicio > v.fecha_limite ? error : undefined}
          {...disFecha}
        />
      </div>

      {fechaBloqueada && <AvisoFechaDireccion />}

      <Input id="sis-etiquetas" label="Etiquetas" value={v.etiquetas} onChange={(e) => onChange({ etiquetas: e.target.value })} placeholder="seguridad, whatsapp, urgente-web" {...dis} />

      <p className="flex items-start gap-2 rounded-md border border-line bg-surface-base/50 px-3 py-2.5 text-xs leading-snug text-ink-muted">
        <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden />
        <span>
          Con fecha límite, la tarea aparece sola en el <strong className="font-medium text-ink-secondary">Calendario general</strong> (capa «Sistemas»). Si
          también pones inicio, se ve como un tramo entre las dos fechas.
        </span>
      </p>
    </div>
  );
}

interface TareaFormModalProps {
  open: boolean;
  onClose: () => void;
  profiles: Profile[];
  activos: SysApp[];
  /** Valores con los que arranca (p. ej. al crear una tarea desde un error). */
  inicial?: Partial<TareaValues>;
  onCreada?: (t: Task) => void;
}

export function TareaFormModal({ open, onClose, profiles, activos, inicial, onCreada }: TareaFormModalProps) {
  const create = useCreateTask();
  const [values, setValues] = useState<TareaValues>({ ...TAREA_VACIA, ...inicial });
  const [error, setError] = useState<string>();

  // Se reinicia al abrir (el modal sigue montado entre aperturas).
  const [abierto, setAbierto] = useState(false);
  if (open && !abierto) {
    setAbierto(true);
    setValues({ ...TAREA_VACIA, ...inicial });
    setError(undefined);
  } else if (!open && abierto) {
    setAbierto(false);
  }

  async function submit() {
    const e = validarTarea(values);
    if (e) return setError(e);
    try {
      const t = await create.mutateAsync(valoresATarea(values));
      notify('Tarea creada.', 'success');
      onCreada?.(t);
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nueva tarea de Sistemas"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={create.isPending} onClick={() => void submit()}>
            Crear tarea
          </Button>
        </>
      }
    >
      <TareaCampos
        values={values}
        onChange={(p) => {
          setValues((v) => ({ ...v, ...p }));
          setError(undefined);
        }}
        profiles={profiles}
        activos={activos}
        error={error}
      />
      {error && <p className="mt-4 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
    </Modal>
  );
}
