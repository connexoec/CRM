import { Plus, Trash2 } from 'lucide-react';
import { AvisoFechaDireccion } from '@/components/AvisoFechaDireccion';
import { Button, Input, Select, Textarea } from '@/components/ui';
import { toDateInput } from '@/lib/format';
import { ESTADO_TAREA_LABEL, FORMATOS_PIEZA, PRIORIDAD_LABEL, ROL_CORTO } from '@/lib/labels';
import { safeUrl } from '@/lib/url';
import { ESTADOS_TAREA, PRIORIDADES } from '@/types/domain';
import type { OpcionPublicacion } from '@/lib/disenoEnlaces';
import type { Entregable, NewTask, Prioridad, Profile, Task, TaskEstado } from '@/types/domain';
import { tieneRol } from '@/lib/permissions';

/** Valores editables de un requerimiento de Diseño (tal como los maneja el formulario). */
export interface TaskFormValues {
  titulo: string;
  descripcion: string;
  prioridad: Prioridad;
  estado: TaskEstado;
  asignado_a: string;
  fecha_limite: string; // YYYY-MM-DD
  formato: string;
  entregables: Entregable[];
  /** Publicación de Redes para la que es este diseño (vacío = ninguna). Ahí Redes ve sus enlaces. */
  social_post_id: string;
  etiquetas: string; // separadas por coma
}

export const EMPTY_TASK_VALUES: TaskFormValues = {
  titulo: '',
  descripcion: '',
  prioridad: 'MEDIA',
  estado: 'PENDIENTE',
  asignado_a: '',
  fecha_limite: '',
  formato: '',
  entregables: [],
  social_post_id: '',
  etiquetas: '',
};

export function taskToValues(t: Task): TaskFormValues {
  return {
    titulo: t.titulo,
    descripcion: t.descripcion ?? '',
    prioridad: t.prioridad,
    estado: t.estado,
    asignado_a: t.asignado_a ?? '',
    fecha_limite: toDateInput(t.fecha_limite),
    formato: t.metadata_json.formato ?? '',
    entregables: t.metadata_json.entregables ?? [],
    social_post_id: t.metadata_json.social_post_id ?? '',
    etiquetas: t.etiquetas.join(', '),
  };
}

/** La fecha límite cierra a las 18:00 hora local del día elegido. */
function limiteIso(day: string): string | null {
  return day ? new Date(`${day}T18:00:00`).toISOString() : null;
}

/** Convierte el formulario en la entrada de dominio; descarta enlaces no http(s). */
export function valuesToNewTask(v: TaskFormValues, base?: Task): NewTask {
  const entregables = v.entregables
    .map((e) => ({ titulo: e.titulo.trim(), url: safeUrl(e.url) ?? '' }))
    .filter((e) => e.url)
    .map((e) => ({ titulo: e.titulo || 'Entregable', url: e.url }));
  return {
    area: 'DISENO',
    titulo: v.titulo.trim(),
    descripcion: v.descripcion.trim() || null,
    prioridad: v.prioridad,
    estado: v.estado,
    asignado_a: v.asignado_a || null,
    fecha_limite: limiteIso(v.fecha_limite),
    etiquetas: v.etiquetas
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    metadata_json: {
      ...(base?.metadata_json ?? {}),
      formato: v.formato.trim() || undefined,
      entregables: entregables.length ? entregables : undefined,
      social_post_id: v.social_post_id || undefined,
    },
  };
}

interface TaskFieldsProps {
  values: TaskFormValues;
  onChange: (patch: Partial<TaskFormValues>) => void;
  profiles: Profile[];
  readOnly?: boolean;
  /** La fecha la manda Dirección General: se ve pero no se cambia. */
  fechaBloqueada?: boolean;
  /** Mostrar el selector de estado (en la creación empieza siempre en Pendiente). */
  showEstado?: boolean;
  /** Dirección General: la única que pone o quita «Aprobado». */
  puedeAprobar?: boolean;
  /** El requerimiento salió de una publicación de Redes: sus enlaces de entregables son los que Redes verá en ella. */
  paraRedes?: boolean;
  /** Si viene, se ofrece elegir la publicación de Redes para la que es el diseño (solo quien edita Diseño y ve Redes). */
  publicaciones?: OpcionPublicacion[];
  /** Por qué la publicación no se puede cambiar (p. ej. la pidió Redes); el selector queda fijo. */
  publicacionBloqueada?: string;
  errors?: Partial<Record<'titulo', string>>;
}

export function TaskFields({ values: v, onChange, profiles, readOnly, fechaBloqueada, showEstado, puedeAprobar, paraRedes, publicaciones, publicacionBloqueada, errors }: TaskFieldsProps) {
  const dis = readOnly ? { disabled: true } : {};
  const disFecha = readOnly || fechaBloqueada ? { disabled: true } : {};
  const setEntregable = (i: number, patch: Partial<Entregable>) =>
    onChange({ entregables: v.entregables.map((e, j) => (j === i ? { ...e, ...patch } : e)) });

  return (
    <div className="space-y-4">
      <Input
        id="titulo"
        label="Título"
        required
        value={v.titulo}
        onChange={(e) => onChange({ titulo: e.target.value })}
        placeholder="Ej. Carrusel «Seis negocios, un solo enlace»"
        error={errors?.titulo}
        {...dis}
      />

      <Textarea
        id="descripcion"
        label="Brief técnico"
        value={v.descripcion}
        onChange={(e) => onChange({ descripcion: e.target.value })}
        placeholder="Qué se necesita, referencias, textos, restricciones de marca…"
        rows={5}
        {...dis}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Select id="prioridad" label="Prioridad" value={v.prioridad} onChange={(e) => onChange({ prioridad: e.target.value as Prioridad })} {...dis}>
          {PRIORIDADES.map((p) => (
            <option key={p} value={p}>
              {PRIORIDAD_LABEL[p]}
            </option>
          ))}
        </Select>
        {showEstado ? (
          <Select
            id="estado"
            label="Estado"
            value={v.estado}
            onChange={(e) => onChange({ estado: e.target.value as TaskEstado })}
            disabled={readOnly || (!puedeAprobar && v.estado === 'APROBADO')}
          >
            {ESTADOS_TAREA.filter((s) => puedeAprobar || s !== 'APROBADO' || v.estado === 'APROBADO').map((s) => (
              <option key={s} value={s}>
                {ESTADO_TAREA_LABEL[s]}
              </option>
            ))}
          </Select>
        ) : (
          <Input id="limite" type="date" label="Fecha límite" value={v.fecha_limite} onChange={(e) => onChange({ fecha_limite: e.target.value })} {...disFecha} />
        )}
        <Select id="asignado" label="Diseñador responsable" value={v.asignado_a} onChange={(e) => onChange({ asignado_a: e.target.value })} {...dis}>
          <option value="">Sin asignar</option>
          {profiles
            .filter((p) => p.activo && (tieneRol(p, 'DISENO') || p.rol_principal === 'CEO' || p.id === v.asignado_a))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} · {ROL_CORTO[p.rol_principal]}
              </option>
            ))}
        </Select>
        {showEstado ? (
          <Input id="limite" type="date" label="Fecha límite" value={v.fecha_limite} onChange={(e) => onChange({ fecha_limite: e.target.value })} {...disFecha} />
        ) : (
          <div>
            <Input
              id="formato"
              label="Dimensiones / formato"
              list="formatos-salida"
              value={v.formato}
              onChange={(e) => onChange({ formato: e.target.value })}
              placeholder="1080×1350, Reel 9:16…"
              {...dis}
            />
          </div>
        )}
      </div>

      {fechaBloqueada && <AvisoFechaDireccion />}

      {showEstado && (
        <Input
          id="formato"
          label="Dimensiones / formato de salida"
          list="formatos-salida"
          value={v.formato}
          onChange={(e) => onChange({ formato: e.target.value })}
          placeholder="1080×1350, Reel 9:16…"
          {...dis}
        />
      )}
      <datalist id="formatos-salida">
        {FORMATOS_PIEZA.map((f) => (
          <option key={f.formato} value={f.dimension}>
            {f.formato}
          </option>
        ))}
      </datalist>

      <Input
        id="etiquetas"
        label="Etiquetas"
        value={v.etiquetas}
        onChange={(e) => onChange({ etiquetas: e.target.value })}
        placeholder="carrusel, producto, urgente-web"
        {...dis}
      />

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-medium text-ink-secondary">Enlaces de entregables</p>
          {!readOnly && (
            <Button variant="ghost" size="sm" type="button" onClick={() => onChange({ entregables: [...v.entregables, { titulo: '', url: '' }] })}>
              <Plus className="h-3.5 w-3.5" /> Añadir enlace
            </Button>
          )}
        </div>
        {paraRedes && (
          <p className="mb-2 text-xs text-ink-muted">
            Redes ve estos enlaces en su publicación. Pega el del diseño final de esta tarea (por ejemplo, su carpeta en Drive) y guarda los cambios.
          </p>
        )}
        {v.entregables.length === 0 ? (
          <p className="rounded-md border border-dashed border-line-strong px-3 py-3 text-xs text-ink-muted">
            Pega aquí los enlaces de Figma, Drive o almacenamiento con el arte final.
          </p>
        ) : (
          <ul className="space-y-2">
            {v.entregables.map((e, i) => (
              <li key={i} className="grid grid-cols-[1fr_1.6fr_auto] items-center gap-2">
                <Input aria-label="Título del enlace" value={e.titulo} onChange={(ev) => setEntregable(i, { titulo: ev.target.value })} placeholder="Figma" {...dis} />
                <Input aria-label="URL" value={e.url} onChange={(ev) => setEntregable(i, { url: ev.target.value })} placeholder="https://…" {...dis} />
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => onChange({ entregables: v.entregables.filter((_, j) => j !== i) })}
                    className="rounded-md p-2 text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger"
                    aria-label="Quitar enlace"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {publicaciones && (
        <div>
          <Select
            id="publicacion-redes"
            label="Publicación de Redes"
            value={v.social_post_id}
            onChange={(e) => onChange({ social_post_id: e.target.value })}
            disabled={readOnly || !!publicacionBloqueada}
          >
            <option value="">Ninguna</option>
            {publicaciones.map((o) => (
              <option key={o.id} value={o.id}>
                {o.etiqueta}
              </option>
            ))}
          </Select>
          <p className="mt-1.5 text-xs text-ink-muted">
            {publicacionBloqueada ?? 'Elige para qué publicación es este diseño: Redes verá ahí tu enlace y si Dirección ya lo aprobó.'}
          </p>
        </div>
      )}
    </div>
  );
}
