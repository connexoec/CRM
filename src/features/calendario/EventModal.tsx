import { useEffect, useMemo, useState } from 'react';
import { Globe, Lock, Trash2, Users } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Input, Modal, Select, Textarea } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useDeleteEvent, useProfiles, useSaveEvent } from '@/hooks/useHub';
import { esAreaPlan, FORMULARIO_POR_AREA } from '@/lib/camposActividad';
import { TIPOS_DE_AREA } from '@/lib/areasCalendario';
import { addDays, toDateTimeInput } from '@/lib/format';
import { ROL_LABEL, TIPO_EVENTO_LABEL, VISIBILIDAD_LABEL } from '@/lib/labels';
import { canEditEvent, isCeo } from '@/lib/permissions';
import { notify } from '@/store/uiStore';
import { ROLES, TIPOS_EVENTO, VISIBILIDADES } from '@/types/domain';
import type { AccessTarget, AreaPlan, CalendarEvent, CalendarEventAccess, NivelAcceso, Rol, TipoEvento, Visibilidad } from '@/types/domain';
import { DetallesDeActividad } from './DetallesDeActividad';

interface EventModalProps {
  open: boolean;
  onClose: () => void;
  /** null = evento nuevo. */
  event: CalendarEvent | null;
  /** Filas de acceso del evento (para precargar y para decidir si se puede editar). */
  access: CalendarEventAccess[];
  /** Fecha/hora de partida de un evento nuevo. */
  start?: Date;
  /** Tipo y título con los que arranca un evento nuevo (p. ej. «Jornada de onboarding» desde RR.HH.). */
  tipoInicial?: TipoEvento;
  tituloInicial?: string;
  /** Se crea desde el calendario de un área: nace solo para ella. */
  areaInicial?: AreaPlan;
}

const TIPO_POR_ROL: Record<Rol, TipoEvento> = {
  CEO: 'GENERAL',
  SISTEMAS: 'SISTEMAS',
  DISENO: 'DISENO',
  AUDIOVISUAL: 'AUDIOVISUAL',
  REDES: 'REDES',
  MARKETING: 'CAMPANA',
  RRHH: 'CAPACITACION',
  VENTAS: 'VENTAS',
  SEO: 'SEO',
};

const VIS_ICON = { GLOBAL: Globe, AREA: Users, PRIVADO: Lock } as const;
const VIS_HINT: Record<Visibilidad, string> = {
  GLOBAL: 'Lo ve todo el equipo.',
  AREA: 'Solo lo ven las áreas que elijas, además de ti y Dirección General.',
  PRIVADO: 'Solo lo ven las personas que elijas, además de ti y Dirección General.',
};

export function EventModal({ open, onClose, event, access, start, tipoInicial, tituloInicial, areaInicial }: EventModalProps) {
  const { profile } = useAuth();
  const { data: profiles = [] } = useProfiles();
  const save = useSaveEvent();
  const remove = useDeleteEvent();

  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [tipo, setTipo] = useState<TipoEvento>('GENERAL');
  const [inicio, setInicio] = useState('');
  const [fin, setFin] = useState('');
  const [vis, setVis] = useState<Visibilidad>('GLOBAL');
  const [targets, setTargets] = useState<AccessTarget[]>([]);
  const [error, setError] = useState<string>();
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(undefined);
    if (event) {
      setTitulo(event.titulo);
      setDescripcion(event.descripcion ?? '');
      setTipo(event.tipo_evento);
      setInicio(toDateTimeInput(event.fecha_inicio));
      setFin(toDateTimeInput(event.fecha_fin));
      setVis(event.visibilidad);
      setTargets(
        access
          .filter((a) => a.event_id === event.id)
          .map((a) => (a.user_id ? { user_id: a.user_id, nivel_acceso: a.nivel_acceso } : { rol_permitido: a.rol_permitido!, nivel_acceso: a.nivel_acceso })),
      );
    } else {
      const s = start ? new Date(start) : addDays(new Date(), 1);
      if (!start || (s.getHours() === 0 && s.getMinutes() === 0)) s.setHours(10, 0, 0, 0);
      setTitulo(tituloInicial ?? '');
      setDescripcion('');
      setTipo(tipoInicial ?? (areaInicial ? TIPOS_DE_AREA[areaInicial][0] : profile ? TIPO_POR_ROL[profile.rol_principal] : 'GENERAL'));
      setInicio(toDateTimeInput(s));
      setFin(toDateTimeInput(new Date(s.getTime() + 3_600_000)));
      // Lo de un área no lo ven las demás: salvo Dirección General, un evento nuevo nace solo para la propia.
      const para: Rol | undefined = areaInicial ?? (profile && !isCeo(profile) ? profile.rol_principal : undefined);
      setVis(para ? 'AREA' : 'GLOBAL');
      setTargets(para ? [{ rol_permitido: para, nivel_acceso: 'LECTURA' }] : []);
    }
    // se inicializa solo al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event?.id]);

  const editing = !!event;
  const readOnly = editing ? !canEditEvent(profile, event, access) : false;
  const canDelete = editing && (isCeo(profile) || event.creado_por === profile?.id);
  const creador = profiles.find((p) => p.id === event?.creado_por);
  const dis = readOnly ? { disabled: true } : {};

  const roleLevel = (r: Rol) => targets.find((t) => 'rol_permitido' in t && t.rol_permitido === r)?.nivel_acceso;
  const userLevel = (id: string) => targets.find((t) => 'user_id' in t && t.user_id === id)?.nivel_acceso;

  function toggleRole(r: Rol, on: boolean) {
    setTargets((ts) => (on ? [...ts, { rol_permitido: r, nivel_acceso: 'LECTURA' }] : ts.filter((t) => !('rol_permitido' in t && t.rol_permitido === r))));
  }
  function toggleUser(id: string, on: boolean) {
    setTargets((ts) => (on ? [...ts, { user_id: id, nivel_acceso: 'LECTURA' }] : ts.filter((t) => !('user_id' in t && t.user_id === id))));
  }
  function setLevelRole(r: Rol, n: NivelAcceso) {
    setTargets((ts) => ts.map((t) => ('rol_permitido' in t && t.rol_permitido === r ? { ...t, nivel_acceso: n } : t)));
  }
  function setLevelUser(id: string, n: NivelAcceso) {
    setTargets((ts) => ts.map((t) => ('user_id' in t && t.user_id === id ? { ...t, nivel_acceso: n } : t)));
  }

  // En «Privado» se listan personas; en «Por área», roles. El CEO y el creador siempre ven el evento.
  const personas = useMemo(() => profiles.filter((p) => p.activo && p.rol_principal !== 'CEO' && p.id !== (event?.creado_por ?? profile?.id)), [profiles, event?.creado_por, profile?.id]);

  async function submit() {
    if (!titulo.trim()) return setError('Escribe un título para el evento.');
    if (!inicio || !fin) return setError('Indica inicio y fin.');
    if (new Date(fin) <= new Date(inicio)) return setError('El fin debe ser posterior al inicio.');
    // Solo se conservan los destinatarios del tipo de visibilidad elegido.
    const acceso = vis === 'AREA' ? targets.filter((t) => 'rol_permitido' in t) : vis === 'PRIVADO' ? targets.filter((t) => 'user_id' in t) : [];
    try {
      await save.mutateAsync({
        id: event?.id,
        input: {
          titulo,
          descripcion: descripcion.trim() || null,
          tipo_evento: tipo,
          fecha_inicio: new Date(inicio).toISOString(),
          fecha_fin: new Date(fin).toISOString(),
          visibilidad: vis,
          acceso,
        },
      });
      notify(editing ? 'Evento actualizado.' : 'Evento creado.', 'success');
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={editing ? (readOnly ? 'Evento' : 'Editar evento') : 'Nuevo evento'}
        size="lg"
        footer={
          <>
            {canDelete && (
              <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmDel(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              {readOnly ? 'Cerrar' : 'Cancelar'}
            </Button>
            {!readOnly && (
              <Button loading={save.isPending} onClick={() => void submit()}>
                {editing ? 'Guardar cambios' : 'Crear evento'}
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <Input id="ev-titulo" label="Título" value={titulo} onChange={(e) => { setTitulo(e.target.value); setError(undefined); }} placeholder="Ej. Capacitación grupal de vendedores" {...dis} />

          <div className="grid gap-4 sm:grid-cols-3">
            <Select id="ev-tipo" label="Categoría" value={tipo} onChange={(e) => setTipo(e.target.value as TipoEvento)} {...dis}>
              {TIPOS_EVENTO.map((t) => (
                <option key={t} value={t}>
                  {TIPO_EVENTO_LABEL[t]}
                </option>
              ))}
            </Select>
            <Input id="ev-ini" type="datetime-local" label="Inicio" value={inicio} onChange={(e) => { setInicio(e.target.value); setError(undefined); }} {...dis} />
            <Input id="ev-fin" type="datetime-local" label="Fin" value={fin} onChange={(e) => { setFin(e.target.value); setError(undefined); }} {...dis} />
          </div>

          <Textarea
            id="ev-desc"
            label={(event?.plan_id && esAreaPlan(event.tipo_evento) && FORMULARIO_POR_AREA[event.tipo_evento]?.detalleEtiqueta) || 'Descripción'}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            rows={3}
            placeholder="Opcional"
            {...dis}
          />

          {event && <DetallesDeActividad event={event} profiles={profiles} />}

          {/* Visibilidad */}
          <fieldset className="space-y-3 rounded-lg border border-line bg-surface-base/50 p-4" disabled={readOnly}>
            <legend className="eyebrow px-1">Quién puede verlo</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {VISIBILIDADES.map((v) => {
                const Icon = VIS_ICON[v];
                const active = vis === v;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVis(v)}
                    aria-pressed={active}
                    className={`flex items-center gap-2.5 rounded-md border px-3 py-2.5 text-left text-[13px] transition-colors disabled:cursor-not-allowed ${
                      active ? 'border-accent/55 bg-accent/10 text-ink-primary' : 'border-line text-ink-secondary hover:border-line-strong hover:text-ink-primary'
                    }`}
                    disabled={readOnly}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-accent-text' : 'text-ink-muted'}`} />
                    {VISIBILIDAD_LABEL[v]}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-ink-muted">{VIS_HINT[vis]}</p>

            {vis === 'AREA' && (
              <ul className="divide-hair rounded-md border border-line">
                {ROLES.filter((r) => r !== 'CEO').map((r) => {
                  const lvl = roleLevel(r);
                  return (
                    <li key={r} className="flex items-center gap-3 px-3 py-2">
                      <input type="checkbox" id={`rol-${r}`} checked={!!lvl} onChange={(e) => toggleRole(r, e.target.checked)} disabled={readOnly} />
                      <label htmlFor={`rol-${r}`} className="flex-1 cursor-pointer text-[13px] text-ink-primary">
                        {ROL_LABEL[r]}
                      </label>
                      <LevelSelect value={lvl} onChange={(n) => setLevelRole(r, n)} disabled={readOnly} />
                    </li>
                  );
                })}
              </ul>
            )}

            {vis === 'PRIVADO' && (
              <ul className="divide-hair max-h-56 overflow-y-auto rounded-md border border-line">
                {personas.length === 0 && <li className="px-3 py-3 text-xs text-ink-muted">No hay otras personas activas.</li>}
                {personas.map((p) => {
                  const lvl = userLevel(p.id);
                  return (
                    <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                      <input type="checkbox" id={`u-${p.id}`} checked={!!lvl} onChange={(e) => toggleUser(p.id, e.target.checked)} disabled={readOnly} />
                      <Avatar name={p.nombre} size="xs" />
                      <label htmlFor={`u-${p.id}`} className="flex-1 cursor-pointer text-[13px] text-ink-primary">
                        {p.nombre} <span className="text-ink-muted">· {ROL_LABEL[p.rol_principal]}</span>
                      </label>
                      <LevelSelect value={lvl} onChange={(n) => setLevelUser(p.id, n)} disabled={readOnly} />
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>

          {editing && creador && (
            <p className="text-xs text-ink-muted">
              Creado por <span className="text-ink-secondary">{creador.nombre}</span>
              {readOnly && ' · No tienes permiso de edición sobre este evento.'}
            </p>
          )}
          {error && <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        </div>
      </Modal>

      <ConfirmModal
        open={confirmDel}
        title="Eliminar evento"
        message={`«${event?.titulo ?? ''}» se eliminará del calendario para todas las personas que lo ven.`}
        loading={remove.isPending}
        onClose={() => setConfirmDel(false)}
        onConfirm={async () => {
          if (!event) return;
          await remove.mutateAsync(event.id);
          setConfirmDel(false);
          onClose();
        }}
      />
    </>
  );
}

function LevelSelect({ value, onChange, disabled }: { value?: NivelAcceso; onChange: (n: NivelAcceso) => void; disabled?: boolean }) {
  return (
    <select
      aria-label="Nivel de acceso"
      value={value ?? 'LECTURA'}
      disabled={!value || disabled}
      onChange={(e) => onChange(e.target.value as NivelAcceso)}
      className="glass-input h-8 cursor-pointer rounded-md px-2 text-xs outline-none disabled:opacity-40"
    >
      <option value="LECTURA">Solo ver</option>
      <option value="EDICION">Puede editar</option>
    </select>
  );
}
