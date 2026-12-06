import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Headset, Pin, Plus } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { Panel, Stat } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useProfiles, useSolicitudesDisponibles, useTasks } from '@/hooks/useHub';
import { useCreateMiTarea, useMiEspacio, useMisNotas, useUpdateMiTarea } from '@/hooks/useMiEspacio';
import { TITULO_MAX, estaAbierta, ordenarNotas, resumenEquipo, resumenMiDia, tituloDeNota } from '@/lib/miEspacio';
import { esSolicitud, estadoSolicitud, misSolicitudes } from '@/lib/solicitudes';
import { TareaFila } from './parts';

const MAX_FILAS = 5;

/** Cifra «Mis tareas» para la fila de resumen del Inicio. */
export function StatMisTareas() {
  const { disponible, tareas, yo } = useMiEspacio();
  const r = useMemo(() => resumenMiDia(tareas, yo), [tareas, yo]);
  if (!disponible) return null;
  const hint = r.vencidas > 0 ? `${r.vencidas} ${r.vencidas === 1 ? 'vencida' : 'vencidas'}` : r.hoy > 0 ? `${r.hoy} para hoy` : r.nuevas > 0 ? `${r.nuevas} ${r.nuevas === 1 ? 'nueva' : 'nuevas'}` : 'Nada urgente';
  return <Stat label="Mis tareas" value={r.abiertas} hint={hint} ember={r.vencidas > 0} />;
}

/** «Mi día»: lo mío de todas las áreas en un solo sitio —tareas por plazo, notas fijadas y, para Dirección General, cómo va el equipo. */
export function PanelMiDia() {
  const { profile, isCeo } = useAuth();
  const navigate = useNavigate();
  const { disponible, tareas, yo } = useMiEspacio();
  const { data: perfiles = [] } = useProfiles();
  const notasQ = useMisNotas(disponible);
  const crear = useCreateMiTarea();
  const actualizar = useUpdateMiTarea();
  const [texto, setTexto] = useState('');

  // Lo que pedí a Sistemas (0010): un acceso directo para pedir y para ver cuántas siguen abiertas.
  const { data: solicitudesOk = false } = useSolicitudesDisponibles();
  const tareasSistemas = useTasks('SISTEMAS', solicitudesOk);
  const solicitudesAbiertas = useMemo(
    () => misSolicitudes(tareasSistemas.data ?? [], yo).filter((t) => esSolicitud(t) && estadoSolicitud(t).abierta).length,
    [tareasSistemas.data, yo],
  );

  const r = useMemo(() => resumenMiDia(tareas, yo), [tareas, yo]);
  const equipo = useMemo(() => {
    if (!isCeo) return null;
    const filas = resumenEquipo(tareas, perfiles, yo);
    return {
      abiertas: filas.reduce((s, f) => s + f.abiertas.length, 0),
      vencidas: filas.reduce((s, f) => s + f.vencidas, 0),
      sinAbrir: filas.reduce((s, f) => s + f.nuevas, 0),
    };
  }, [isCeo, tareas, perfiles, yo]);
  const fijadas = useMemo(() => ordenarNotas((notasQ.data ?? []).filter((n) => n.fijada)).slice(0, 3), [notasQ.data]);

  if (!disponible) return null;

  async function agregar() {
    const t = texto.trim();
    if (!t) return;
    try {
      await crear.mutateAsync({ titulo: t });
      setTexto('');
    } catch {
      /* el aviso de error ya lo muestra el hook; el texto se conserva para reintentar */
    }
  }

  const visibles = r.proximas.slice(0, MAX_FILAS);
  const resto = r.abiertas - visibles.length;

  return (
    <Panel
      title="Mi día"
      ember={r.vencidas > 0}
      action={
        <Link to="/mi-espacio" className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
          Abrir Mi espacio <ArrowUpRight className="h-3 w-3" />
        </Link>
      }
    >
      <form
        className="flex items-center gap-2 border-b border-line px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          void agregar();
        }}
      >
        <div className="min-w-0 flex-1">
          <Input aria-label="Anotar una tarea" icon={<Plus className="h-4 w-4" />} placeholder="Anota una tarea y presiona Enter…" value={texto} maxLength={TITULO_MAX} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <Button type="submit" size="sm" variant="secondary" loading={crear.isPending} disabled={!texto.trim()}>
          Añadir
        </Button>
      </form>

      {r.abiertas === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-ink-muted">
          <CheckCircle2 className="h-4 w-4 text-success" /> No tienes tareas abiertas.
        </div>
      ) : (
        <>
          <ul className="divide-hair">
            {visibles.map((t) => (
              <TareaFila
                key={t.id}
                tarea={t}
                perfiles={perfiles}
                yo={profile}
                contexto="origen"
                onAbrir={() => navigate(`/mi-espacio?tarea=${t.id}`)}
                onAlternar={() => actualizar.mutate({ id: t.id, patch: { estado: estaAbierta(t) ? 'HECHA' : 'PENDIENTE' } })}
              />
            ))}
          </ul>
          {resto > 0 && (
            <Link to="/mi-espacio" className="block border-t border-line px-4 py-2.5 text-center text-xs font-medium text-accent-text transition-colors hover:bg-veil/[0.04]">
              Ver {resto} {resto === 1 ? 'tarea más' : 'tareas más'}
            </Link>
          )}
        </>
      )}

      {fijadas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
          <span className="eyebrow mr-1">Notas fijadas</span>
          {fijadas.map((n) => (
            <button
              key={n.id}
              onClick={() => navigate(`/mi-espacio?tab=notas&nota=${n.id}`)}
              className="inline-flex max-w-[200px] items-center gap-1.5 rounded-md border border-line-strong bg-surface-elevated/60 px-2.5 py-1 text-xs text-ink-secondary transition-colors hover:border-accent/45 hover:text-ink-primary"
            >
              <Pin className="h-3 w-3 shrink-0 text-accent-text" aria-hidden />
              <span className="truncate">{tituloDeNota(n)}</span>
            </button>
          ))}
        </div>
      )}

      {solicitudesOk && (
        <Link to="/mi-espacio?tab=solicitudes" className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-[12.5px] transition-colors hover:bg-veil/[0.04]">
          <span className="inline-flex items-center gap-2 text-ink-secondary">
            <Headset className="h-3.5 w-3.5 text-ink-muted" aria-hidden />
            {solicitudesAbiertas > 0 ? (
              <>
                Pediste a Sistemas: <strong className="num font-medium text-ink-primary">{solicitudesAbiertas}</strong> {solicitudesAbiertas === 1 ? 'solicitud abierta' : 'solicitudes abiertas'}
              </>
            ) : (
              '¿Algo que Sistemas deba resolver? Pídelo aquí'
            )}
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden />
        </Link>
      )}

      {equipo && (
        <Link to="/mi-espacio?tab=equipo" className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-[12.5px] transition-colors hover:bg-veil/[0.04]">
          <span className="text-ink-secondary">
            Equipo: <strong className="num font-medium text-ink-primary">{equipo.abiertas}</strong> asignadas abiertas ·{' '}
            <strong className={`num font-medium ${equipo.vencidas > 0 ? 'text-danger' : 'text-ink-primary'}`}>{equipo.vencidas}</strong> vencidas ·{' '}
            <strong className="num font-medium text-ink-primary">{equipo.sinAbrir}</strong> sin abrir
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden />
        </Link>
      )}
    </Panel>
  );
}
