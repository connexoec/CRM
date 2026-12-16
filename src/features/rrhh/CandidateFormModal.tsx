import { useEffect, useMemo, useState } from 'react';
import { Button, Input, Modal, Select } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useCampaigns, useCandidates, useCreateCandidate, useProfiles, useUpdateCandidate } from '@/hooks/useHub';
import { ETAPA_LABEL, ORIGEN_LABEL } from '@/lib/labels';
import { soloDigitos, validarCandidato } from '@/lib/rrhh';
import { notify } from '@/store/uiStore';
import { ORIGENES_CANDIDATO } from '@/types/domain';
import type { Candidate, OrigenCandidato } from '@/types/domain';
import { Aviso } from './parts';
import { tieneRol } from '@/lib/permissions';

interface FormValues {
  nombre: string;
  telefono: string;
  email: string;
  ciudad: string;
  ruc: string;
  origen: OrigenCandidato;
  utm_campaign: string;
  lider: string;
  responsable_id: string;
}

const VACIO: FormValues = { nombre: '', telefono: '', email: '', ciudad: '', ruc: '', origen: 'REDES', utm_campaign: '', lider: '', responsable_id: '' };

const desdeCandidato = (c: Candidate): FormValues => ({
  nombre: c.nombre,
  telefono: c.telefono ?? '',
  email: c.email ?? '',
  ciudad: c.ciudad ?? '',
  ruc: c.ruc ?? '',
  origen: c.origen,
  utm_campaign: c.utm_campaign ?? '',
  lider: c.lider ?? '',
  responsable_id: c.responsable_id ?? '',
});

interface Props {
  open: boolean;
  /** `null` = postulante nuevo. */
  candidato: Candidate | null;
  onClose: () => void;
  onGuardado?: (c: Candidate) => void;
}

export function CandidateFormModal({ open, candidato, onClose, onGuardado }: Props) {
  const { profile, can } = useAuth();
  const { data: perfiles = [] } = useProfiles();
  const { data: candidatos = [] } = useCandidates(open);
  // Las campañas solo se leen si la persona tiene acceso a Marketing (si no, el código se escribe a mano).
  const { data: campanas = [] } = useCampaigns(open && can('MARKETING', 'ver'));
  const create = useCreateCandidate();
  const update = useUpdateCandidate();
  const [v, setV] = useState<FormValues>(VACIO);
  const [error, setError] = useState<string>();
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setV(candidato ? desdeCandidato(candidato) : { ...VACIO, responsable_id: profile && tieneRol(profile, 'RRHH') && profile.rol_principal !== 'CEO' ? profile.id : '' });
    setError(undefined);
    setGuardando(false);
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, candidato?.id]);

  const editando = !!candidato;
  const cerrado = !!candidato && candidato.estado !== 'EN_CURSO';
  const sinPermiso = editando ? !can('RRHH', 'editar') : !can('RRHH', 'crear');
  const soloLectura = cerrado || sinPermiso;
  const dis = soloLectura ? { disabled: true } : {};

  const responsables = useMemo(() => perfiles.filter((p) => p.activo && (tieneRol(p, 'RRHH') || p.rol_principal === 'CEO')), [perfiles]);

  // Códigos de campaña conocidos: los de las campañas de vendedores y los ya usados por otros postulantes.
  const codigos = useMemo(() => {
    const s = new Set<string>();
    for (const c of campanas) if (c.objetivo === 'VENDEDORES') s.add(c.utm_campaign);
    for (const c of candidatos) if (c.utm_campaign) s.add(c.utm_campaign);
    return [...s].sort();
  }, [campanas, candidatos]);

  const set = (patch: Partial<FormValues>) => {
    setError(undefined);
    setV((x) => ({ ...x, ...patch }));
  };

  async function guardar() {
    const err = validarCandidato({ nombre: v.nombre, telefono: v.telefono, email: v.email, ruc: v.ruc, utm_campaign: v.origen === 'CAMPANA' ? v.utm_campaign : null });
    if (err) return setError(err);
    setGuardando(true);
    try {
      const datos = {
        nombre: v.nombre.trim(),
        telefono: v.telefono.trim() || null,
        email: v.email.trim() || null,
        ciudad: v.ciudad.trim() || null,
        ruc: v.ruc.trim() || null,
        origen: v.origen,
        utm_campaign: v.origen === 'CAMPANA' ? v.utm_campaign.trim() || null : null,
        lider: v.lider.trim() || null,
        responsable_id: v.responsable_id || null,
      };
      const guardado = candidato ? await update.mutateAsync({ id: candidato.id, patch: datos }) : await create.mutateAsync(datos);
      notify(candidato ? 'Datos actualizados.' : 'Postulante registrado.', 'success');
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
      title={editando ? 'Datos del candidato' : 'Nuevo postulante'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {soloLectura ? 'Cerrar' : 'Cancelar'}
          </Button>
          {!soloLectura && (
            <Button loading={guardando} onClick={() => void guardar()}>
              {editando ? 'Guardar cambios' : 'Registrar postulante'}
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
        {cerrado && <Aviso>Este candidato ya salió del proceso. Reábrelo desde su ficha para modificar sus datos.</Aviso>}
        {!cerrado && sinPermiso && <Aviso>No tienes permiso para modificar candidatos.</Aviso>}

        <Input id="h-nombre" label="Nombre completo" value={v.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Ej. Carolina Mendoza" autoFocus={!editando} {...dis} />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="h-tel" label="Teléfono / WhatsApp" inputMode="tel" value={v.telefono} onChange={(e) => set({ telefono: e.target.value.replace(/[^0-9+()\s-]/g, '') })} placeholder="0991234567" {...dis} />
          <Input id="h-mail" type="email" label="Correo" value={v.email} onChange={(e) => set({ email: e.target.value })} placeholder="nombre@correo.com" {...dis} />
        </div>
        <p className="-mt-2 text-[11.5px] text-ink-muted">Registra al menos uno de los dos para poder contactarlo.</p>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="h-ciudad" label="Ciudad" value={v.ciudad} onChange={(e) => set({ ciudad: e.target.value })} placeholder="Quito" {...dis} />
          <div>
            <Input
              id="h-ruc"
              label={candidato?.etapa === 'VALIDACION_DOCS' ? 'RUC (obligatorio para pasar de etapa)' : 'RUC (opcional por ahora)'}
              inputMode="numeric"
              maxLength={13}
              value={v.ruc}
              onChange={(e) => set({ ruc: soloDigitos(e.target.value) })}
              placeholder="13 dígitos"
              className="num"
              {...dis}
            />
          </div>
        </div>
        <p className="-mt-2 text-[11.5px] text-ink-muted">
          Se revisa el formato y el dígito verificador; que el RUC esté activo en el SRI se confirma en el checklist de «{ETAPA_LABEL.VALIDACION_DOCS}».
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select id="h-origen" label="¿Cómo llegó?" value={v.origen} onChange={(e) => set({ origen: e.target.value as OrigenCandidato, utm_campaign: e.target.value === 'CAMPANA' ? v.utm_campaign : '' })} disabled={soloLectura}>
            {ORIGENES_CANDIDATO.map((o) => (
              <option key={o} value={o}>
                {ORIGEN_LABEL[o]}
              </option>
            ))}
          </Select>
          {v.origen === 'CAMPANA' ? (
            <div>
              <Input
                id="h-utm"
                label="Código de la campaña (utm_campaign)"
                list="h-utm-codigos"
                value={v.utm_campaign}
                onChange={(e) => set({ utm_campaign: e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '') })}
                placeholder="reclutamiento-vendedores-2026-12"
                className="font-mono !text-[13px]"
                {...dis}
              />
              <datalist id="h-utm-codigos">
                {codigos.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          ) : (
            <Input id="h-lider" label="Líder de equipo" value={v.lider} onChange={(e) => set({ lider: e.target.value })} placeholder="Quién lo acompañará" {...dis} />
          )}
        </div>
        {v.origen === 'CAMPANA' && (
          <>
            <p className="-mt-2 text-[11.5px] text-ink-muted">Une al postulante con la campaña de Marketing que lo trajo, para calcular cuánto cuesta cada vendedor que de verdad se activa.</p>
            <Input id="h-lider" label="Líder de equipo" value={v.lider} onChange={(e) => set({ lider: e.target.value })} placeholder="Quién lo acompañará" {...dis} />
          </>
        )}

        <Select id="h-resp" label="Responsable en RR.HH." value={v.responsable_id} onChange={(e) => set({ responsable_id: e.target.value })} disabled={soloLectura}>
          <option value="">Sin asignar</option>
          {responsables.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </Select>

        {error && <p className="text-xs text-danger">{error}</p>}
      </form>
    </Modal>
  );
}
