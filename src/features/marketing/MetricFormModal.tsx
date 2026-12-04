import { useEffect, useState } from 'react';
import { Button, Input, Modal } from '@/components/ui';
import { useSaveMetric } from '@/hooks/useHub';
import { addDays, fmtUsd, parseDia, toDateInput } from '@/lib/format';
import { ETAPAS_EMBUDO } from '@/lib/labels';
import { validarMetrica } from '@/lib/marketing';
import { notify } from '@/store/uiStore';
import type { Campaign, MarketingMetric } from '@/types/domain';

type Campo = 'gasto' | 'impresiones' | 'clics' | 'leads' | 'conversiones' | 'ingresos';
type Valores = Record<Campo, string> & { fecha: string };

const vacio = (fecha: string): Valores => ({ fecha, gasto: '', impresiones: '', clics: '', leads: '', conversiones: '', ingresos: '' });

interface Props {
  open: boolean;
  campana: Campaign;
  /** Resultados ya registrados de la campaña: si el día existe, se carga para corregirlo. */
  existentes: MarketingMetric[];
  /** Día sugerido al abrir (`YYYY-MM-DD`). */
  fechaInicial?: string;
  onClose: () => void;
}

/** Registro (o corrección) de los resultados de un día de campaña. */
export function MetricFormModal({ open, campana, existentes, fechaInicial, onClose }: Props) {
  const save = useSaveMetric();
  const hoy = toDateInput(new Date());
  const tope = campana.fecha_fin < hoy ? campana.fecha_fin : hoy;
  const [v, setV] = useState<Valores>(() => vacio(hoy));
  const [error, setError] = useState<string>();

  const cargar = (fecha: string): Valores => {
    const m = existentes.find((x) => x.fecha === fecha);
    return m
      ? { fecha, gasto: String(m.gasto), impresiones: String(m.impresiones), clics: String(m.clics), leads: String(m.leads), conversiones: String(m.conversiones), ingresos: String(m.ingresos) }
      : vacio(fecha);
  };

  useEffect(() => {
    if (!open) return;
    // Sugiere el último día sin datos (de hoy hacia atrás); si todo está al día, el último día permitido.
    const registrados = new Set(existentes.map((m) => m.fecha));
    let sugerido = fechaInicial ?? tope;
    if (!fechaInicial) {
      for (let d = parseDia(tope), i = 0; toDateInput(d) >= campana.fecha_inicio && i < 400; d = addDays(d, -1), i++) {
        if (!registrados.has(toDateInput(d))) {
          sugerido = toDateInput(d);
          break;
        }
      }
    }
    setV(cargar(sugerido < campana.fecha_inicio ? campana.fecha_inicio : sugerido));
    setError(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, campana.id, fechaInicial]);

  const existe = existentes.some((m) => m.fecha === v.fecha);
  const et = ETAPAS_EMBUDO[campana.objetivo];
  const num = (s: string) => (s.trim() === '' ? 0 : Number(s.replace(',', '.')));
  const set = (k: keyof Valores, val: string) => {
    setError(undefined);
    setV((x) => ({ ...x, [k]: k === 'fecha' ? val : val.replace(/[^0-9.,]/g, '') }));
  };

  async function guardar() {
    const input = {
      campaign_id: campana.id,
      fecha: v.fecha,
      gasto: num(v.gasto),
      impresiones: Math.round(num(v.impresiones)),
      clics: Math.round(num(v.clics)),
      leads: Math.round(num(v.leads)),
      conversiones: Math.round(num(v.conversiones)),
      ingresos: num(v.ingresos),
    };
    const err = validarMetrica(input);
    if (err) return setError(err);
    if (v.fecha < campana.fecha_inicio || v.fecha > tope) return setError('El día debe estar dentro de la campaña y no ser futuro.');
    try {
      await save.mutateAsync(input);
      notify(existe ? 'Resultados del día actualizados.' : `Resultados registrados: ${fmtUsd(input.gasto, true)} de gasto.`, 'success');
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  const campos: { k: Campo; label: string; ph: string }[] = [
    { k: 'gasto', label: 'Gasto (USD)', ph: '85,50' },
    { k: 'impresiones', label: 'Impresiones', ph: '12000' },
    { k: 'clics', label: 'Clics', ph: '240' },
    { k: 'leads', label: et.leads, ph: '18' },
    { k: 'conversiones', label: et.conversiones, ph: '2' },
    { k: 'ingresos', label: 'Ingresos atribuidos (USD)', ph: '0' },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Resultados del día"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={save.isPending} onClick={() => void guardar()}>
            {existe ? 'Actualizar día' : 'Guardar día'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[12.5px] text-ink-muted">
          {campana.nombre} · cópialos del administrador de anuncios. Cuando el CRM esté conectado (Fase 4), leads y adquisiciones llegarán solos.
        </p>
        <Input
          id="m-fecha"
          type="date"
          label="Día"
          value={v.fecha}
          min={campana.fecha_inicio}
          max={tope}
          onChange={(e) => {
            const f = e.target.value;
            setError(undefined);
            setV(f ? cargar(f) : { ...v, fecha: f });
          }}
        />
        {existe && <p className="rounded-md border border-info/25 bg-info/[0.07] px-3 py-2 text-[12.5px] text-ink-secondary">Ya hay datos de este día: al guardar se reemplazan.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          {campos.map((c) => (
            <Input key={c.k} id={`m-${c.k}`} label={c.label} inputMode="decimal" value={v[c.k]} placeholder={c.ph} onChange={(e) => set(c.k, e.target.value)} />
          ))}
        </div>
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
