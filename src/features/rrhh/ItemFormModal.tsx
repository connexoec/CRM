import { useEffect, useState } from 'react';
import { Button, Input, Modal, Select, Switch, Textarea } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useCreateChecklistItem, useUpdateChecklistItem } from '@/hooks/useHub';
import { ETAPA_LABEL, FORMATO_MATERIAL_LABEL, TIPO_ITEM_LABEL } from '@/lib/labels';
import { validarItem } from '@/lib/rrhh';
import { notify } from '@/store/uiStore';
import { FORMATOS_MATERIAL, TIPOS_ITEM } from '@/types/domain';
import type { ChecklistItem, EtapaVendedor, FormatoMaterial, TipoItem } from '@/types/domain';
import { Aviso } from './parts';

interface Props {
  open: boolean;
  /** `null` = elemento nuevo en `etapa`. */
  item: ChecklistItem | null;
  etapa: EtapaVendedor;
  tipoInicial?: TipoItem;
  /** Todos los elementos: el nuevo se coloca al final de su etapa. */
  items: ChecklistItem[];
  onClose: () => void;
}

interface FormValues {
  tipo: TipoItem;
  titulo: string;
  descripcion: string;
  url: string;
  formato: FormatoMaterial;
  duracion: string;
  obligatorio: boolean;
  activo: boolean;
}

const nuevo = (tipo: TipoItem): FormValues => ({ tipo, titulo: '', descripcion: '', url: '', formato: 'VIDEO', duracion: '', obligatorio: true, activo: true });

export function ItemFormModal({ open, item, etapa, tipoInicial = 'VERIFICACION', items, onClose }: Props) {
  const { can } = useAuth();
  const create = useCreateChecklistItem();
  const update = useUpdateChecklistItem();
  const [v, setV] = useState<FormValues>(nuevo(tipoInicial));
  const [error, setError] = useState<string>();
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setV(
      item
        ? {
            tipo: item.tipo,
            titulo: item.titulo,
            descripcion: item.descripcion ?? '',
            url: item.url ?? '',
            formato: item.formato ?? 'VIDEO',
            duracion: item.duracion_min != null ? String(item.duracion_min) : '',
            obligatorio: item.obligatorio,
            activo: item.activo,
          }
        : nuevo(tipoInicial),
    );
    setError(undefined);
    setGuardando(false);
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id, tipoInicial]);

  const editando = !!item;
  const sinPermiso = editando ? !can('RRHH', 'editar') : !can('RRHH', 'crear');
  const dis = sinPermiso ? { disabled: true } : {};
  const material = v.tipo === 'MATERIAL';
  const etapaItem = item?.etapa ?? etapa;

  const set = (patch: Partial<FormValues>) => {
    setError(undefined);
    setV((x) => ({ ...x, ...patch }));
  };

  async function guardar() {
    const minutos = v.duracion.trim() ? Number(v.duracion) : null;
    const err = validarItem({ titulo: v.titulo, tipo: v.tipo, url: v.url, formato: material ? v.formato : null, duracion_min: minutos });
    if (err) return setError(err);
    setGuardando(true);
    try {
      const comunes = {
        titulo: v.titulo.trim(),
        descripcion: v.descripcion.trim() || null,
        url: v.url.trim() || null,
        formato: material ? v.formato : null,
        duracion_min: minutos,
        obligatorio: v.obligatorio,
        activo: v.activo,
      };
      if (item) {
        await update.mutateAsync({ id: item.id, patch: comunes });
        notify('Elemento actualizado.', 'success');
      } else {
        const orden = items.filter((i) => i.etapa === etapa).reduce((m, i) => Math.max(m, i.orden), 0) + 1;
        await create.mutateAsync({ etapa, tipo: v.tipo, orden, ...comunes });
        notify('Elemento agregado a la lista.', 'success');
      }
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editando ? 'Elemento de la lista' : 'Nuevo elemento'}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {sinPermiso ? 'Cerrar' : 'Cancelar'}
          </Button>
          {!sinPermiso && (
            <Button loading={guardando} onClick={() => void guardar()}>
              {editando ? 'Guardar cambios' : 'Agregar'}
            </Button>
          )}
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!sinPermiso) void guardar();
        }}
      >
        {sinPermiso && <Aviso>No tienes permiso para modificar las listas de formación.</Aviso>}
        <p className="text-[12.5px] text-ink-muted">
          Etapa: <strong className="font-medium text-ink-primary">{ETAPA_LABEL[etapaItem]}</strong>
          {editando && ' · el tipo y la etapa no cambian una vez creado el elemento.'}
        </p>

        {!editando && (
          <Select id="i-tipo" label="Tipo" value={v.tipo} onChange={(e) => set({ tipo: e.target.value as TipoItem })}>
            {TIPOS_ITEM.map((t) => (
              <option key={t} value={t}>
                {TIPO_ITEM_LABEL[t]}
              </option>
            ))}
          </Select>
        )}
        {!editando && (
          <p className="-mt-2 text-[11.5px] text-ink-muted">
            {material ? 'Algo que el candidato debe ver o estudiar (video, guía, presentación).' : 'Algo que el líder o RR.HH. comprueba antes de dejarlo pasar (documento recibido, RUC verificado…).'}
          </p>
        )}

        <Input id="i-titulo" label="Título" value={v.titulo} onChange={(e) => set({ titulo: e.target.value })} placeholder={material ? 'Ej. Cómo presentar el producto' : 'Ej. Cédula recibida y legible'} autoFocus={!editando} {...dis} />
        <Textarea id="i-desc" label="Descripción (opcional)" value={v.descripcion} onChange={(e) => set({ descripcion: e.target.value })} rows={2} placeholder="Qué debe cumplirse o qué aprenderá" {...dis} />

        {material && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Select id="i-formato" label="Formato" value={v.formato} onChange={(e) => set({ formato: e.target.value as FormatoMaterial })} disabled={sinPermiso}>
              {FORMATOS_MATERIAL.map((f) => (
                <option key={f} value={f}>
                  {FORMATO_MATERIAL_LABEL[f]}
                </option>
              ))}
            </Select>
            <Input id="i-dur" label="Duración (minutos)" inputMode="numeric" value={v.duracion} onChange={(e) => set({ duracion: e.target.value.replace(/\D/g, '').slice(0, 3) })} placeholder="20" {...dis} />
          </div>
        )}

        <Input id="i-url" label={material ? 'Enlace al material' : 'Enlace de apoyo (opcional)'} type="url" value={v.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" {...dis} />

        <div className="space-y-3 rounded-md border border-line px-3.5 py-3">
          <label className="flex items-center justify-between gap-4">
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-ink-primary">Obligatorio para avanzar</span>
              <span className="block text-[11.5px] text-ink-muted">Si está apagado, es una sugerencia: no frena al candidato.</span>
            </span>
            <Switch checked={v.obligatorio} onChange={() => set({ obligatorio: !v.obligatorio })} label="Obligatorio para avanzar" disabled={sinPermiso} />
          </label>
          <label className="flex items-center justify-between gap-4">
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-ink-primary">Activo</span>
              <span className="block text-[11.5px] text-ink-muted">Apagarlo lo oculta de la lista sin perder lo que ya se marcó.</span>
            </span>
            <Switch checked={v.activo} onChange={() => set({ activo: !v.activo })} label="Activo" disabled={sinPermiso} />
          </label>
        </div>

        {error && <p className="text-xs text-danger">{error}</p>}
      </form>
    </Modal>
  );
}
