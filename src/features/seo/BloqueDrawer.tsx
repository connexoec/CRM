import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CheckCircle2, Lock, Plus, RotateCcw, Send, Trash2 } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Drawer, Input, Select, Tabs, Textarea } from '@/components/ui';
import { Comments } from '@/features/diseno/TaskDrawer';
import { useAuth } from '@/hooks/useAuth';
import { useComments, useProfiles } from '@/hooks/useHub';
import { useLeerAvisosDe } from '@/hooks/useNotificaciones';
import { useActualizarSeoBloque, useBorrarSeoBloque, usePublicarSeo, useRetirarSeo } from '@/hooks/useSeo';
import { fmtDate, fmtTime, fmtWeekdayLong } from '@/lib/format';
import { ESTADO_TAREA_SISTEMAS_LABEL } from '@/lib/labels';
import {
  bloqueCongelado,
  cambia,
  ESTADO_BLOQUE_LABEL,
  estadoDelBloque,
  limiteDeGoogle,
  LIMITE_COMENTARIO,
  LIMITE_TEXTO,
  nuevoCampoId,
  PAGINAS_WEB,
  puedeRetirar,
  ROL_CAMPO_LABEL,
  sanearCampos,
  TIPO_BLOQUE_LABEL,
  tieneCambios,
  validarBloque,
  WEB_PUBLICA,
} from '@/lib/seo';
import { notify } from '@/store/uiStore';
import { SEO_ROLES_CAMPO, SEO_TIPOS_BLOQUE } from '@/types/domain';
import type { SeoBloque, SeoCampo, SeoRol, SeoTipoBloque, Task } from '@/types/domain';
import { ChipBloque } from './parts';
import { VistaBloque, type ModoVista } from './VistaBloque';

interface Borrador {
  nombre: string;
  pagina: string;
  tipo: SeoTipoBloque;
  campos: SeoCampo[];
  comentario: string;
}

const aBorrador = (b: SeoBloque): Borrador => ({ nombre: b.nombre, pagina: b.pagina, tipo: b.tipo, campos: b.campos, comentario: b.comentario });

/** Lo que se guardaría: sirve para saber si hay algo sin guardar. */
const limpio = (b: Borrador) => JSON.stringify({ ...b, nombre: b.nombre.trim(), campos: sanearCampos(b.campos), comentario: b.comentario.trim() });

interface BloqueDrawerProps {
  bloque: SeoBloque | null;
  /** La tarea de Sistemas con la que se envió (si está enviado). */
  tarea: Task | null;
  onClose: () => void;
  onEnviar: (bloque: SeoBloque) => void;
}

export function BloqueDrawer({ bloque, tarea, onClose, onEnviar }: BloqueDrawerProps) {
  const { can, profile } = useAuth();
  const { data: profiles = [] } = useProfiles();
  const comentarios = useComments(tarea?.id ?? null);
  const actualizar = useActualizarSeoBloque();
  const borrar = useBorrarSeoBloque();
  const retirar = useRetirarSeo();
  const publicar = usePublicarSeo();
  useLeerAvisosDe(tarea?.id); // lo que la campana avisaba de esta tarea ya se está viendo

  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [modo, setModo] = useState<ModoVista>('cambios');
  const [corregir, setCorregir] = useState(false);
  const [nuevoRol, setNuevoRol] = useState<SeoRol>('PARRAFO');
  const [confirmar, setConfirmar] = useState<'borrar' | 'descartar' | 'publicar' | null>(null);

  // Se recarga al abrir otro bloque o cuando el servidor cambió este (guardar, publicar).
  useEffect(() => {
    setBorrador(bloque ? aBorrador(bloque) : null);
  }, [bloque?.id, bloque?.actualizado_en]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setCorregir(false);
    setModo('cambios');
  }, [bloque?.id]);

  const enviado = !!bloque?.task_id;
  const congelado = !!bloque && bloqueCongelado(bloque, tarea);
  // Con un envío sin cerrar (aunque Sistemas ya lo haya aplicado) los textos no se tocan: primero se publica.
  const puedeEditar = can('SEO', 'editar') && !enviado;
  const sucio = !!bloque && !!borrador && limpio(borrador) !== limpio(aBorrador(bloque));
  const error = borrador ? validarBloque({ ...borrador, campos: sanearCampos(borrador.campos) }) : null;
  const responsable = profiles.find((p) => p.id === tarea?.asignado_a);
  const motivoNoRetirar = enviado ? puedeRetirar(tarea, comentarios.data?.length ?? 0) : null;
  const conCambios = !!borrador && tieneCambios({ campos: sanearCampos(borrador.campos), comentario: borrador.comentario });

  const cambiarCampo = (id: string, patch: Partial<SeoCampo>) =>
    setBorrador((b) => b && { ...b, campos: b.campos.map((c) => (c.id === id ? { ...c, ...patch } : c)) });

  const agregarCampo = () =>
    setBorrador((b) => b && { ...b, campos: [...b.campos, { id: nuevoCampoId(b.campos), rol: nuevoRol, actual: '', nuevo: null }] });

  async function guardar(): Promise<SeoBloque | null> {
    if (!bloque || !borrador) return null;
    if (error) {
      notify(error, 'error');
      return null;
    }
    if (!sucio) return bloque;
    try {
      return await actualizar.mutateAsync({
        id: bloque.id,
        patch: { ...borrador, nombre: borrador.nombre.trim(), campos: sanearCampos(borrador.campos), comentario: borrador.comentario.trim() },
      });
    } catch {
      return null; // el aviso lo muestra la mutación
    }
  }

  async function guardarYEnviar() {
    const b = await guardar();
    if (b) onEnviar(b);
  }

  const cerrar = () => (sucio ? setConfirmar('descartar') : onClose());

  return (
    <>
      <Drawer
        open={!!bloque}
        onClose={cerrar}
        width="max-w-[680px]"
        eyebrow={bloque ? `Mapa de la web · ${PAGINAS_WEB.find((p) => p.ruta === bloque.pagina)?.nombre ?? bloque.pagina}` : undefined}
        title={bloque?.nombre}
        footer={
          bloque && (
            <>
              {can('SEO', 'eliminar') && !congelado && (
                <Button variant="ghost" size="sm" className="mr-auto" onClick={() => setConfirmar('borrar')}>
                  <Trash2 className="h-3.5 w-3.5" /> Eliminar
                </Button>
              )}
              <Button variant="ghost" onClick={cerrar}>
                Cerrar
              </Button>
              {puedeEditar && (
                <>
                  <Button variant="secondary" loading={actualizar.isPending} disabled={!sucio} onClick={() => void guardar()}>
                    Guardar
                  </Button>
                  <Button disabled={!conCambios || actualizar.isPending} onClick={() => void guardarYEnviar()} title={conCambios ? undefined : 'Escribe un texto nuevo o un comentario'}>
                    <Send className="h-3.5 w-3.5" /> Enviar a Sistemas
                  </Button>
                </>
              )}
            </>
          )
        }
      >
        {bloque && borrador && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <ChipBloque estado={estadoDelBloque(bloque, tarea)} />
              <span className="text-xs text-ink-muted">{TIPO_BLOQUE_LABEL[bloque.tipo]}</span>
              <a href={`${WEB_PUBLICA}${bloque.pagina}`} target="_blank" rel="noreferrer" className="ml-auto text-xs font-medium text-accent-text hover:underline">
                Ver la página real
              </a>
            </div>

            {enviado && (
              <section className="space-y-3 rounded-lg border border-accent/30 bg-accent/[0.06] p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-ink-primary">
                  {tarea?.estado === 'APROBADO' ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Lock className="h-4 w-4 text-accent-text" />}
                  {tarea?.estado === 'APROBADO' ? 'Sistemas lo marcó como hecho' : ESTADO_BLOQUE_LABEL[estadoDelBloque(bloque, tarea)]}
                </p>
                {tarea && (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-ink-secondary">
                    <span className="inline-flex items-center gap-2">
                      {responsable ? (
                        <>
                          <Avatar name={responsable.nombre} size="xs" /> {responsable.nombre}
                        </>
                      ) : (
                        'Sin responsable todavía'
                      )}
                    </span>
                    {tarea.fecha_limite && (
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                        {fmtWeekdayLong(new Date(tarea.fecha_limite))}, {fmtTime(tarea.fecha_limite)}
                      </span>
                    )}
                    <span>Estado: {ESTADO_TAREA_SISTEMAS_LABEL[tarea.estado]}</span>
                    {can('SISTEMAS', 'ver') && (
                      <Link to={`/sistemas?tab=tareas&tarea=${tarea.id}`} className="font-medium text-accent-text hover:underline">
                        Ver en Sistemas
                      </Link>
                    )}
                  </div>
                )}
                {tarea?.estado === 'APROBADO' ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="min-w-0 flex-1 text-xs text-ink-muted">
                      Revisa la web y, si ya se ve el texto nuevo, márcalo como publicado. Si no quedó como lo pediste, coméntalo abajo para que lo corrijan.
                    </p>
                    {can('SEO', 'editar') && (
                      <Button size="sm" loading={publicar.isPending} onClick={() => publicar.mutate(bloque.id, { onSuccess: () => notify('Publicado: el texto nuevo ya es el actual.', 'success') })}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Marcar como publicado
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="min-w-0 flex-1 text-xs text-ink-muted">
                      {motivoNoRetirar ?? 'Los textos quedan bloqueados mientras Sistemas trabaja. Si todavía no empezaron, puedes retirarlo y corregirlo.'}
                    </p>
                    {can('SEO', 'editar') && !motivoNoRetirar && (
                      <Button size="sm" variant="secondary" loading={retirar.isPending} onClick={() => retirar.mutate(bloque.id, { onSuccess: () => notify('Envío retirado.', 'success') })}>
                        <RotateCcw className="h-3.5 w-3.5" /> Retirar envío
                      </Button>
                    )}
                  </div>
                )}
              </section>
            )}

            {!enviado && bloque.publicado_en && (
              <p className="text-xs text-ink-muted">Último cambio publicado el {fmtDate(bloque.publicado_en)}.</p>
            )}

            <section>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="eyebrow">Vista previa</h3>
                <Tabs
                  value={modo}
                  onChange={setModo}
                  items={[
                    { value: 'actual', label: 'Como está' },
                    { value: 'cambios', label: 'Con cambios' },
                  ]}
                />
              </div>
              <div className="overflow-hidden rounded-lg border border-line-strong">
                <VistaBloque bloque={borrador} modo={modo} />
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="eyebrow">Textos</h3>
                {puedeEditar && (
                  <button type="button" onClick={() => setCorregir((v) => !v)} aria-pressed={corregir} className="text-xs font-medium text-accent-text hover:underline">
                    {corregir ? 'Listo' : '¿La web dice otra cosa? Corregir lo actual'}
                  </button>
                )}
              </div>

              {borrador.campos.map((c) => {
                const max = limiteDeGoogle(c.rol);
                const largo = (c.nuevo ?? c.actual).length;
                const esNuevo = !c.actual;
                return (
                  <div key={c.id} className="rounded-lg border border-line bg-surface-base/50 p-3">
                    <div className="mb-2 flex items-center gap-2">
                      <span className="eyebrow">
                        {ROL_CAMPO_LABEL[c.rol]}
                        {c.grupo != null ? ` · tarjeta ${c.grupo}` : ''}
                      </span>
                      {cambia(c) && <span className="rounded-sm border border-warning/40 bg-warning/10 px-1.5 text-[10.5px] text-warning">Cambia</span>}
                      {max && (
                        <span className={`num ml-auto text-[11px] ${largo > max ? 'text-danger' : 'text-ink-muted'}`}>
                          {largo}/{max}
                          {largo > max ? ' · Google lo cortará' : ''}
                        </span>
                      )}
                      {puedeEditar && (corregir || esNuevo) && (
                        <button
                          type="button"
                          onClick={() => setBorrador((b) => b && { ...b, campos: b.campos.filter((x) => x.id !== c.id) })}
                          className={`rounded p-1 text-ink-muted hover:text-danger ${max ? '' : 'ml-auto'}`}
                          aria-label={`Quitar ${ROL_CAMPO_LABEL[c.rol]}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    {corregir && puedeEditar ? (
                      <Textarea id={`a-${c.id}`} label="En la web ahora" rows={2} maxLength={LIMITE_TEXTO} value={c.actual} onChange={(e) => cambiarCampo(c.id, { actual: e.target.value })} />
                    ) : (
                      c.actual && <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink-secondary">{c.actual}</p>
                    )}
                    {puedeEditar ? (
                      <div className={c.actual ? 'mt-2' : ''}>
                        <Textarea
                          id={`n-${c.id}`}
                          label={c.actual ? 'Texto nuevo' : 'Texto (no estaba en la web)'}
                          rows={c.rol === 'PARRAFO' || c.rol === 'META_DESCRIPCION' || c.rol === 'TARJETA_TEXTO' ? 3 : 2}
                          maxLength={LIMITE_TEXTO}
                          value={c.nuevo ?? ''}
                          placeholder={c.actual ? 'Déjalo vacío si no cambia' : ''}
                          onChange={(e) => cambiarCampo(c.id, { nuevo: e.target.value || null })}
                        />
                      </div>
                    ) : (
                      cambia(c) && <p className="mt-2 whitespace-pre-wrap rounded-md border border-warning/30 bg-warning/[0.07] px-3 py-2 text-[13px] text-ink-primary">{c.nuevo}</p>
                    )}
                  </div>
                );
              })}

              {puedeEditar && (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[200px]">
                    <Select id="seo-nuevo-rol" label="Agregar un texto que no está" value={nuevoRol} onChange={(e) => setNuevoRol(e.target.value as SeoRol)}>
                      {SEO_ROLES_CAMPO.map((r) => (
                        <option key={r} value={r}>
                          {ROL_CAMPO_LABEL[r]}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button variant="secondary" onClick={agregarCampo}>
                    <Plus className="h-3.5 w-3.5" /> Agregar
                  </Button>
                </div>
              )}
            </section>

            <Textarea
              id="seo-comentario"
              label="Comentario: qué va a cambiar y por qué"
              rows={3}
              maxLength={LIMITE_COMENTARIO}
              value={borrador.comentario}
              disabled={!puedeEditar}
              placeholder="Ej. usar «cobrar con QR» en el título porque es lo que más buscan. También cambiar la foto."
              onChange={(e) => setBorrador({ ...borrador, comentario: e.target.value })}
            />

            {puedeEditar && (
              <details className="rounded-lg border border-line bg-surface-base/40 px-4 py-3">
                <summary className="cursor-pointer text-[13px] font-medium text-ink-secondary">Datos del bloque</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Input id="seo-nombre" label="Nombre" value={borrador.nombre} maxLength={120} onChange={(e) => setBorrador({ ...borrador, nombre: e.target.value })} />
                  <Input id="seo-pagina" label="Página (ruta)" value={borrador.pagina} maxLength={120} onChange={(e) => setBorrador({ ...borrador, pagina: e.target.value.trim().toLowerCase() })} />
                  <Select id="seo-tipo" label="Tipo de bloque" value={borrador.tipo} onChange={(e) => setBorrador({ ...borrador, tipo: e.target.value as SeoTipoBloque })}>
                    {SEO_TIPOS_BLOQUE.map((t) => (
                      <option key={t} value={t}>
                        {TIPO_BLOQUE_LABEL[t]}
                      </option>
                    ))}
                  </Select>
                </div>
              </details>
            )}

            {puedeEditar && error && <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

            {puedeEditar && !enviado && tieneCambios(bloque) && !sucio && (
              <button type="button" onClick={() => setConfirmar('publicar')} className="text-xs font-medium text-ink-muted hover:text-ink-secondary hover:underline">
                Estos textos ya están en la web: marcarlos como publicados sin enviarlos
              </button>
            )}

            {tarea && <Comments taskId={tarea.id} meId={profile?.id} placeholder="Comenta con Sistemas sobre este cambio…" />}
          </div>
        )}
      </Drawer>

      <ConfirmModal
        open={confirmar === 'borrar'}
        title="Eliminar bloque"
        message={`«${bloque?.nombre ?? ''}» saldrá del mapa de la web con sus textos y comentarios. La web no cambia.`}
        loading={borrar.isPending}
        onClose={() => setConfirmar(null)}
        onConfirm={async () => {
          if (!bloque) return;
          try {
            await borrar.mutateAsync(bloque.id);
            setConfirmar(null);
            onClose();
          } catch {
            setConfirmar(null);
          }
        }}
      />
      <ConfirmModal
        open={confirmar === 'descartar'}
        title="Salir sin guardar"
        message="Lo que escribiste en este bloque no se ha guardado."
        confirmLabel="Descartar"
        onClose={() => setConfirmar(null)}
        onConfirm={() => {
          setConfirmar(null);
          onClose();
        }}
      />
      <ConfirmModal
        open={confirmar === 'publicar'}
        title="Marcar como publicado"
        message="Los textos nuevos pasarán a ser los actuales y el comentario se borrará. Úsalo solo si la web ya los muestra."
        confirmLabel="Marcar como publicado"
        variant="primary"
        loading={publicar.isPending}
        onClose={() => setConfirmar(null)}
        onConfirm={() => {
          if (!bloque) return;
          publicar.mutate(bloque.id, { onSettled: () => setConfirmar(null) });
        }}
      />
    </>
  );
}
