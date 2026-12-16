import { useMemo, useState } from 'react';
import { AlertTriangle, Check, CircleDot, Clock3, Plus, XCircle, type LucideIcon } from 'lucide-react';
import { Avatar, Badge, Drawer, Select, Tabs } from '@/components/ui';
import { Panel } from '@/components/shared';
import { useActividad, useSesiones } from '@/hooks/useHub';
import { ventanaActividad } from '@/hooks/useJornada';
import { ROL_CORTO, ROL_LABEL } from '@/lib/labels';
import { DIAS_SEMANA, ZONA_ECUADOR, ciudadDeZona, diaIsoDe, fechaLocal, fechasDelMes, fmtDuracion, fmtHoraEn, rangoEn, textoTramos, type ResumenDia } from '@/lib/jornada';
import type { Profile, WorkSchedule } from '@/types/domain';
import { mesDePersona, personasQueMarcan, type MesDePersona } from './equipo';
import { LineaDelDia } from './LineaDelDia';
import { MesNav, nombreDia } from './parts';

type Tono = 'ok' | 'tarde' | 'falta' | 'extra' | 'pendiente' | 'futuro';

const TONO_UI: Record<Tono, { clase: string; icono: LucideIcon | null; texto: string }> = {
  ok: { clase: 'border-success/30 bg-success/[0.12]', icono: Check, texto: 'Trabajó' },
  tarde: { clase: 'border-warning/35 bg-warning/[0.12]', icono: Clock3, texto: 'Entró tarde' },
  falta: { clase: 'border-danger/35 bg-danger/[0.12]', icono: XCircle, texto: 'Sin registro' },
  extra: { clase: 'border-info/35 bg-info/[0.12]', icono: Plus, texto: 'Trabajó en día libre' },
  pendiente: { clase: 'border-line-strong bg-veil/[0.06]', icono: CircleDot, texto: 'Por entrar' },
  futuro: { clase: 'border-accent/20 bg-accent/[0.07]', icono: null, texto: 'Previsto' },
};

function tonoDe(d: ResumenDia, hoyPersona: string): Tono {
  if (d.fecha > hoyPersona) return 'futuro';
  if (d.sesiones.length > 0) return d.extra ? 'extra' : d.tarde ? 'tarde' : 'ok';
  if (d.sinRegistro) return 'falta';
  return 'pendiente';
}

interface Celda {
  m: MesDePersona;
  d: ResumenDia;
  tono: Tono;
}

interface Props {
  perfiles: Profile[];
  horarios: WorkSchedule[];
  periodo: string;
  actual: string;
  onPeriodo: (p: string) => void;
  ahora: number;
  onPersona: (id: string) => void;
}

/** El mes completo de todo el equipo: quién trabaja cada día y a qué horas, y lo que realmente pasó. */
export function CalendarioEquipoTab({ perfiles, horarios, periodo, actual, onPeriodo, ahora, onPersona }: Props) {
  const fechas = useMemo(() => fechasDelMes(periodo), [periodo]);
  const sesionesQ = useSesiones(fechas[0], fechas.at(-1)!, true, true);
  const v = ventanaActividad(fechas[0], fechas.at(-1)!);
  const actividadQ = useActividad(v.desde, v.hasta, true, true);
  const [vista, setVista] = useState<'ECUADOR' | 'LOCAL'>('ECUADOR');
  const [filtro, setFiltro] = useState('');
  const [diaSel, setDiaSel] = useState<string | null>(null);

  const personas = useMemo(() => personasQueMarcan(perfiles), [perfiles]);
  const meses = useMemo(
    () =>
      personas
        .filter((p) => !filtro || p.id === filtro)
        .map((p) => mesDePersona(p, horarios, sesionesQ.data ?? [], actividadQ.data ?? [], periodo, ahora)),
    [personas, filtro, horarios, sesionesQ.data, actividadQ.data, periodo, ahora],
  );

  const porFecha = useMemo(() => {
    const mapa = new Map<string, Celda[]>();
    for (const m of meses) {
      const hoyP = fechaLocal(ahora, m.zona);
      for (const d of m.dias) {
        if (!d.plan.trabaja && d.sesiones.length === 0) continue;
        const lista = mapa.get(d.fecha) ?? [];
        lista.push({ m, d, tono: tonoDe(d, hoyP) });
        mapa.set(d.fecha, lista);
      }
    }
    return mapa;
  }, [meses, ahora]);

  const zonaVistaDe = (zona: string) => (vista === 'ECUADOR' ? ZONA_ECUADOR : zona);
  // En la celda, de la primera hora a la última (con varias áreas, el detalle por área está en el panel del día).
  const rango = (c: Celda) => rangoEn({ ...c.d.plan, tramos: undefined }, c.m.zona, zonaVistaDe(c.m.zona));
  const relleno = diaIsoDe(periodo) - 1;
  const hoyEcuador = fechaLocal(ahora, ZONA_ECUADOR);
  const MAX = 5;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MesNav periodo={periodo} actual={actual} onChange={onPeriodo} maximo={actual} />
        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            value={vista}
            onChange={setVista}
            items={[
              { value: 'ECUADOR', label: 'Hora de Ecuador' },
              { value: 'LOCAL', label: 'Hora de cada persona' },
            ]}
          />
          <div className="w-44">
            <Select aria-label="Filtrar por persona" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="">Todo el equipo</option>
              {personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      <Panel title="Calendario del equipo" className="overflow-hidden">
        <div className="overflow-x-auto p-3">
          <div className="grid min-w-[760px] grid-cols-7 gap-1.5" role="grid" aria-label="Calendario del equipo">
            {DIAS_SEMANA.map((d) => (
              <div key={d.dia} className="pb-1 text-center text-[10.5px] uppercase tracking-wider text-ink-muted" aria-hidden>
                {d.largo}
              </div>
            ))}
            {Array.from({ length: relleno }, (_, i) => (
              <div key={`v${i}`} />
            ))}
            {fechas.map((f) => {
              const celdas = porFecha.get(f) ?? [];
              const visibles = celdas.slice(0, MAX);
              const mas = celdas.length - visibles.length;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setDiaSel(f)}
                  aria-label={`${nombreDia(f)}: ${celdas.length} ${celdas.length === 1 ? 'persona' : 'personas'}`}
                  className={`flex min-h-[120px] flex-col items-stretch rounded-md border p-1.5 text-left transition-colors hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
                    f === hoyEcuador ? 'border-accent/60 bg-accent/[0.06]' : 'border-line bg-veil/[0.02]'
                  }`}
                >
                  <span className={`num mb-1 text-[12px] font-semibold ${f === hoyEcuador ? 'text-accent-text' : 'text-ink-primary'}`}>{Number(f.slice(8))}</span>
                  <span className="flex flex-col gap-0.5">
                    {visibles.map((c) => {
                      const ui = TONO_UI[c.tono];
                      const Icono = ui.icono;
                      return (
                        <span
                          key={c.m.perfil.id}
                          title={`${c.m.perfil.nombre}: ${rango(c) || 'Libre'} · ${ui.texto}`}
                          className={`flex flex-col rounded border px-1 py-0.5 text-[10px] leading-[1.25] text-ink-primary ${ui.clase}`}
                        >
                          <span className="flex items-center gap-1">
                            {Icono && <Icono className="h-2.5 w-2.5 shrink-0" aria-hidden />}
                            <span className="truncate font-medium">{c.m.perfil.nombre.split(' ')[0]}</span>
                          </span>
                          <span className="num truncate text-ink-secondary">{rango(c) || 'Libre'}</span>
                        </span>
                      );
                    })}
                    {mas > 0 && <span className="px-1 text-[10px] text-ink-muted">+{mas} más</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line px-4 py-3 text-[11.5px] text-ink-secondary">
          {(Object.keys(TONO_UI) as Tono[]).map((t) => {
            const { clase, icono: Icono, texto } = TONO_UI[t];
            return (
              <li key={t} className="inline-flex items-center gap-1.5">
                <span className={`grid h-4 w-4 place-items-center rounded border ${clase}`} aria-hidden>
                  {Icono && <Icono className="h-2.5 w-2.5" />}
                </span>
                {texto}
              </li>
            );
          })}
          <li className="ml-auto text-ink-muted">{vista === 'ECUADOR' ? 'Horas en tiempo de Ecuador (+1 / −1 si cambia de día)' : 'Horas en el país de cada persona'}</li>
        </ul>
      </Panel>

      {sesionesQ.isError && (
        <p className="flex items-center gap-2 text-sm text-warning">
          <AlertTriangle className="h-4 w-4" aria-hidden /> No se pudieron leer las jornadas. Revisa que la migración 0007 esté aplicada.
        </p>
      )}

      <DiaDrawer
        fecha={diaSel}
        onClose={() => setDiaSel(null)}
        celdas={diaSel ? (porFecha.get(diaSel) ?? []) : []}
        libres={diaSel ? meses.filter((m) => !(porFecha.get(diaSel) ?? []).some((c) => c.m.perfil.id === m.perfil.id) && m.efectivo) : []}
        vista={vista}
        tramos={actividadQ.data ?? []}
        ahora={ahora}
        onPersona={onPersona}
      />
    </div>
  );
}

function DiaDrawer({
  fecha,
  onClose,
  celdas,
  libres,
  vista,
  tramos,
  ahora,
  onPersona,
}: {
  fecha: string | null;
  onClose: () => void;
  celdas: Celda[];
  libres: MesDePersona[];
  vista: 'ECUADOR' | 'LOCAL';
  tramos: import('@/types/domain').WorkActivity[];
  ahora: number;
  onPersona: (id: string) => void;
}) {
  return (
    <Drawer open={!!fecha} onClose={onClose} eyebrow="Día del equipo" title={fecha ? nombreDia(fecha) : ''} width="max-w-[640px]">
      {fecha && (
        <div className="space-y-5">
          {celdas.length === 0 && <p className="text-sm text-ink-muted">Nadie tiene jornada prevista ni registrada este día.</p>}
          {celdas.map((c) => {
            const zonaV = vista === 'ECUADOR' ? ZONA_ECUADOR : c.m.zona;
            const ui = TONO_UI[c.tono];
            return (
              <section key={c.m.perfil.id} className="rounded-lg border border-line p-3.5">
                <header className="flex items-center gap-3">
                  <Avatar name={c.m.perfil.nombre} size="sm" />
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => onPersona(c.m.perfil.id)} className="truncate text-left text-[13.5px] font-semibold text-ink-primary hover:text-accent-text">
                      {c.m.perfil.nombre}
                    </button>
                    <p className="text-[11.5px] text-ink-muted">
                      {ROL_LABEL[c.m.perfil.rol_principal]}
                      {c.m.zona !== ZONA_ECUADOR && ` · ${ciudadDeZona(c.m.zona)}`}
                    </p>
                  </div>
                  <Badge variant={c.tono === 'ok' ? 'success' : c.tono === 'tarde' ? 'warning' : c.tono === 'falta' ? 'error' : c.tono === 'extra' ? 'info' : 'default'}>{ui.texto}</Badge>
                </header>
                <dl className="num mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[12.5px] sm:grid-cols-4">
                  <div>
                    <dt className="text-ink-muted">Previsto</dt>
                    <dd className="text-ink-primary">{c.d.plan.trabaja ? textoTramos(c.d.plan, c.m.zona, zonaV, (a) => ROL_CORTO[a]) || rangoEn(c.d.plan, c.m.zona, zonaV) : 'Libre'}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Entró</dt>
                    <dd className="text-ink-primary">{c.d.sesiones[0] ? fmtHoraEn(c.d.sesiones[0].entrada, zonaV) : '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Salió</dt>
                    <dd className="text-ink-primary">{c.d.sesiones.at(-1) ? (c.d.sesiones.at(-1)!.salida ? fmtHoraEn(c.d.sesiones.at(-1)!.salida!, zonaV) : 'abierta') : '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Activo / total</dt>
                    <dd className="text-ink-primary">{c.d.sesiones.length ? `${fmtDuracion(c.d.activoMs)} / ${fmtDuracion(c.d.trabajadoMs)}` : '—'}</dd>
                  </div>
                </dl>
                {c.d.sesiones.some((s) => s.nota_cierre) && (
                  <p className="mt-2 text-[12.5px] text-ink-secondary">
                    {c.d.sesiones
                      .filter((s) => s.nota_cierre)
                      .map((s) => `«${s.nota_cierre}»`)
                      .join(' ')}
                  </p>
                )}
                <div className="mt-3">
                  <LineaDelDia zona={c.m.zona} zonaVista={zonaV} plan={c.d.plan} sesiones={c.d.sesiones} tramos={tramos.filter((t) => t.user_id === c.m.perfil.id)} ahora={ahora} />
                </div>
              </section>
            );
          })}
          {libres.length > 0 && (
            <p className="text-[13px] text-ink-secondary">
              <span className="text-ink-muted">Libres ese día:</span> {libres.map((m) => m.perfil.nombre).join(', ')}.
            </p>
          )}
        </div>
      )}
    </Drawer>
  );
}
