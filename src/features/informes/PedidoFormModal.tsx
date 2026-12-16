import { useEffect, useMemo, useState } from 'react';
import { Send } from 'lucide-react';
import { Button, Input, Modal, Select, Tabs, Textarea } from '@/components/ui';
import { useEnviarPedido } from '@/hooks/usePedidos';
import { PRIORIDAD_LABEL, ROL_LABEL } from '@/lib/labels';
import { sumarDias } from '@/lib/jornada';
import { DETALLE_MAX, TITULO_MAX } from '@/lib/miEspacio';
import { CADA_DIAS_MAX, PLAZO_MAX, fmtPeriodoCubierto, periodoCubierto, rangoDePreset, validarPedido, type PresetPeriodo } from '@/lib/pedidos';
import { notify } from '@/store/uiStore';
import { PRIORIDADES, ROLES, type FrecuenciaPedido, type NuevoPedido, type Prioridad, type Profile, type TipoPedido } from '@/types/domain';
import { tieneRol } from '@/lib/permissions';

type Repeticion = 'UNA' | FrecuenciaPedido;

interface PedidoFormModalProps {
  open: boolean;
  onClose: () => void;
  perfiles: Profile[];
  yo: string | null;
  /** Hoy en Ecuador (`YYYY-MM-DD`). */
  hoy: string;
}

/** Pedir un informe o mandar una orden a una o varias personas, una vez o cada cierto tiempo. */
export function PedidoFormModal({ open, onClose, perfiles, yo, hoy }: PedidoFormModalProps) {
  const enviar = useEnviarPedido();
  const [tipo, setTipo] = useState<TipoPedido>('INFORME');
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [titulo, setTitulo] = useState('');
  const [detalle, setDetalle] = useState('');
  const [prioridad, setPrioridad] = useState<Prioridad>('MEDIA');
  const [repeticion, setRepeticion] = useState<Repeticion>('UNA');
  const [limite, setLimite] = useState('');
  const [preset, setPreset] = useState<PresetPeriodo>('MES_PASADO');
  const [dias, setDias] = useState('15');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [cadaDias, setCadaDias] = useState('15');
  const [plazo, setPlazo] = useState('5');
  const [primero, setPrimero] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Cada vez que se abre empieza en blanco.
  useEffect(() => {
    if (!open) return;
    setTipo('INFORME');
    setElegidos([]);
    setTitulo('');
    setDetalle('');
    setPrioridad('MEDIA');
    setRepeticion('UNA');
    setLimite(sumarDias(hoy, 5));
    setPreset('MES_PASADO');
    setDias('15');
    setDesde('');
    setHasta('');
    setCadaDias('15');
    setPlazo('5');
    setPrimero(hoy);
    setError(null);
  }, [open, hoy]);

  const areas = useMemo(
    () =>
      ROLES.filter((r) => r !== 'CEO')
        .map((rol) => ({
          rol,
          personas: perfiles.filter((p) => p.activo && p.id !== yo && tieneRol(p, rol)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
        }))
        .filter((a) => a.personas.length > 0),
    [perfiles, yo],
  );
  const todos = areas.flatMap((a) => a.personas.map((p) => p.id));

  const marcar = (ids: string[], si: boolean) => setElegidos((e) => (si ? [...new Set([...e, ...ids])] : e.filter((x) => !ids.includes(x))));

  const esInf = tipo === 'INFORME';
  const rango = preset === 'FECHAS' ? { desde, hasta } : rangoDePreset(preset, hoy, Number(dias));
  const nDias = repeticion === 'CADA_N_DIAS' ? Number(cadaDias) : null;
  const primeroCubre =
    repeticion !== 'UNA' && /^\d{4}-\d{2}-\d{2}$/.test(primero) && (repeticion !== 'CADA_N_DIAS' || (Number.isInteger(nDias) && nDias! >= 1 && nDias! <= CADA_DIAS_MAX))
      ? periodoCubierto(repeticion, primero, nDias)
      : null;

  const cambiarTipo = (t: TipoPedido) => {
    setTipo(t);
    setError(null);
    // Una orden puede no tener fecha; un informe siempre la lleva.
    setLimite(t === 'INFORME' ? sumarDias(hoy, 5) : '');
    setPlazo(t === 'INFORME' ? '5' : '');
  };

  const guardar = () => {
    const pedido: NuevoPedido = {
      tipo,
      titulo,
      descripcion: detalle.trim() || null,
      prioridad,
      destinatarios: elegidos,
      fecha_limite: repeticion === 'UNA' ? limite || null : null,
      cubre_desde: repeticion === 'UNA' && esInf ? rango.desde || null : null,
      cubre_hasta: repeticion === 'UNA' && esInf ? rango.hasta || null : null,
      repetir: repeticion === 'UNA' ? null : { frecuencia: repeticion, cada_dias: nDias, plazo_dias: plazo === '' ? null : Number(plazo), primer_envio: primero },
    };
    const problema = validarPedido(pedido, hoy);
    if (problema) {
      setError(problema);
      return;
    }
    setError(null);
    const personas = elegidos.length === 1 ? '1 persona' : `${elegidos.length} personas`;
    enviar.mutate(pedido, {
      onSuccess: () => {
        if (repeticion !== 'UNA') notify(primero === hoy ? `Programado. El primero ya salió a ${personas}.` : 'Pedido programado.', 'success');
        else notify(esInf ? `Informe pedido a ${personas}.` : `Orden enviada a ${personas}.`, 'success');
        onClose();
      },
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pedir a las áreas"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={guardar} loading={enviar.isPending}>
            <Send className="h-4 w-4" /> {repeticion !== 'UNA' && primero !== hoy ? 'Programar' : 'Enviar'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs
            value={tipo}
            onChange={cambiarTipo}
            items={[
              { value: 'INFORME', label: 'Un informe' },
              { value: 'TAREA', label: 'Una orden' },
            ]}
          />
          <p className="text-xs text-ink-muted">{esInf ? 'Les llega como tarea y tienen que escribirlo y enviártelo.' : 'Les llega como tarea y la marcan hecha.'}</p>
        </div>

        <fieldset className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <legend className="text-xs font-medium text-ink-secondary">¿A quién? {elegidos.length > 0 && <span className="num text-ink-muted">({elegidos.length})</span>}</legend>
            {todos.length > 0 && (
              <button type="button" className="text-xs font-medium text-accent-text hover:underline" onClick={() => setElegidos(elegidos.length === todos.length ? [] : todos)}>
                {elegidos.length === todos.length ? 'Ninguno' : 'Todo el equipo'}
              </button>
            )}
          </div>
          {areas.length === 0 ? (
            <p className="rounded-md border border-line px-3 py-3 text-[13px] text-ink-muted">Todavía no hay cuentas activas a quienes pedirles. Créalas en «Equipo y permisos».</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {areas.map(({ rol, personas }) => {
                const ids = personas.map((p) => p.id);
                const toda = ids.every((id) => elegidos.includes(id));
                return (
                  <div key={rol} className="rounded-md border border-line px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="eyebrow !text-[9.5px]">{ROL_LABEL[rol]}</p>
                      {personas.length > 1 && (
                        <button type="button" className="text-[11px] font-medium text-accent-text hover:underline" onClick={() => marcar(ids, !toda)}>
                          {toda ? 'Quitar área' : 'Toda el área'}
                        </button>
                      )}
                    </div>
                    {personas.map((p) => (
                      <label key={p.id} className="flex cursor-pointer items-center gap-2 py-1 text-[13px] text-ink-primary">
                        <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--c-accent))]" checked={elegidos.includes(p.id)} onChange={(e) => marcar([p.id], e.target.checked)} />
                        <span className="truncate">{p.nombre}</span>
                      </label>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </fieldset>

        <Input
          id="pedido-titulo"
          label={esInf ? 'Nombre del informe' : '¿Qué hay que hacer?'}
          placeholder={esInf ? 'Informe del mes' : 'Ordenar la carpeta de piezas de este mes'}
          maxLength={TITULO_MAX}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
        />
        <Textarea
          id="pedido-detalle"
          label={esInf ? '¿Qué quieres que te cuenten? (opcional)' : 'Detalle (opcional)'}
          maxLength={DETALLE_MAX}
          value={detalle}
          onChange={(e) => setDetalle(e.target.value)}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select id="pedido-repetir" label="¿Cada cuánto?" value={repeticion} onChange={(e) => setRepeticion(e.target.value as Repeticion)}>
            <option value="UNA">Solo esta vez</option>
            <option value="SEMANAL">Cada semana</option>
            <option value="MENSUAL">Cada mes</option>
            <option value="CADA_N_DIAS">Cada cierta cantidad de días</option>
          </Select>
          <Select id="pedido-prioridad" label="Prioridad" value={prioridad} onChange={(e) => setPrioridad(e.target.value as Prioridad)}>
            {PRIORIDADES.map((p) => (
              <option key={p} value={p}>
                {PRIORIDAD_LABEL[p]}
              </option>
            ))}
          </Select>
        </div>

        {repeticion === 'UNA' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input id="pedido-limite" type="date" label={esInf ? 'Lo necesito el' : 'Fecha límite (opcional)'} min={hoy} value={limite} onChange={(e) => setLimite(e.target.value)} />
            {esInf && (
              <Select id="pedido-periodo" label="Periodo que deben contar" value={preset} onChange={(e) => setPreset(e.target.value as PresetPeriodo)}>
                <option value="MES_PASADO">El mes pasado</option>
                <option value="ESTE_MES">Este mes, hasta hoy</option>
                <option value="ULTIMOS_DIAS">Los últimos días que yo diga</option>
                <option value="FECHAS">Entre dos fechas</option>
              </Select>
            )}
            {esInf && preset === 'ULTIMOS_DIAS' && (
              <Input id="pedido-dias" type="number" label="Cuántos días" min={1} max={CADA_DIAS_MAX} value={dias} onChange={(e) => setDias(e.target.value)} />
            )}
            {esInf && preset === 'FECHAS' && (
              <>
                <Input id="pedido-desde" type="date" label="Desde" value={desde} onChange={(e) => setDesde(e.target.value)} />
                <Input id="pedido-hasta" type="date" label="Hasta" min={desde || undefined} value={hasta} onChange={(e) => setHasta(e.target.value)} />
              </>
            )}
            {esInf && rango.desde && rango.hasta && rango.desde <= rango.hasta && (
              <p className="self-end pb-2 text-xs text-ink-muted">{fmtPeriodoCubierto(rango.desde, rango.hasta)}.</p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input id="pedido-primero" type="date" label="Primer envío" min={hoy} value={primero} onChange={(e) => setPrimero(e.target.value)} />
            {repeticion === 'CADA_N_DIAS' && (
              <Input id="pedido-cada" type="number" label="Cada cuántos días" min={1} max={CADA_DIAS_MAX} value={cadaDias} onChange={(e) => setCadaDias(e.target.value)} />
            )}
            <Input
              id="pedido-plazo"
              type="number"
              label={esInf ? 'Días para entregarlo' : 'Días para hacerlo (opcional)'}
              min={0}
              max={PLAZO_MAX}
              value={plazo}
              onChange={(e) => setPlazo(e.target.value)}
            />
            {esInf && primeroCubre && (
              <p className="text-xs leading-relaxed text-ink-muted sm:col-span-2">
                El primero cuenta {fmtPeriodoCubierto(primeroCubre.desde, primeroCubre.hasta).replace(/^D/, 'd').replace(/^E/, 'e')}; cada envío cuenta el periodo anterior a su fecha.
              </p>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
