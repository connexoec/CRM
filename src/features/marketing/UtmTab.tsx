import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Link2, Pencil, Trash2 } from 'lucide-react';
import { Button, ConfirmModal, Input, Modal, Select } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useCreateUtm, useDeleteUtm, useUpdateUtm } from '@/hooks/useHub';
import { fmtInt, fmtPct } from '@/lib/format';
import { CANAL_LABEL, ETAPAS_EMBUDO } from '@/lib/labels';
import { buildUtmUrl, UTM_POR_CANAL, validarUtm } from '@/lib/marketing';
import { notify } from '@/store/uiStore';
import type { Campaign, UtmLink } from '@/types/domain';
import { BarraFiltros, CanalChip } from './parts';

const SITIO = 'https://www.connexoapp.com';
const SIN_CAMPANA = '__ninguna__';

interface Props {
  campanas: Campaign[];
  utm: UtmLink[];
  /** Campaña con la que se abre el generador (p. ej. desde su detalle). */
  campanaId?: string | null;
}

interface Form {
  campaign: string; // id o SIN_CAMPANA
  nombre: string;
  url: string;
  source: string;
  medium: string;
  campaignCode: string;
  content: string;
  term: string;
}

const vacio = (): Form => ({ campaign: SIN_CAMPANA, nombre: '', url: `${SITIO}/`, source: '', medium: '', campaignCode: '', content: '', term: '' });

export function UtmTab({ campanas, utm, campanaId }: Props) {
  const { can } = useAuth();
  const create = useCreateUtm();
  const update = useUpdateUtm();
  const remove = useDeleteUtm();

  const [f, setF] = useState<Form>(vacio);
  const [error, setError] = useState<string>();
  const [filtro, setFiltro] = useState<string>('todas');
  const [copiado, setCopiado] = useState<string | null>(null);
  const [editando, setEditando] = useState<UtmLink | null>(null);
  const [borrando, setBorrando] = useState<UtmLink | null>(null);

  const porId = useMemo(() => new Map(campanas.map((c) => [c.id, c])), [campanas]);
  const usables = campanas.filter((c) => c.estado !== 'FINALIZADA' && c.estado !== 'RECHAZADA');

  /** Elegir campaña rellena origen, medio y código con los valores del canal. */
  function elegirCampana(id: string, base: Form = f) {
    const c = id === SIN_CAMPANA ? null : porId.get(id);
    setError(undefined);
    setF(
      c
        ? { ...base, campaign: id, source: UTM_POR_CANAL[c.canal].source, medium: UTM_POR_CANAL[c.canal].medium, campaignCode: c.utm_campaign, url: base.url === `${SITIO}/` && c.objetivo === 'VENDEDORES' ? `${SITIO}/red` : base.url }
        : { ...base, campaign: SIN_CAMPANA, campaignCode: '' },
    );
  }

  useEffect(() => {
    if (campanaId && porId.has(campanaId)) {
      elegirCampana(campanaId, vacio());
      setFiltro(campanaId);
    }
    // solo cuando llega una campaña desde fuera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campanaId]);

  const set = (patch: Partial<Form>) => {
    setError(undefined);
    setF((x) => ({ ...x, ...patch }));
  };
  const limpiar = (s: string) => s.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '');

  const entrada = {
    url_destino: f.url,
    utm_source: f.source,
    utm_medium: f.medium,
    utm_campaign: f.campaignCode,
    utm_content: f.content || null,
    utm_term: f.term || null,
  };
  const urlFinal = buildUtmUrl(entrada);
  const problema = f.source || f.medium || f.campaignCode ? validarUtm(entrada) : 'Elige una campaña o completa origen, medio y campaña para armar el enlace.';

  async function guardar() {
    if (!f.nombre.trim()) return setError('Ponle un nombre al enlace para reconocerlo en los reportes.');
    const err = validarUtm(entrada);
    if (err) return setError(err);
    try {
      await create.mutateAsync({ campaign_id: f.campaign === SIN_CAMPANA ? null : f.campaign, nombre: f.nombre.trim(), ...entrada, url_destino: f.url.trim() });
      notify('Enlace guardado. Cópialo y úsalo en el anuncio o la publicación.', 'success');
      setF((x) => ({ ...vacio(), campaign: x.campaign, source: x.source, medium: x.medium, campaignCode: x.campaignCode, url: x.url }));
    } catch {
      /* aviso en la mutación */
    }
  }

  const copiar = async (id: string, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(id);
      setTimeout(() => setCopiado((c) => (c === id ? null : c)), 1600);
    } catch {
      notify('No se pudo copiar; selecciónalo manualmente.', 'warning');
    }
  };

  const visibles = useMemo(
    () => utm.filter((u) => filtro === 'todas' || (filtro === SIN_CAMPANA ? u.campaign_id == null : u.campaign_id === filtro)).sort((a, b) => b.clics - a.clics),
    [utm, filtro],
  );

  return (
    <div className="space-y-5">
      {can('MARKETING', 'crear') && (
        <section className="glass-panel panel-ember rounded-lg p-4 sm:p-5">
          <header className="mb-4">
            <h2 className="card-title">Generador de enlaces con seguimiento</h2>
            <p className="mt-0.5 text-xs text-ink-muted">Cada anuncio o publicación lleva su propio enlace: así se sabe qué pieza trajo a cada postulante o prospecto.</p>
          </header>

          <div className="grid gap-4 md:grid-cols-2">
            <Select id="u-camp" label="Campaña" value={f.campaign} onChange={(e) => elegirCampana(e.target.value)}>
              <option value={SIN_CAMPANA}>Sin campaña (orgánico, bio, correo…)</option>
              {usables.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} · {CANAL_LABEL[c.canal]}
                </option>
              ))}
            </Select>
            <Input id="u-nombre" label="Nombre del enlace" value={f.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Ej. Carrusel de ingresos · versión A" />
            <div className="md:col-span-2">
              <Input id="u-url" label="URL de destino" value={f.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://www.connexoapp.com/red" />
            </div>
            <Input id="u-source" label="Origen (utm_source)" value={f.source} onChange={(e) => set({ source: limpiar(e.target.value) })} placeholder="meta, tiktok, google, instagram…" className="font-mono !text-[13px]" />
            <Input id="u-medium" label="Medio (utm_medium)" value={f.medium} onChange={(e) => set({ medium: limpiar(e.target.value) })} placeholder="paid_social, cpc, social, email…" className="font-mono !text-[13px]" />
            <Input
              id="u-code"
              label="Campaña (utm_campaign)"
              value={f.campaignCode}
              onChange={(e) => set({ campaignCode: limpiar(e.target.value) })}
              disabled={f.campaign !== SIN_CAMPANA}
              placeholder="bio-instagram"
              className="font-mono !text-[13px]"
            />
            <div className="grid grid-cols-2 gap-4">
              <Input id="u-content" label="Contenido (opcional)" value={f.content} onChange={(e) => set({ content: limpiar(e.target.value) })} placeholder="carrusel-a" className="font-mono !text-[13px]" />
              <Input id="u-term" label="Término (opcional)" value={f.term} onChange={(e) => set({ term: limpiar(e.target.value) })} placeholder="tarjeta-digital" className="font-mono !text-[13px]" />
            </div>
          </div>

          <div className="mt-4 rounded-md border border-line bg-surface-base/60 p-3.5">
            <p className="eyebrow mb-2">Vista previa</p>
            {urlFinal && !problema ? (
              <div className="flex items-start gap-2">
                <code className="min-w-0 flex-1 break-all !bg-transparent !p-0 !text-[12.5px] leading-relaxed text-ink-primary">{urlFinal}</code>
                <Button size="sm" variant="secondary" onClick={() => void copiar('preview', urlFinal)}>
                  {copiado === 'preview' ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />} Copiar
                </Button>
              </div>
            ) : (
              <p className="text-[12.5px] text-ink-muted">{problema ?? 'Completa los datos para ver el enlace.'}</p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className={`text-xs ${error ? 'text-danger' : 'text-ink-muted'}`}>{error ?? 'Solo minúsculas, números, guion y guion bajo: así «Meta» y «meta» no se cuentan por separado.'}</p>
            <Button loading={create.isPending} onClick={() => void guardar()}>
              <Link2 className="h-4 w-4" /> Guardar enlace
            </Button>
          </div>
        </section>
      )}

      <BarraFiltros>
        <div className="w-72 max-w-full">
          <Select aria-label="Filtrar enlaces por campaña" value={filtro} onChange={(e) => setFiltro(e.target.value)} className="!h-9">
            <option value="todas">Todos los enlaces</option>
            <option value={SIN_CAMPANA}>Sin campaña</option>
            {campanas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </Select>
        </div>
        <p className="ml-auto text-xs text-ink-muted">Los contadores se anotan a mano hasta que el CRM los llene solo (Fase 4).</p>
      </BarraFiltros>

      <section className="glass-panel overflow-x-auto rounded-lg">
        <table className="w-full min-w-[940px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line-strong">
              {['Enlace', 'Campaña', 'Origen · medio', 'Clics', 'Leads', 'Adquisiciones', 'Clic → lead', ''].map((h, i) => (
                <th key={i} className={`eyebrow px-4 py-3 ${i >= 3 && i <= 6 ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibles.map((u) => {
              const c = u.campaign_id ? porId.get(u.campaign_id) : undefined;
              const url = buildUtmUrl(u) ?? u.url_destino;
              return (
                <tr key={u.id} className="border-t border-line align-top first:border-t-0">
                  <td className="px-4 py-3.5">
                    <p className="max-w-[300px] truncate text-[13.5px] font-medium text-ink-primary">{u.nombre}</p>
                    <p className="mt-0.5 max-w-[300px] truncate font-mono text-[11px] text-ink-muted" title={url}>
                      {u.utm_content ? `content=${u.utm_content}` : u.utm_term ? `term=${u.utm_term}` : u.url_destino.replace(/^https?:\/\//, '')}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    {c ? (
                      <>
                        <CanalChip canal={c.canal} />
                        <p className="mt-0.5 max-w-[200px] truncate text-[11.5px] text-ink-muted">{c.nombre}</p>
                      </>
                    ) : (
                      <span className="text-[12.5px] text-ink-muted">Sin campaña · {u.utm_campaign}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[12px] text-ink-secondary">
                    {u.utm_source} · {u.utm_medium}
                  </td>
                  <td className="num px-4 py-3.5 text-right text-[13px] text-ink-primary">{fmtInt(u.clics)}</td>
                  <td className="num px-4 py-3.5 text-right text-[13px] text-ink-primary">
                    {fmtInt(u.leads)}
                    {c && <span className="block text-[10.5px] font-normal text-ink-muted">{ETAPAS_EMBUDO[c.objetivo].leads.toLowerCase()}</span>}
                  </td>
                  <td className="num px-4 py-3.5 text-right text-[13px] text-ink-primary">{fmtInt(u.conversiones)}</td>
                  <td className="num px-4 py-3.5 text-right text-[13px] text-ink-secondary">{u.clics > 0 ? fmtPct(u.leads / u.clics) : '—'}</td>
                  <td className="px-3 py-2.5 text-right">
                    <span className="inline-flex gap-0.5">
                      <button type="button" aria-label={`Copiar enlace ${u.nombre}`} onClick={() => void copiar(u.id, url)} className="rounded p-1.5 text-ink-muted hover:bg-veil/[0.06] hover:text-ink-primary">
                        {copiado === u.id ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
                      </button>
                      {can('MARKETING', 'editar') && (
                        <button type="button" aria-label={`Editar ${u.nombre}`} onClick={() => setEditando(u)} className="rounded p-1.5 text-ink-muted hover:bg-veil/[0.06] hover:text-ink-primary">
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {can('MARKETING', 'eliminar') && (
                        <button type="button" aria-label={`Eliminar ${u.nombre}`} onClick={() => setBorrando(u)} className="rounded p-1.5 text-ink-muted hover:bg-danger/10 hover:text-danger">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {visibles.length === 0 && <p className="px-4 py-12 text-center text-sm text-ink-muted">No hay enlaces para este filtro. Crea uno arriba.</p>}
      </section>

      <EditarEnlace enlace={editando} onClose={() => setEditando(null)} guardar={async (patch) => {
        if (!editando) return;
        await update.mutateAsync({ id: editando.id, patch });
        notify('Enlace actualizado.', 'success');
        setEditando(null);
      }} cargando={update.isPending} />

      <ConfirmModal
        open={!!borrando}
        title="Eliminar enlace"
        message={`«${borrando?.nombre ?? ''}» se eliminará con sus contadores. Los enlaces ya publicados seguirán funcionando, pero dejarán de contarse aquí.`}
        loading={remove.isPending}
        onClose={() => setBorrando(null)}
        onConfirm={async () => {
          if (!borrando) return;
          try {
            await remove.mutateAsync(borrando.id);
            notify('Enlace eliminado.', 'success');
            setBorrando(null);
          } catch {
            /* aviso en la mutación */
          }
        }}
      />
    </div>
  );
}

function EditarEnlace({ enlace, onClose, guardar, cargando }: { enlace: UtmLink | null; onClose: () => void; guardar: (p: { nombre: string; clics: number; leads: number; conversiones: number }) => Promise<void>; cargando: boolean }) {
  const [nombre, setNombre] = useState('');
  const [clics, setClics] = useState('0');
  const [leads, setLeads] = useState('0');
  const [conv, setConv] = useState('0');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!enlace) return;
    setNombre(enlace.nombre);
    setClics(String(enlace.clics));
    setLeads(String(enlace.leads));
    setConv(String(enlace.conversiones));
    setError(undefined);
  }, [enlace]);

  const n = (s: string) => Math.round(Number(s.replace(',', '.')) || 0);

  return (
    <Modal
      open={!!enlace}
      onClose={onClose}
      title="Editar enlace"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={cargando}
            onClick={async () => {
              if (!nombre.trim()) return setError('El nombre no puede quedar vacío.');
              if ([clics, leads, conv].some((x) => n(x) < 0)) return setError('Los contadores no pueden ser negativos.');
              try {
                await guardar({ nombre: nombre.trim(), clics: n(clics), leads: n(leads), conversiones: n(conv) });
              } catch {
                /* aviso en la mutación */
              }
            }}
          >
            Guardar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input id="ue-nombre" label="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <div className="grid grid-cols-3 gap-3">
          <Input id="ue-clics" label="Clics" inputMode="numeric" value={clics} onChange={(e) => setClics(e.target.value.replace(/\D/g, ''))} />
          <Input id="ue-leads" label="Leads" inputMode="numeric" value={leads} onChange={(e) => setLeads(e.target.value.replace(/\D/g, ''))} />
          <Input id="ue-conv" label="Adquisiciones" inputMode="numeric" value={conv} onChange={(e) => setConv(e.target.value.replace(/\D/g, ''))} />
        </div>
        <p className="text-[12px] leading-relaxed text-ink-muted">
          La URL y los parámetros UTM no se editan: cambiarlos rompería la atribución de los enlaces ya publicados. Si hace falta otra versión, crea un enlace nuevo.
        </p>
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    </Modal>
  );
}

