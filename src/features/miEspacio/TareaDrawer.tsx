import { useEffect, useMemo, useState } from 'react';
import { Lock, Trash2, UserRound } from 'lucide-react';
import { Button, ConfirmModal, Drawer, Input, Select, Textarea } from '@/components/ui';
import { HiloComentarios } from '@/components/HiloComentarios';
import { DeadlineChip, Field, PrioridadBadge } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useLeerAvisosDe } from '@/hooks/useNotificaciones';
import { useProfiles } from '@/hooks/useHub';
import { useAddMiTareaComentario, useDeleteMiTarea, useMiTareaComentarios, useUpdateMiTarea, useVerMiTarea } from '@/hooks/useMiEspacio';
import { useInformesEscritos, usePedidosDisponibles } from '@/hooks/usePedidos';
import { relativeTime } from '@/lib/format';
import { PRIORIDAD_LABEL, ROL_CORTO } from '@/lib/labels';
import { esInforme, estadoDePedido } from '@/lib/pedidos';
import { diaEc } from '@/lib/informes';
import { EstadoPedidoBadge } from '@/features/informes/pedidoParts';
import { DETALLE_MAX, TITULO_MAX, esAsignada, estaAbierta, fechaComoIso, puedeCambiarEstado, puedeComentar, puedeEditarTarea, puedeEliminarTarea, validarTarea } from '@/lib/miEspacio';
import { isCeo } from '@/lib/permissions';
import { notify } from '@/store/uiStore';
import { PRIORIDADES } from '@/types/domain';
import type { Prioridad, UserTask, UserTaskPatch } from '@/types/domain';
import { InformeEnTarea } from './InformeEnTarea';
import { SelectorEstado, nombreDe, primerNombre } from './parts';

interface TareaDrawerProps {
  tarea: UserTask | null;
  onClose: () => void;
}

/** Detalle de una tarea: estado, quién la asignó, y —según quién la mira— edición o solo lectura, y la conversación. */
export function TareaDrawer({ tarea, onClose }: TareaDrawerProps) {
  if (!tarea) return null;
  // `key`: al abrir otra tarea el formulario arranca con sus valores.
  return <Contenido key={tarea.id} t={tarea} onClose={onClose} />;
}

function Contenido({ t, onClose }: { t: UserTask; onClose: () => void }) {
  const { profile } = useAuth();
  const { data: perfiles = [] } = useProfiles();
  const update = useUpdateMiTarea();
  const borrar = useDeleteMiTarea();
  const ver = useVerMiTarea();
  useLeerAvisosDe(t.id); // lo que la campana avisaba de esta tarea ya se está viendo

  const editor = puedeEditarTarea(t, profile);
  const cambiaEstado = puedeCambiarEstado(t, profile);
  const eliminable = puedeEliminarTarea(t, profile);
  const comentable = puedeComentar(t, profile);
  const asignada = esAsignada(t);
  const soyReceptor = !!profile && t.asignado_a === profile.id;
  const informe = esInforme(t);
  const informesOk = usePedidosDisponibles(informe);
  const informes = useInformesEscritos(informe && informesOk.data === true);

  const comentariosQ = useMiTareaComentarios(t.id, comentable);
  const agregar = useAddMiTareaComentario(t.id);

  const [titulo, setTitulo] = useState(t.titulo);
  const [detalle, setDetalle] = useState(t.descripcion ?? '');
  const [prioridad, setPrioridad] = useState<Prioridad>(t.prioridad);
  const [fecha, setFecha] = useState(t.fecha_limite ?? '');
  const [para, setPara] = useState(t.asignado_a);
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);

  // Abrir la tarea que me asignaron la deja de marcar como «nueva».
  useEffect(() => {
    if (soyReceptor && asignada && !t.visto_en) ver.mutate(t.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.id]);

  const patch = useMemo(() => {
    const p: UserTaskPatch = {};
    if (titulo.trim() !== t.titulo) p.titulo = titulo;
    if ((detalle.trim() || null) !== t.descripcion) p.descripcion = detalle;
    if (prioridad !== t.prioridad) p.prioridad = prioridad;
    if ((fecha || null) !== t.fecha_limite) p.fecha_limite = fecha || null;
    if (para !== t.asignado_a) p.asignado_a = para;
    return p;
  }, [titulo, detalle, prioridad, fecha, para, t]);
  const hayCambios = editor && Object.keys(patch).length > 0;

  async function guardar() {
    const e = validarTarea({ titulo, descripcion: detalle, fecha_limite: fecha || null }) ?? (informe && !fecha ? 'Un informe pedido necesita fecha.' : null);
    setError(e);
    if (e) return;
    try {
      await update.mutateAsync({ id: t.id, patch });
      notify('Cambios guardados.', 'success');
    } catch {
      /* el aviso de error ya lo muestra el hook */
    }
  }

  function descartar() {
    setTitulo(t.titulo);
    setDetalle(t.descripcion ?? '');
    setPrioridad(t.prioridad);
    setFecha(t.fecha_limite ?? '');
    setPara(t.asignado_a);
    setError(null);
  }

  const quienAsigno = nombreDe(perfiles, t.creado_por);
  const quienRecibe = nombreDe(perfiles, t.asignado_a);
  const puedeReasignar = !!profile && isCeo(profile) && asignada && !informe;
  const opcionesPersona = perfiles.filter((p) => (p.activo && p.id !== profile?.id) || p.id === t.asignado_a);

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        eyebrow={informe ? 'Informe pedido' : asignada ? 'Tarea asignada' : 'Tarea personal'}
        title={t.titulo}
        footer={
          <>
            {eliminable && (
              <Button variant="ghost" className="mr-auto text-danger hover:!bg-danger/10 hover:!text-danger" onClick={() => setConfirmar(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            )}
            {hayCambios ? (
              <>
                <Button variant="ghost" onClick={descartar}>
                  Descartar
                </Button>
                <Button loading={update.isPending} onClick={() => void guardar()}>
                  Guardar cambios
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={onClose}>
                Cerrar
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-6">
          <section className="space-y-3">
            <p className="eyebrow">Estado</p>
            {informe ? (
              <p>
                <EstadoPedidoBadge estado={estadoDePedido(t, informes.data?.find((i) => i.task_id === t.id), diaEc(Date.now()))} />
              </p>
            ) : (
              <SelectorEstado valor={t.estado} deshabilitado={!cambiaEstado || update.isPending} onCambiar={(estado) => update.mutate({ id: t.id, patch: { estado } })} />
            )}
            {!informe && !estaAbierta(t) && t.completada_en && <p className="text-xs text-ink-muted">Completada {relativeTime(t.completada_en)}.</p>}
          </section>

          <section className="rounded-md border border-line bg-surface-base/50 px-3 py-2.5 text-[12.5px] text-ink-secondary">
            {asignada ? (
              <p className="flex items-start gap-2">
                <UserRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden />
                <span>
                  {soyReceptor ? (
                    <>
                      Te la asignó <strong className="font-medium text-ink-primary">{primerNombre(quienAsigno)}</strong> {relativeTime(t.creado_en)}.
                    </>
                  ) : (
                    <>
                      Para <strong className="font-medium text-ink-primary">{quienRecibe}</strong>, asignada por {primerNombre(quienAsigno)} {relativeTime(t.creado_en)}.{' '}
                      {t.visto_en ? `La abrió ${relativeTime(t.visto_en)}.` : 'Todavía no la ha abierto.'}
                    </>
                  )}
                </span>
              </p>
            ) : (
              <p className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden /> Tarea personal: solo tú la ves.
              </p>
            )}
          </section>

          {editor ? (
            <section className="space-y-4">
              <Input id="td-titulo" label="Título" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={TITULO_MAX} error={error ?? undefined} />
              <Textarea id="td-detalle" label="Detalle" value={detalle} onChange={(e) => setDetalle(e.target.value)} maxLength={DETALLE_MAX} rows={5} placeholder="Qué se espera, dónde entregarlo, a quién avisar…" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select id="td-prio" label="Prioridad" value={prioridad} onChange={(e) => setPrioridad(e.target.value as Prioridad)}>
                  {PRIORIDADES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORIDAD_LABEL[p]}
                    </option>
                  ))}
                </Select>
                <Input id="td-fecha" type="date" label="Fecha límite" value={fecha} onChange={(e) => setFecha(e.target.value)} />
              </div>
              {puedeReasignar && (
                <Select id="td-para" label="Asignada a" value={para} onChange={(e) => setPara(e.target.value)}>
                  {opcionesPersona.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} · {ROL_CORTO[p.rol_principal]}
                    </option>
                  ))}
                </Select>
              )}
            </section>
          ) : (
            <section className="space-y-4">
              <Field label="Detalle">
                {t.descripcion ? <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-secondary">{t.descripcion}</p> : <p className="text-ink-muted">Sin detalle.</p>}
              </Field>
              <div className="flex flex-wrap gap-x-10 gap-y-4">
                <Field label="Prioridad">
                  <PrioridadBadge prioridad={t.prioridad} />
                </Field>
                <Field label="Fecha límite">{t.fecha_limite ? <DeadlineChip iso={fechaComoIso(t.fecha_limite)} done={!estaAbierta(t)} /> : <span className="text-ink-muted">Sin fecha</span>}</Field>
              </div>
              {asignada && soyReceptor && (
                <p className="text-xs text-ink-muted">
                  Dirección General define el título, el detalle y la fecha. {informe ? 'Tú escribes el informe y lo envías.' : 'Tú cambias el estado y dejas tus comentarios.'}
                </p>
              )}
            </section>
          )}

          {informe && <InformeEnTarea tarea={t} soyReceptor={soyReceptor} esCeo={isCeo(profile)} />}

          {comentable && (
            <HiloComentarios
              comentarios={comentariosQ.data ?? []}
              cargando={comentariosQ.isLoading}
              perfiles={perfiles}
              meId={profile?.id}
              onEnviar={(texto) => agregar.mutateAsync(texto)}
              enviando={agregar.isPending}
              vacio={soyReceptor ? 'Sin comentarios. Avisa aquí cuando avances o si necesitas algo.' : 'Sin comentarios todavía.'}
            />
          )}
        </div>
      </Drawer>

      <ConfirmModal
        open={confirmar}
        title="Eliminar tarea"
        message={asignada ? `Se eliminará «${t.titulo}» para ${quienRecibe}, con sus comentarios${informe ? ' y lo que haya escrito' : ''}. No se puede deshacer.` : `Se eliminará «${t.titulo}». No se puede deshacer.`}
        loading={borrar.isPending}
        onClose={() => setConfirmar(false)}
        onConfirm={async () => {
          try {
            await borrar.mutateAsync(t.id);
            setConfirmar(false);
            onClose();
          } catch {
            /* el aviso de error ya lo muestra el hook */
          }
        }}
      />
    </>
  );
}
