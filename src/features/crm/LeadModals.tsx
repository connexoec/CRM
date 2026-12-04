import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useCampaigns, useCandidates, useCreateLead, useCrmClientes, useLeads, useSedes, useUpdateLead, useVendedores } from '@/hooks/useHub';
import { candidatoDe, mismoContacto, motivoNoElegible, validarLead } from '@/lib/crm';
import { fmtDate, fmtUsd } from '@/lib/format';
import { MOTIVO_PERDIDA_LABEL, ORIGEN_LEAD_LABEL, PERFIL_CLIENTE_LABEL, PLAN_LABEL } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import { MOTIVOS_PERDIDA, PERFILES_CLIENTE, PLANES } from '@/types/domain';
import type { Lead, NewLead, OrigenLead, PerfilCliente, PlanCrm, Venta } from '@/types/domain';
import { Aviso, PlanBadge } from './parts';

// ── Alta y edición ──────────────────────────────────────────────────────────

/** Orígenes que se eligen a mano: los demás solo llegan por la ingesta automática. */
const ORIGENES_MANUALES: OrigenLead[] = ['MANUAL', 'REFERIDO', 'REDES', 'EVENTO'];

interface FormValues {
  nombre: string;
  empresa: string;
  telefono: string;
  email: string;
  ciudad: string;
  perfil: '' | PerfilCliente;
  plan_interes: '' | PlanCrm;
  origen: OrigenLead;
  utm_campaign: string;
  mensaje: string;
  notas: string;
  sede_id: string;
  vendedor_id: string;
}

const VACIO: FormValues = { nombre: '', empresa: '', telefono: '', email: '', ciudad: '', perfil: '', plan_interes: '', origen: 'MANUAL', utm_campaign: '', mensaje: '', notas: '', sede_id: '', vendedor_id: '' };

const desdeLead = (l: Lead): FormValues => ({
  nombre: l.nombre,
  empresa: l.empresa ?? '',
  telefono: l.telefono ?? '',
  email: l.email ?? '',
  ciudad: l.ciudad ?? '',
  perfil: l.perfil ?? '',
  plan_interes: l.plan_interes ?? '',
  origen: l.origen,
  utm_campaign: l.utm_campaign ?? '',
  mensaje: l.mensaje ?? '',
  notas: l.notas ?? '',
  sede_id: l.sede_id ?? '',
  vendedor_id: l.vendedor_id ?? '',
});

interface FormProps {
  open: boolean;
  /** `null` = prospecto nuevo. */
  lead: Lead | null;
  onClose: () => void;
  onGuardado?: (l: Lead) => void;
}

export function LeadFormModal({ open, lead, onClose, onGuardado }: FormProps) {
  const { can } = useAuth();
  const { data: vendedores = [] } = useVendedores(open);
  const { data: sedes = [] } = useSedes(open);
  const { data: leads = [] } = useLeads(open);
  const { data: clientes = [] } = useCrmClientes(open);
  const { data: candidatos = [] } = useCandidates(open && can('RRHH', 'ver'));
  const { data: campanas = [] } = useCampaigns(open && can('MARKETING', 'ver'));
  const create = useCreateLead();
  const update = useUpdateLead();
  const [v, setV] = useState<FormValues>(VACIO);
  const [error, setError] = useState<string>();
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setV(lead ? desdeLead(lead) : VACIO);
    setError(undefined);
    setGuardando(false);
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lead?.id]);

  const editando = !!lead;
  const cerrado = !!lead && lead.estado !== 'EN_CURSO';
  const sinPermiso = editando ? !can('VENTAS', 'editar') : !can('VENTAS', 'crear');
  const soloLectura = cerrado || sinPermiso;
  const dis = soloLectura ? { disabled: true } : {};

  const set = (patch: Partial<FormValues>) => {
    setError(undefined);
    setV((x) => ({ ...x, ...patch }));
  };

  // ¿Ya existe este contacto? Se avisa antes de crear un duplicado.
  const duplicado = useMemo(() => {
    if (!open || (!v.telefono.trim() && !v.email.trim())) return null;
    const dato = { telefono: v.telefono, email: v.email };
    const abierto = leads.find((l) => l.id !== lead?.id && l.estado === 'EN_CURSO' && mismoContacto(l, dato));
    if (abierto) return { tipo: 'lead' as const, nombre: abierto.nombre };
    const cliente = clientes.find((c) => mismoContacto(c, dato));
    return cliente ? { tipo: 'cliente' as const, nombre: cliente.nombre } : null;
  }, [open, v.telefono, v.email, leads, clientes, lead?.id]);

  const codigos = useMemo(() => {
    const s = new Set<string>();
    for (const c of campanas) if (c.objetivo !== 'VENDEDORES') s.add(c.utm_campaign);
    for (const l of leads) if (l.utm_campaign) s.add(l.utm_campaign);
    return [...s].sort();
  }, [campanas, leads]);

  const asignables = useMemo(
    () =>
      vendedores
        .filter((x) => x.en_sellers)
        .map((x) => ({ v: x, motivo: motivoNoElegible(x, candidatoDe(x, candidatos)) }))
        .sort((a, b) => Number(!!a.motivo) - Number(!!b.motivo) || a.v.nombre.localeCompare(b.v.nombre)),
    [vendedores, candidatos],
  );

  async function guardar() {
    const err = validarLead({ nombre: v.nombre, telefono: v.telefono, email: v.email, utm_campaign: v.utm_campaign, mensaje: v.mensaje });
    if (err) return setError(err);
    setGuardando(true);
    try {
      const datos: NewLead = {
        nombre: v.nombre.trim(),
        empresa: v.empresa.trim() || null,
        telefono: v.telefono.trim() || null,
        email: v.email.trim() || null,
        ciudad: v.ciudad.trim() || null,
        perfil: v.perfil || null,
        plan_interes: v.plan_interes || null,
        origen: v.origen,
        utm_campaign: v.utm_campaign.trim() || null,
        mensaje: v.mensaje.trim() || null,
        notas: v.notas.trim() || null,
        sede_id: v.sede_id || null,
      };
      const guardado = lead ? await update.mutateAsync({ id: lead.id, patch: datos }) : await create.mutateAsync({ ...datos, vendedor_id: v.vendedor_id || null });
      notify(lead ? 'Datos actualizados.' : 'Prospecto registrado.', 'success');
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
      title={editando ? 'Datos del prospecto' : 'Nuevo prospecto'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {soloLectura ? 'Cerrar' : 'Cancelar'}
          </Button>
          {!soloLectura && (
            <Button loading={guardando} onClick={() => void guardar()}>
              {editando ? 'Guardar cambios' : 'Registrar prospecto'}
            </Button>
          )}
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!soloLectura) void guardar();
        }}
      >
        {cerrado && <Aviso>Este prospecto ya está cerrado. {lead?.estado === 'PERDIDO' ? 'Reábrelo desde su ficha para modificar sus datos.' : 'Quedó ganado con una venta de Sellers y ya no se edita.'}</Aviso>}
        {!cerrado && sinPermiso && <Aviso>No tienes permiso para modificar prospectos.</Aviso>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="l-nombre" label="Nombre" value={v.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Ej. Andrea Salazar" autoFocus={!editando} {...dis} />
          <Input id="l-empresa" label="Negocio o empresa" value={v.empresa} onChange={(e) => set({ empresa: e.target.value })} placeholder="Ej. Barbería El Corte" {...dis} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="l-tel" label="Teléfono / WhatsApp" inputMode="tel" value={v.telefono} onChange={(e) => set({ telefono: e.target.value.replace(/[^0-9+()\s-]/g, '') })} placeholder="0991234567" {...dis} />
          <Input id="l-mail" type="email" label="Correo" value={v.email} onChange={(e) => set({ email: e.target.value })} placeholder="nombre@correo.com" {...dis} />
        </div>
        <p className="-mt-2 text-[11.5px] text-ink-muted">Registra al menos uno de los dos para poder contactarlo.</p>
        {duplicado && !editando && (
          <p className="flex items-start gap-2 rounded-md border border-warning/25 bg-warning/[0.07] px-3.5 py-2.5 text-[12.5px] leading-snug text-ink-secondary">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
            {duplicado.tipo === 'lead' ? `Ya hay un prospecto abierto con ese contacto: ${duplicado.nombre}. Si lo registras, quedarán dos.` : `Ese contacto ya es cliente: ${duplicado.nombre}. Puedes seguir si quiere otro plan.`}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Input id="l-ciudad" label="Ciudad" value={v.ciudad} onChange={(e) => set({ ciudad: e.target.value })} placeholder="Quito" {...dis} />
          <Select id="l-perfil" label="Tipo de negocio" value={v.perfil} onChange={(e) => set({ perfil: e.target.value as FormValues['perfil'] })} disabled={soloLectura}>
            <option value="">Sin definir</option>
            {PERFILES_CLIENTE.map((p) => (
              <option key={p} value={p}>
                {PERFIL_CLIENTE_LABEL[p]}
              </option>
            ))}
          </Select>
          <Select id="l-plan" label="Plan de interés" value={v.plan_interes} onChange={(e) => set({ plan_interes: e.target.value as FormValues['plan_interes'] })} disabled={soloLectura}>
            <option value="">Sin definir</option>
            {PLANES.map((p) => (
              <option key={p} value={p}>
                {PLAN_LABEL[p]}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            id="l-origen"
            label="¿Cómo llegó?"
            value={v.origen}
            onChange={(e) => set({ origen: e.target.value as OrigenLead })}
            disabled={soloLectura || (editando && !ORIGENES_MANUALES.includes(lead.origen))}
          >
            {(editando && !ORIGENES_MANUALES.includes(lead.origen) ? [lead.origen] : ORIGENES_MANUALES).map((o) => (
              <option key={o} value={o}>
                {ORIGEN_LEAD_LABEL[o]}
              </option>
            ))}
          </Select>
          <div>
            <Input
              id="l-utm"
              label="Código de campaña (opcional)"
              list="l-utm-codigos"
              value={v.utm_campaign}
              onChange={(e) => set({ utm_campaign: e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '') })}
              placeholder="lanzamiento-pro-2026-12"
              className="font-mono !text-[13px]"
              {...dis}
            />
            <datalist id="l-utm-codigos">
              {codigos.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {sedes.length > 0 && (
            <Select id="l-sede" label="Sede" value={v.sede_id} onChange={(e) => set({ sede_id: e.target.value })} disabled={soloLectura}>
              <option value="">Sin definir</option>
              {sedes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </Select>
          )}
          {!editando && (
            <Select id="l-vend" label="Asignar a" value={v.vendedor_id} onChange={(e) => set({ vendedor_id: e.target.value })} disabled={soloLectura}>
              <option value="">Según la distribución</option>
              {asignables.map(({ v: x, motivo }) => (
                <option key={x.id} value={x.id} disabled={!!motivo}>
                  {x.nombre}
                  {motivo ? ` — ${motivo}` : ''}
                </option>
              ))}
            </Select>
          )}
        </div>

        <Textarea id="l-mensaje" label="Qué dijo o qué necesita" value={v.mensaje} onChange={(e) => set({ mensaje: e.target.value })} rows={2} maxLength={2000} placeholder="Lo que escribió el prospecto, con sus palabras." className="!min-h-[64px]" {...dis} />
        <Textarea id="l-notas" label="Notas internas" value={v.notas} onChange={(e) => set({ notas: e.target.value })} rows={2} maxLength={2000} className="!min-h-[64px]" {...dis} />

        {error && <p className="text-xs text-danger">{error}</p>}
      </form>
    </Modal>
  );
}

// ── Perdido ─────────────────────────────────────────────────────────────────

export function PerdidaModal({ lead, onClose }: { lead: Lead | null; onClose: () => void }) {
  const update = useUpdateLead();
  const [motivo, setMotivo] = useState('');
  const [detalle, setDetalle] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (lead) {
      setMotivo('');
      setDetalle('');
      setError(undefined);
    }
  }, [lead?.id, lead]);

  async function confirmar() {
    if (!lead) return;
    if (!motivo) return setError('Elige el motivo: alimenta el análisis de por qué no cerramos.');
    if (motivo === 'OTRO' && !detalle.trim()) return setError('Cuéntanos brevemente el motivo.');
    try {
      await update.mutateAsync({ id: lead.id, patch: { estado: 'PERDIDO', motivo_perdida: motivo as (typeof MOTIVOS_PERDIDA)[number], detalle_perdida: detalle.trim() || null } });
      notify(`${lead.nombre} se marcó como perdido.`, 'success');
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <Modal
      open={!!lead}
      onClose={onClose}
      title="Marcar como perdido"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" loading={update.isPending} onClick={() => void confirmar()}>
            Marcar perdido
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-ink-secondary">
          ¿Por qué no se concretó con <strong className="font-medium text-ink-primary">{lead?.nombre}</strong>? Puedes reabrirlo más adelante si vuelve a escribir.
        </p>
        <Select
          id="p-motivo"
          label="Motivo"
          value={motivo}
          onChange={(e) => {
            setMotivo(e.target.value);
            setError(undefined);
          }}
        >
          <option value="">Elige un motivo…</option>
          {MOTIVOS_PERDIDA.map((m) => (
            <option key={m} value={m}>
              {MOTIVO_PERDIDA_LABEL[m]}
            </option>
          ))}
        </Select>
        <Textarea
          id="p-detalle"
          label={motivo === 'OTRO' ? 'Cuéntanos qué pasó (obligatorio)' : 'Detalle (opcional)'}
          value={detalle}
          onChange={(e) => {
            setDetalle(e.target.value);
            setError(undefined);
          }}
          rows={3}
          maxLength={500}
          className="!min-h-[80px]"
        />
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    </Modal>
  );
}

// ── Ganado: enlazar la venta de Sellers ─────────────────────────────────────

export function VincularVentaModal({ lead, ventas, leads, onClose }: { lead: Lead | null; ventas: Venta[]; leads: Lead[]; onClose: () => void }) {
  const update = useUpdateLead();
  const [sel, setSel] = useState<string | null>(null);
  const [todas, setTodas] = useState(false);

  useEffect(() => {
    if (lead) {
      setSel(null);
      setTodas(false);
    }
  }, [lead?.id, lead]);

  const { coinciden, otras } = useMemo(() => {
    if (!lead) return { coinciden: [] as Venta[], otras: [] as Venta[] };
    const enlazadas = new Set(leads.filter((l) => l.venta_id && l.id !== lead.id).map((l) => l.venta_id));
    const libres = ventas.filter((x) => !x.anulada_en && x.monto > 0 && !enlazadas.has(x.id)).sort((a, b) => b.creado_en.localeCompare(a.creado_en));
    const co = libres.filter((x) => mismoContacto(lead, { telefono: x.cliente_telefono, email: x.cliente_email }));
    const idsCo = new Set(co.map((x) => x.id));
    return { coinciden: co, otras: libres.filter((x) => !idsCo.has(x.id)).slice(0, 40) };
  }, [lead, ventas, leads]);

  const lista = todas || coinciden.length === 0 ? [...coinciden, ...otras] : coinciden;

  async function confirmar() {
    if (!lead || !sel) return;
    try {
      await update.mutateAsync({ id: lead.id, patch: { estado: 'GANADO', venta_id: sel } });
      notify(`¡${lead.nombre} se ganó! Quedó enlazado con la venta de Sellers.`, 'success');
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <Modal
      open={!!lead}
      onClose={onClose}
      title="Ganar con una venta de Sellers"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!sel} loading={update.isPending} onClick={() => void confirmar()}>
            Ganar prospecto
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-ink-secondary">
          Un prospecto se gana cuando el vendedor registra la venta en Connexo Sellers. Normalmente el puente lo enlaza solo al sincronizar; si no lo reconoció, elige aquí la venta de <strong className="font-medium text-ink-primary">{lead?.nombre}</strong>.
        </p>
        {coinciden.length > 0 && <p className="eyebrow">Coinciden con su teléfono o correo</p>}
        {lista.length === 0 ? (
          <p className="rounded-md border border-dashed border-line px-4 py-8 text-center text-sm text-ink-muted">No hay ventas de pago libres. Cuando el vendedor registre la venta en Sellers y el puente sincronice, aparecerá aquí.</p>
        ) : (
          <ul className="divide-hair max-h-[340px] overflow-y-auto rounded-md border border-line" role="radiogroup" aria-label="Ventas de Sellers">
            {lista.map((x, i) => (
              <li key={x.id}>
                {coinciden.length > 0 && i === coinciden.length && todas && <p className="eyebrow border-b border-line bg-surface-base/60 px-3.5 py-2">Otras ventas recientes</p>}
                <label className={`flex cursor-pointer items-start gap-3 px-3.5 py-3 transition-colors hover:bg-veil/[0.04] ${sel === x.id ? 'bg-accent/[0.07]' : ''}`}>
                  <input type="radio" name="venta" className="mt-1 accent-[rgb(var(--c-accent))]" checked={sel === x.id} onChange={() => setSel(x.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[13px] font-medium text-ink-primary">{x.cliente_nombre ?? 'Cliente sin nombre'}</span>
                      <PlanBadge plan={x.plan} frecuencia={x.frecuencia} />
                    </span>
                    <span className="mt-0.5 block text-[12px] text-ink-muted">
                      {fmtDate(x.creado_en)} · {[x.cliente_telefono, x.cliente_email].filter(Boolean).join(' · ') || 'sin contacto'}
                    </span>
                  </span>
                  <span className="num text-[13px] font-medium text-ink-primary">{fmtUsd(x.monto, true)}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {coinciden.length > 0 && otras.length > 0 && (
          <button type="button" onClick={() => setTodas((v) => !v)} className="text-[12.5px] font-medium text-accent-text hover:underline">
            {todas ? 'Mostrar solo las que coinciden' : `Ver otras ${otras.length} ventas recientes`}
          </button>
        )}
      </div>
    </Modal>
  );
}
