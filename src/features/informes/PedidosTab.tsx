import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, ClipboardPlus, Inbox, Pause, Play, Repeat, Trash2 } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Spinner } from '@/components/ui';
import { EmptyState } from '@/components/layout/PageHeader';
import { PedidoFormModal } from '@/features/informes/PedidoFormModal';
import { VistaInforme } from '@/features/informes/VistaInforme';
import { EstadoPedidoBadge, TipoPedidoBadge } from '@/features/informes/pedidoParts';
import { TareaDrawer } from '@/features/miEspacio/TareaDrawer';
import { useProfiles } from '@/hooks/useHub';
import { useAhora } from '@/hooks/useJornada';
import { useMiEspacio } from '@/hooks/useMiEspacio';
import {
  useCambiarPedidoProgramado,
  useEliminarPedido,
  useEliminarPedidoProgramado,
  useInformesEscritos,
  usePedidosDisponibles,
  usePedidosProgramados,
} from '@/hooks/usePedidos';
import { fmtDay, parseDia, relativeTime } from '@/lib/format';
import { diaEc } from '@/lib/informes';
import { ROL_CORTO } from '@/lib/labels';
import { agruparPedidos, fmtFrecuencia, fmtPeriodoCubierto, llegoTarde, type FilaPedido, type Lote } from '@/lib/pedidos';
import type { PedidoProgramado, Profile } from '@/types/domain';

const dia = (d: string) => fmtDay(parseDia(d));

/** Lo que Dirección General pidió a las áreas: informes y órdenes, cómo va cada uno y los que se repiten. */
export function PedidosTab() {
  const [params, setParams] = useSearchParams();
  const hoy = diaEc(useAhora(60_000));
  const mias = useMiEspacio();
  const disponible = usePedidosDisponibles();
  const activo = disponible.data === true;
  const informes = useInformesEscritos(activo);
  const programados = usePedidosProgramados(activo);
  const perfiles = useProfiles();
  const eliminar = useEliminarPedido();

  const [pidiendo, setPidiendo] = useState(false);
  const [borrando, setBorrando] = useState<Lote | null>(null);
  const [verCerrados, setVerCerrados] = useState(false);

  const lotes = useMemo(() => agruparPedidos(mias.tareas, informes.data ?? [], hoy), [mias.tareas, informes.data, hoy]);
  const abiertos = lotes.filter((l) => !l.cerrado);
  const cerrados = lotes.filter((l) => l.cerrado);

  /** Cambia el informe o la tarea que se está viendo (parámetros `informe` y `tarea`). */
  const ver = (cambio: { informe?: string | null; tarea?: string | null }) => {
    const n = new URLSearchParams(params);
    n.set('tab', 'pedidos');
    for (const [clave, valor] of Object.entries(cambio)) {
      if (valor) n.set(clave, valor);
      else n.delete(clave);
    }
    setParams(n, { replace: true });
  };

  if (disponible.isLoading || mias.cargando || perfiles.isLoading || (activo && informes.isLoading)) {
    return (
      <div className="grid place-items-center py-24 text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (!activo || mias.faltaMigracion) {
    return (
      <EmptyState
        icon={<Inbox className="h-5 w-5" />}
        title="Falta activar los pedidos en la base de datos"
        hint="Aplica la migración 0016 en Supabase (necesita la 0001, la 0008 y la 0009) y recarga la página."
      />
    );
  }

  const personas = perfiles.data ?? [];
  const tareaAbierta = mias.tareas.find((t) => t.id === params.get('tarea')) ?? null;
  const delInforme = mias.tareas.find((t) => t.id === params.get('informe') && t.tipo === 'INFORME') ?? null;

  const abrirFila = (f: FilaPedido) => {
    // Un informe que ya llegó alguna vez se revisa; lo demás se ve como la tarea que es (comentar, mover la fecha).
    if (f.informe && (f.informe.enviado_en || f.informe.devuelto_en)) ver({ informe: f.tarea.id, tarea: null });
    else ver({ tarea: f.tarea.id });
  };

  const tarjeta = (l: Lote) => <TarjetaLote key={l.id} lote={l} personas={personas} onAbrir={abrirFila} onEliminar={() => setBorrando(l)} />;

  return (
    <>
      {delInforme ? (
        <VistaInforme
          key={delInforme.id}
          tarea={delInforme}
          informe={informes.data?.find((i) => i.task_id === delInforme.id) ?? null}
          miTareas={mias.tareas}
          onVolver={() => ver({ informe: null })}
          onConversar={() => ver({ tarea: delInforme.id })}
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-2xl text-[13px] text-ink-secondary">
              Pide un informe o manda una orden a una o varias personas. Solo pueden enviarte un informe si se lo pides, y solo tú lo descargas.
            </p>
            <Button onClick={() => setPidiendo(true)}>
              <ClipboardPlus className="h-4 w-4" /> Pedir
            </Button>
          </div>

          {(programados.data?.length ?? 0) > 0 && <Programados programados={programados.data!} personas={personas} />}

          {lotes.length === 0 ? (
            <EmptyState icon={<Inbox className="h-5 w-5" />} title="Todavía no has pedido nada" hint="Con «Pedir» les llega como tarea con fecha y aquí ves quién ya cumplió." />
          ) : (
            <section className="space-y-3">
              {abiertos.length === 0 && <p className="text-[13px] text-ink-muted">No hay nada pendiente.</p>}
              <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">{abiertos.map(tarjeta)}</div>
              {cerrados.length > 0 && (
                <>
                  <button type="button" onClick={() => setVerCerrados((v) => !v)} className="text-xs font-medium text-accent-text hover:underline">
                    {verCerrados ? 'Ocultar los cerrados' : `Mostrar los cerrados (${cerrados.length})`}
                  </button>
                  {verCerrados && <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">{cerrados.map(tarjeta)}</div>}
                </>
              )}
            </section>
          )}
        </div>
      )}

      <TareaDrawer tarea={tareaAbierta} onClose={() => ver({ tarea: null })} />
      <PedidoFormModal open={pidiendo} onClose={() => setPidiendo(false)} perfiles={personas} yo={mias.yo} hoy={hoy} />
      <ConfirmModal
        open={!!borrando}
        title="Eliminar el pedido"
        message={
          borrando
            ? `Se eliminará «${borrando.titulo}» para ${borrando.filas.length === 1 ? '1 persona' : `${borrando.filas.length} personas`}, con sus comentarios${borrando.tipo === 'INFORME' ? ' y lo que hayan escrito' : ''}. No se puede deshacer.`
            : ''
        }
        loading={eliminar.isPending}
        onClose={() => setBorrando(null)}
        onConfirm={() => borrando && eliminar.mutate(borrando.id, { onSuccess: () => setBorrando(null) })}
      />
    </>
  );
}

function TarjetaLote({ lote, personas, onAbrir, onEliminar }: { lote: Lote; personas: Profile[]; onAbrir: (f: FilaPedido) => void; onEliminar: () => void }) {
  const palabra = lote.tipo === 'INFORME' ? 'entregados' : 'hechas';
  return (
    <article className={`glass-panel overflow-hidden rounded-lg ${lote.atrasadas > 0 ? 'panel-ember' : ''}`}>
      <header className="flex items-start gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <TipoPedidoBadge tipo={lote.tipo} />
            <h3 className="min-w-0 break-words text-[14px] font-medium text-ink-primary">{lote.titulo}</h3>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {lote.fecha_limite ? `Para el ${dia(lote.fecha_limite)}` : 'Sin fecha'}
            {lote.cubre_desde && lote.cubre_hasta ? ` · ${fmtPeriodoCubierto(lote.cubre_desde, lote.cubre_hasta)}` : ''} · enviado {relativeTime(lote.creado_en)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            <span className="num">{lote.cumplidas}</span> de <span className="num">{lote.filas.length}</span> {palabra}
            {lote.porRevisar > 0 && <span className="text-accent-text"> · {lote.porRevisar} por revisar</span>}
            {lote.atrasadas > 0 && <span className="text-danger"> · {lote.atrasadas} {lote.atrasadas === 1 ? 'atrasada' : 'atrasadas'}</span>}
          </p>
        </div>
        <Button variant="ghost" size="sm" aria-label={`Eliminar «${lote.titulo}»`} onClick={onEliminar}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </header>
      <ul className="divide-hair">
        {lote.filas.map((f) => {
          const persona = personas.find((p) => p.id === f.tarea.asignado_a);
          const nombre = persona?.nombre ?? 'Cuenta eliminada';
          return (
            <li key={f.tarea.id}>
              <button type="button" onClick={() => onAbrir(f)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-veil/[0.04]">
                <Avatar name={nombre} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[13px] text-ink-primary">{nombre}</span>
                  <span className="block truncate text-[11.5px] text-ink-muted">
                    {persona ? ROL_CORTO[persona.rol_principal] : ''}
                    {!f.tarea.visto_en && f.tarea.estado !== 'HECHA' ? ' · sin abrir' : ''}
                    {llegoTarde(f.tarea) ? ' · llegó tarde' : ''}
                  </span>
                </span>
                <EstadoPedidoBadge estado={f.estado} />
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

function Programados({ programados, personas }: { programados: PedidoProgramado[]; personas: Profile[] }) {
  const cambiar = useCambiarPedidoProgramado();
  const eliminar = useEliminarPedidoProgramado();
  const [borrando, setBorrando] = useState<PedidoProgramado | null>(null);

  const nombres = (ids: string[]) => ids.map((id) => personas.find((p) => p.id === id)?.nombre ?? 'cuenta eliminada').join(', ');

  return (
    <section className="glass-panel rounded-lg">
      <h3 className="card-title flex items-center gap-2 border-b border-line px-4 py-3">
        <Repeat className="h-4 w-4 text-ink-muted" aria-hidden /> Se repiten
      </h3>
      <ul className="divide-hair">
        {programados.map((p) => (
          <li key={p.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1 basis-64">
              <div className="flex flex-wrap items-center gap-2">
                <TipoPedidoBadge tipo={p.tipo} />
                <span className="break-words text-[13.5px] font-medium text-ink-primary">{p.titulo}</span>
              </div>
              <p className="mt-1 text-xs text-ink-secondary">
                {fmtFrecuencia(p)}
                {p.plazo_dias != null ? ` · ${p.plazo_dias === 1 ? '1 día' : `${p.plazo_dias} días`} para cumplirlo` : ''} · {p.activo ? `próximo envío ${dia(p.proximo)}` : 'en pausa'}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">Para: {nombres(p.destinatarios)}</p>
              {p.error_envio && <p className="mt-1 text-xs text-warning">{p.error_envio}</p>}
            </div>
            <div className="flex shrink-0 gap-1">
              <Button variant="ghost" size="sm" disabled={cambiar.isPending} onClick={() => cambiar.mutate({ id: p.id, activo: !p.activo })}>
                {p.activo ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} {p.activo ? 'Pausar' : 'Reanudar'}
              </Button>
              <Button variant="ghost" size="sm" aria-label={`Dejar de repetir «${p.titulo}»`} onClick={() => setBorrando(p)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <ConfirmModal
        open={!!borrando}
        title="Dejar de repetir"
        message={borrando ? `«${borrando.titulo}» no volverá a enviarse. Lo que ya les llegó se queda como está.` : ''}
        confirmLabel="Dejar de repetir"
        loading={eliminar.isPending}
        onClose={() => setBorrando(null)}
        onConfirm={() => borrando && eliminar.mutate(borrando.id, { onSuccess: () => setBorrando(null) })}
      />
    </section>
  );
}
