import { useMemo, useState } from 'react';
import { CircleCheck, ListTodo, Plus } from 'lucide-react';
import { Button, Input, Tabs } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { useCreateMiTarea, useUpdateMiTarea } from '@/hooks/useMiEspacio';
import { PLAZO_LABEL, TITULO_MAX, agruparPorPlazo, esAsignada, esPersonal, estaAbierta, hechasRecientes, misTareas } from '@/lib/miEspacio';
import type { Profile, UserTask } from '@/types/domain';
import { TareaFila } from './parts';

type Vista = 'abiertas' | 'hechas';
type Origen = 'todas' | 'asignadas' | 'personales';

const MAX_HECHAS = 50;

interface TareasTabProps {
  tareas: UserTask[];
  perfiles: Profile[];
  yo: Profile | null;
  onAbrir: (id: string) => void;
}

/** Mis tareas: anotar rápido, y lo abierto agrupado por plazo (vencidas → hoy → semana → después → sin fecha). */
export function TareasTab({ tareas, perfiles, yo, onAbrir }: TareasTabProps) {
  const crear = useCreateMiTarea();
  const actualizar = useUpdateMiTarea();
  const [vista, setVista] = useState<Vista>('abiertas');
  const [origen, setOrigen] = useState<Origen>('todas');
  const [texto, setTexto] = useState('');
  const [fecha, setFecha] = useState('');

  const mias = useMemo(() => misTareas(tareas, yo?.id), [tareas, yo?.id]);
  const abiertas = useMemo(() => mias.filter(estaAbierta), [mias]);
  const cuentaAsignadas = abiertas.filter(esAsignada).length;
  const cuentaPersonales = abiertas.filter(esPersonal).length;
  const hechasTotal = mias.length - abiertas.length;

  const visibles = useMemo(() => mias.filter((t) => (origen === 'todas' ? true : origen === 'asignadas' ? esAsignada(t) : esPersonal(t))), [mias, origen]);
  const grupos = useMemo(() => agruparPorPlazo(visibles), [visibles]);
  const hechas = useMemo(() => hechasRecientes(visibles).slice(0, MAX_HECHAS), [visibles]);

  async function agregar() {
    const t = texto.trim();
    if (!t) return;
    try {
      await crear.mutateAsync({ titulo: t, fecha_limite: fecha || null });
      setTexto('');
      setFecha('');
      document.getElementById('mt-rapida')?.focus();
    } catch {
      /* el aviso de error ya lo muestra el hook; el texto se conserva para reintentar */
    }
  }

  const alternar = (t: UserTask) => actualizar.mutate({ id: t.id, patch: { estado: estaAbierta(t) ? 'HECHA' : 'PENDIENTE' } });

  return (
    <div className="space-y-5">
      <form
        className="glass-panel flex flex-wrap items-center gap-2 rounded-lg p-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void agregar();
        }}
      >
        <div className="min-w-[220px] flex-1">
          <Input
            id="mt-rapida"
            aria-label="Nueva tarea"
            icon={<Plus className="h-4 w-4" />}
            placeholder="Anota una tarea y presiona Enter…"
            value={texto}
            maxLength={TITULO_MAX}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>
        <div className="w-[150px]">
          <Input type="date" aria-label="Fecha límite (opcional)" title="Fecha límite (opcional)" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        <Button type="submit" loading={crear.isPending} disabled={!texto.trim()}>
          Añadir
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          value={vista}
          onChange={setVista}
          items={[
            { value: 'abiertas', label: 'Abiertas', count: abiertas.length },
            { value: 'hechas', label: 'Hechas', count: hechasTotal },
          ]}
        />
        {cuentaAsignadas > 0 && (
          <Tabs
            value={origen}
            onChange={setOrigen}
            items={[
              { value: 'todas', label: 'Todas' },
              { value: 'asignadas', label: 'Asignadas', count: cuentaAsignadas },
              { value: 'personales', label: 'Personales', count: cuentaPersonales },
            ]}
          />
        )}
      </div>

      {vista === 'abiertas' ? (
        grupos.length === 0 ? (
          mias.length === 0 ? (
            <EmptyState
              icon={<ListTodo className="h-5 w-5" />}
              title="Aún no tienes tareas"
              hint="Lo que te asigne Dirección General aparecerá aquí, marcado como nuevo. También puedes anotar lo tuyo en la caja de arriba: eso solo lo ves tú."
            />
          ) : (
            <EmptyState icon={<CircleCheck className="h-5 w-5" />} title="Todo al día" hint={origen === 'todas' ? 'No tienes tareas abiertas. Buen momento para adelantar algo, o para anotar lo siguiente.' : 'No hay tareas abiertas en este filtro.'} />
          )
        ) : (
          grupos.map((g) => (
            <section key={g.plazo} aria-label={PLAZO_LABEL[g.plazo]}>
              <h2 className={`eyebrow mb-2 flex items-center gap-2 px-1 ${g.plazo === 'VENCIDA' ? '!text-danger' : ''}`}>
                {PLAZO_LABEL[g.plazo]} <span className="num">{g.tareas.length}</span>
              </h2>
              <div className={`glass-panel overflow-hidden rounded-lg ${g.plazo === 'VENCIDA' ? 'panel-ember' : ''}`}>
                <ul className="divide-hair">
                  {g.tareas.map((t) => (
                    <TareaFila key={t.id} tarea={t} perfiles={perfiles} yo={yo} contexto="origen" onAbrir={() => onAbrir(t.id)} onAlternar={() => alternar(t)} />
                  ))}
                </ul>
              </div>
            </section>
          ))
        )
      ) : hechas.length === 0 ? (
        <EmptyState icon={<CircleCheck className="h-5 w-5" />} title="Aún no has completado tareas" hint="Cuando marques una como hecha aparecerá aquí." />
      ) : (
        <section aria-label="Tareas hechas">
          <div className="glass-panel overflow-hidden rounded-lg">
            <ul className="divide-hair">
              {hechas.map((t) => (
                <TareaFila key={t.id} tarea={t} perfiles={perfiles} yo={yo} contexto="origen" onAbrir={() => onAbrir(t.id)} onAlternar={() => alternar(t)} />
              ))}
            </ul>
          </div>
          {visibles.filter((t) => !estaAbierta(t)).length > MAX_HECHAS && <p className="mt-2 px-1 text-xs text-ink-muted">Se muestran las {MAX_HECHAS} más recientes.</p>}
        </section>
      )}
    </div>
  );
}
