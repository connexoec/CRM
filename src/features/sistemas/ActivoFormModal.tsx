import { useState } from 'react';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useCreateSysApp, useUpdateSysApp } from '@/hooks/useHub';
import { CRITICIDAD_LABEL, ENTORNO_LABEL, ROL_CORTO, TIPO_ACTIVO_LABEL, VENCIMIENTO_LABEL } from '@/lib/labels';
import { validarActivo } from '@/lib/sistemas';
import { notify } from '@/store/uiStore';
import { CRITICIDADES, ENTORNOS, TIPOS_ACTIVO } from '@/types/domain';
import type { Criticidad, Entorno, NewSysApp, Profile, SysApp, TipoActivo } from '@/types/domain';
import { tieneRol } from '@/lib/permissions';

interface Valores {
  nombre: string;
  tipo: TipoActivo;
  entorno: Entorno;
  criticidad: Criticidad;
  url: string;
  descripcion: string;
  proveedor: string;
  stack: string;
  version: string;
  responsable_id: string;
  vence_en: string;
  nota: string;
}

const VACIO: Valores = {
  nombre: '',
  tipo: 'APLICACION',
  entorno: 'PRODUCCION',
  criticidad: 'MEDIA',
  url: '',
  descripcion: '',
  proveedor: '',
  stack: '',
  version: '',
  responsable_id: '',
  vence_en: '',
  nota: '',
};

const deApp = (a: SysApp): Valores => ({
  nombre: a.nombre,
  tipo: a.tipo,
  entorno: a.entorno,
  criticidad: a.criticidad,
  url: a.url ?? '',
  descripcion: a.descripcion ?? '',
  proveedor: a.proveedor ?? '',
  stack: a.stack ?? '',
  version: a.version ?? '',
  responsable_id: a.responsable_id ?? '',
  vence_en: a.vence_en ?? '',
  nota: a.nota ?? '',
});

interface ActivoFormModalProps {
  open: boolean;
  onClose: () => void;
  /** Con aplicación, edita; sin ella, crea. */
  app: SysApp | null;
  profiles: Profile[];
  onGuardada?: (a: SysApp, creada: boolean) => void;
}

export function ActivoFormModal({ open, onClose, app, profiles, onGuardada }: ActivoFormModalProps) {
  const create = useCreateSysApp();
  const update = useUpdateSysApp();
  const [v, setV] = useState<Valores>(VACIO);
  const [error, setError] = useState<string>();

  // El modal sigue montado entre aperturas: se reinicia al abrir.
  const [abierto, setAbierto] = useState(false);
  if (open && !abierto) {
    setAbierto(true);
    setV(app ? deApp(app) : VACIO);
    setError(undefined);
  } else if (!open && abierto) {
    setAbierto(false);
  }

  const set = (patch: Partial<Valores>) => {
    setV((x) => ({ ...x, ...patch }));
    setError(undefined);
  };

  async function submit() {
    const e = validarActivo(v);
    if (e) return setError(e);
    const datos = {
      nombre: v.nombre.trim(),
      tipo: v.tipo,
      entorno: v.entorno,
      criticidad: v.criticidad,
      url: v.url.trim() || null,
      descripcion: v.descripcion.trim() || null,
      proveedor: v.proveedor.trim() || null,
      stack: v.stack.trim() || null,
      version: v.version.trim() || null,
      responsable_id: v.responsable_id || null,
      vence_en: v.vence_en || null,
      nota: v.nota.trim() || null,
    };
    try {
      const guardada = app ? await update.mutateAsync({ id: app.id, patch: datos }) : await create.mutateAsync(datos as NewSysApp);
      notify(app ? 'Cambios guardados.' : 'Aplicación registrada en el inventario.', 'success');
      onGuardada?.(guardada, !app);
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  const responsables = profiles.filter((p) => p.activo && (tieneRol(p, 'SISTEMAS') || p.rol_principal === 'CEO' || p.id === v.responsable_id));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={app ? 'Editar aplicación' : 'Nueva aplicación o servicio'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={create.isPending || update.isPending} onClick={() => void submit()}>
            {app ? 'Guardar cambios' : 'Registrar'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input id="act-nombre" label="Nombre" required value={v.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Ej. Connexo Sellers" maxLength={120} />

        <div className="grid gap-4 sm:grid-cols-3">
          <Select id="act-tipo" label="Tipo" value={v.tipo} onChange={(e) => set({ tipo: e.target.value as TipoActivo })}>
            {TIPOS_ACTIVO.map((t) => (
              <option key={t} value={t}>
                {TIPO_ACTIVO_LABEL[t]}
              </option>
            ))}
          </Select>
          <Select id="act-entorno" label="Entorno" value={v.entorno} onChange={(e) => set({ entorno: e.target.value as Entorno })}>
            {ENTORNOS.map((x) => (
              <option key={x} value={x}>
                {ENTORNO_LABEL[x]}
              </option>
            ))}
          </Select>
          <Select id="act-crit" label="Qué tan crítico es" value={v.criticidad} onChange={(e) => set({ criticidad: e.target.value as Criticidad })}>
            {CRITICIDADES.map((c) => (
              <option key={c} value={c}>
                {CRITICIDAD_LABEL[c]}
              </option>
            ))}
          </Select>
        </div>

        <Textarea id="act-desc" label="Para qué sirve" value={v.descripcion} onChange={(e) => set({ descripcion: e.target.value })} rows={3} placeholder="Qué hace, quién la usa y qué se rompe si falla." />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="act-url" label="Dirección (opcional)" value={v.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" inputMode="url" />
          <Select id="act-resp" label="Responsable" value={v.responsable_id} onChange={(e) => set({ responsable_id: e.target.value })}>
            <option value="">Sin asignar</option>
            {responsables.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} · {ROL_CORTO[p.rol_principal]}
              </option>
            ))}
          </Select>
          <Input id="act-prov" label="Proveedor (opcional)" value={v.proveedor} onChange={(e) => set({ proveedor: e.target.value })} placeholder="Supabase, Meta, Vercel…" />
          <Input id="act-stack" label="Tecnología (opcional)" value={v.stack} onChange={(e) => set({ stack: e.target.value })} placeholder="React, Node, Postgres…" />
          <Input id="act-version" label="Versión (opcional)" value={v.version} onChange={(e) => set({ version: e.target.value })} placeholder="1.4.2" />
          <Input
            id="act-vence"
            type="date"
            label={`${VENCIMIENTO_LABEL[v.tipo]} (opcional)`}
            value={v.vence_en}
            onChange={(e) => set({ vence_en: e.target.value })}
          />
        </div>

        <p className="-mt-1 text-xs leading-snug text-ink-muted">Con fecha de vencimiento, el Hub avisa 30 días antes y lo muestra en el Calendario general (capa «Sistemas»).</p>

        <Textarea id="act-nota" label="Notas internas (opcional)" value={v.nota} onChange={(e) => set({ nota: e.target.value })} rows={3} placeholder="Accesos, contactos de soporte, particularidades de despliegue… sin contraseñas." />

        {error && <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
