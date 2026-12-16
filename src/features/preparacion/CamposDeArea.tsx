import { Plus, Trash2 } from 'lucide-react';
import { SelectorVarias } from '@/components/SelectorVarias';
import { Button, Input, Select } from '@/components/ui';
import { camposDe, ENLACES_MAX, TEXTO_CAMPO_MAX, type BorradorDetalles, type CampoActividad } from '@/lib/camposActividad';
import { toDateTimeInput } from '@/lib/format';
import { ROL_CORTO } from '@/lib/labels';
import { RED_COLOR } from '@/lib/styles';
import type { AreaPlan, Entregable, Profile, RedSocial, SysApp } from '@/types/domain';
import { tieneRol } from '@/lib/permissions';

interface Props {
  area: AreaPlan;
  borrador: BorradorDetalles;
  onChange: (siguiente: BorradorDetalles) => void;
  profiles: Profile[];
  /** Solo Sistemas. */
  apps: SysApp[];
  readOnly: boolean;
}

/** Los campos propios del área de la actividad, según el catálogo de `lib/camposActividad.ts`. */
export function CamposDeArea({ area, borrador, onChange, profiles, apps, readOnly }: Props) {
  const dis = readOnly ? { disabled: true } : {};
  const poner = (patch: Record<string, string>) => onChange({ ...borrador, valores: { ...borrador.valores, ...patch } });
  const ponerEnlaces = (enlaces: Entregable[]) => onChange({ ...borrador, enlaces });
  const ancho = (c: CampoActividad) => (c.tipo === 'enlaces' || c.tipo === 'etiquetas' || c.tipo === 'varias' ? 'sm:col-span-2' : '');

  function campo(c: CampoActividad) {
    const id = `act-${c.clave}`;
    const valor = borrador.valores[c.clave] ?? '';

    switch (c.tipo) {
      case 'opciones':
        return (
          <Select id={id} label={c.etiqueta} value={valor} onChange={(e) => poner({ [c.clave]: e.target.value })} {...dis}>
            {c.vacio && <option value="">{c.vacio}</option>}
            {c.opciones.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.etiqueta}
              </option>
            ))}
          </Select>
        );
      case 'varias':
        return (
          <SelectorVarias
            etiqueta={c.etiqueta}
            opciones={c.opciones.map((o) => ({ ...o, color: c.clave === 'red_social' ? RED_COLOR[o.valor as RedSocial] : undefined }))}
            valor={valor.split(',').map((s) => s.trim()).filter(Boolean)}
            onChange={(v) => poner({ [c.clave]: v.join(', ') })}
            disabled={readOnly}
          />
        );
      case 'persona':
        return (
          <Select id={id} label={c.etiqueta} value={valor} onChange={(e) => poner({ [c.clave]: e.target.value })} {...dis}>
            <option value="">Sin asignar</option>
            {profiles
              .filter((p) => (p.activo && (tieneRol(p, area) || p.rol_principal === 'CEO')) || p.id === valor)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} · {ROL_CORTO[p.rol_principal]}
                </option>
              ))}
          </Select>
        );
      case 'app': {
        const lista = apps.filter((a) => !a.archivada || a.id === valor);
        return (
          <Select
            id={id}
            label={c.etiqueta}
            value={valor}
            onChange={(e) => poner({ [c.clave]: e.target.value, activo_nombre: lista.find((x) => x.id === e.target.value)?.nombre ?? '' })}
            {...dis}
          >
            <option value="">{c.vacio}</option>
            {/* Si lo elegido ya no está en la lista, se muestra igual con el nombre que se guardó. */}
            {valor && !lista.some((x) => x.id === valor) && <option value={valor}>{borrador.valores.activo_nombre || 'Ya no existe'}</option>}
            {lista.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}
              </option>
            ))}
          </Select>
        );
      }
      case 'texto':
        return (
          <>
            <Input
              id={id}
              label={c.etiqueta}
              value={valor}
              list={c.sugerencias ? `${id}-sug` : undefined}
              // El código UTM se limpia al teclear, igual que en el formulario de campaña.
              onChange={(e) => poner({ [c.clave]: c.codigo ? e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '') : e.target.value })}
              placeholder={c.placeholder}
              maxLength={TEXTO_CAMPO_MAX}
              className={c.codigo ? 'font-mono !text-[13px]' : ''}
              {...dis}
            />
            {c.sugerencias && (
              <datalist id={`${id}-sug`}>
                {c.sugerencias.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            )}
          </>
        );
      case 'dinero':
        return (
          <Input
            id={id}
            label={c.etiqueta}
            value={valor}
            inputMode="decimal"
            onChange={(e) => poner({ [c.clave]: e.target.value.replace(/[^0-9.,]/g, '') })}
            placeholder={c.placeholder}
            {...dis}
          />
        );
      case 'fechahora':
        return <Input id={id} type="datetime-local" label={c.etiqueta} value={toDateTimeInput(valor)} onChange={(e) => poner({ [c.clave]: e.target.value })} {...dis} />;
      case 'etiquetas':
        return <Input id={id} label={c.etiqueta} value={valor} onChange={(e) => poner({ [c.clave]: e.target.value })} placeholder={c.placeholder} {...dis} />;
      case 'enlaces': {
        const cambiar = (i: number, patch: Partial<Entregable>) => ponerEnlaces(borrador.enlaces.map((e, j) => (j === i ? { ...e, ...patch } : e)));
        return (
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-ink-secondary">{c.etiqueta}</p>
              {!readOnly && borrador.enlaces.length < ENLACES_MAX && (
                <Button variant="ghost" size="sm" type="button" onClick={() => ponerEnlaces([...borrador.enlaces, { titulo: '', url: '' }])}>
                  <Plus className="h-3.5 w-3.5" /> Añadir enlace
                </Button>
              )}
            </div>
            {borrador.enlaces.length === 0 ? (
              <p className="rounded-md border border-dashed border-line-strong px-3 py-3 text-xs text-ink-muted">{c.ayuda}</p>
            ) : (
              <ul className="space-y-2">
                {borrador.enlaces.map((e, i) => (
                  <li key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] items-center gap-2">
                    <Input aria-label="Título del enlace" value={e.titulo} onChange={(ev) => cambiar(i, { titulo: ev.target.value })} placeholder="Figma" {...dis} />
                    <Input aria-label="Dirección del enlace" value={e.url} onChange={(ev) => cambiar(i, { url: ev.target.value })} placeholder="https://…" {...dis} />
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => ponerEnlaces(borrador.enlaces.filter((_, j) => j !== i))}
                        className="rounded-md p-2 text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger"
                        aria-label="Quitar enlace"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      }
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {camposDe(area).map((c) => (
        <div key={c.clave} className={`min-w-0 ${ancho(c)}`}>
          {campo(c)}
        </div>
      ))}
    </div>
  );
}
