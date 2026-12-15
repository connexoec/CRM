import { useEffect, useMemo, useState } from 'react';
import { Send, UserRound } from 'lucide-react';
import { Avatar, Button, Modal, Select, Spinner, Textarea } from '@/components/ui';
import { useEnviarSeo, useSeoDisponibilidad } from '@/hooks/useSeo';
import { primerNombre } from '@/lib/disponibilidad';
import { fmtTime, fmtWeekdayLong, parseDia, toDateInput } from '@/lib/format';
import { zonaDelNavegador } from '@/lib/jornada';
import { PRIORIDAD_LABEL } from '@/lib/labels';
import { camposCambiados, diaDeEntrega, diaElegible, instanteDeEntrega, semanasDesde, type DiaDeEntrega, type PersonaDelDia } from '@/lib/seo';
import { notify } from '@/store/uiStore';
import { PRIORIDADES } from '@/types/domain';
import type { Prioridad, SeoBloque, Task } from '@/types/domain';

const cuantos = (n: number, uno: string, varios: string) => (n === 0 ? '' : `${n} ${n === 1 ? uno : varios}`);

const SEMANAS = 5;
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** Un color fijo por persona (se reparten en orden). Siempre va con su inicial: el color no es la única pista. */
const COLORES = ['bg-accent text-black', 'bg-info text-black', 'bg-success text-black', 'bg-violet text-black', 'bg-teal text-black', 'bg-rose text-black'];

interface EnviarModalProps {
  bloque: SeoBloque | null;
  onClose: () => void;
  onEnviado: (tarea: Task) => void;
}

export function EnviarModal({ bloque, onClose, onEnviado }: EnviarModalProps) {
  const open = !!bloque;
  const hoy = toDateInput(new Date());
  const semanas = useMemo(() => semanasDesde(hoy, SEMANAS), [hoy]);
  const disponibilidad = useSeoDisponibilidad(semanas[0][0], semanas[SEMANAS - 1][6], open);
  const enviar = useEnviarSeo();

  const [responsable, setResponsable] = useState('');
  const [fecha, setFecha] = useState('');
  const [prioridad, setPrioridad] = useState<Prioridad>('MEDIA');
  const [nota, setNota] = useState('');
  useEffect(() => {
    setResponsable('');
    setFecha('');
    setPrioridad('MEDIA');
    setNota('');
  }, [bloque?.id]);

  const datos = disponibilidad.data ?? { personas: [], cargas: [] };
  const personas = datos.personas;
  const color = (id: string) => COLORES[Math.max(0, personas.findIndex((p) => p.id === id)) % COLORES.length];
  const dia = fecha ? diaDeEntrega(datos, fecha, hoy, responsable || null) : null;
  const sinHorarios = personas.length > 0 && personas.every((p) => p.horarios.length === 0);
  const elegido = dia?.personas.find((p) => p.id === responsable);
  const listo = !!dia && diaElegible(dia) && elegido?.turno.estado !== 'LIBRE';
  const entrega = dia && listo ? instanteDeEntrega(dia, responsable || null) : null;
  const resumen = bloque
    ? [
        cuantos(camposCambiados(bloque).length, 'texto', 'textos'),
        cuantos(bloque.detalles.palabras.length, 'palabra clave', 'palabras clave'),
        cuantos(bloque.pasos.length, 'paso', 'pasos'),
        cuantos(bloque.detalles.enlaces.length, 'enlace', 'enlaces'),
      ]
        .filter(Boolean)
        .join(', ')
    : '';

  async function confirmar() {
    if (!bloque || !entrega) return;
    try {
      const t = await enviar.mutateAsync({ id: bloque.id, envio: { responsable_id: responsable || null, fecha_limite: entrega, prioridad, nota: nota.trim() } });
      notify('Enviado a Sistemas y puesto en el calendario.', 'success');
      onEnviado(t);
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Enviar a Sistemas"
      size="lg"
      footer={
        <>
          <p className="mr-auto min-w-0 text-xs text-ink-muted">
            {entrega ? (
              <>
                Entrega: <strong className="font-medium text-ink-primary">{fmtWeekdayLong(new Date(entrega))}, {fmtTime(entrega)}</strong>
              </>
            ) : (
              'Elige el día de entrega.'
            )}
          </p>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={enviar.isPending} disabled={!listo} onClick={() => void confirmar()}>
            <Send className="h-3.5 w-3.5" /> Enviar
          </Button>
        </>
      }
    >
      {bloque && (
        <div className="space-y-5">
          <p className="text-[13px] text-ink-secondary">
            <strong className="font-medium text-ink-primary">{bloque.nombre}</strong>: Sistemas recibe todo lo anotado
            {resumen ? ` (${resumen})` : ''}.
          </p>

          {disponibilidad.isLoading ? (
            <div className="grid place-items-center py-10 text-ink-muted">
              <Spinner className="h-5 w-5" />
            </div>
          ) : (
            <>
              {disponibilidad.isError && <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">No se pudieron leer los horarios. Puedes elegir la fecha igual.</p>}

              <section>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="eyebrow">Fecha de entrega</h3>
                  <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-ink-muted">
                    {personas.map((p) => (
                      <span key={p.id} className="inline-flex items-center gap-1.5">
                        <span className={`grid h-4 w-4 place-items-center rounded-sm text-[9.5px] font-bold ${color(p.id)}`}>{p.nombre.charAt(0)}</span>
                        {primerNombre(p.nombre)} trabaja
                      </span>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {DIAS.map((d) => (
                    <span key={d} className="eyebrow py-1">
                      {d}
                    </span>
                  ))}
                  {semanas.flat().map((f) => (
                    <Celda
                      key={f}
                      dia={diaDeEntrega(datos, f, hoy, responsable || null)}
                      responsable={responsable}
                      activa={f === fecha}
                      esHoy={f === hoy}
                      color={color}
                      onElegir={() => setFecha(f)}
                    />
                  ))}
                </div>
                {sinHorarios && <p className="mt-2 text-xs text-ink-muted">Todavía no hay horarios registrados de Sistemas: cualquier día se puede elegir.</p>}
              </section>

              <section>
                <h3 className="eyebrow mb-2">{dia ? `Quién está disponible el ${fmtWeekdayLong(parseDia(dia.fecha)).toLowerCase()}` : 'Responsable'}</h3>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Responsable">
                  {(dia?.personas ?? personas.map((p) => ({ id: p.id, nombre: p.nombre, turno: null, carga: 0 }))).map((p) => (
                    <Opcion key={p.id} persona={p} activa={responsable === p.id} onElegir={() => setResponsable(p.id)} />
                  ))}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={responsable === ''}
                    onClick={() => setResponsable('')}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${responsable === '' ? 'border-accent bg-accent/10' : 'border-line hover:border-line-strong'}`}
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line-strong text-ink-muted">
                      <UserRound className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium text-ink-primary">Sin asignar</span>
                      <span className="block text-[11.5px] text-ink-muted">La toma quien pueda en Sistemas</span>
                    </span>
                  </button>
                </div>
                {personas.length === 0 && !disponibilidad.isError && <p className="mt-2 text-xs text-ink-muted">Todavía nadie está a cargo de Sistemas en el equipo.</p>}
              </section>
            </>
          )}

          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <Select id="seo-prio" label="Prioridad" value={prioridad} onChange={(e) => setPrioridad(e.target.value as Prioridad)}>
              {PRIORIDADES.map((p) => (
                <option key={p} value={p}>
                  {PRIORIDAD_LABEL[p]}
                </option>
              ))}
            </Select>
            <Textarea id="seo-nota" label="Nota para Sistemas (opcional)" rows={2} maxLength={2000} value={nota} onChange={(e) => setNota(e.target.value)} />
          </div>
        </div>
      )}
    </Modal>
  );
}

interface CeldaProps {
  dia: DiaDeEntrega;
  responsable: string;
  activa: boolean;
  esHoy: boolean;
  color: (id: string) => string;
  onElegir: () => void;
}

function Celda({ dia, responsable, activa, esHoy, color, onElegir }: CeldaProps) {
  const elegible = diaElegible(dia);
  const miradas = responsable ? dia.personas.filter((p) => p.id === responsable) : dia.personas;
  const trabajan = miradas.filter((p) => p.turno.estado === 'TRABAJA');
  const carga = miradas.reduce((s, p) => s + p.carga, 0);
  const d = parseDia(dia.fecha);
  const etiqueta = `${fmtWeekdayLong(d)}${dia.pasado ? ', ya pasó' : trabajan.length ? `, trabaja ${trabajan.map((p) => primerNombre(p.nombre)).join(' y ')}` : elegible ? ', sin horario registrado' : ', nadie trabaja'}${carga ? `, ${carga} tareas vencen` : ''}`;
  return (
    <button
      type="button"
      disabled={!elegible}
      onClick={onElegir}
      aria-pressed={activa}
      aria-label={etiqueta}
      title={etiqueta}
      className={`flex min-h-[52px] flex-col items-center justify-start gap-1 rounded-md border py-1 transition-colors ${
        activa ? 'border-accent bg-accent/15' : elegible ? 'border-line hover:border-accent/50' : 'border-transparent bg-veil/[0.03] opacity-45'
      }`}
    >
      <span className={`num text-[12px] ${esHoy ? 'font-bold text-accent-text' : 'text-ink-secondary'}`}>
        {d.getDate()}
        {d.getDate() === 1 ? <span className="ml-0.5 text-[9.5px]">{new Intl.DateTimeFormat('es-EC', { month: 'short' }).format(d).replace('.', '')}</span> : null}
      </span>
      {!dia.pasado && (
        <span className="flex flex-wrap justify-center gap-0.5">
          {trabajan.map((p) => (
            <span key={p.id} className={`grid h-3.5 w-3.5 place-items-center rounded-sm text-[8.5px] font-bold ${color(p.id)}`}>
              {p.nombre.charAt(0)}
            </span>
          ))}
          {!trabajan.length && <span className="text-[9.5px] text-ink-muted">{dia.estado === 'LIBRE' ? 'libre' : '·'}</span>}
        </span>
      )}
      {!dia.pasado && carga > 0 && <span className="num text-[9.5px] leading-none text-ink-muted">{carga} tar.</span>}
    </button>
  );
}

function Opcion({ persona, activa, onElegir }: { persona: Omit<PersonaDelDia, 'turno'> & { turno: PersonaDelDia['turno'] | null }; activa: boolean; onElegir: () => void }) {
  const { turno } = persona;
  const noTrabaja = turno?.estado === 'LIBRE';
  const miZona = zonaDelNavegador();
  const horario = !turno
    ? 'Elige un día para ver su horario'
    : turno.estado === 'TRABAJA'
      ? `Disponible ${fmtTime(new Date(turno.desde))}–${fmtTime(new Date(turno.hasta))}${turno.zona !== miZona ? ` (su hora ${turno.inicio}–${turno.fin})` : ''}${turno.provisional ? ' · según su semana anterior' : ''}`
      : turno.estado === 'LIBRE'
        ? 'No trabaja ese día'
        : 'Sin horario registrado';
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activa}
      disabled={noTrabaja}
      onClick={onElegir}
      className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${activa ? 'border-accent bg-accent/10' : 'border-line hover:border-line-strong'} ${noTrabaja ? 'opacity-50' : ''}`}
    >
      <Avatar name={persona.nombre} size="sm" />
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-medium text-ink-primary">{persona.nombre}</span>
        <span className={`block text-[11.5px] ${turno?.estado === 'TRABAJA' ? 'text-success' : 'text-ink-muted'}`}>{horario}</span>
        {persona.carga > 0 && (
          <span className="block text-[11.5px] text-warning">
            {persona.carga === 1 ? '1 tarea ya vence' : `${persona.carga} tareas ya vencen`} ese día
          </span>
        )}
      </span>
    </button>
  );
}
