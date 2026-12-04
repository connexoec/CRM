import { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Plus, RefreshCw, Save, Trash2, Webhook } from 'lucide-react';
import { Badge, Button, ConfirmModal, Input, Modal, Select, Switch } from '@/components/ui';
import { useCreateIngestSource, useDeleteIngestSource, useIngestSources, useRotateIngestToken, useSaveCrmConfig, useSimulateIncomingLead, useUpdateIngestSource } from '@/hooks/useHub';
import { fmtInt, relativeTime } from '@/lib/format';
import { MODO_DISTRIBUCION_AYUDA, MODO_DISTRIBUCION_LABEL, MODO_PUENTE_LABEL } from '@/lib/labels';
import { isSupabaseConfigured } from '@/lib/supabase';
import { notify } from '@/store/uiStore';
import { MODOS_DISTRIBUCION, MODOS_PUENTE } from '@/types/domain';
import type { CrmConfig, IngestSource, ModoDistribucion, ModoPuente, TipoFuente } from '@/types/domain';
import { Aviso } from './parts';

// ── Reglas de reparto y del puente ──────────────────────────────────────────

export function ReglasPanel({ config, esCeo }: { config: CrmConfig | undefined; esCeo: boolean }) {
  const save = useSaveCrmConfig();
  const [modo, setModo] = useState<ModoDistribucion>('MANUAL');
  const [cupo, setCupo] = useState('0');
  const [sede, setSede] = useState(false);
  const [sla, setSla] = useState('24');
  const [dedupe, setDedupe] = useState('30');
  const [puente, setPuente] = useState<ModoPuente>('SOLO_LECTURA');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!config) return;
    setModo(config.modo_distribucion);
    setCupo(String(config.capacidad_max));
    setSede(config.solo_misma_sede);
    setSla(String(config.sla_contacto_horas));
    setDedupe(String(config.dedupe_dias));
    setPuente(config.modo_puente);
    setError(undefined);
  }, [config]);

  if (!config) return null;

  const n = { cupo: Number(cupo), sla: Number(sla), dedupe: Number(dedupe) };
  const cambio = modo !== config.modo_distribucion || n.cupo !== config.capacidad_max || sede !== config.solo_misma_sede || n.sla !== config.sla_contacto_horas || n.dedupe !== config.dedupe_dias || puente !== config.modo_puente;
  const dis = !esCeo;

  async function guardar() {
    if (!Number.isInteger(n.cupo) || n.cupo < 0 || n.cupo > 500) return setError('El cupo debe estar entre 0 (sin tope) y 500 prospectos.');
    if (!Number.isInteger(n.sla) || n.sla < 1 || n.sla > 168) return setError('El plazo de primer contacto debe estar entre 1 y 168 horas.');
    if (!Number.isInteger(n.dedupe) || n.dedupe < 1 || n.dedupe > 365) return setError('Los días para detectar duplicados deben estar entre 1 y 365.');
    try {
      await save.mutateAsync({ modo_distribucion: modo, capacidad_max: n.cupo, solo_misma_sede: sede, sla_contacto_horas: n.sla, dedupe_dias: n.dedupe, modo_puente: puente });
      notify('Reglas guardadas.', 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <section className="glass-panel rounded-lg">
      <header className="border-b border-line px-4 py-3">
        <h2 className="card-title">Reglas de reparto y del puente</h2>
        <p className="mt-0.5 text-xs text-ink-muted">Cómo se reparten los prospectos nuevos y qué puede hacer el Hub en Connexo Sellers. Solo el CEO las cambia.</p>
      </header>
      <div className="space-y-5 p-4 sm:p-5">
        <fieldset disabled={dis} className="min-w-0">
          <legend className="eyebrow mb-2">Distribución</legend>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Modo de distribución">
            {MODOS_DISTRIBUCION.map((m) => (
              <label key={m} className={`flex cursor-pointer items-start gap-3 rounded-md border px-3.5 py-3 transition-colors ${modo === m ? 'border-accent/50 bg-accent/[0.07]' : 'border-line hover:border-line-strong'} ${dis ? 'cursor-not-allowed opacity-70' : ''}`}>
                <input type="radio" name="distribucion" className="mt-1 accent-[rgb(var(--c-accent))]" checked={modo === m} onChange={() => setModo(m)} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium text-ink-primary">{MODO_DISTRIBUCION_LABEL[m]}</span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-ink-muted">{MODO_DISTRIBUCION_AYUDA[m]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Input id="r-cupo" type="number" min={0} max={500} label="Cupo por vendedor" value={cupo} onChange={(e) => setCupo(e.target.value)} disabled={dis} />
            <p className="mt-1.5 text-[11.5px] text-ink-muted">Prospectos abiertos a la vez. 0 = sin tope.</p>
          </div>
          <div>
            <Input id="r-sla" type="number" min={1} max={168} label="Plazo de primer contacto (h)" value={sla} onChange={(e) => setSla(e.target.value)} disabled={dis} />
            <p className="mt-1.5 text-[11.5px] text-ink-muted">Pasado este tiempo sin contacto se marca como desatendido.</p>
          </div>
          <div>
            <Input id="r-dedupe" type="number" min={1} max={365} label="Detectar duplicados (días)" value={dedupe} onChange={(e) => setDedupe(e.target.value)} disabled={dis} />
            <p className="mt-1.5 text-[11.5px] text-ink-muted">Mismo teléfono o correo dentro de este plazo = mismo prospecto.</p>
          </div>
        </div>

        <label className={`flex items-start gap-3 ${dis ? 'opacity-70' : ''}`}>
          <Switch checked={sede} onChange={() => setSede((v) => !v)} label="Repartir solo dentro de la misma sede" disabled={dis} />
          <span>
            <span className="block text-[13px] font-medium text-ink-primary">Solo dentro de la misma sede</span>
            <span className="block text-[12px] leading-snug text-ink-muted">Si el prospecto trae sede, solo se le reparte a vendedores de esa sede.</span>
          </span>
        </label>

        <fieldset disabled={dis} className="min-w-0">
          <legend className="eyebrow mb-2">Puente con Connexo Sellers</legend>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Modo del puente">
            {MODOS_PUENTE.map((m) => (
              <label key={m} className={`flex cursor-pointer items-start gap-3 rounded-md border px-3.5 py-3 transition-colors ${puente === m ? 'border-accent/50 bg-accent/[0.07]' : 'border-line hover:border-line-strong'} ${dis ? 'cursor-not-allowed opacity-70' : ''}`}>
                <input type="radio" name="puente" className="mt-1 accent-[rgb(var(--c-accent))]" checked={puente === m} onChange={() => setPuente(m)} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium text-ink-primary">{MODO_PUENTE_LABEL[m]}</span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-ink-muted">
                    {m === 'SOLO_LECTURA' ? 'El Hub solo lee Sellers. No escribe nada allá: es el modo más seguro y el recomendado para empezar.' : 'Además de leer, el Hub puede dejar en una cola avisos de prospectos asignados y pagos pendientes, que Sellers recibe en la siguiente sincronización.'}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {error && <p className="text-xs text-danger">{error}</p>}
        {esCeo ? (
          <div className="flex items-center justify-end gap-3">
            {cambio && <span className="text-[12px] text-ink-muted">Hay cambios sin guardar.</span>}
            <Button loading={save.isPending} disabled={!cambio} onClick={() => void guardar()}>
              <Save className="h-4 w-4" /> Guardar reglas
            </Button>
          </div>
        ) : (
          <Aviso tono="info">Estas reglas las cambia el CEO. Tú las ves para saber cómo se reparten los prospectos.</Aviso>
        )}
      </div>
    </section>
  );
}

// ── Fuentes de ingesta ──────────────────────────────────────────────────────

const urlIngesta = () => {
  const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://TU-PROYECTO.supabase.co';
  return `${base.replace(/\/$/, '')}/functions/v1/crm-ingesta`;
};

const ejemploCurl = (token: string) =>
  `curl -X POST "${urlIngesta()}" \\\n  -H "Authorization: Bearer ${token}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"nombre":"Ana Pérez","telefono":"0991234567","email":"ana@correo.com","mensaje":"Quiero el plan PRO"}'`;

export function IngestaPanel({ esCeo, puedeCrear }: { esCeo: boolean; puedeCrear: boolean }) {
  const { data: fuentes = [], isLoading } = useIngestSources(esCeo);
  const create = useCreateIngestSource();
  const rotate = useRotateIngestToken();
  const update = useUpdateIngestSource();
  const del = useDeleteIngestSource();
  const simular = useSimulateIncomingLead();
  const [nueva, setNueva] = useState(false);
  const [token, setToken] = useState<{ nombre: string; valor: string } | null>(null);
  const [rotar, setRotar] = useState<IngestSource | null>(null);
  const [borrar, setBorrar] = useState<IngestSource | null>(null);

  async function confirmarRotar() {
    if (!rotar) return;
    try {
      const valor = await rotate.mutateAsync(rotar.id);
      setToken({ nombre: rotar.nombre, valor });
      setRotar(null);
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function confirmarBorrar() {
    if (!borrar) return;
    try {
      await del.mutateAsync(borrar.id);
      notify(`La fuente «${borrar.nombre}» se eliminó. Su token ya no funciona.`, 'success');
      setBorrar(null);
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function simularEnvio() {
    try {
      const l = await simular.mutateAsync();
      notify(`Llegó «${l.nombre}» por ${l.fuente ?? 'una fuente'}. Revisa Prospectos.`, 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <section className="glass-panel rounded-lg">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 className="card-title">Fuentes de prospectos</h2>
          <p className="mt-0.5 text-xs text-ink-muted">Formularios web, Meta Lead Ads, Zapier… cada fuente tiene su propio token para entregar prospectos al CRM.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isSupabaseConfigured && puedeCrear && (
            <Button size="sm" variant="secondary" loading={simular.isPending} onClick={() => void simularEnvio()} title="Solo en la demo: hace llegar un prospecto como si lo hubiera enviado una fuente">
              <Webhook className="h-3.5 w-3.5" /> Simular un envío
            </Button>
          )}
          {esCeo && (
            <Button size="sm" onClick={() => setNueva(true)}>
              <Plus className="h-3.5 w-3.5" /> Nueva fuente
            </Button>
          )}
        </div>
      </header>

      {!esCeo ? (
        <div className="p-4">
          <Aviso tono="info">Las fuentes y sus tokens las administra el CEO.</Aviso>
        </div>
      ) : isLoading ? (
        <p className="px-4 py-8 text-center text-sm text-ink-muted">Cargando…</p>
      ) : fuentes.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <p className="text-sm text-ink-secondary">Todavía no hay fuentes. Crea una para recibir prospectos automáticamente.</p>
        </div>
      ) : (
        <ul className="divide-hair">
          {fuentes.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5">
              <div className="min-w-0 flex-1 basis-56">
                <p className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-ink-primary">
                  {f.nombre}
                  <Badge variant={f.tipo === 'WEBHOOK' ? 'info' : 'default'}>{f.tipo === 'WEBHOOK' ? 'Webhook' : 'Formulario'}</Badge>
                  {!f.activa && <Badge variant="warning">Desactivada</Badge>}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-ink-muted">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <KeyRound className="h-3 w-3" aria-hidden /> {f.token_prefijo}…
                  </span>
                  {f.utm_campaign && <span className="font-mono">{f.utm_campaign}</span>}
                  <span>
                    <span className="num text-ink-secondary">{fmtInt(f.total_recibidos)}</span> recibidos
                  </span>
                  <span>{f.ultimo_uso ? `último ${relativeTime(f.ultimo_uso)}` : 'sin uso todavía'}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={f.activa} onChange={() => update.mutate({ id: f.id, patch: { activa: !f.activa } })} label={f.activa ? `Desactivar ${f.nombre}` : `Activar ${f.nombre}`} disabled={update.isPending} />
                <Button size="sm" variant="secondary" onClick={() => setRotar(f)}>
                  <RefreshCw className="h-3.5 w-3.5" /> Nuevo token
                </Button>
                <Button size="sm" variant="ghost" aria-label={`Eliminar ${f.nombre}`} onClick={() => setBorrar(f)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <NuevaFuenteModal
        open={nueva}
        onClose={() => setNueva(false)}
        guardando={create.isPending}
        onCrear={async (v) => {
          try {
            const r = await create.mutateAsync(v);
            setNueva(false);
            setToken({ nombre: r.source.nombre, valor: r.token });
          } catch {
            /* el aviso lo muestra la mutación */
          }
        }}
      />
      <TokenModal token={token} onClose={() => setToken(null)} />
      <ConfirmModal open={!!rotar} title="Generar un token nuevo" message={`El token actual de «${rotar?.nombre}» dejará de funcionar de inmediato: tendrás que actualizarlo donde lo uses. El nuevo se muestra una sola vez.`} confirmLabel="Generar token" loading={rotate.isPending} onConfirm={() => void confirmarRotar()} onClose={() => setRotar(null)} />
      <ConfirmModal open={!!borrar} title="Eliminar fuente" message={`Se eliminará «${borrar?.nombre}» y su token dejará de funcionar. Los prospectos que ya trajo se conservan.`} loading={del.isPending} onConfirm={() => void confirmarBorrar()} onClose={() => setBorrar(null)} />
    </section>
  );
}

function NuevaFuenteModal({ open, onClose, onCrear, guardando }: { open: boolean; onClose: () => void; onCrear: (v: { nombre: string; tipo: TipoFuente; utm_campaign: string | null; utm_source: string | null }) => Promise<void>; guardando: boolean }) {
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<TipoFuente>('FORMULARIO');
  const [utm, setUtm] = useState('');
  const [origen, setOrigen] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (open) {
      setNombre('');
      setTipo('FORMULARIO');
      setUtm('');
      setOrigen('');
      setError(undefined);
    }
  }, [open]);

  function enviar() {
    if (!nombre.trim()) return setError('Ponle un nombre para reconocerla (ej. «Formulario de la web»).');
    if (utm && !/^[a-z0-9][a-z0-9_-]*$/.test(utm)) return setError('El código de campaña solo lleva minúsculas, números, guion y guion bajo.');
    void onCrear({ nombre: nombre.trim(), tipo, utm_campaign: utm.trim() || null, utm_source: origen.trim() || null });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nueva fuente de prospectos"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={guardando} onClick={enviar}>
            Crear y ver token
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
      >
        <Input id="f-nombre" label="Nombre" value={nombre} onChange={(e) => (setNombre(e.target.value), setError(undefined))} placeholder="Ej. Meta Lead Ads" autoFocus />
        <Select id="f-tipo" label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoFuente)}>
          <option value="FORMULARIO">Formulario (una página web o landing)</option>
          <option value="WEBHOOK">Webhook (Meta, Zapier, otra aplicación)</option>
        </Select>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Input id="f-utm" label="Campaña por defecto (opcional)" value={utm} onChange={(e) => (setUtm(e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '')), setError(undefined))} placeholder="lanzamiento-pro-2026-12" className="font-mono !text-[13px]" />
            <p className="mt-1.5 text-[11.5px] text-ink-muted">Si el envío no trae <span className="num">utm_campaign</span>, se usa este código. Une el prospecto con su campaña de Marketing.</p>
          </div>
          <Input id="f-origen" label="Origen (utm_source, opcional)" value={origen} onChange={(e) => setOrigen(e.target.value)} placeholder="meta" />
        </div>
        {error && <p className="text-xs text-danger">{error}</p>}
      </form>
    </Modal>
  );
}

function TokenModal({ token, onClose }: { token: { nombre: string; valor: string } | null; onClose: () => void }) {
  const [copiado, setCopiado] = useState<'token' | 'curl' | null>(null);

  useEffect(() => {
    setCopiado(null);
  }, [token?.valor]);

  async function copiar(texto: string, que: 'token' | 'curl') {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(que);
      window.setTimeout(() => setCopiado(null), 2000);
    } catch {
      notify('No se pudo copiar: selecciona el texto y cópialo a mano.', 'warning');
    }
  }

  return (
    <Modal
      open={!!token}
      onClose={onClose}
      title={`Token de «${token?.nombre ?? ''}»`}
      size="lg"
      footer={<Button onClick={onClose}>Ya lo guardé</Button>}
    >
      {token && (
        <div className="space-y-4">
          <Aviso>Cópialo ahora: por seguridad solo se muestra esta vez. Si lo pierdes, genera uno nuevo y el anterior deja de funcionar.</Aviso>
          <div>
            <p className="eyebrow mb-1.5">Token</p>
            <div className="flex items-stretch gap-2">
              <code className="min-w-0 flex-1 select-all break-all rounded-md border border-line-strong bg-surface-inset px-3 py-2.5 font-mono text-[12.5px] text-ink-primary">{token.valor}</code>
              <Button variant="secondary" onClick={() => void copiar(token.valor, 'token')} aria-label="Copiar el token">
                {copiado === 'token' ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="eyebrow">Ejemplo de envío</p>
              <button type="button" onClick={() => void copiar(ejemploCurl(token.valor), 'curl')} className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline">
                {copiado === 'curl' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} Copiar
              </button>
            </div>
            <pre className="overflow-x-auto rounded-md border border-line bg-surface-inset px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-ink-secondary">{ejemploCurl(token.valor)}</pre>
            <p className="mt-2 text-[11.5px] leading-snug text-ink-muted">
              Claves aceptadas: <span className="font-mono">nombre</span> (obligatoria), <span className="font-mono">telefono</span> o <span className="font-mono">email</span> (al menos uno), <span className="font-mono">empresa, ciudad, mensaje, perfil, plan_interes, sede_id, utm_campaign, utm_source, utm_medium</span>. Si el contacto ya existe, no se duplica: queda anotado en el prospecto.
            </p>
          </div>
        </div>
      )}
    </Modal>
  );
}
