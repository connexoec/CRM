import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Avatar, Button, Input, Select } from '@/components/ui';
import { VistasGuardadas } from '@/components/VistasGuardadas';
import { useAuth } from '@/hooks/useAuth';
import { ENTORNO_LABEL, ESTADO_ACTIVO_LABEL, TIPO_ACTIVO_LABEL } from '@/lib/labels';
import { ORDEN_SALUD, esAbierto, saludActivo } from '@/lib/sistemas';
import { CRITICIDADES, ESTADOS_ACTIVO, TIPOS_ACTIVO } from '@/types/domain';
import type { Criticidad, EstadoActivo, Profile, SysApp, SysError, TipoActivo } from '@/types/domain';
import { CriticidadBadge, SaludChip, TipoActivoChip, VenceChip } from './parts';

interface ActivosTabProps {
  activos: SysApp[];
  errores: SysError[];
  profiles: Profile[];
  onAbrir: (id: string) => void;
  onNueva: () => void;
}

const PESO_CRITICIDAD: Record<Criticidad, number> = Object.fromEntries(CRITICIDADES.map((c, i) => [c, i])) as Record<Criticidad, number>;

/** Los filtros guardables del inventario, sin filtrar (la búsqueda de texto no se guarda). */
const VISTA_BASE = { tipo: 'todos', estado: 'todos' };
const VISTA_OPCIONES = { tipo: ['todos', ...TIPOS_ACTIVO], estado: ['todos', ...ESTADOS_ACTIVO] };

/** Inventario de aplicaciones, servicios, integraciones, dominios y licencias de todo Connexo. */
export function ActivosTab({ activos, errores, profiles, onAbrir, onNueva }: ActivosTabProps) {
  const { can } = useAuth();
  const canCreate = can('SISTEMAS', 'crear');
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState<'todos' | TipoActivo>('todos');
  const [estado, setEstado] = useState<'todos' | EstadoActivo>('todos');
  const [archivadas, setArchivadas] = useState(false);

  const personas = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const nArchivadas = activos.filter((a) => a.archivada).length;

  const filas = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const ahora = new Date();
    return activos
      .filter((a) => {
        if (a.archivada !== archivadas) return false;
        if (tipo !== 'todos' && a.tipo !== tipo) return false;
        if (estado !== 'todos' && a.estado !== estado) return false;
        if (needle && !`${a.nombre} ${a.descripcion ?? ''} ${a.proveedor ?? ''} ${a.stack ?? ''}`.toLowerCase().includes(needle)) return false;
        return true;
      })
      .map((a) => ({ a, salud: saludActivo(a, errores, ahora), abiertos: errores.filter((e) => e.app_id === a.id && esAbierto(e)).length }))
      .sort((x, y) => ORDEN_SALUD[x.salud.nivel] - ORDEN_SALUD[y.salud.nivel] || PESO_CRITICIDAD[y.a.criticidad] - PESO_CRITICIDAD[x.a.criticidad] || x.a.nombre.localeCompare(y.a.nombre, 'es'));
  }, [activos, errores, q, tipo, estado, archivadas]);

  const hayFiltros = q || tipo !== 'todos' || estado !== 'todos';

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="w-60">
          <Input aria-label="Buscar aplicaciones" icon={<Search className="h-4 w-4" />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="!h-9" />
        </div>
        <div className="w-44">
          <Select aria-label="Filtrar por tipo" value={tipo} onChange={(e) => setTipo(e.target.value as 'todos' | TipoActivo)} className="!h-9">
            <option value="todos">Todo tipo</option>
            {TIPOS_ACTIVO.map((t) => (
              <option key={t} value={t}>
                {TIPO_ACTIVO_LABEL[t]}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-44">
          <Select aria-label="Filtrar por estado" value={estado} onChange={(e) => setEstado(e.target.value as 'todos' | EstadoActivo)} className="!h-9">
            <option value="todos">Todo estado</option>
            {ESTADOS_ACTIVO.map((s) => (
              <option key={s} value={s}>
                {ESTADO_ACTIVO_LABEL[s]}
              </option>
            ))}
          </Select>
        </div>
        <VistasGuardadas
          clave="sistemas-aplicaciones"
          actuales={{ tipo, estado }}
          porDefecto={VISTA_BASE}
          opciones={VISTA_OPCIONES}
          onAplicar={(v) => {
            setTipo(v.tipo as 'todos' | TipoActivo);
            setEstado(v.estado as 'todos' | EstadoActivo);
          }}
        />
        {hayFiltros && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ('');
              setTipo('todos');
              setEstado('todos');
            }}
          >
            Limpiar
          </Button>
        )}
        <div className="ml-auto flex items-center gap-2">
          {nArchivadas > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setArchivadas((v) => !v)}>
              {archivadas ? 'Ver activas' : `Ver archivadas (${nArchivadas})`}
            </Button>
          )}
          {canCreate && (
            <Button size="sm" onClick={onNueva}>
              <Plus className="h-4 w-4" /> Nueva aplicación
            </Button>
          )}
        </div>
      </div>

      {filas.length === 0 ? (
        <p className="glass-panel rounded-lg px-4 py-14 text-center text-sm text-ink-muted">
          {activos.length === 0 ? 'Aún no hay nada en el inventario. Registra la primera aplicación o servicio.' : 'Nada coincide con los filtros.'}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filas.map(({ a, salud, abiertos }) => {
            const resp = a.responsable_id ? personas.get(a.responsable_id) : undefined;
            return (
              <li key={a.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onAbrir(a.id)}
                  className={`glass-panel flex h-full w-full flex-col rounded-lg p-4 text-left outline-none transition-colors hover:border-accent/40 focus-visible:ring-2 focus-visible:ring-accent/60 ${salud.nivel === 'falla' ? 'panel-ember' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-ink-primary">{a.nombre}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-ink-muted">
                        <TipoActivoChip tipo={a.tipo} />
                        <span>{ENTORNO_LABEL[a.entorno]}</span>
                      </p>
                    </div>
                    <CriticidadBadge criticidad={a.criticidad} />
                  </div>

                  <div className="mt-3">
                    <SaludChip salud={salud} />
                    {salud.motivo && <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-ink-muted">{salud.motivo}</p>}
                  </div>

                  <div className="mt-4 flex flex-1 items-end justify-between gap-3 border-t border-line pt-3 text-[11.5px] text-ink-muted">
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      {resp ? <Avatar name={resp.nombre} size="xs" /> : null}
                      <span className="truncate">{resp ? resp.nombre : 'Sin responsable'}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      {a.vence_en && <VenceChip app={a} />}
                      {abiertos > 0 && (
                        <span className="num text-ink-secondary">
                          {abiertos} {abiertos === 1 ? 'error' : 'errores'}
                        </span>
                      )}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
