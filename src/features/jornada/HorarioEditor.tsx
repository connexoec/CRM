import { useMemo, useState } from 'react';
import { Info, Lock } from 'lucide-react';
import { Button, Modal, Select, Switch } from '@/components/ui';
import { useSaveHorario } from '@/hooks/useHub';
import {
  DIAS_SEMANA,
  ZONAS_COMUNES,
  ZONA_ECUADOR,
  construirHorario,
  diaIsoDe,
  esHora,
  etiquetaOffset,
  expandirMes,
  fechaLocal,
  fechasDelMes,
  fmtHoras,
  horarioDelMes,
  horasDelPlan,
  patronLaboral,
  periodoActualEn,
  rangoEn,
  reglaEdicion,
  sinCambios,
  todasLasZonas,
  validarHorario,
  zonaDelNavegador,
  zonaValida,
  type DiaPlan,
} from '@/lib/jornada';
import type { ExcepcionDia, PatronDia, WorkSchedule } from '@/types/domain';
import { nombreDia, nombreSoloMes, textoDiferencia } from './parts';

const claseHora =
  'glass-input num h-9 w-[104px] rounded-md px-2 text-sm text-ink-primary outline-none disabled:cursor-not-allowed disabled:opacity-50';

function CampoHora({ valor, onChange, etiqueta, deshabilitado }: { valor: string; onChange: (v: string) => void; etiqueta: string; deshabilitado?: boolean }) {
  return (
    <input
      type="time"
      step={300}
      aria-label={etiqueta}
      value={valor}
      disabled={deshabilitado}
      // Un campo a medio escribir llega vacío: se ignora y se conserva la última hora válida.
      onChange={(e) => e.target.value && onChange(e.target.value)}
      className={claseHora}
    />
  );
}

interface Props {
  /** Mes que se arma (`YYYY-MM-01`). */
  periodo: string;
  /** Los horarios de esta persona (todos sus meses). */
  horarios: WorkSchedule[];
  onGuardado: () => void;
  onCancelar?: () => void;
  /** Texto del botón de guardar. */
  etiquetaGuardar?: string;
}

/**
 * Armar (o cambiar) el horario de un mes: zona horaria, semana tipo y excepciones por fecha.
 * Las reglas —se arma una vez al mes, con un solo cambio, y lo que ya pasó no se toca— son las de
 * `reglaEdicion` / `construirHorario` (lib/jornada.ts), que la base de datos vuelve a imponer.
 */
export function HorarioEditor({ periodo, horarios, onGuardado, onCancelar, etiquetaGuardar = 'Guardar horario' }: Props) {
  const efectivo = useMemo(() => horarioDelMes(horarios, periodo), [horarios, periodo]);
  const [zona, setZona] = useState(() => efectivo?.zona_horaria ?? zonaDelNavegador());
  const [patron, setPatron] = useState<PatronDia[]>(() => (efectivo?.patron ?? patronLaboral()).map((d) => ({ ...d })));
  const [excepciones, setExcepciones] = useState<ExcepcionDia[]>(() => (efectivo?.excepciones ?? []).map((e) => ({ ...e })));
  const [diaSel, setDiaSel] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const guardar = useSaveHorario();

  const ahora = Date.now();
  const hoy = fechaLocal(ahora, zona);
  const regla = reglaEdicion(horarios, periodo, periodoActualEn(ahora, zona));
  const soloLectura = !regla.puede;

  // Lo que se guardaría: congela los días que ya pasaron y descarta las excepciones redundantes.
  const nuevo = useMemo(
    () => construirHorario({ zona_horaria: zona, patron, excepciones, desde: efectivo?.desde ?? periodo }, efectivo, periodo, hoy),
    [zona, patron, excepciones, efectivo, periodo, hoy],
  );
  const planes = useMemo(() => expandirMes(nuevo, periodo), [nuevo, periodo]);
  const error = validarHorario(nuevo, periodo);
  const igual = !!efectivo && sinCambios(nuevo, efectivo);
  const horas = horasDelPlan(planes.filter((p) => p.fecha >= hoy));
  const diasPorVenir = planes.filter((p) => p.trabaja && p.fecha >= hoy).length;
  const esElUnicoCambio = regla.accion === 'cambiar' && !!efectivo?.propio;

  const zonasComunes = ZONAS_COMUNES.some((z) => z.zona === zona) ? ZONAS_COMUNES : [{ zona, etiqueta: zona.replace(/_/g, ' ') }, ...ZONAS_COMUNES];

  const fechas = fechasDelMes(periodo);
  const relleno = diaIsoDe(periodo) - 1;
  const editable = (fecha: string) => !soloLectura && fecha >= hoy && fecha >= nuevo.desde;

  const cambiarPatron = (dia: number, cambio: Partial<PatronDia>) => setPatron((p) => p.map((d) => (d.dia === dia ? { ...d, ...cambio } : d)));

  const ponerExcepcion = (plan: DiaPlan, cambio: Partial<ExcepcionDia>) =>
    setExcepciones((lista) => [
      ...lista.filter((e) => e.fecha !== plan.fecha),
      { fecha: plan.fecha, trabaja: plan.trabaja, inicio: plan.inicio || '09:00', fin: plan.fin || '18:00', ...cambio },
    ]);

  const copiarAlResto = () => {
    const base = patron.find((d) => d.trabaja);
    if (!base) return;
    setPatron((p) => p.map((d) => (d.trabaja ? { ...d, inicio: base.inicio, fin: base.fin } : d)));
  };

  const planSel = diaSel ? planes.find((p) => p.fecha === diaSel) ?? null : null;

  const hacerGuardado = () =>
    guardar.mutate(nuevo, {
      onSuccess: () => {
        setConfirmando(false);
        onGuardado();
      },
      onError: () => setConfirmando(false),
    });

  const puedeGuardar = !soloLectura && !error && !igual;
  const enMarcha = fechaLocal(ahora, zona) > periodo; // el mes ya empezó

  return (
    <div className="space-y-6">
      {soloLectura && regla.motivo && (
        <p className="flex items-start gap-2.5 rounded-md border border-line-strong bg-surface-elevated/50 px-3.5 py-3 text-[13px] text-ink-secondary">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
          {regla.motivo}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* ── Zona y semana tipo ───────────────────────────────────────── */}
        <div className="min-w-0 space-y-5">
          <section>
            <p className="eyebrow mb-2">Dónde trabajas</p>
            <Select
              id="horario-zona"
              aria-label="Zona horaria"
              value={zona}
              disabled={soloLectura}
              onChange={(e) => zonaValida(e.target.value) && setZona(e.target.value)}
            >
              <optgroup label="Más usadas">
                {zonasComunes.map((z) => (
                  <option key={z.zona} value={z.zona}>
                    {z.etiqueta} · {etiquetaOffset(ahora, z.zona)}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Todas las zonas">
                {todasLasZonas().map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, ' ')}
                  </option>
                ))}
              </optgroup>
            </Select>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Las horas que anotes son <strong className="font-medium text-ink-secondary">las de tu zona</strong>, no las de Ecuador.{' '}
              {zona !== ZONA_ECUADOR ? textoDiferencia(zona, ahora) : 'Es la zona de Ecuador.'}
            </p>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="eyebrow">Tu semana tipo</p>
              {!soloLectura && patron.some((d) => d.trabaja) && (
                <button type="button" onClick={copiarAlResto} className="text-xs text-accent-text hover:underline">
                  Mismo horario en todos los días marcados
                </button>
              )}
            </div>
            <ul className="divide-y divide-line rounded-md border border-line">
              {DIAS_SEMANA.map(({ dia, largo }) => {
                const d = patron.find((x) => x.dia === dia)!;
                const ejemplo = fechas.find((f) => diaIsoDe(f) === dia) ?? periodo;
                const enEcuador =
                  d.trabaja && zona !== ZONA_ECUADOR && esHora(d.inicio) && esHora(d.fin)
                    ? rangoEn({ fecha: ejemplo, trabaja: true, inicio: d.inicio, fin: d.fin, excepcion: false, sinHorario: false }, zona, ZONA_ECUADOR)
                    : '';
                return (
                  <li key={dia} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">
                    <Switch checked={d.trabaja} disabled={soloLectura} label={`Trabajas el ${largo.toLowerCase()}`} onChange={() => cambiarPatron(dia, { trabaja: !d.trabaja })} />
                    <span className="w-[74px] text-[13px] font-medium text-ink-primary">{largo}</span>
                    {d.trabaja ? (
                      <>
                        <CampoHora valor={d.inicio} etiqueta={`${largo}: entrada`} deshabilitado={soloLectura} onChange={(v) => cambiarPatron(dia, { inicio: v })} />
                        <span className="text-ink-muted" aria-hidden>
                          –
                        </span>
                        <CampoHora valor={d.fin} etiqueta={`${largo}: salida`} deshabilitado={soloLectura} onChange={(v) => cambiarPatron(dia, { fin: v })} />
                        {enEcuador && <span className="num text-[11.5px] text-ink-muted">= {enEcuador} en Ecuador</span>}
                      </>
                    ) : (
                      <span className="text-[13px] text-ink-muted">Día libre</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* ── Calendario del mes ───────────────────────────────────────── */}
        <div className="min-w-0 space-y-4">
          <section>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <p className="eyebrow">Tu mes · {nombreSoloMes(periodo)}</p>
              <p className="num text-xs text-ink-muted">
                {diasPorVenir} {diasPorVenir === 1 ? 'día' : 'días'} · {fmtHoras(horas)}
                {enMarcha ? ' por venir' : ''}
              </p>
            </div>
            <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`Calendario de ${nombreSoloMes(periodo)}`}>
              {DIAS_SEMANA.map((d) => (
                <div key={d.dia} className="pb-1 text-center text-[10.5px] uppercase tracking-wider text-ink-muted" aria-hidden>
                  {d.corto}
                </div>
              ))}
              {Array.from({ length: relleno }, (_, i) => (
                <div key={`v${i}`} />
              ))}
              {planes.map((p) => {
                const num = Number(p.fecha.slice(8));
                const puedeEditar = editable(p.fecha);
                const pasado = p.fecha < hoy || p.sinHorario;
                const sel = diaSel === p.fecha;
                const texto = p.sinHorario ? 'Sin horario' : p.trabaja ? `${p.inicio}–${p.fin}` : 'Libre';
                return (
                  <button
                    key={p.fecha}
                    type="button"
                    disabled={!puedeEditar}
                    onClick={() => setDiaSel(sel ? null : p.fecha)}
                    aria-pressed={sel}
                    aria-label={`${nombreDia(p.fecha)}: ${texto}${p.excepcion ? ' (distinto a tu semana tipo)' : ''}`}
                    className={`flex min-h-[58px] flex-col items-start rounded-md border px-1.5 py-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
                      sel
                        ? 'border-accent bg-accent/15'
                        : p.trabaja
                          ? 'border-accent/25 bg-accent/[0.07]'
                          : 'border-line bg-veil/[0.025]'
                    } ${pasado ? 'opacity-50' : ''} ${puedeEditar ? 'hover:border-accent/60' : 'cursor-default'} ${p.excepcion && !pasado ? 'ring-1 ring-info/50' : ''}`}
                  >
                    <span className={`num text-[12px] font-semibold ${p.fecha === hoy ? 'text-accent-text' : 'text-ink-primary'}`}>{num}</span>
                    <span className="num mt-auto text-[9.5px] leading-tight text-ink-secondary">
                      {p.trabaja ? (
                        <>
                          {p.inicio}
                          <br />
                          {p.fin}
                        </>
                      ) : p.sinHorario ? (
                        ''
                      ) : (
                        'Libre'
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-ink-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {soloLectura
                ? 'Este mes ya no admite cambios.'
                : 'Toca un día para cambiarlo solo ese día (un feriado, un permiso, un cambio de turno). Los días que ya pasaron no se tocan.'}
            </p>
          </section>

          {planSel && editable(planSel.fecha) && (
            <section className="rounded-md border border-line-strong bg-surface-elevated/50 p-3.5" aria-live="polite">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] font-medium text-ink-primary">{nombreDia(planSel.fecha)}</p>
                <button
                  type="button"
                  onClick={() => setDiaSel(null)}
                  className="text-xs text-ink-muted hover:text-ink-primary"
                >
                  Cerrar
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <label className="inline-flex items-center gap-2 text-[13px] text-ink-secondary">
                  <Switch checked={planSel.trabaja} label="Trabajo este día" onChange={() => ponerExcepcion(planSel, { trabaja: !planSel.trabaja })} />
                  {planSel.trabaja ? 'Trabajo este día' : 'Día libre'}
                </label>
                {planSel.trabaja && (
                  <>
                    <CampoHora valor={planSel.inicio} etiqueta="Entrada ese día" onChange={(v) => ponerExcepcion(planSel, { inicio: v })} />
                    <span className="text-ink-muted" aria-hidden>
                      –
                    </span>
                    <CampoHora valor={planSel.fin} etiqueta="Salida ese día" onChange={(v) => ponerExcepcion(planSel, { fin: v })} />
                  </>
                )}
              </div>
              {planSel.excepcion && (
                <button
                  type="button"
                  onClick={() => setExcepciones((l) => l.filter((e) => e.fecha !== planSel.fecha))}
                  className="mt-3 text-xs text-accent-text hover:underline"
                >
                  Volver al horario de la semana
                </button>
              )}
            </section>
          )}
        </div>
      </div>

      {!soloLectura && (
        <p className="rounded-md border border-line bg-surface-base/60 px-3.5 py-3 text-[12.5px] leading-relaxed text-ink-secondary">
          {esElUnicoCambio ? (
            <>
              Ya armaste tu horario de {nombreSoloMes(periodo).toLowerCase()}. Este es <strong className="font-semibold text-ink-primary">tu único cambio del mes</strong>: al
              guardarlo, el horario queda cerrado hasta el mes siguiente.
            </>
          ) : (
            <>
              Armas tu horario <strong className="font-semibold text-ink-primary">una vez al mes</strong> y después puedes hacerle{' '}
              <strong className="font-semibold text-ink-primary">un solo cambio</strong>. Si el mes siguiente sigues igual, no tienes que hacer nada: tu horario continúa.
            </>
          )}
        </p>
      )}

      {error && !soloLectura && (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {onCancelar && (
          <Button variant="ghost" onClick={onCancelar}>
            {soloLectura ? 'Cerrar' : 'Cancelar'}
          </Button>
        )}
        {!soloLectura && (
          <Button onClick={() => setConfirmando(true)} disabled={!puedeGuardar} loading={guardar.isPending} title={igual ? 'No hay cambios que guardar' : undefined}>
            {etiquetaGuardar}
          </Button>
        )}
      </div>

      <Modal
        open={confirmando}
        onClose={() => setConfirmando(false)}
        title={esElUnicoCambio ? 'Usar tu único cambio del mes' : 'Guardar tu horario'}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmando(false)}>
              Revisar de nuevo
            </Button>
            <Button onClick={hacerGuardado} loading={guardar.isPending}>
              {esElUnicoCambio ? 'Sí, guardar el cambio' : 'Sí, guardar'}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-ink-secondary">
          {esElUnicoCambio
            ? `Después de esto no podrás volver a editar el horario de ${nombreSoloMes(periodo).toLowerCase()}. Si surge una emergencia, Dirección General puede concederte otro cambio.`
            : `Después de guardarlo solo podrás hacerle un cambio en ${nombreSoloMes(periodo).toLowerCase()}. Dirección General verá tus días y horarios, y la hora de Ecuador equivalente.`}
        </p>
      </Modal>
    </div>
  );
}
