import { useEffect, useState } from 'react';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useCreateCliente, useSedes, useUpdateCliente, useVendedores } from '@/hooks/useHub';
import { validarCliente } from '@/lib/crm';
import { PERFIL_CLIENTE_LABEL } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import { PERFILES_CLIENTE } from '@/types/domain';
import type { Cliente, PerfilCliente } from '@/types/domain';
import { Aviso } from './parts';

interface FormValues {
  nombre: string;
  empresa: string;
  telefono: string;
  email: string;
  perfil: '' | PerfilCliente;
  sede_id: string;
  vendedor_id: string;
  notas: string;
}

const VACIO: FormValues = { nombre: '', empresa: '', telefono: '', email: '', perfil: '', sede_id: '', vendedor_id: '', notas: '' };

const desdeCliente = (c: Cliente): FormValues => ({
  nombre: c.nombre,
  empresa: c.empresa ?? '',
  telefono: c.telefono ?? '',
  email: c.email ?? '',
  perfil: c.perfil ?? '',
  sede_id: c.sede_id ?? '',
  vendedor_id: c.vendedor_id ?? '',
  notas: c.notas ?? '',
});

interface Props {
  open: boolean;
  /** `null` = cliente nuevo. */
  cliente: Cliente | null;
  onClose: () => void;
  onGuardado?: (c: Cliente) => void;
}

export function ClienteFormModal({ open, cliente, onClose, onGuardado }: Props) {
  const { can } = useAuth();
  const { data: vendedores = [] } = useVendedores(open);
  const { data: sedes = [] } = useSedes(open);
  const create = useCreateCliente();
  const update = useUpdateCliente();
  const [v, setV] = useState<FormValues>(VACIO);
  const [error, setError] = useState<string>();
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setV(cliente ? desdeCliente(cliente) : VACIO);
    setError(undefined);
    setGuardando(false);
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cliente?.id]);

  const editando = !!cliente;
  const sinPermiso = editando ? !can('VENTAS', 'editar') : !can('VENTAS', 'crear');
  const dis = sinPermiso ? { disabled: true } : {};
  const set = (patch: Partial<FormValues>) => {
    setError(undefined);
    setV((x) => ({ ...x, ...patch }));
  };

  async function guardar() {
    const err = validarCliente({ nombre: v.nombre, telefono: v.telefono, email: v.email });
    if (err) return setError(err);
    setGuardando(true);
    try {
      const datos = {
        nombre: v.nombre.trim(),
        empresa: v.empresa.trim() || null,
        telefono: v.telefono.trim() || null,
        email: v.email.trim() || null,
        perfil: v.perfil || null,
        sede_id: v.sede_id || null,
        vendedor_id: v.vendedor_id || null,
        notas: v.notas.trim() || null,
      };
      const guardado = cliente ? await update.mutateAsync({ id: cliente.id, patch: datos }) : await create.mutateAsync(datos);
      notify(cliente ? 'Datos actualizados.' : 'Cliente registrado.', 'success');
      onGuardado?.(guardado);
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
      title={editando ? 'Datos del cliente' : 'Nuevo cliente'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {sinPermiso ? 'Cerrar' : 'Cancelar'}
          </Button>
          {!sinPermiso && (
            <Button loading={guardando} onClick={() => void guardar()}>
              {editando ? 'Guardar cambios' : 'Registrar cliente'}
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
        {sinPermiso && <Aviso>No tienes permiso para modificar clientes.</Aviso>}
        {!editando && <Aviso tono="info">Los clientes que compran se crean solos al sincronizar con Connexo Sellers. Registra uno a mano solo si todavía no compró.</Aviso>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="c-nombre" label="Nombre" value={v.nombre} onChange={(e) => set({ nombre: e.target.value })} autoFocus={!editando} {...dis} />
          <Input id="c-empresa" label="Negocio o empresa" value={v.empresa} onChange={(e) => set({ empresa: e.target.value })} {...dis} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="c-tel" label="Teléfono / WhatsApp" inputMode="tel" value={v.telefono} onChange={(e) => set({ telefono: e.target.value.replace(/[^0-9+()\s-]/g, '') })} {...dis} />
          <Input id="c-mail" type="email" label="Correo" value={v.email} onChange={(e) => set({ email: e.target.value })} {...dis} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Select id="c-perfil" label="Tipo de negocio" value={v.perfil} onChange={(e) => set({ perfil: e.target.value as FormValues['perfil'] })} disabled={sinPermiso}>
            <option value="">Sin definir</option>
            {PERFILES_CLIENTE.map((p) => (
              <option key={p} value={p}>
                {PERFIL_CLIENTE_LABEL[p]}
              </option>
            ))}
          </Select>
          <Select id="c-sede" label="Sede" value={v.sede_id} onChange={(e) => set({ sede_id: e.target.value })} disabled={sinPermiso}>
            <option value="">Sin definir</option>
            {sedes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </Select>
          <Select id="c-vend" label="Vendedor" value={v.vendedor_id} onChange={(e) => set({ vendedor_id: e.target.value })} disabled={sinPermiso}>
            <option value="">Sin vendedor</option>
            {vendedores.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}
              </option>
            ))}
          </Select>
        </div>
        <Textarea id="c-notas" label="Notas" value={v.notas} onChange={(e) => set({ notas: e.target.value })} rows={3} maxLength={2000} className="!min-h-[80px]" {...dis} />
        {error && <p className="text-xs text-danger">{error}</p>}
      </form>
    </Modal>
  );
}
