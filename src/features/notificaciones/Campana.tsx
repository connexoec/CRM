import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRightLeft, AtSign, BadgeCheck, Bell, BellRing, CalendarClock, CalendarPlus, CheckCheck, CircleCheck, Clapperboard, Inbox, ListTodo, MessageSquare, Undo2, UserRoundCheck, X } from 'lucide-react';
import { Avatar, Tabs } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useProfiles } from '@/hooks/useHub';
import {
  avisosNavegadorDisponibles,
  pedirAvisosNavegador,
  useEliminarNotificacion,
  useMarcarNotificaciones,
  useMarcarTodasLeidas,
  useNotificaciones,
} from '@/hooks/useNotificaciones';
import { relativeTime } from '@/lib/format';
import { agruparPorDia, enlaceAviso, GRUPO_DIA_LABEL, textoAviso } from '@/lib/notificaciones';
import { notify } from '@/store/uiStore';
import type { Notificacion, Profile, TipoNotificacion } from '@/types/domain';

type Filtro = 'todas' | 'sin-leer';

const ICONO: Record<TipoNotificacion, typeof Bell> = {
  TAREA_ASIGNADA: ListTodo,
  TAREA_COMPLETADA: CircleCheck,
  TAREA_COMENTARIO: MessageSquare,
  REQ_NUEVO: Inbox,
  REQ_ASIGNADO: UserRoundCheck,
  REQ_ESTADO: ArrowRightLeft,
  REQ_COMENTARIO: MessageSquare,
  MENCION: AtSign,
  CALENDARIO_CARGADO: CalendarPlus,
  FECHA_CAMBIADA: CalendarClock,
  MATERIAL_LISTO: Clapperboard,
  MATERIAL_RETIRADO: Undo2,
};

/** La cifra de la insignia: sin pasarse de dos dígitos y sin pintar nada cuando no hay pendientes. */
const cifra = (n: number) => (n > 99 ? '99+' : String(n));

/**
 * La campana de la barra superior: cuántos avisos hay sin leer y, al abrirla, la lista (lo nuevo arriba, por día). Cada
 * aviso lleva a donde ocurrió y se marca como leído. Si la migración 0009 no está aplicada, no se pinta nada.
 */
export function Campana() {
  const { disponible, avisos, sinLeer, cargando } = useNotificaciones();
  const [abierta, setAbierta] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const { pathname, search } = useLocation();

  // Cerrar: clic fuera, Escape (devuelve el foco a la campana) y al cambiar de pantalla.
  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierta(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setAbierta(false);
      boton.current?.focus();
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierta]);
  useEffect(() => setAbierta(false), [pathname, search]);

  if (!disponible) return null;

  const etiqueta = sinLeer > 0 ? `Notificaciones (${sinLeer} sin leer)` : 'Notificaciones';
  return (
    <div className="relative" ref={raiz}>
      <button
        ref={boton}
        onClick={() => setAbierta((v) => !v)}
        className="relative rounded-md p-2 text-ink-secondary transition-colors hover:bg-veil/[0.06] hover:text-ink-primary"
        aria-label={etiqueta}
        title={etiqueta}
        aria-haspopup="dialog"
        aria-expanded={abierta}
      >
        {sinLeer > 0 ? <BellRing className="h-4 w-4 text-accent-text" /> : <Bell className="h-4 w-4" />}
        {sinLeer > 0 && (
          <span
            aria-hidden
            className="num absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-surface-void"
          >
            {cifra(sinLeer)}
          </span>
        )}
      </button>

      {abierta && <PanelAvisos avisos={avisos} sinLeer={sinLeer} cargando={cargando} onCerrar={() => setAbierta(false)} />}
    </div>
  );
}

function PanelAvisos({ avisos, sinLeer, cargando, onCerrar }: { avisos: Notificacion[]; sinLeer: number; cargando: boolean; onCerrar: () => void }) {
  const navigate = useNavigate();
  const { can } = useAuth();
  const { data: perfiles = [] } = useProfiles();
  const marcar = useMarcarNotificaciones();
  const marcarTodas = useMarcarTodasLeidas();
  const quitar = useEliminarNotificacion();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [permiso, setPermiso] = useState<NotificationPermission | 'no-disponible'>(avisosNavegadorDisponibles() ? Notification.permission : 'no-disponible');

  const visibles = filtro === 'sin-leer' ? avisos.filter((n) => !n.leido_en) : avisos;
  const grupos = agruparPorDia(visibles, new Date());

  function abrir(n: Notificacion) {
    if (!n.leido_en) marcar.mutate({ ids: [n.id], leida: true });
    onCerrar();
    navigate(enlaceAviso(n, { veSistemas: can('SISTEMAS', 'ver'), veSeo: can('SEO', 'ver') }));
  }

  async function activarNavegador() {
    const r = await pedirAvisosNavegador();
    setPermiso(r);
    if (r === 'granted') notify('Listo: te avisaremos aunque tengas esta pestaña en segundo plano.', 'success');
    else if (r === 'denied') notify('El navegador bloqueó los avisos. Puedes permitirlos desde el candado de la barra de direcciones.', 'warning');
  }

  return (
    <div
      role="dialog"
      aria-label="Notificaciones"
      className="glass-panel panel-ember fixed inset-x-3 top-[3.75rem] z-40 bg-surface-raised flex max-h-[min(34rem,calc(100dvh-5rem))] animate-fade-in-up flex-col rounded-lg shadow-pop sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[25rem]"
    >
      <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
        <h2 className="card-title">Notificaciones</h2>
        <button
          onClick={() => marcarTodas.mutate()}
          disabled={sinLeer === 0 || marcarTodas.isPending}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium text-accent-text transition-colors hover:bg-accent/10 disabled:cursor-default disabled:text-ink-muted disabled:hover:bg-transparent"
        >
          <CheckCheck className="h-3.5 w-3.5" aria-hidden /> Marcar todas como leídas
        </button>
      </div>

      <div className="border-b border-line px-3 py-2">
        <Tabs
          value={filtro}
          onChange={setFiltro}
          items={[
            { value: 'todas', label: 'Todas' },
            { value: 'sin-leer', label: 'Sin leer', count: sinLeer },
          ]}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {cargando ? (
          <p className="px-4 py-10 text-center text-sm text-ink-muted">Cargando…</p>
        ) : grupos.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full border border-line-strong text-ink-muted">
              <Bell className="h-4 w-4" aria-hidden />
            </span>
            <p className="text-[13.5px] font-medium text-ink-primary">{filtro === 'sin-leer' ? 'Todo al día' : 'Aún no tienes avisos'}</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              {filtro === 'sin-leer'
                ? 'No te queda nada por leer.'
                : 'Aquí llegará lo que te asignen, lo que comenten de lo tuyo y cuando te mencionen con @.'}
            </p>
          </div>
        ) : (
          grupos.map(({ grupo, avisos: lista }) => (
            <section key={grupo} aria-label={GRUPO_DIA_LABEL[grupo]}>
              <h3 className="eyebrow sticky top-0 z-10 bg-surface-raised/90 px-3.5 py-1.5 backdrop-blur-sm">{GRUPO_DIA_LABEL[grupo]}</h3>
              <ul>
                {lista.map((n) => (
                  <FilaAviso key={n.id} aviso={n} perfiles={perfiles} onAbrir={() => abrir(n)} onQuitar={() => quitar.mutate(n.id)} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      {permiso === 'default' && (
        <div className="border-t border-line px-3.5 py-2.5">
          <button
            onClick={() => void activarNavegador()}
            className="inline-flex items-center gap-2 text-[12px] font-medium text-accent-text hover:underline"
          >
            <BellRing className="h-3.5 w-3.5" aria-hidden /> Avisarme también con la pestaña en segundo plano
          </button>
        </div>
      )}
    </div>
  );
}

function FilaAviso({ aviso, perfiles, onAbrir, onQuitar }: { aviso: Notificacion; perfiles: Profile[]; onAbrir: () => void; onQuitar: () => void }) {
  const t = textoAviso(aviso, perfiles);
  const actor = aviso.actor_id ? perfiles.find((p) => p.id === aviso.actor_id) : undefined;
  const Icono = aviso.datos.aprobar ? BadgeCheck : (ICONO[aviso.tipo] ?? Bell);
  const sinLeer = !aviso.leido_en;
  return (
    <li className="group relative border-b border-line last:border-b-0">
      <button
        onClick={onAbrir}
        className={`flex w-full items-start gap-3 px-3.5 py-3 pr-10 text-left transition-colors hover:bg-veil/[0.05] ${sinLeer ? 'bg-accent/[0.05]' : ''}`}
      >
        <span className="relative mt-0.5 shrink-0">
          {actor ? (
            <Avatar name={actor.nombre} size="sm" />
          ) : (
            <span className="inline-grid h-7 w-7 place-items-center rounded-md border border-line-strong text-ink-muted">
              <Icono className="h-3.5 w-3.5" aria-hidden />
            </span>
          )}
          <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full border border-line bg-surface-raised text-accent-text">
            <Icono className="h-2.5 w-2.5" aria-hidden />
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-[13px] leading-snug ${sinLeer ? 'font-semibold text-ink-primary' : 'text-ink-secondary'}`}>{t.titulo}</span>
          <span className="mt-0.5 block truncate text-[12.5px] text-ink-secondary">{t.detalle}</span>
          {t.extracto && <span className="mt-1 line-clamp-2 block text-[12px] italic leading-snug text-ink-muted">«{t.extracto}»</span>}
          <span className="mt-1 block text-[11px] text-ink-muted">
            {relativeTime(aviso.creado_en)}
            {sinLeer && <span className="sr-only"> · sin leer</span>}
          </span>
        </span>
        {sinLeer && <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />}
      </button>
      <button
        onClick={onQuitar}
        aria-label="Quitar este aviso"
        title="Quitar"
        className="absolute right-2 top-2 rounded p-1 text-ink-muted opacity-0 transition-opacity hover:bg-veil/[0.08] hover:text-ink-primary focus-visible:opacity-100 group-hover:opacity-100 max-sm:opacity-100"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}
