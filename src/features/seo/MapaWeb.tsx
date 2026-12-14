import { useEffect, useState } from 'react';
import { ExternalLink, Lock, MessageSquare, Plus } from 'lucide-react';
import { Button, Input, Modal, Select, Tabs, Textarea } from '@/components/ui';
import { useCrearSeoBloque } from '@/hooks/useSeo';
import {
  bloquesDePagina,
  camposCambiados,
  camposDePlantilla,
  ESTADO_BLOQUE_LABEL,
  estadoDelBloque,
  nombreDePagina,
  paginasDe,
  rutaValida,
  siguienteOrden,
  TIPO_BLOQUE_LABEL,
  WEB_PUBLICA,
  type EstadoBloque,
} from '@/lib/seo';
import { SEO_TIPOS_BLOQUE } from '@/types/domain';
import type { SeoBloque, SeoTipoBloque, Task } from '@/types/domain';
import { ChipBloque, PUNTO_BLOQUE } from './parts';
import { VistaBloque, type ModoVista } from './VistaBloque';

interface MapaWebProps {
  bloques: SeoBloque[];
  tareaDe: (b: SeoBloque) => Task | null;
  pagina: string;
  onPagina: (ruta: string) => void;
  onAbrir: (id: string) => void;
  puedeCrear: boolean;
}

const RESUMEN: EstadoBloque[] = ['BORRADOR', 'ENVIADO', 'EN_CURSO', 'APLICADO'];
const idDeAncla = (id: string) => `bloque-${id}`;

export function MapaWeb({ bloques, tareaDe, pagina, onPagina, onAbrir, puedeCrear }: MapaWebProps) {
  const [modo, setModo] = useState<ModoVista>('cambios');
  const [nuevo, setNuevo] = useState(false);
  const paginas = paginasDe(bloques);
  const actuales = bloquesDePagina(bloques, pagina);
  const estados = new Map(bloques.map((b) => [b.id, estadoDelBloque(b, tareaDe(b))]));
  const conAlgo = (ruta: string) => bloques.filter((b) => b.pagina === ruta && estados.get(b.id) !== 'SIN_CAMBIOS').length;
  const resumen = RESUMEN.map((e) => ({ estado: e, n: [...estados.values()].filter((x) => x === e).length })).filter((r) => r.n > 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Página de la web">
          {paginas.map((p) => (
            <button
              key={p.ruta}
              type="button"
              aria-pressed={p.ruta === pagina}
              onClick={() => onPagina(p.ruta)}
              className={`inline-flex h-8 items-center gap-2 rounded-md border px-3 text-[13px] font-medium transition-colors ${
                p.ruta === pagina ? 'border-accent bg-accent/10 text-ink-primary' : 'border-line text-ink-secondary hover:border-line-strong'
              }`}
            >
              {p.nombre}
              {conAlgo(p.ruta) > 0 && <span className="num rounded bg-warning/15 px-1.5 text-[10.5px] text-warning">{conAlgo(p.ruta)}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <Tabs
            value={modo}
            onChange={setModo}
            items={[
              { value: 'actual', label: 'Como está' },
              { value: 'cambios', label: 'Con cambios' },
            ]}
          />
          {puedeCrear && (
            <Button size="sm" onClick={() => setNuevo(true)}>
              <Plus className="h-4 w-4" /> Nuevo bloque
            </Button>
          )}
        </div>
      </div>

      {resumen.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
          {resumen.map((r) => (
            <span key={r.estado} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${PUNTO_BLOQUE(r.estado)}`} aria-hidden />
              {ESTADO_BLOQUE_LABEL[r.estado]}: <span className="num text-ink-primary">{r.n}</span>
            </span>
          ))}
          <span>(secciones en toda la web)</span>
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label="Secciones de la página" className="hidden lg:block">
          <div className="glass-panel sticky top-20 rounded-lg p-2">
            <p className="eyebrow px-2 py-2">Secciones · {actuales.length}</p>
            <ol className="max-h-[70vh] overflow-y-auto">
              {actuales.map((b, i) => (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => document.getElementById(idDeAncla(b.id))?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] text-ink-secondary hover:bg-veil/[0.06] hover:text-ink-primary"
                  >
                    <span className="num w-4 shrink-0 text-[10.5px] text-ink-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{b.nombre}</span>
                    {estados.get(b.id) !== 'SIN_CAMBIOS' && (
                      <span className={`h-2 w-2 shrink-0 rounded-full ${PUNTO_BLOQUE(estados.get(b.id)!)}`} title={ESTADO_BLOQUE_LABEL[estados.get(b.id)!]} />
                    )}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </nav>

        <div className="min-w-0 overflow-hidden rounded-xl border border-line-strong bg-surface-base">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <span aria-hidden className="flex gap-1">
              <span className="h-2 w-2 rounded-full bg-ink-muted/40" />
              <span className="h-2 w-2 rounded-full bg-ink-muted/40" />
              <span className="h-2 w-2 rounded-full bg-ink-muted/40" />
            </span>
            <span className="num min-w-0 flex-1 truncate rounded bg-veil/[0.06] px-2 py-1 text-[11.5px] text-ink-muted">connexoapp.com{pagina === '/' ? '' : pagina}</span>
            <a href={`${WEB_PUBLICA}${pagina}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent-text hover:underline">
              <ExternalLink className="h-3 w-3" aria-hidden /> Abrir
            </a>
          </div>

          {actuales.length === 0 ? (
            <p className="px-6 py-16 text-center text-sm text-ink-muted">
              {nombreDePagina(pagina)} todavía no tiene bloques.{puedeCrear ? ' Crea el primero con «Nuevo bloque».' : ''}
            </p>
          ) : (
            <div className="space-y-3 p-2 sm:p-3">
              {actuales.map((b) => {
                const estado = estados.get(b.id)!;
                const n = camposCambiados(b).length;
                return (
                  <div
                    key={b.id}
                    id={idDeAncla(b.id)}
                    role="button"
                    tabIndex={0}
                    aria-label={`${b.nombre}: ${ESTADO_BLOQUE_LABEL[estado]}. Abrir`}
                    onClick={() => onAbrir(b.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onAbrir(b.id);
                      }
                    }}
                    className="cursor-pointer overflow-hidden rounded-lg border border-line outline-none transition-colors hover:border-accent/60 focus-visible:ring-2 focus-visible:ring-accent/60"
                  >
                    <div className="flex flex-wrap items-center gap-2 bg-surface-elevated px-3 py-2">
                      <span className="min-w-0 truncate text-[13px] font-semibold text-ink-primary">{b.nombre}</span>
                      <span className="text-[11px] text-ink-muted">{TIPO_BLOQUE_LABEL[b.tipo]}</span>
                      <span className="ml-auto flex flex-wrap items-center gap-2">
                        {b.comentario.trim() && <MessageSquare className="h-3.5 w-3.5 text-ink-muted" aria-label="Tiene comentario" />}
                        {b.task_id && <Lock className="h-3.5 w-3.5 text-ink-muted" aria-label="Bloqueado: enviado a Sistemas" />}
                        {n > 0 && <span className="num text-[11.5px] text-warning">{n === 1 ? '1 texto cambia' : `${n} textos cambian`}</span>}
                        {estado !== 'SIN_CAMBIOS' && <ChipBloque estado={estado} corto />}
                      </span>
                    </div>
                    <VistaBloque bloque={b} modo={modo} compacta />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <NuevoBloque
        open={nuevo}
        pagina={pagina}
        bloques={bloques}
        onClose={() => setNuevo(false)}
        onCreado={(b) => {
          setNuevo(false);
          onPagina(b.pagina);
          onAbrir(b.id);
        }}
      />
    </div>
  );
}

interface NuevoBloqueProps {
  open: boolean;
  pagina: string;
  bloques: SeoBloque[];
  onClose: () => void;
  onCreado: (b: SeoBloque) => void;
}

function NuevoBloque({ open, pagina, bloques, onClose, onCreado }: NuevoBloqueProps) {
  const crear = useCrearSeoBloque();
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<SeoTipoBloque>('TEXTO');
  const [ruta, setRuta] = useState(pagina);
  const [comentario, setComentario] = useState('');

  // Se reinicia al abrir.
  useEffect(() => {
    if (!open) return;
    setNombre('');
    setTipo('TEXTO');
    setRuta(pagina);
    setComentario('');
  }, [open, pagina]);

  const listo = nombre.trim() !== '' && rutaValida(ruta);

  async function submit() {
    if (!listo) return;
    try {
      const b = await crear.mutateAsync({
        pagina: ruta,
        nombre: nombre.trim(),
        tipo,
        orden: siguienteOrden(bloques, ruta),
        // Los campos vacíos se guardan para que se escriban en el cajón.
        campos: camposDePlantilla(tipo),
        comentario: comentario.trim(),
      });
      onCreado(b);
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nuevo bloque"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={crear.isPending} disabled={!listo} onClick={() => void submit()}>
            Crear bloque
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-ink-muted">Para una sección que todavía no está en la web, o una que falta en este mapa.</p>
        <Input id="seo-nb-nombre" label="Nombre de la sección" value={nombre} maxLength={120} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Preguntas frecuentes" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select id="seo-nb-tipo" label="Cómo se ve" value={tipo} onChange={(e) => setTipo(e.target.value as SeoTipoBloque)}>
            {SEO_TIPOS_BLOQUE.map((t) => (
              <option key={t} value={t}>
                {TIPO_BLOQUE_LABEL[t]}
              </option>
            ))}
          </Select>
          <Input id="seo-nb-ruta" label="Página (ruta)" value={ruta} maxLength={120} onChange={(e) => setRuta(e.target.value.trim().toLowerCase())} error={ruta && !rutaValida(ruta) ? 'Empieza con «/».' : undefined} />
        </div>
        <Textarea id="seo-nb-com" label="Comentario (opcional)" rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Qué debería decir y por qué" />
      </div>
    </Modal>
  );
}
