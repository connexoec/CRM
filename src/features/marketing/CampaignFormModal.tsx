import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useCreateCampaign, useUpdateCampaign } from '@/hooks/useHub';
import { addDays, toDateInput } from '@/lib/format';
import { CANAL_LABEL, ESTADO_CAMPANA_LABEL, OBJETIVO_LABEL } from '@/lib/labels';
import { codigoUtmSugerido, ES_BORRADOR_O_RECHAZADA, puedeCambiarPresupuesto, validarCampana } from '@/lib/marketing';
import { notify } from '@/store/uiStore';
import { CANALES_PAUTA, OBJETIVOS_CAMPANA } from '@/types/domain';
import type { Campaign, CanalPauta, ChannelBudget, ObjetivoCampana } from '@/types/domain';
import { ImpactoPresupuesto } from './ImpactoPresupuesto';

interface FormValues {
  nombre: string;
  descripcion: string;
  canal: CanalPauta;
  objetivo: ObjetivoCampana;
  presupuesto: string;
  fecha_inicio: string;
  fecha_fin: string;
  utm_campaign: string;
}

function inicial(): FormValues {
  const ini = addDays(new Date(), 3);
  return {
    nombre: '',
    descripcion: '',
    canal: 'META_ADS',
    objetivo: 'VENDEDORES',
    presupuesto: '',
    fecha_inicio: toDateInput(ini),
    fecha_fin: toDateInput(addDays(ini, 29)),
    utm_campaign: '',
  };
}

const desdeCampana = (c: Campaign): FormValues => ({
  nombre: c.nombre,
  descripcion: c.descripcion ?? '',
  canal: c.canal,
  objetivo: c.objetivo,
  presupuesto: String(c.presupuesto),
  fecha_inicio: c.fecha_inicio,
  fecha_fin: c.fecha_fin,
  utm_campaign: c.utm_campaign,
});

interface Props {
  open: boolean;
  /** `null` = campaña nueva. */
  campana: Campaign | null;
  campanas: Campaign[];
  presupuestos: ChannelBudget[];
  onClose: () => void;
  /** Tras guardar (y, si aplica, enviar o aprobar), devuelve la campaña para abrir su detalle. */
  onGuardada?: (c: Campaign) => void;
}

export function CampaignFormModal({ open, campana, campanas, presupuestos, onClose, onGuardada }: Props) {
  const { can, isCeo } = useAuth();
  const create = useCreateCampaign();
  const update = useUpdateCampaign();
  const [v, setV] = useState<FormValues>(inicial);
  const [utmManual, setUtmManual] = useState(false);
  const [error, setError] = useState<string>();
  const [enviando, setEnviando] = useState<'guardar' | 'enviar' | null>(null);

  useEffect(() => {
    if (!open) return;
    setV(campana ? desdeCampana(campana) : inicial());
    setUtmManual(!!campana);
    setError(undefined);
    setEnviando(null);
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, campana?.id]);

  const editando = !!campana;
  const estado = campana?.estado;
  const congelada = estado === 'FINALIZADA';
  const sinPermiso = editando ? !can('MARKETING', 'editar') : !can('MARKETING', 'crear');
  const soloLectura = congelada || sinPermiso;
  const estructuraBloqueada = editando && !!estado && !ES_BORRADOR_O_RECHAZADA(estado);
  const presupuestoBloqueado = editando && !!estado && !puedeCambiarPresupuesto(estado, isCeo);

  const set = (patch: Partial<FormValues>) => {
    setError(undefined);
    setV((x) => {
      const n = { ...x, ...patch };
      // El código UTM se propone a partir del nombre y el mes de inicio mientras nadie lo edite a mano.
      if (!utmManual && !estructuraBloqueada && ('nombre' in patch || 'fecha_inicio' in patch)) {
        n.utm_campaign = n.nombre.trim() && n.fecha_inicio ? codigoUtmSugerido(n.nombre, n.fecha_inicio) : '';
      }
      return n;
    });
  };

  const monto = Number(v.presupuesto.replace(',', '.'));
  const borrador = { canal: v.canal, fecha_inicio: v.fecha_inicio, fecha_fin: v.fecha_fin, presupuesto: Number.isFinite(monto) ? monto : 0 };

  async function guardar(enviar: boolean) {
    const err = validarCampana({ nombre: v.nombre, presupuesto: monto, fecha_inicio: v.fecha_inicio, fecha_fin: v.fecha_fin, utm_campaign: v.utm_campaign });
    if (err) return setError(err);
    setEnviando(enviar ? 'enviar' : 'guardar');
    try {
      let guardada: Campaign;
      if (campana) {
        guardada = await update.mutateAsync({
          id: campana.id,
          patch: {
            nombre: v.nombre.trim(),
            descripcion: v.descripcion.trim() || null,
            fecha_inicio: v.fecha_inicio,
            fecha_fin: v.fecha_fin,
            ...(estructuraBloqueada ? {} : { canal: v.canal, objetivo: v.objetivo, utm_campaign: v.utm_campaign }),
            ...(presupuestoBloqueado ? {} : { presupuesto: monto }),
          },
        });
        notify('Campaña actualizada.', 'success');
      } else {
        guardada = await create.mutateAsync({
          nombre: v.nombre.trim(),
          descripcion: v.descripcion.trim() || null,
          canal: v.canal,
          objetivo: v.objetivo,
          presupuesto: monto,
          fecha_inicio: v.fecha_inicio,
          fecha_fin: v.fecha_fin,
          utm_campaign: v.utm_campaign,
        });
        notify('Campaña creada en borrador.', 'success');
      }
      if (enviar) {
        // Dirección General aprueba directamente; Marketing la manda a la cola de aprobación.
        const destino = isCeo ? 'APROBADA' : 'PENDIENTE_APROBACION';
        guardada = await update.mutateAsync({ id: guardada.id, patch: { estado: destino } });
        notify(isCeo ? 'Presupuesto aprobado.' : 'Enviada a Dirección General para su aprobación.', 'success');
      }
      onGuardada?.(guardada);
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    } finally {
      setEnviando(null);
    }
  }

  const puedeEnviar = !editando || estado === 'BORRADOR' || estado === 'RECHAZADA';
  const dis = soloLectura ? { disabled: true } : {};

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editando ? 'Campaña' : 'Nueva campaña'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {soloLectura ? 'Cerrar' : 'Cancelar'}
          </Button>
          {!soloLectura && (
            <>
              <Button variant="secondary" loading={enviando === 'guardar'} disabled={!!enviando} onClick={() => void guardar(false)}>
                {editando ? 'Guardar cambios' : 'Guardar borrador'}
              </Button>
              {puedeEnviar && estado !== 'PENDIENTE_APROBACION' && (isCeo || can('MARKETING', 'editar')) && (
                <Button loading={enviando === 'enviar'} disabled={!!enviando} onClick={() => void guardar(true)}>
                  {isCeo ? 'Guardar y aprobar' : 'Guardar y enviar a aprobación'}
                </Button>
              )}
            </>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {editando && estado && (
          <p className="text-[12.5px] text-ink-muted">
            Estado actual: <strong className="font-medium text-ink-primary">{ESTADO_CAMPANA_LABEL[estado]}</strong>
          </p>
        )}
        {congelada && <Aviso>Una campaña finalizada queda congelada: su historial no se modifica.</Aviso>}
        {!congelada && estructuraBloqueada && (
          <Aviso>
            El canal, el objetivo y el código UTM quedan fijos una vez enviada la campaña (así los enlaces y el gasto no se desalinean). Devuélvela a borrador para cambiarlos.
          </Aviso>
        )}
        {!congelada && !estructuraBloqueada && presupuestoBloqueado && <Aviso>El presupuesto ya está en revisión: solo Dirección General puede cambiarlo.</Aviso>}
        {!congelada && estructuraBloqueada && presupuestoBloqueado && <Aviso>El presupuesto ya fue enviado: solo Dirección General puede cambiarlo.</Aviso>}

        <Input id="c-nombre" label="Nombre de la campaña" value={v.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Ej. Reclutamiento de vendedores · Meta" {...dis} />

        <Textarea id="c-desc" label="Descripción (opcional)" value={v.descripcion} onChange={(e) => set({ descripcion: e.target.value })} rows={3} placeholder="Público objetivo, mensaje principal, qué se espera lograr" {...dis} />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select id="c-canal" label="Canal de pauta" value={v.canal} onChange={(e) => set({ canal: e.target.value as CanalPauta })} disabled={soloLectura || estructuraBloqueada}>
            {CANALES_PAUTA.map((c) => (
              <option key={c} value={c}>
                {CANAL_LABEL[c]}
              </option>
            ))}
          </Select>
          <Select id="c-obj" label="Objetivo" value={v.objetivo} onChange={(e) => set({ objetivo: e.target.value as ObjetivoCampana })} disabled={soloLectura || estructuraBloqueada}>
            {OBJETIVOS_CAMPANA.map((o) => (
              <option key={o} value={o}>
                {OBJETIVO_LABEL[o]}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            id="c-pres"
            label="Presupuesto total (USD)"
            inputMode="decimal"
            value={v.presupuesto}
            onChange={(e) => set({ presupuesto: e.target.value.replace(/[^0-9.,]/g, '') })}
            placeholder="2500"
            disabled={soloLectura || presupuestoBloqueado}
          />
          <Input id="c-ini" type="date" label="Inicio" value={v.fecha_inicio} onChange={(e) => set({ fecha_inicio: e.target.value })} {...dis} />
          <Input id="c-fin" type="date" label="Fin" value={v.fecha_fin} min={v.fecha_inicio} onChange={(e) => set({ fecha_fin: e.target.value })} {...dis} />
        </div>

        <div>
          <Input
            id="c-utm"
            label="Código UTM (utm_campaign)"
            value={v.utm_campaign}
            onChange={(e) => {
              setUtmManual(true);
              // Al teclear se limpia sin recortar guiones finales (así se puede escribir «a-b»).
              set({ utm_campaign: e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '') });
            }}
            placeholder="reclutamiento-vendedores-2026-12"
            icon={estructuraBloqueada ? <Lock className="h-3.5 w-3.5" /> : undefined}
            disabled={soloLectura || estructuraBloqueada}
            className="font-mono !text-[13px]"
          />
          <p className="mt-1.5 text-[11.5px] text-ink-muted">Identifica la campaña en los enlaces con seguimiento. Debe ser único; solo minúsculas, números, guion y guion bajo.</p>
        </div>

        {!soloLectura && !congelada && (
          <ImpactoPresupuesto borrador={borrador} campanas={campanas} presupuestos={presupuestos} excluirId={campana?.id} />
        )}

        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    </Modal>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-md border border-warning/25 bg-warning/[0.07] px-3.5 py-2.5 text-[12.5px] leading-snug text-ink-secondary">
      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
      <span>{children}</span>
    </div>
  );
}
