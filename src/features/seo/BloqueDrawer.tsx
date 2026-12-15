import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CheckCircle2, Copy, ExternalLink, Lock, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Drawer, Input, Textarea } from '@/components/ui';
import { ChecklistTarea } from '@/features/diseno/Checklist';
import { Comments } from '@/features/diseno/TaskDrawer';
import { useAuth } from '@/hooks/useAuth';
import { useComments, useProfiles } from '@/hooks/useHub';
import { useLeerAvisosDe } from '@/hooks/useNotificaciones';
import { useActualizarSeoBloque, useBorrarSeoBloque, useCrearSeoBloque, useGuardarPasos, usePublicarSeo, useRetirarSeo } from '@/hooks/useSeo';
import { fmtDate, fmtTime, fmtWeekdayLong } from '@/lib/format';
import { ESTADO_TAREA_SISTEMAS_LABEL } from '@/lib/labels';
import {
  agregarPalabras,
  bloqueCongelado,
  cambia,
  camposPublicados,
  estadoDelBloque,
  ESTADO_BLOQUE_LABEL,
  limiteDeGoogle,
  LIMITE_COMENTARIO,
  LIMITE_DONDE,
  LIMITE_ENLACES,
  LIMITE_PASO,
  LIMITE_PASOS,
  LIMITE_TEXTO,
  nombreDePagina,
  nuevoCampoId,
  PAGINAS_WEB,
  puedeRetirar,
  ROL_CAMPO_LABEL,
  rutaValida,
  sanearCampos,
  sanearDetalles,
  siguienteOrden,
  tieneContenido,
  validarBloque,
  WEB_PUBLICA,
} from '@/lib/seo';
import { safeUrl } from '@/lib/url';
import { notify } from '@/store/uiStore';
import { SEO_ROLES_CAMPO } from '@/types/domain';
import type { SeoBloque, SeoCampo, SeoDetalles, SeoEnlace, SeoRol, Task } from '@/types/domain';
import { ChipBloque, SelectorTrabajos } from './parts';

interface Borrador {
  nombre: string;
  pagina: string;
  campos: SeoCampo[];
  comentario: string;
  detalles: SeoDetalles;
}

const aBorrador = (b: SeoBloque): Borrador => ({ nombre: b.nombre, pagina: b.pagina, campos: b.campos, comentario: b.comentario, detalles: b.detalles });

/** Lo que se guardaría: sirve para saber si hay algo sin guardar. */
const limpiar = (b: Borrador): Borrador => ({
  nombre: b.nombre.trim(),
  pagina: b.pagina,
  campos: sanearCampos(b.campos),
  comentario: b.comentario.trim(),
  detalles: sanearDetalles(b.detalles),
});
const firma = (b: Borrador) => JSON.stringify(limpiar(b));

/** Los textos que más se añaden, a un clic. */
const ATAJOS: SeoRol[] = ['META_TITULO', 'META_DESCRIPCION', 'TITULO', 'PARRAFO', 'BOTON', 'ALT', 'URL'];

interface BloqueDrawerProps {
  bloque: SeoBloque | null;
  /** La tarea de Sistemas con la que se envió (si está enviado). */
  tarea: Task | null;
  bloques: SeoBloque[];
  onClose: () => void;
  onEnviar: (bloque: SeoBloque) => void;
  onAbrir: (id: string) => void;
}

export function BloqueDrawer({ bloque, tarea, bloques, onClose, onEnviar, onAbrir }: BloqueDrawerProps) {
  const { can, profile } = useAuth();
  const { data: profiles = [] } = useProfiles();
  const comentarios = useComments(tarea?.id ?? null);
  const actualizar = useActualizarSeoBloque();
  const guardarPasos = useGuardarPasos();
  const crear = useCrearSeoBloque();
  const borrar = useBorrarSeoBloque();
  const retirar = useRetirarSeo();
  const publicar = usePublicarSeo();
  useLeerAvisosDe(tarea?.id); // lo que la campana avisaba de esta tarea ya se está viendo

  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [corregir, setCorregir] = useState(false);
  const [confirmar, setConfirmar] = useState<'borrar' | 'descartar' | 'hecho' | null>(null);

  // Se recarga al abrir otro trabajo o cuando el servidor cambió su contenido. Marcar un paso no borra lo que se esté escribiendo.
  const firmaServidor = bloque ? firma(aBorrador(bloque)) : '';
  useEffect(() => {
    setBorrador(bloque ? aBorrador(bloque) : null);
  }, [bloque?.id, firmaServidor]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setCorregir(false);
  }, [bloque?.id]);

  const enviado = !!bloque?.task_id;
  const congelado = !!bloque && bloqueCongelado(bloque, tarea);
  const estado = bloque ? estadoDelBloque(bloque, tarea) : 'SIN_CAMBIOS';
  const esSeccion = bloque?.origen === 'WEB';
  const archivado = !!bloque && !esSeccion && estado === 'HECHO';
  // Con un envío sin cerrar (aunque Sistemas ya lo haya aplicado) no se cambia: primero se marca como hecho.
  const puedeEditar = can('SEO', 'editar') && !enviado && !archivado;
  const sucio = !!bloque && !!borrador && firma(borrador) !== firmaServidor;
  const error = bloque && borrador ? validarBloque({ ...limpiar(borrador), pasos: bloque.pasos }) : null;
  const responsable = profiles.find((p) => p.id === tarea?.asignado_a);
  const motivoNoRetirar = enviado ? puedeRetirar(tarea, comentarios.data?.length ?? 0) : null;
  const conContenido = !!bloque && !!borrador && tieneContenido({ ...limpiar(borrador), pasos: bloque.pasos });
  // Al solo leer, una fila que nadie llenó no dice nada.
  const textos = borrador?.campos.filter((c) => puedeEditar || c.actual || c.nuevo) ?? [];

  const cambiar = (patch: Partial<Borrador>) => setBorrador((b) => b && { ...b, ...patch });
  const cambiarDetalles = (patch: Partial<SeoDetalles>) => setBorrador((b) => b && { ...b, detalles: { ...b.detalles, ...patch } });
  const cambiarCampo = (id: string, patch: Partial<SeoCampo>) =>
    setBorrador((b) => b && { ...b, campos: b.campos.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const agregarCampo = (rol: SeoRol) => setBorrador((b) => b && { ...b, campos: [...b.campos, { id: nuevoCampoId(b.campos), rol, actual: '', nuevo: null }] });

  async function guardar(): Promise<SeoBloque | null> {
    if (!bloque || !borrador) return null;
    if (error) {
      notify(error, 'error');
      return null;
    }
    if (!sucio) return bloque;
    try {
      return await actualizar.mutateAsync({ id: bloque.id, patch: limpiar(borrador) });
    } catch {
      return null; // el aviso lo muestra la mutación
    }
  }

  async function guardarYEnviar() {
    const b = await guardar();
    if (b) onEnviar(b);
  }

  async function guardarYMarcar() {
    const b = await guardar();
    if (b) setConfirmar('hecho');
  }

  async function seguirEnUnoNuevo() {
    if (!bloque) return;
    try {
      const b = await crear.mutateAsync({
        pagina: bloque.pagina,
        nombre: `${bloque.nombre} (continuación)`.slice(0, 120),
        tipo: bloque.tipo,
        orden: siguienteOrden(bloques, bloque.pagina),
        campos: camposPublicados(bloque.campos),
        comentario: bloque.comentario,
        detalles: bloque.detalles,
        pasos: [],
      });
      onAbrir(b.id);
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  const marcarHecho = () => {
    if (!bloque) return;
    publicar.mutate(bloque.id, {
      onSuccess: () => notify(esSeccion ? 'Listo: el texto nuevo ya es el actual.' : 'Marcado como hecho.', 'success'),
      onSettled: () => setConfirmar(null),
    });
  };

  const cerrar = () => (sucio ? setConfirmar('descartar') : onClose());

  return (
    <>
      <Drawer
        open={!!bloque}
        onClose={cerrar}
        width="max-w-[820px]"
        eyebrow={bloque ? `${esSeccion ? 'Sección de la web' : 'Plan SEO'} · ${nombreDePagina(bloque.pagina)}` : undefined}
        title={bloque?.nombre}
        footer={
          bloque && (
            <>
              <Button variant="ghost" onClick={cerrar}>
                Cerrar
              </Button>
              {puedeEditar && (
                <>
                  <Button variant="secondary" loading={actualizar.isPending} disabled={!sucio} onClick={() => void guardar()}>
                    Guardar
                  </Button>
                  <Button disabled={!conContenido || actualizar.isPending} onClick={() => void guardarYEnviar()} title={conContenido ? undefined : 'Escribe primero qué se va a hacer'}>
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
              <ChipBloque estado={estado} seccion={esSeccion} />
              <a href={`${WEB_PUBLICA}${bloque.pagina}`} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
                <ExternalLink className="h-3 w-3" aria-hidden /> Ver la página real
              </a>
            </div>

            {enviado && (
              <section className="space-y-3 rounded-lg border border-accent/30 bg-accent/[0.06] p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-ink-primary">
                  {tarea?.estado === 'APROBADO' ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Lock className="h-4 w-4 text-accent-text" />}
                  {tarea?.estado === 'APROBADO' ? 'Sistemas lo marcó como hecho' : ESTADO_BLOQUE_LABEL[estado]}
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
                    <p className="min-w-0 flex-1 text-xs text-ink-muted">Revisa la web y, si ya se ve como lo pediste, márcalo como hecho. Si no, coméntalo abajo para que lo corrijan.</p>
                    {can('SEO', 'editar') && (
                      <Button size="sm" loading={publicar.isPending} onClick={marcarHecho}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Marcar como hecho
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="min-w-0 flex-1 text-xs text-ink-muted">
                      {motivoNoRetirar ?? 'Queda bloqueado mientras Sistemas trabaja (los pasos sí se pueden marcar). Si todavía no empezaron, puedes retirarlo y corregirlo.'}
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

            {archivado && (
              <section className="flex flex-wrap items-center gap-3 rounded-lg border border-success/30 bg-success/[0.07] p-4">
                <p className="min-w-0 flex-1 text-[13px] text-ink-primary">
                  Hecho el {bloque.publicado_en ? fmtDate(bloque.publicado_en) : ''}. Queda como historial, con todo lo que se anotó.
                </p>
                {can('SEO', 'crear') && (
                  <Button size="sm" variant="secondary" loading={crear.isPending} onClick={() => void seguirEnUnoNuevo()}>
                    <Copy className="h-3.5 w-3.5" /> Seguir en un trabajo nuevo
                  </Button>
                )}
              </section>
            )}

            {esSeccion && !enviado && bloque.publicado_en && <p className="text-xs text-ink-muted">Último cambio hecho el {fmtDate(bloque.publicado_en)}.</p>}

            <section className="space-y-3">
              <h3 className="eyebrow">Qué se va a hacer</h3>
              {puedeEditar ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
                    <Input id="seo-nombre" label="Título" value={borrador.nombre} maxLength={120} onChange={(e) => cambiar({ nombre: e.target.value })} />
                    <Input
                      id="seo-pagina"
                      label="Página"
                      list="seo-paginas-cajon"
                      value={borrador.pagina}
                      maxLength={120}
                      onChange={(e) => cambiar({ pagina: e.target.value.trim().toLowerCase() })}
                      error={rutaValida(borrador.pagina) ? undefined : 'Empieza con «/».'}
                    />
                    <datalist id="seo-paginas-cajon">
                      {PAGINAS_WEB.map((p) => (
                        <option key={p.ruta} value={p.ruta}>
                          {p.nombre}
                        </option>
                      ))}
                    </datalist>
                  </div>
                  <SelectorTrabajos valor={borrador.detalles.trabajos} onChange={(trabajos) => cambiarDetalles({ trabajos })} />
                </>
              ) : (
                <SelectorTrabajos valor={borrador.detalles.trabajos} onChange={() => {}} disabled />
              )}
            </section>

            <section className="space-y-2">
              <h3 className="eyebrow">Explicación</h3>
              {puedeEditar ? (
                <Textarea
                  id="seo-comentario"
                  aria-label="Explicación"
                  rows={8}
                  maxLength={LIMITE_COMENTARIO}
                  value={borrador.comentario}
                  placeholder={'Todo lo que hay que hacer y por qué. Por ejemplo:\n– qué buscan los clientes y en qué puesto salimos hoy\n– qué hay que cambiar en la página\n– qué se le pide a Sistemas y a Diseño'}
                  onChange={(e) => cambiar({ comentario: e.target.value })}
                />
              ) : (
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink-secondary">{bloque.comentario || 'Sin explicación.'}</p>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="eyebrow">Textos: cómo está y cómo debe quedar</h3>
                {puedeEditar && esSeccion && (
                  <button type="button" onClick={() => setCorregir((v) => !v)} aria-pressed={corregir} className="text-xs font-medium text-accent-text hover:underline">
                    {corregir ? 'Listo' : '¿La web dice otra cosa? Corregir lo actual'}
                  </button>
                )}
              </div>

              {textos.length === 0 && <p className="text-[13px] text-ink-muted">{puedeEditar ? 'Si el trabajo cambia textos, añádelos aquí.' : 'No cambia textos.'}</p>}

              <ul className="space-y-2">
                {textos.map((c) => (
                  <TextoFila
                    key={c.id}
                    campo={c}
                    puedeEditar={puedeEditar}
                    actualEditable={puedeEditar && (!esSeccion || corregir || !c.actual)}
                    onChange={(patch) => cambiarCampo(c.id, patch)}
                    onQuitar={() => cambiar({ campos: borrador.campos.filter((x) => x.id !== c.id) })}
                  />
                ))}
              </ul>

              {puedeEditar && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-ink-muted">Añadir:</span>
                  {ATAJOS.map((rol) => (
                    <button
                      key={rol}
                      type="button"
                      onClick={() => agregarCampo(rol)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-[12px] text-ink-secondary transition-colors hover:border-accent/50 hover:text-ink-primary"
                    >
                      <Plus className="h-3 w-3" aria-hidden /> {ROL_CAMPO_LABEL[rol]}
                    </button>
                  ))}
                </div>
              )}
            </section>

            <Palabras valor={borrador.detalles.palabras} puedeEditar={puedeEditar} onChange={(palabras) => cambiarDetalles({ palabras })} />

            {(!archivado || bloque.pasos.length > 0) && (
              <ChecklistTarea
                titulo="Pasos"
                items={bloque.pasos}
                maxItems={LIMITE_PASOS}
                maxTexto={LIMITE_PASO}
                conEstandar={false}
                readOnly={!can('SEO', 'editar') || archivado}
                onChange={(pasos) => guardarPasos.mutate({ id: bloque.id, pasos })}
              />
            )}

            <Enlaces valor={borrador.detalles.enlaces} puedeEditar={puedeEditar} onChange={(enlaces) => cambiarDetalles({ enlaces })} />

            {puedeEditar && error && <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

            {puedeEditar && conContenido && (
              <p className="text-xs text-ink-muted">
                ¿No necesita a Sistemas, o la web ya lo muestra?{' '}
                <button type="button" onClick={() => void guardarYMarcar()} className="font-medium text-accent-text hover:underline">
                  Marcar como hecho
                </button>
              </p>
            )}

            {tarea && <Comments taskId={tarea.id} meId={profile?.id} placeholder="Comenta con Sistemas sobre este cambio…" />}

            {can('SEO', 'eliminar') && !congelado && (
              <button type="button" onClick={() => setConfirmar('borrar')} className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-danger">
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> {esSeccion ? 'Eliminar esta sección' : 'Eliminar este trabajo'}
              </button>
            )}
          </div>
        )}
      </Drawer>

      <ConfirmModal
        open={confirmar === 'borrar'}
        title={esSeccion ? 'Eliminar sección' : 'Eliminar trabajo'}
        message={`«${bloque?.nombre ?? ''}» se borrará con todo lo anotado. La web no cambia.`}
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
        message="Lo que escribiste no se ha guardado."
        confirmLabel="Descartar"
        onClose={() => setConfirmar(null)}
        onConfirm={() => {
          setConfirmar(null);
          onClose();
        }}
      />
      <ConfirmModal
        open={confirmar === 'hecho'}
        title="Marcar como hecho"
        message={
          esSeccion
            ? 'Los textos nuevos pasan a ser los actuales de esta sección, y se borran la explicación, las palabras y los pasos. Úsalo solo si la web ya los muestra.'
            : 'Quedará en «Hechos» como historial, con todo lo que anotaste. No se envía a Sistemas.'
        }
        confirmLabel="Marcar como hecho"
        variant="primary"
        loading={publicar.isPending}
        onClose={() => setConfirmar(null)}
        onConfirm={marcarHecho}
      />
    </>
  );
}

interface TextoFilaProps {
  campo: SeoCampo;
  puedeEditar: boolean;
  actualEditable: boolean;
  onChange: (patch: Partial<SeoCampo>) => void;
  onQuitar: () => void;
}

function TextoFila({ campo: c, puedeEditar, actualEditable, onChange, onQuitar }: TextoFilaProps) {
  const max = limiteDeGoogle(c.rol);
  const largo = (c.nuevo ?? c.actual).length;
  const filas = c.rol === 'PARRAFO' || c.rol === 'META_DESCRIPCION' || c.rol === 'TARJETA_TEXTO' ? 3 : 2;
  const control = 'glass-input h-8 rounded-md px-2.5 text-[12.5px] text-ink-primary outline-none placeholder:text-ink-muted';

  return (
    <li className="rounded-lg border border-line bg-surface-base/50 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {puedeEditar ? (
          <>
            <input
              aria-label="En qué parte va"
              value={c.donde ?? ''}
              maxLength={LIMITE_DONDE}
              placeholder="En qué parte va (ej. portada)"
              onChange={(e) => onChange({ donde: e.target.value })}
              className={`${control} min-w-0 flex-1 basis-40`}
            />
            <select aria-label="Qué es" value={c.rol} onChange={(e) => onChange({ rol: e.target.value as SeoRol })} className={`${control} max-w-full`}>
              {SEO_ROLES_CAMPO.map((r) => (
                <option key={r} value={r}>
                  {ROL_CAMPO_LABEL[r]}
                </option>
              ))}
            </select>
          </>
        ) : (
          <span className="eyebrow">
            {c.donde ? `${c.donde} · ` : ''}
            {ROL_CAMPO_LABEL[c.rol]}
          </span>
        )}
        {cambia(c) && <span className="rounded-sm border border-warning/40 bg-warning/10 px-1.5 text-[10.5px] text-warning">Cambia</span>}
        {actualEditable && (
          <button type="button" onClick={onQuitar} className="ml-auto rounded p-1 text-ink-muted hover:text-danger" aria-label={`Quitar ${ROL_CAMPO_LABEL[c.rol]}`} title="Quitar">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {actualEditable ? (
          <Textarea id={`a-${c.id}`} label="Ahora en la web" rows={filas} maxLength={LIMITE_TEXTO} value={c.actual} placeholder="Si ya hay un texto, pégalo aquí" onChange={(e) => onChange({ actual: e.target.value })} />
        ) : (
          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-secondary">Ahora en la web</p>
            <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink-muted">{c.actual || '(no existe todavía)'}</p>
          </div>
        )}
        {puedeEditar ? (
          <Textarea
            id={`n-${c.id}`}
            label="Cómo debe quedar"
            rows={filas}
            maxLength={LIMITE_TEXTO}
            value={c.nuevo ?? ''}
            placeholder={c.actual ? 'Déjalo vacío si no cambia' : ''}
            onChange={(e) => onChange({ nuevo: e.target.value || null })}
          />
        ) : (
          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-secondary">Cómo debe quedar</p>
            <p className={`whitespace-pre-wrap break-words text-[13px] leading-relaxed ${cambia(c) ? 'text-ink-primary' : 'text-ink-muted'}`}>{c.nuevo ?? 'No cambia'}</p>
          </div>
        )}
      </div>

      {max !== null && (
        <p className={`num mt-1.5 text-right text-[11px] ${largo > max ? 'text-danger' : 'text-ink-muted'}`}>
          {largo} de {max} caracteres{largo > max ? ' · Google lo cortará' : ''}
        </p>
      )}
    </li>
  );
}

function Palabras({ valor, puedeEditar, onChange }: { valor: string[]; puedeEditar: boolean; onChange: (v: string[]) => void }) {
  const [texto, setTexto] = useState('');
  const agregar = () => {
    if (!texto.trim()) return;
    onChange(agregarPalabras(valor, texto));
    setTexto('');
  };

  return (
    <section className="space-y-2">
      <h3 className="eyebrow">Palabras clave</h3>
      {valor.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {valor.map((p) => (
            <li key={p} className="inline-flex items-center gap-1.5 rounded-md border border-line bg-veil/[0.04] py-1 pl-2.5 pr-1.5 text-[12.5px] text-ink-primary">
              {p}
              {puedeEditar && (
                <button type="button" onClick={() => onChange(valor.filter((x) => x !== p))} className="rounded p-0.5 text-ink-muted hover:text-danger" aria-label={`Quitar «${p}»`}>
                  <X className="h-3 w-3" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {puedeEditar ? (
        <input
          aria-label="Nueva palabra clave"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={agregar}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            agregar();
          }}
          placeholder="Escribe y pulsa Enter (o varias separadas por comas)"
          className="glass-input h-9 w-full rounded-md px-2.5 text-[13px] text-ink-primary outline-none placeholder:text-ink-muted"
        />
      ) : (
        valor.length === 0 && <p className="text-[13px] text-ink-muted">Ninguna.</p>
      )}
    </section>
  );
}

function Enlaces({ valor, puedeEditar, onChange }: { valor: SeoEnlace[]; puedeEditar: boolean; onChange: (v: SeoEnlace[]) => void }) {
  const cambiar = (i: number, patch: Partial<SeoEnlace>) => onChange(valor.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const control = 'glass-input h-9 min-w-0 rounded-md px-2.5 text-[13px] text-ink-primary outline-none placeholder:text-ink-muted';

  return (
    <section className="space-y-2">
      <h3 className="eyebrow">Enlaces y referencias</h3>
      {valor.length === 0 && !puedeEditar && <p className="text-[13px] text-ink-muted">Ninguno.</p>}
      <ul className="space-y-2">
        {valor.map((e, i) => {
          const url = safeUrl(e.url);
          const abrir = url && (
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-accent-text hover:underline">
              <ExternalLink className="h-3 w-3" aria-hidden /> Abrir
            </a>
          );
          return puedeEditar ? (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <input aria-label="Nombre del enlace" value={e.titulo} maxLength={120} placeholder="Nombre" onChange={(ev) => cambiar(i, { titulo: ev.target.value })} className={`${control} w-full sm:w-48`} />
              <input aria-label="Dirección del enlace" value={e.url} maxLength={600} placeholder="https://…" inputMode="url" onChange={(ev) => cambiar(i, { url: ev.target.value })} className={`${control} flex-1`} />
              {abrir}
              <button type="button" onClick={() => onChange(valor.filter((_, j) => j !== i))} className="rounded p-1 text-ink-muted hover:text-danger" aria-label="Quitar enlace">
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ) : (
            <li key={i} className="flex flex-wrap items-center gap-3 text-[13px] text-ink-primary">
              <span className="min-w-0 break-all">{e.titulo || e.url}</span>
              {abrir}
            </li>
          );
        })}
      </ul>
      {puedeEditar && valor.length < LIMITE_ENLACES && (
        <button type="button" onClick={() => onChange([...valor, { titulo: '', url: '' }])} className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
          <Plus className="h-3 w-3" aria-hidden /> Añadir enlace
        </button>
      )}
    </section>
  );
}
