import { useState } from 'react';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { useReportSysError } from '@/hooks/useHub';
import { ENTORNO_LABEL, NIVEL_ERROR_LABEL } from '@/lib/labels';
import { validarReporte } from '@/lib/sistemas';
import { notify } from '@/store/uiStore';
import { NIVELES_ERROR } from '@/types/domain';
import type { NivelError, SysApp, SysError } from '@/types/domain';

interface ReporteModalProps {
  open: boolean;
  onClose: () => void;
  activos: SysApp[];
  onRegistrado?: (e: SysError) => void;
}

/**
 * Registro manual de un error: lo que alguien del equipo vio y ninguna aplicación reportó sola. Se agrupa igual que
 * los demás: si ya existía el mismo error, suma una ocurrencia.
 */
export function ReporteModal({ open, onClose, activos, onRegistrado }: ReporteModalProps) {
  const report = useReportSysError();
  const disponibles = activos.filter((a) => !a.archivada);
  const [appId, setAppId] = useState('');
  const [nivel, setNivel] = useState<NivelError>('ERROR');
  const [mensaje, setMensaje] = useState('');
  const [origen, setOrigen] = useState('');
  const [detalle, setDetalle] = useState('');
  const [error, setError] = useState<string>();

  const [abierto, setAbierto] = useState(false);
  if (open && !abierto) {
    setAbierto(true);
    setAppId(disponibles[0]?.id ?? '');
    setNivel('ERROR');
    setMensaje('');
    setOrigen('');
    setDetalle('');
    setError(undefined);
  } else if (!open && abierto) {
    setAbierto(false);
  }

  async function submit() {
    const e = validarReporte({ app_id: appId, mensaje, nivel });
    if (e) return setError(e);
    try {
      const r = await report.mutateAsync({ app_id: appId, nivel, mensaje, origen: origen || null, detalle: detalle || null });
      notify(r.ocurrencias > 1 ? `Ya existía: se sumó una ocurrencia (${r.ocurrencias}).` : 'Error registrado.', 'success');
      onRegistrado?.(r);
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registrar un error"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={report.isPending} onClick={() => void submit()}>
            Registrar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[12.5px] leading-snug text-ink-muted">Para lo que viste tú y ninguna aplicación reportó sola. Las aplicaciones conectadas avisan por su cuenta.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select id="rep-app" label="Aplicación" value={appId} onChange={(e) => setAppId(e.target.value)}>
            {disponibles.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre} · {ENTORNO_LABEL[a.entorno]}
              </option>
            ))}
          </Select>
          <Select id="rep-nivel" label="Gravedad" value={nivel} onChange={(e) => setNivel(e.target.value as NivelError)}>
            {NIVELES_ERROR.map((n) => (
              <option key={n} value={n}>
                {NIVEL_ERROR_LABEL[n]}
              </option>
            ))}
          </Select>
        </div>
        <Input
          id="rep-msg"
          label="Qué pasó"
          required
          value={mensaje}
          onChange={(e) => {
            setMensaje(e.target.value);
            setError(undefined);
          }}
          placeholder="Una línea, sin datos personales"
          maxLength={500}
        />
        <Input id="rep-origen" label="Dónde (opcional)" value={origen} onChange={(e) => setOrigen(e.target.value)} placeholder="Pantalla, ruta o función" />
        <Textarea id="rep-detalle" label="Detalle (opcional)" value={detalle} onChange={(e) => setDetalle(e.target.value)} rows={4} placeholder="Pasos para reproducirlo, traza, capturas…" />
        {error && <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
