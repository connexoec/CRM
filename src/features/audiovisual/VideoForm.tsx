import { Plus, Trash2 } from 'lucide-react';
import { AvisoFechaDireccion } from '@/components/AvisoFechaDireccion';
import { SelectorVarias } from '@/components/SelectorVarias';
import { Button, Input, Select, Textarea } from '@/components/ui';
import { etapaDe, faseDe, GUION_MAX, llevaVozEnOff, RECURSOS_MAX, videoDe } from '@/lib/audiovisual';
import { toDateInput, toDateTimeInput } from '@/lib/format';
import { ETAPA_VIDEO_LABEL, FORMATOS_VIDEO, PRIORIDAD_LABEL, RED_LABEL, ROL_CORTO, TIPO_RECURSO_LABEL, TIPO_VIDEO_LABEL, VOZ_VIDEO_LABEL } from '@/lib/labels';
import { tieneRol } from '@/lib/permissions';
import { safeUrl } from '@/lib/url';
import { ETAPAS_VIDEO, FASES_PREVIAS, PRIORIDADES, REDES_SOCIALES, TIPOS_RECURSO, TIPOS_VIDEO, VOCES_VIDEO } from '@/types/domain';
import type { OpcionPublicacion } from '@/lib/disenoEnlaces';
import type {
  Entregable,
  EtapaVideo,
  FasePrevia,
  NewTask,
  Prioridad,
  Profile,
  Recurso,
  RedSocial,
  Task,
  TaskEstado,
  TipoRecurso,
  TipoVideo,
  VozVideo,
} from '@/types/domain';

/** Los valores editables de un video, tal como los maneja el formulario. */
export interface VideoFormValues {
  titulo: string;
  descripcion: string;
  etapa: EtapaVideo;
  tipo: TipoVideo | '';
  prioridad: Prioridad;
  asignado_a: string;
  fecha_limite: string; // YYYY-MM-DD
  voz: VozVideo | '';
  voz_quien: string;
  voz_lista: boolean;
  guion: string;
  duracion: string;
  formato: string;
  redes: RedSocial[];
  grabacion_en: string; // YYYY-MM-DDTHH:mm
  grabacion_lugar: string;
  persona: string;
  consentimiento: boolean;
  recursos: Recurso[];
  /** El material final: lo que se publica. Es lo que Redes abre. */
  entregables: Entregable[];
  social_post_id: string;
  etiquetas: string;
}

export const VIDEO_VACIO: VideoFormValues = {
  titulo: '',
  descripcion: '',
  etapa: 'GUION',
  tipo: 'REEL',
  prioridad: 'MEDIA',
  asignado_a: '',
  fecha_limite: '',
  voz: '',
  voz_quien: '',
  voz_lista: false,
  guion: '',
  duracion: '',
  formato: FORMATOS_VIDEO[0],
  redes: ['INSTAGRAM'],
  grabacion_en: '',
  grabacion_lugar: '',
  persona: '',
  consentimiento: false,
  recursos: [],
  entregables: [],
  social_post_id: '',
  etiquetas: '',
};

export function videoToValues(t: Task): VideoFormValues {
  const v = videoDe(t);
  return {
    titulo: t.titulo,
    descripcion: t.descripcion ?? '',
    etapa: etapaDe(t),
    tipo: v.tipo ?? '',
    prioridad: t.prioridad,
    asignado_a: t.asignado_a ?? '',
    fecha_limite: toDateInput(t.fecha_limite),
    voz: v.voz ?? '',
    voz_quien: v.voz_quien ?? '',
    voz_lista: !!v.voz_lista,
    guion: v.guion ?? '',
    duracion: v.duracion ?? '',
    formato: t.metadata_json.formato ?? '',
    redes: v.redes ?? [],
    grabacion_en: toDateTimeInput(v.grabacion_en),
    grabacion_lugar: v.grabacion_lugar ?? '',
    persona: v.persona ?? '',
    consentimiento: !!v.consentimiento,
    recursos: v.recursos ?? [],
    entregables: t.metadata_json.entregables ?? [],
    social_post_id: t.metadata_json.social_post_id ?? '',
    etiquetas: t.etiquetas.join(', '),
  };
}

const ESTADO_DE_ETAPA: Record<EtapaVideo, TaskEstado> = {
  IDEA: 'PENDIENTE',
  GUION: 'PENDIENTE',
  GRABACION: 'PENDIENTE',
  EDICION: 'EN_DISENO',
  REVISION: 'EN_REVISION',
  AJUSTES: 'AJUSTES',
  APROBADO: 'APROBADO',
  EN_REDES: 'APROBADO',
};

const esFase = (e: EtapaVideo): e is FasePrevia => (FASES_PREVIAS as readonly string[]).includes(e);

/** La fecha de entrega cierra a las 18:00 hora local del día elegido. */
const limiteIso = (dia: string): string | null => (dia ? new Date(`${dia}T18:00:00`).toISOString() : null);

const enlaces = <T extends { titulo: string; url: string }>(lista: T[], porDefecto: string): T[] =>
  lista.map((e) => ({ ...e, titulo: e.titulo.trim() || porDefecto, url: safeUrl(e.url) ?? '' })).filter((e) => e.url);

/** Convierte el formulario en la tarea. Lo que no muestra el formulario (lista de verificación, envío a Redes…) se conserva. */
export function valuesToVideoTask(v: VideoFormValues, base?: Task): NewTask {
  const entregables = enlaces(v.entregables, 'Video final');
  // La fase previa se conserva mientras el video está en edición o más adelante, para poder volver atrás sin perderla.
  const fase = esFase(v.etapa) ? v.etapa : base ? faseDe(base) : 'GUION';
  const video = videoDe({
    metadata_json: {
      video: {
        fase,
        tipo: v.tipo || undefined,
        voz: v.voz || undefined,
        voz_quien: v.voz_quien,
        voz_lista: v.voz_lista,
        duracion: v.duracion,
        redes: v.redes,
        guion: v.guion,
        grabacion_en: v.grabacion_en ? new Date(v.grabacion_en).toISOString() : undefined,
        grabacion_lugar: v.grabacion_lugar,
        persona: v.persona,
        consentimiento: v.consentimiento,
        recursos: enlaces(v.recursos, 'Recurso'),
      },
    },
  });
  return {
    area: 'AUDIOVISUAL',
    titulo: v.titulo.trim(),
    descripcion: v.descripcion.trim() || null,
    prioridad: v.prioridad,
    estado: ESTADO_DE_ETAPA[v.etapa],
    asignado_a: v.asignado_a || null,
    fecha_limite: limiteIso(v.fecha_limite),
    etiquetas: v.etiquetas
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    metadata_json: {
      ...(base?.metadata_json ?? {}),
      formato: v.formato.trim() || undefined,
      entregables: entregables.length ? entregables : undefined,
      social_post_id: v.social_post_id || undefined,
      video,
    },
  };
}

interface CamposProps {
  values: VideoFormValues;
  onChange: (patch: Partial<VideoFormValues>) => void;
  profiles: Profile[];
  readOnly?: boolean;
  /** La fecha la manda Dirección General: se ve pero no se cambia. */
  fechaBloqueada?: boolean;
  /** Dirección General: la única que pone o quita «Aprobado». */
  puedeAprobar?: boolean;
  /** Ya se envió a Redes: la publicación no se cambia desde aquí. */
  enviado?: boolean;
  /** Publicaciones entre las que elegir (solo quien edita Audiovisual y ve Redes). */
  publicaciones?: OpcionPublicacion[];
  errors?: Partial<Record<'titulo', string>>;
}

const casilla = 'h-4 w-4 shrink-0 cursor-pointer accent-[rgb(var(--c-accent))] disabled:cursor-default';

function Seccion({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 border-t border-line pt-4">
      <legend className="eyebrow float-left mb-1 w-full">{titulo}</legend>
      {ayuda && <p className="clear-both text-xs text-ink-muted">{ayuda}</p>}
      <div className="clear-both space-y-4">{children}</div>
    </fieldset>
  );
}

interface ListaEnlacesProps<T extends { titulo: string; url: string }> {
  lista: T[];
  onChange: (lista: T[]) => void;
  nuevo: T;
  readOnly?: boolean;
  vacio: string;
  agregar: string;
  max?: number;
  extra?: (item: T, cambiar: (patch: Partial<T>) => void) => React.ReactNode;
}

function ListaEnlaces<T extends { titulo: string; url: string }>({ lista, onChange, nuevo, readOnly, vacio, agregar, max = 20, extra }: ListaEnlacesProps<T>) {
  const cambiar = (i: number, patch: Partial<T>) => onChange(lista.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const dis = readOnly ? { disabled: true } : {};
  return (
    <div>
      {lista.length === 0 ? (
        <p className="rounded-md border border-dashed border-line-strong px-3 py-3 text-xs text-ink-muted">{vacio}</p>
      ) : (
        <ul className="space-y-2">
          {lista.map((e, i) => (
            <li key={i} className={`grid items-center gap-2 ${extra ? 'grid-cols-[1fr_auto] sm:grid-cols-[1fr_1.4fr_auto_auto]' : 'grid-cols-[1fr_1.6fr_auto]'}`}>
              <Input aria-label="Título del enlace" value={e.titulo} onChange={(ev) => cambiar(i, { titulo: ev.target.value } as Partial<T>)} placeholder="Nombre" {...dis} />
              <div className={extra ? 'col-span-2 sm:col-span-1' : ''}>
                <Input aria-label="URL" value={e.url} onChange={(ev) => cambiar(i, { url: ev.target.value } as Partial<T>)} placeholder="https://drive.google.com/…" {...dis} />
              </div>
              {extra?.(e, (patch) => cambiar(i, patch))}
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onChange(lista.filter((_, j) => j !== i))}
                  className="justify-self-end rounded-md p-2 text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger"
                  aria-label="Quitar enlace"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && lista.length < max && (
        <Button variant="ghost" size="sm" type="button" className="mt-2" onClick={() => onChange([...lista, nuevo])}>
          <Plus className="h-3.5 w-3.5" /> {agregar}
        </Button>
      )}
    </div>
  );
}

export function VideoFields({ values: v, onChange, profiles, readOnly, fechaBloqueada, puedeAprobar, enviado, publicaciones, errors }: CamposProps) {
  const dis = readOnly ? { disabled: true } : {};
  const disFecha = readOnly || fechaBloqueada ? { disabled: true } : {};
  const conVoz = !!v.voz && v.voz !== 'SIN_VOZ';
  const enOff = llevaVozEnOff({ voz: v.voz || undefined });
  const etapas = ETAPAS_VIDEO.filter((e) => e === v.etapa || (e !== 'EN_REDES' && (puedeAprobar || e !== 'APROBADO')));

  return (
    <div className="space-y-4">
      <Input
        id="titulo"
        label="Título"
        required
        value={v.titulo}
        onChange={(e) => onChange({ titulo: e.target.value })}
        placeholder="Ej. Reel «Seis negocios, un solo enlace»"
        error={errors?.titulo}
        {...dis}
      />

      <Textarea
        id="descripcion"
        label="Idea / brief"
        value={v.descripcion}
        onChange={(e) => onChange({ descripcion: e.target.value })}
        placeholder="De qué trata, qué debe quedar claro, referencias, tono…"
        rows={3}
        {...dis}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          id="etapa"
          label="Etapa"
          value={v.etapa}
          onChange={(e) => onChange({ etapa: e.target.value as EtapaVideo })}
          disabled={readOnly || (!puedeAprobar && (v.etapa === 'APROBADO' || v.etapa === 'EN_REDES'))}
        >
          {etapas.map((e) => (
            <option key={e} value={e}>
              {ETAPA_VIDEO_LABEL[e]}
            </option>
          ))}
        </Select>
        <Select id="tipo" label="Tipo de video" value={v.tipo} onChange={(e) => onChange({ tipo: e.target.value as TipoVideo | '' })} {...dis}>
          <option value="">Sin definir</option>
          {TIPOS_VIDEO.map((t) => (
            <option key={t} value={t}>
              {TIPO_VIDEO_LABEL[t]}
            </option>
          ))}
        </Select>
        <Select id="asignado" label="Responsable" value={v.asignado_a} onChange={(e) => onChange({ asignado_a: e.target.value })} {...dis}>
          <option value="">Sin asignar</option>
          {profiles
            .filter((p) => p.activo && (tieneRol(p, 'AUDIOVISUAL') || p.rol_principal === 'CEO' || p.id === v.asignado_a))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} · {ROL_CORTO[p.rol_principal]}
              </option>
            ))}
        </Select>
        <Select id="prioridad" label="Prioridad" value={v.prioridad} onChange={(e) => onChange({ prioridad: e.target.value as Prioridad })} {...dis}>
          {PRIORIDADES.map((p) => (
            <option key={p} value={p}>
              {PRIORIDAD_LABEL[p]}
            </option>
          ))}
        </Select>
        <Input id="limite" type="date" label="Fecha de entrega" value={v.fecha_limite} onChange={(e) => onChange({ fecha_limite: e.target.value })} {...disFecha} />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Input id="duracion" label="Duración" list="duraciones-video" value={v.duracion} onChange={(e) => onChange({ duracion: e.target.value })} placeholder="30 s" maxLength={40} {...dis} />
            <datalist id="duraciones-video">
              {['15 s', '30 s', '60 s', '90 s'].map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </div>
          <div>
            <Input id="formato" label="Formato" list="formatos-video" value={v.formato} onChange={(e) => onChange({ formato: e.target.value })} placeholder="9:16 · 1080×1920" {...dis} />
            <datalist id="formatos-video">
              {FORMATOS_VIDEO.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>
        </div>
      </div>

      {fechaBloqueada && <AvisoFechaDireccion />}

      <SelectorVarias
        etiqueta="Se publica en"
        opciones={REDES_SOCIALES.map((r) => ({ valor: r, etiqueta: RED_LABEL[r] }))}
        valor={v.redes}
        onChange={(redes) => onChange({ redes: redes as RedSocial[] })}
        disabled={readOnly}
      />

      <Seccion titulo="Guion y voz">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select id="voz" label="Voz" value={v.voz} onChange={(e) => onChange({ voz: e.target.value as VozVideo | '' })} {...dis}>
            <option value="">Sin definir</option>
            {VOCES_VIDEO.map((x) => (
              <option key={x} value={x}>
                {VOZ_VIDEO_LABEL[x]}
              </option>
            ))}
          </Select>
          {conVoz && (
            <Input id="voz-quien" label="Quién habla" value={v.voz_quien} onChange={(e) => onChange({ voz_quien: e.target.value })} placeholder="Nombre" maxLength={120} {...dis} />
          )}
        </div>
        {enOff && (
          <label className="flex items-center gap-2.5 text-[13px] text-ink-primary">
            <input type="checkbox" className={casilla} checked={v.voz_lista} onChange={(e) => onChange({ voz_lista: e.target.checked })} {...dis} />
            La voz en off ya está grabada
          </label>
        )}
        <Textarea
          id="guion"
          label="Guion"
          value={v.guion}
          onChange={(e) => onChange({ guion: e.target.value })}
          placeholder={'Gancho (primeros 3 segundos)…\nQué se ve y qué se dice…\nCierre y llamada a la acción…'}
          rows={6}
          maxLength={GUION_MAX}
          {...dis}
        />
      </Seccion>

      <Seccion titulo="Grabación">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="grabacion-en" type="datetime-local" label="Día y hora de grabación" value={v.grabacion_en} onChange={(e) => onChange({ grabacion_en: e.target.value })} {...dis} />
          <Input id="grabacion-lugar" label="Lugar" value={v.grabacion_lugar} onChange={(e) => onChange({ grabacion_lugar: e.target.value })} placeholder="Estudio, local del cliente…" maxLength={200} {...dis} />
        </div>
        {(v.tipo === 'TESTIMONIO' || v.persona) && (
          <>
            <Input id="persona" label="Quién da el testimonio" value={v.persona} onChange={(e) => onChange({ persona: e.target.value })} placeholder="Nombre y negocio" maxLength={120} {...dis} />
            <label className="flex items-center gap-2.5 text-[13px] text-ink-primary">
              <input type="checkbox" className={casilla} checked={v.consentimiento} onChange={(e) => onChange({ consentimiento: e.target.checked })} {...dis} />
              Dio permiso para usar su imagen y su voz
            </label>
          </>
        )}
      </Seccion>

      <Seccion titulo="Recursos para trabajar" ayuda="Grabación en bruto, música, referencias, portada… (enlaces de Drive u otros).">
        <ListaEnlaces<Recurso>
          lista={v.recursos}
          onChange={(recursos) => onChange({ recursos })}
          nuevo={{ titulo: '', url: '', tipo: 'BRUTO' }}
          readOnly={readOnly}
          max={RECURSOS_MAX}
          vacio="Sin recursos todavía."
          agregar="Añadir recurso"
          extra={(r, cambiar) => (
            <select
              aria-label="Tipo de recurso"
              value={r.tipo}
              disabled={readOnly}
              onChange={(e) => cambiar({ tipo: e.target.value as TipoRecurso })}
              className="glass-input h-10 rounded-md px-2 text-[12.5px] text-ink-primary outline-none"
            >
              {TIPOS_RECURSO.map((t) => (
                <option key={t} value={t}>
                  {TIPO_RECURSO_LABEL[t]}
                </option>
              ))}
            </select>
          )}
        />
      </Seccion>

      <Seccion titulo="Material final" ayuda="Solo lo que se publica. Es lo que Dirección revisa y lo que Redes va a abrir.">
        <ListaEnlaces<Entregable>
          lista={v.entregables}
          onChange={(entregables) => onChange({ entregables })}
          nuevo={{ titulo: '', url: '' }}
          readOnly={readOnly}
          vacio="Pega aquí el enlace de Drive del video terminado."
          agregar="Añadir enlace del material final"
        />
      </Seccion>

      <Seccion titulo="Más datos">
        <Input id="etiquetas" label="Etiquetas" value={v.etiquetas} onChange={(e) => onChange({ etiquetas: e.target.value })} placeholder="producto, barbería, campaña-diciembre" {...dis} />
        {publicaciones && (
          <div>
            <Select
              id="publicacion-redes"
              label="Publicación de Redes"
              value={v.social_post_id}
              onChange={(e) => onChange({ social_post_id: e.target.value })}
              disabled={readOnly || enviado}
            >
              <option value="">Ninguna todavía</option>
              {publicaciones.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.etiqueta}
                </option>
              ))}
            </Select>
            <p className="mt-1.5 text-xs text-ink-muted">
              {enviado ? 'Este video ya se envió: la publicación no se cambia desde aquí.' : 'Si el video es para una publicación que ya existe, elígela. Si no, se crea al enviarlo.'}
            </p>
          </div>
        )}
      </Seccion>
    </div>
  );
}
