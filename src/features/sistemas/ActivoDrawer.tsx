import { useEffect, useMemo, useState } from 'react';
import { Archive, ArchiveRestore, ExternalLink, KeyRound, ListPlus, Pencil, Trash2 } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Drawer, Select, Textarea } from '@/components/ui';
import { Field } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useDeleteSysApp, useRotateSysAppToken, useUpdateSysApp } from '@/hooks/useHub';
import { fmtDate, relativeTime } from '@/lib/format';
import { CATEGORIA_SISTEMAS_LABEL, ENTORNO_LABEL, ESTADO_ACTIVO_LABEL, ESTADO_TAREA_SISTEMAS_LABEL, TIPO_ACTIVO_LABEL, VENCIMIENTO_LABEL } from '@/lib/labels';
import { saludActivo, tareaHecha } from '@/lib/sistemas';
import { hostOf, safeUrl } from '@/lib/url';
import { ESTADOS_ACTIVO } from '@/types/domain';
import type { EstadoActivo, Profile, SysApp, SysError, Task } from '@/types/domain';
import { CriticidadBadge, EstadoActivoBadge, NivelErrorBadge, SaludChip, TipoActivoChip, VenceChip } from './parts';
import { TokenModal } from './TokenModal';

interface ActivoDrawerProps {
  app: SysApp | null;
  errores: SysError[];
  tareas: Task[];
  profiles: Profile[];
  onClose: () => void;
  onEditar: (app: SysApp) => void;
  onNuevaTarea: (app: SysApp) => void;
  onAbrirError: (id: string) => void;
  onAbrirTarea: (id: string) => void;
}

export function ActivoDrawer({ app, errores, tareas, profiles, onClose, onEditar, onNuevaTarea, onAbrirError, onAbrirTarea }: ActivoDrawerProps) {
  const { can } = useAuth();
  const canEdit = can('SISTEMAS', 'editar');
  const canCreate = can('SISTEMAS', 'crear');
  const canDelete = can('SISTEMAS', 'eliminar');
  const update = useUpdateSysApp();
  const remove = useDeleteSysApp();
  const rotate = useRotateSysAppToken();

  const [estado, setEstado] = useState<EstadoActivo>('OPERATIVO');
  const [nota, setNota] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const [confirmToken, setConfirmToken] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  // El formulario de estado arranca siempre en lo vigente de la aplicación abierta.
  useEffect(() => {
    setEstado(app?.estado ?? 'OPERATIVO');
    setNota(app?.estado_nota ?? '');
  }, [app?.id, app?.estado, app?.estado_nota]);

  const salud = useMemo(() => (app ? saludActivo(app, errores) : null), [app, errores]);
  const propios = useMemo(
    () => (app ? errores.filter((e) => e.app_id === app.id).sort((a, b) => b.ultima_vez.localeCompare(a.ultima_vez)) : []),
    [app, errores],
  );
  const relacionadas = useMemo(
    () =>
      app
        ? tareas
            .filter((t) => t.metadata_json.activo_id === app.id)
            .sort((a, b) => Number(tareaHecha(a)) - Number(tareaHecha(b)) || (a.fecha_limite ?? '9').localeCompare(b.fecha_limite ?? '9'))
        : [],
    [app, tareas],
  );
  const responsable = profiles.find((p) => p.id === app?.responsable_id);
  const enlace = app?.url ? safeUrl(app.url) : null;
  const estadoCambiado = !!app && (estado !== app.estado || (estado !== 'OPERATIVO' && nota.trim() !== (app.estado_nota ?? '')));

  async function guardarEstado() {
    if (!app) return;
    await update.mutateAsync({ id: app.id, patch: { estado, estado_nota: estado === 'OPERATIVO' ? null : nota.trim() || null } }).catch(() => undefined);
  }

  async function generarToken() {
    if (!app) return;
    setConfirmToken(false);
    try {
      setToken(await rotate.mutateAsync(app.id));
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <>
      <Drawer
        open={!!app}
        onClose={onClose}
        eyebrow={app ? `${TIPO_ACTIVO_LABEL[app.tipo]} · ${ENTORNO_LABEL[app.entorno]}` : undefined}
        title={app?.nombre}
        width="max-w-[620px]"
        footer={
          app && (
            <>
              {canDelete && (
                <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmDel(true)}>
                  <Trash2 className="h-3.5 w-3.5" /> Eliminar
                </Button>
              )}
              {canEdit && (
                <Button variant="ghost" size="sm" loading={update.isPending && !estadoCambiado} onClick={() => void update.mutateAsync({ id: app.id, patch: { archivada: !app.archivada } }).catch(() => undefined)}>
                  {app.archivada ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                  {app.archivada ? 'Desarchivar' : 'Archivar'}
                </Button>
              )}
              <Button variant="ghost" onClick={onClose}>
                Cerrar
              </Button>
              {canEdit && (
                <Button onClick={() => onEditar(app)}>
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </Button>
              )}
            </>
          )
        }
      >
        {app && salud && (
          <div className="space-y-7">
            <div className="flex flex-wrap items-center gap-2">
              <SaludChip salud={salud} />
              <EstadoActivoBadge estado={app.estado} />
              <CriticidadBadge criticidad={app.criticidad} />
              <TipoActivoChip tipo={app.tipo} />
              {app.archivada && <span className="rounded-sm border border-line px-2 py-0.5 text-[11px] text-ink-muted">Archivada</span>}
            </div>

            {salud.motivo && <p className="-mt-3 text-[12.5px] leading-snug text-ink-secondary">{salud.motivo}</p>}
            {app.descripcion && <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-secondary">{app.descripcion}</p>}

            <div className="grid grid-cols-2 gap-4 rounded-lg border border-line bg-surface-base/50 p-4 sm:grid-cols-3">
              <Field label="Responsable">
                {responsable ? (
                  <span className="inline-flex items-center gap-2">
                    <Avatar name={responsable.nombre} size="xs" /> {responsable.nombre}
                  </span>
                ) : (
                  'Sin asignar'
                )}
              </Field>
              <Field label="Proveedor">{app.proveedor ?? '—'}</Field>
              <Field label="Tecnología">{app.stack ?? '—'}</Field>
              <Field label="Versión">{app.version ?? '—'}</Field>
              <Field label="Último reporte">{app.ultimo_reporte ? relativeTime(app.ultimo_reporte) : 'Nunca'}</Field>
              <Field label="En este estado desde">
                <span className="num">{fmtDate(app.estado_desde)}</span>
              </Field>
              {app.vence_en && (
                <div className="col-span-2 sm:col-span-3">
                  <Field label={VENCIMIENTO_LABEL[app.tipo]}>
                    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="num">{fmtDate(app.vence_en)}</span>
                      <VenceChip app={app} />
                    </span>
                  </Field>
                </div>
              )}
              {enlace && (
                <div className="col-span-2 sm:col-span-3">
                  <Field label="Dirección">
                    <a href={enlace} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 text-accent-text hover:underline">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden /> {hostOf(enlace)}
                    </a>
                  </Field>
                </div>
              )}
            </div>

            {app.nota && (
              <section>
                <p className="eyebrow mb-2">Notas internas</p>
                <p className="whitespace-pre-wrap rounded-md border border-line bg-surface-base/50 px-3 py-2.5 text-[13px] leading-relaxed text-ink-secondary">{app.nota}</p>
              </section>
            )}

            {/* Estado */}
            <section>
              <p className="eyebrow mb-2">Estado del servicio</p>
              {canEdit ? (
                <div className="space-y-2.5">
                  <Select aria-label="Estado del servicio" value={estado} onChange={(e) => setEstado(e.target.value as EstadoActivo)}>
                    {ESTADOS_ACTIVO.map((s) => (
                      <option key={s} value={s}>
                        {ESTADO_ACTIVO_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                  {estado !== 'OPERATIVO' && (
                    <Textarea
                      aria-label="Qué pasa"
                      value={nota}
                      onChange={(e) => setNota(e.target.value)}
                      rows={2}
                      placeholder="Qué pasa y qué se espera (se ve en las alertas y en el Resumen)…"
                    />
                  )}
                  <div className="flex justify-end">
                    <Button size="sm" variant="secondary" disabled={!estadoCambiado} loading={update.isPending && estadoCambiado} onClick={() => void guardarEstado()}>
                      Guardar estado
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-ink-muted">Tu rol puede consultar el estado, pero no cambiarlo.</p>
              )}
            </section>

            {/* Conexión de errores */}
            <section>
              <p className="eyebrow mb-2">Reporte automático de errores</p>
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface-base/50 px-3.5 py-3">
                <KeyRound className="h-4 w-4 shrink-0 text-accent-text" aria-hidden />
                <div className="min-w-0 flex-1 text-[12.5px] leading-snug">
                  {app.token_prefijo ? (
                    <>
                      <p className="text-ink-primary">
                        Conectada · token <code className="num">{app.token_prefijo}…</code>
                      </p>
                      <p className="text-ink-muted">{app.ultimo_reporte ? `Último reporte ${relativeTime(app.ultimo_reporte)}.` : 'Todavía no ha reportado nada.'}</p>
                    </>
                  ) : (
                    <>
                      <p className="text-ink-primary">Sin conectar</p>
                      <p className="text-ink-muted">Genera un token y pega el código en la aplicación para que reporte sus errores sola.</p>
                    </>
                  )}
                </div>
                {canEdit && (
                  <Button size="sm" variant="secondary" loading={rotate.isPending} onClick={() => (app.token_prefijo ? setConfirmToken(true) : void generarToken())}>
                    {app.token_prefijo ? 'Rotar token' : 'Generar token'}
                  </Button>
                )}
              </div>
            </section>

            {/* Errores */}
            <section>
              <p className="eyebrow mb-2">Errores recientes</p>
              {propios.length === 0 ? (
                <p className="rounded-md border border-dashed border-line-strong px-3 py-4 text-center text-xs text-ink-muted">Sin errores reportados para esta aplicación.</p>
              ) : (
                <ul className="divide-hair rounded-md border border-line">
                  {propios.slice(0, 5).map((e) => (
                    <li key={e.id}>
                      <button type="button" onClick={() => onAbrirError(e.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-veil/[0.04]">
                        <NivelErrorBadge nivel={e.nivel} />
                        <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink-primary">{e.mensaje}</span>
                        <span className="num shrink-0 text-[11px] text-ink-muted">
                          ×{e.ocurrencias} · {relativeTime(e.ultima_vez)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {propios.length > 5 && <p className="mt-1.5 text-[11.5px] text-ink-muted">Y {propios.length - 5} más en la pestaña Errores.</p>}
            </section>

            {/* Tareas */}
            <section>
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="eyebrow">Tareas relacionadas</p>
                {canCreate && (
                  <Button size="sm" variant="ghost" onClick={() => onNuevaTarea(app)}>
                    <ListPlus className="h-3.5 w-3.5" /> Nueva tarea
                  </Button>
                )}
              </div>
              {relacionadas.length === 0 ? (
                <p className="rounded-md border border-dashed border-line-strong px-3 py-4 text-center text-xs text-ink-muted">Ninguna tarea apunta a esta aplicación.</p>
              ) : (
                <ul className="divide-hair rounded-md border border-line">
                  {relacionadas.map((t) => (
                    <li key={t.id}>
                      <button type="button" onClick={() => onAbrirTarea(t.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-veil/[0.04]">
                        <span className={`min-w-0 flex-1 truncate text-[12.5px] ${tareaHecha(t) ? 'text-ink-muted line-through' : 'text-ink-primary'}`}>{t.titulo}</span>
                        <span className="shrink-0 text-[11px] text-ink-muted">
                          {t.metadata_json.categoria ? `${CATEGORIA_SISTEMAS_LABEL[t.metadata_json.categoria]} · ` : ''}
                          {ESTADO_TAREA_SISTEMAS_LABEL[t.estado]}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </Drawer>

      <ConfirmModal
        open={confirmToken}
        title="Rotar token"
        confirmLabel="Rotar y mostrar el nuevo"
        message={`El token actual de «${app?.nombre ?? ''}» dejará de funcionar de inmediato: la aplicación no podrá reportar errores hasta que le pegues el nuevo.`}
        loading={rotate.isPending}
        onClose={() => setConfirmToken(false)}
        onConfirm={() => void generarToken()}
      />

      <ConfirmModal
        open={confirmDel}
        title="Eliminar aplicación"
        message={`«${app?.nombre ?? ''}» se eliminará del inventario junto con todos sus errores. Las tareas relacionadas se conservan, pero dejarán de apuntar a ella. Si solo ya no se usa, mejor archívala. Esta acción no se puede deshacer.`}
        loading={remove.isPending}
        onClose={() => setConfirmDel(false)}
        onConfirm={async () => {
          if (!app) return;
          await remove.mutateAsync(app.id);
          setConfirmDel(false);
          onClose();
        }}
      />

      <TokenModal open={!!token} appNombre={app?.nombre ?? ''} token={token} onClose={() => setToken(null)} />
    </>
  );
}
