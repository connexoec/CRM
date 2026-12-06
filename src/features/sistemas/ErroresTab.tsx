import { useMemo, useState } from 'react';
import { Bell, BellOff, BellRing, FlaskConical, Plus, RotateCcw, Search } from 'lucide-react';
import { Button, Input, Select, Switch } from '@/components/ui';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { useAuth } from '@/hooks/useAuth';
import { avisosNavegadorDisponibles, pedirAvisosNavegador, setSimulacionActiva, useSimulacion } from '@/hooks/useSistemasLive';
import { isDemo, repo } from '@/lib/data';
import { relativeTime } from '@/lib/format';
import { ESTADO_ERROR_LABEL, NIVEL_ERROR_LABEL } from '@/lib/labels';
import { RANGO_NIVEL, contarSinAtender, esAbierto, sinAtender } from '@/lib/sistemas';
import { notify } from '@/store/uiStore';
import { ESTADOS_ERROR, NIVELES_ERROR } from '@/types/domain';
import type { EstadoError, NivelError, SysApp, SysError } from '@/types/domain';
import { EstadoErrorBadge, NivelErrorBadge } from './parts';
import { ReporteModal } from './ReporteModal';

type FiltroEstado = 'abiertos' | 'todos' | EstadoError;

interface ErroresTabProps {
  errores: SysError[];
  activos: SysApp[];
  loading?: boolean;
  onAbrir: (id: string) => void;
}

/** Los filtros guardables de Errores, sin filtrar (la búsqueda de texto no se guarda). */
const VISTA_BASE = { estado: 'abiertos', nivel: 'todos', app: 'todas' };

/** Abiertos primero (los graves sin atender arriba), luego por gravedad y por lo más reciente. */
function porAtencion(a: SysError, b: SysError): number {
  const sa = sinAtender(a) ? 1 : 0;
  const sb = sinAtender(b) ? 1 : 0;
  if (sa !== sb) return sb - sa;
  const oa = esAbierto(a) ? 1 : 0;
  const ob = esAbierto(b) ? 1 : 0;
  if (oa !== ob) return ob - oa;
  const n = RANGO_NIVEL[b.nivel] - RANGO_NIVEL[a.nivel];
  if (n !== 0) return n;
  return b.ultima_vez.localeCompare(a.ultima_vez);
}

export function ErroresTab({ errores, activos, loading, onAbrir }: ErroresTabProps) {
  const { can } = useAuth();
  const canCreate = can('SISTEMAS', 'crear');
  const simula = useSimulacion();

  const [q, setQ] = useState('');
  const [estado, setEstado] = useState<FiltroEstado>('abiertos');
  const [nivel, setNivel] = useState<'todos' | NivelError>('todos');
  const [app, setApp] = useState('todas');
  const [registrar, setRegistrar] = useState(false);
  const [permiso, setPermiso] = useState<NotificationPermission | 'no-disponible'>(avisosNavegadorDisponibles() ? Notification.permission : 'no-disponible');

  const nombreApp = useMemo(() => new Map(activos.map((a) => [a.id, a])), [activos]);

  const filtrados = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return errores
      .filter((e) => {
        if (estado === 'abiertos' ? !esAbierto(e) : estado !== 'todos' && e.estado !== estado) return false;
        if (nivel !== 'todos' && e.nivel !== nivel) return false;
        if (app !== 'todas' && e.app_id !== app) return false;
        if (needle) {
          const hay = `${e.mensaje} ${e.origen ?? ''} ${e.detalle ?? ''} ${nombreApp.get(e.app_id)?.nombre ?? ''}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort(porAtencion);
  }, [errores, q, estado, nivel, app, nombreApp]);

  const sinVer = contarSinAtender(errores);
  const abiertos = errores.filter(esAbierto).length;
  const hayFiltros = q || estado !== 'abiertos' || nivel !== 'todos' || app !== 'todas';

  async function activarAvisos() {
    const r = await pedirAvisosNavegador();
    setPermiso(r);
    if (r === 'granted') notify('Avisos del navegador activados: te avisaremos aunque tengas otra pestaña al frente.', 'success');
    else if (r === 'denied') notify('El navegador bloqueó los avisos. Puedes permitirlos desde el candado de la barra de direcciones.', 'warning');
  }

  return (
    <div>
      {/* Estado de la vigilancia */}
      <div className="glass-panel mb-5 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success" />
          </span>
          <div>
            <p className="text-[13px] font-medium text-ink-primary">En vivo</p>
            <p className="text-[11.5px] leading-snug text-ink-muted">
              {isDemo ? 'Los errores nuevos aparecen solos y avisan en pantalla.' : 'Los errores nuevos llegan al instante y avisan en pantalla.'}
            </p>
          </div>
        </div>

        <p className="text-[12.5px] text-ink-secondary">
          <span className="num font-medium text-ink-primary">{sinVer}</span> sin atender · <span className="num font-medium text-ink-primary">{abiertos}</span> abiertos
        </p>

        <div className="ml-auto flex flex-wrap items-center gap-3">
          {permiso === 'default' && (
            <Button size="sm" variant="secondary" onClick={() => void activarAvisos()}>
              <Bell className="h-3.5 w-3.5" /> Activar avisos del navegador
            </Button>
          )}
          {permiso === 'granted' && (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-success">
              <BellRing className="h-3.5 w-3.5" aria-hidden /> Avisos del navegador activos
            </span>
          )}
          {permiso === 'denied' && (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-muted" title="Permítelos desde el candado de la barra de direcciones">
              <BellOff className="h-3.5 w-3.5" aria-hidden /> Avisos del navegador bloqueados
            </span>
          )}
          {isDemo && repo.simulateSysError && (
            <>
              <label className="inline-flex items-center gap-2 text-[12px] text-ink-secondary">
                <Switch checked={simula} onChange={() => setSimulacionActiva(!simula)} label="Simular errores entrantes" />
                Simular errores entrantes
              </label>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  repo.simulateSysError?.().catch(() => undefined);
                }}
                title="Solo en la demo: inyecta un error de ejemplo, como si una aplicación lo hubiera reportado"
              >
                <FlaskConical className="h-3.5 w-3.5" /> Simular un error
              </Button>
            </>
          )}
          {canCreate && (
            <Button size="sm" onClick={() => setRegistrar(true)}>
              <Plus className="h-4 w-4" /> Registrar un error
            </Button>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="w-60">
          <Input aria-label="Buscar errores" icon={<Search className="h-4 w-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar mensaje, lugar o aplicación…" className="!h-9" />
        </div>
        <div className="w-40">
          <Select aria-label="Filtrar por estado" value={estado} onChange={(e) => setEstado(e.target.value as FiltroEstado)} className="!h-9">
            <option value="abiertos">Abiertos</option>
            <option value="todos">Todos</option>
            {ESTADOS_ERROR.map((s) => (
              <option key={s} value={s}>
                {ESTADO_ERROR_LABEL[s]}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-40">
          <Select aria-label="Filtrar por gravedad" value={nivel} onChange={(e) => setNivel(e.target.value as 'todos' | NivelError)} className="!h-9">
            <option value="todos">Toda gravedad</option>
            {NIVELES_ERROR.map((n) => (
              <option key={n} value={n}>
                {NIVEL_ERROR_LABEL[n]}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-48">
          <Select aria-label="Filtrar por aplicación" value={app} onChange={(e) => setApp(e.target.value)} className="!h-9">
            <option value="todas">Toda aplicación</option>
            {activos.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </Select>
        </div>
        <VistasGuardadas
          clave="sistemas-errores"
          actuales={{ estado, nivel, app }}
          porDefecto={VISTA_BASE}
          opciones={{ estado: ['abiertos', 'todos', ...ESTADOS_ERROR], nivel: ['todos', ...NIVELES_ERROR], app: ['todas', ...activos.map((a) => a.id)] }}
          onAplicar={(v) => {
            setEstado(v.estado as FiltroEstado);
            setNivel(v.nivel as 'todos' | NivelError);
            setApp(v.app);
          }}
        />
        {hayFiltros && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ('');
              setEstado('abiertos');
              setNivel('todos');
              setApp('todas');
            }}
          >
            Limpiar
          </Button>
        )}
        <p className="ml-auto text-[12px] text-ink-muted">
          <span className="num">{filtrados.length}</span> {filtrados.length === 1 ? 'error' : 'errores'}
        </p>
      </div>

      {/* Lista */}
      <div className="glass-panel overflow-x-auto rounded-lg">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line-strong">
              <th className="eyebrow w-[130px] px-4 py-3 font-normal">Gravedad</th>
              <th className="eyebrow px-4 py-3 font-normal">Error</th>
              <th className="eyebrow w-[170px] px-4 py-3 font-normal">Aplicación</th>
              <th className="eyebrow w-[110px] px-4 py-3 font-normal">Veces</th>
              <th className="eyebrow w-[130px] px-4 py-3 font-normal">Última vez</th>
              <th className="eyebrow w-[130px] px-4 py-3 font-normal">Estado</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((e) => {
              const a = nombreApp.get(e.app_id);
              const pendiente = sinAtender(e);
              return (
                <tr
                  key={e.id}
                  tabIndex={0}
                  onClick={() => onAbrir(e.id)}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter') onAbrir(e.id);
                  }}
                  className={`cursor-pointer border-t border-line outline-none transition-colors first:border-t-0 hover:bg-veil/[0.04] focus-visible:bg-veil/[0.06] ${esAbierto(e) ? '' : 'opacity-70'}`}
                >
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2.5">
                      <span aria-hidden className={`h-5 w-[3px] rounded-full ${pendiente ? (e.nivel === 'CRITICO' ? 'bg-danger' : 'bg-warning') : 'bg-transparent'}`} />
                      <NivelErrorBadge nivel={e.nivel} />
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <p className="max-w-[460px] truncate text-[13.5px] font-medium text-ink-primary">{e.mensaje}</p>
                    {e.origen && <p className="num mt-0.5 max-w-[460px] truncate text-[11.5px] text-ink-muted">{e.origen}</p>}
                  </td>
                  <td className="px-4 py-3 text-[12.5px] text-ink-secondary">{a?.nombre ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className="num text-[13px] text-ink-primary">{e.ocurrencias}</span>
                    {e.regresiones > 0 && (
                      <span className="ml-2 inline-flex items-center gap-0.5 text-[11px] text-warning" title="Había sido resuelto y volvió a ocurrir">
                        <RotateCcw className="h-3 w-3" aria-hidden />
                        <span className="sr-only">Regresión</span>
                      </span>
                    )}
                  </td>
                  <td className="num px-4 py-3 text-[12px] text-ink-secondary">{relativeTime(e.ultima_vez)}</td>
                  <td className="px-4 py-3">
                    <EstadoErrorBadge estado={e.estado} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!loading && filtrados.length === 0 && (
          <p className="px-4 py-12 text-center text-sm text-ink-muted">
            {errores.length === 0 ? 'Todavía no hay errores reportados. Cuando una aplicación conectada falle, aparecerá aquí al instante.' : 'Ningún error coincide con los filtros.'}
          </p>
        )}
      </div>

      <ReporteModal open={registrar} onClose={() => setRegistrar(false)} activos={activos} onRegistrado={(e) => onAbrir(e.id)} />
    </div>
  );
}
