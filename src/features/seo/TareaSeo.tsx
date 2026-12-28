import { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { AvisoFechaDireccion } from '@/components/AvisoFechaDireccion';
import { Button, ConfirmModal, Drawer, Input, Modal, Select, Textarea } from '@/components/ui';
import { Comments } from '@/features/diseno/TaskDrawer';
import { useAuth } from '@/hooks/useAuth';
import { useCreateTask, useDeleteTask, useProfiles, useUpdateTask } from '@/hooks/useHub';
import { useLeerAvisosDe } from '@/hooks/useNotificaciones';
import { toDateInput } from '@/lib/format';
import { ESTADO_TAREA_SEO_LABEL, PRIORIDAD_LABEL, ROL_CORTO } from '@/lib/labels';
import { isCeo, puedeCambiarFechas, tieneRol } from '@/lib/permissions';
import { alMoverDireccion } from '@/lib/vencidas';
import { notify } from '@/store/uiStore';
import { ESTADOS_TAREA, PRIORIDADES } from '@/types/domain';
import type { Prioridad, Profile, Task, TaskEstado } from '@/types/domain';

interface Valores {
  titulo: string;
  descripcion: string;
  prioridad: Prioridad;
  estado: TaskEstado;
  asignado_a: string;
  fecha_limite: string; // YYYY-MM-DD
  etiquetas: string;
}

const VACIA: Valores = { titulo: '', descripcion: '', prioridad: 'MEDIA', estado: 'PENDIENTE', asignado_a: '', fecha_limite: '', etiquetas: '' };

const aValores = (t: Task): Valores => ({
  titulo: t.titulo,
  descripcion: t.descripcion ?? '',
  prioridad: t.prioridad,
  estado: t.estado,
  asignado_a: t.asignado_a ?? '',
  fecha_limite: toDateInput(t.fecha_limite),
  etiquetas: t.etiquetas.join(', '),
});

/** Vence a las 18:00 del día elegido (hora local). */
const limiteIso = (dia: string) => (dia ? new Date(`${dia}T18:00:00`).toISOString() : null);
const etiquetasDe = (v: string) =>
  v
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

interface CamposProps {
  values: Valores;
  onChange: (patch: Partial<Valores>) => void;
  profiles: Profile[];
  readOnly?: boolean;
  fechaBloqueada?: boolean;
  conEstado?: boolean;
}

function Campos({ values: v, onChange, profiles, readOnly, fechaBloqueada, conEstado }: CamposProps) {
  const dis = readOnly ? { disabled: true } : {};
  return (
    <div className="space-y-4">
      <Input id="seo-t-titulo" label="Título" required value={v.titulo} maxLength={200} onChange={(e) => onChange({ titulo: e.target.value })} placeholder="Ej. Buscar palabras clave para la portada" {...dis} />
      <Textarea id="seo-t-desc" label="Detalle" rows={5} value={v.descripcion} onChange={(e) => onChange({ descripcion: e.target.value })} placeholder="Qué hay que investigar o escribir, palabras clave, enlaces…" {...dis} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select id="seo-t-prio" label="Prioridad" value={v.prioridad} onChange={(e) => onChange({ prioridad: e.target.value as Prioridad })} {...dis}>
          {PRIORIDADES.map((p) => (
            <option key={p} value={p}>
              {PRIORIDAD_LABEL[p]}
            </option>
          ))}
        </Select>
        {conEstado && (
          <Select id="seo-t-estado" label="Estado" value={v.estado} onChange={(e) => onChange({ estado: e.target.value as TaskEstado })} {...dis}>
            {ESTADOS_TAREA.map((s) => (
              <option key={s} value={s}>
                {ESTADO_TAREA_SEO_LABEL[s]}
              </option>
            ))}
          </Select>
        )}
        <Select id="seo-t-resp" label="Responsable" value={v.asignado_a} onChange={(e) => onChange({ asignado_a: e.target.value })} {...dis}>
          <option value="">Sin asignar</option>
          {profiles
            .filter((p) => p.activo && (tieneRol(p, 'SEO') || p.rol_principal === 'CEO' || p.id === v.asignado_a))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} · {ROL_CORTO[p.rol_principal]}
              </option>
            ))}
        </Select>
        <Input id="seo-t-limite" type="date" label="Fecha límite" value={v.fecha_limite} onChange={(e) => onChange({ fecha_limite: e.target.value })} disabled={readOnly || fechaBloqueada} />
      </div>
      {fechaBloqueada && <AvisoFechaDireccion />}
      <Input id="seo-t-etiquetas" label="Etiquetas" value={v.etiquetas} onChange={(e) => onChange({ etiquetas: e.target.value })} placeholder="palabras clave, google" {...dis} />
    </div>
  );
}

export function NuevaTareaSeo({ open, onClose, onCreada }: { open: boolean; onClose: () => void; onCreada: (t: Task) => void }) {
  const { profile } = useAuth();
  const { data: profiles = [] } = useProfiles();
  const create = useCreateTask();
  const [values, setValues] = useState<Valores>(VACIA);

  useEffect(() => {
    if (open) setValues({ ...VACIA, asignado_a: profile && tieneRol(profile, 'SEO') ? profile.id : '' });
  }, [open, profile]);

  async function submit() {
    if (!values.titulo.trim()) return;
    try {
      const t = await create.mutateAsync({
        area: 'SEO',
        titulo: values.titulo.trim(),
        descripcion: values.descripcion.trim() || null,
        prioridad: values.prioridad,
        estado: 'PENDIENTE',
        asignado_a: values.asignado_a || null,
        fecha_limite: limiteIso(values.fecha_limite),
        etiquetas: etiquetasDe(values.etiquetas),
        metadata_json: {},
      });
      notify('Tarea creada.', 'success');
      onCreada(t);
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nueva tarea de SEO"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={create.isPending} disabled={!values.titulo.trim()} onClick={() => void submit()}>
            Crear tarea
          </Button>
        </>
      }
    >
      <Campos values={values} onChange={(p) => setValues((v) => ({ ...v, ...p }))} profiles={profiles} />
    </Modal>
  );
}

export function TareaSeoDrawer({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const { can, profile } = useAuth();
  const canEdit = can('SEO', 'editar');
  const { data: profiles = [] } = useProfiles();
  const update = useUpdateTask();
  const remove = useDeleteTask();
  useLeerAvisosDe(task?.id);
  const fechaBloqueada = canEdit && !!task && !puedeCambiarFechas(profile, task, profiles);

  const inicial = useMemo(() => (task ? aValores(task) : null), [task]);
  const [values, setValues] = useState<Valores | null>(inicial);
  const [borrar, setBorrar] = useState(false);
  useEffect(() => setValues(inicial), [inicial]);
  const dirty = !!values && !!inicial && JSON.stringify(values) !== JSON.stringify(inicial);

  async function save() {
    if (!task || !values || !values.titulo.trim()) return;
    const patch = {
      titulo: values.titulo.trim(),
      descripcion: values.descripcion.trim() || null,
      prioridad: values.prioridad,
      estado: values.estado,
      asignado_a: values.asignado_a || null,
      // La fecha solo se envía si cambió el día: así conserva su hora y las fechas de Dirección ni se tocan.
      ...(values.fecha_limite === inicial?.fecha_limite ? {} : { fecha_limite: limiteIso(values.fecha_limite) }),
      etiquetas: etiquetasDe(values.etiquetas),
    };
    await update.mutateAsync({ id: task.id, patch: values.estado === task.estado ? patch : alMoverDireccion(task, patch, isCeo(profile)) });
  }

  return (
    <>
      <Drawer
        open={!!task}
        onClose={onClose}
        eyebrow="Tarea de SEO"
        title={task?.titulo}
        footer={
          task && (
            <>
              {can('SEO', 'eliminar') && (
                <Button variant="danger" size="sm" className="mr-auto" onClick={() => setBorrar(true)}>
                  <Trash2 className="h-3.5 w-3.5" /> Eliminar
                </Button>
              )}
              <Button variant="ghost" onClick={onClose}>
                {dirty ? 'Descartar' : 'Cerrar'}
              </Button>
              {canEdit && (
                <Button loading={update.isPending} disabled={!dirty || !values?.titulo.trim()} onClick={() => void save()}>
                  Guardar cambios
                </Button>
              )}
            </>
          )
        }
      >
        {task && values && (
          <div className="space-y-7">
            <Campos values={values} onChange={(p) => setValues({ ...values, ...p })} profiles={profiles} readOnly={!canEdit} fechaBloqueada={fechaBloqueada} conEstado />
            <Comments taskId={task.id} meId={profile?.id} />
          </div>
        )}
      </Drawer>
      <ConfirmModal
        open={borrar}
        title="Eliminar tarea"
        message={`«${task?.titulo ?? ''}» se eliminará con sus comentarios y saldrá del Calendario. No se puede deshacer.`}
        loading={remove.isPending}
        onClose={() => setBorrar(false)}
        onConfirm={async () => {
          if (!task) return;
          await remove.mutateAsync(task.id);
          setBorrar(false);
          onClose();
        }}
      />
    </>
  );
}
