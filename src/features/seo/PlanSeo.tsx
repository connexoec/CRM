import { useEffect, useState } from 'react';
import { CalendarClock, ChevronDown, ExternalLink, ListChecks, Plus, Search, Tags, Type } from 'lucide-react';
import { Button, Input, Modal, Textarea } from '@/components/ui';
import { useCrearSeoBloque } from '@/hooks/useSeo';
import { normalizar } from '@/lib/busqueda';
import { progresoChecklist } from '@/lib/checklist';
import { fmtDate } from '@/lib/format';
import {
  bloquesDePagina,
  camposCambiados,
  camposIniciales,
  DETALLES_VACIOS,
  enElPlan,
  estadoDelBloque,
  LIMITE_COMENTARIO,
  nombreDePagina,
  PAGINAS_WEB,
  paginasDe,
  rutaValida,
  siguienteOrden,
  TRABAJO_LABEL,
  WEB_PUBLICA,
  type EstadoBloque,
} from '@/lib/seo';
import type { SeoBloque, SeoTrabajo, Task } from '@/types/domain';
import { ChipBloque, EtiquetasTrabajo, SelectorTrabajos } from './parts';

interface PlanSeoProps {
  bloques: SeoBloque[];
  tareaDe: (b: SeoBloque) => Task | null;
  onAbrir: (id: string) => void;
  puedeCrear: boolean;
}

type Filtro = 'abiertos' | 'completar' | 'sinEnviar' | 'sistemas' | 'revisar' | 'hechos';

const FILTROS: { id: Filtro; label: string; estados: EstadoBloque[] }[] = [
  { id: 'abiertos', label: 'Abiertos', estados: ['SIN_CAMBIOS', 'BORRADOR', 'ENVIADO', 'EN_CURSO', 'APLICADO'] },
  { id: 'completar', label: 'Por completar', estados: ['SIN_CAMBIOS'] },
  { id: 'sinEnviar', label: 'Sin enviar', estados: ['BORRADOR'] },
  { id: 'sistemas', label: 'En Sistemas', estados: ['ENVIADO', 'EN_CURSO'] },
  { id: 'revisar', label: 'Por revisar', estados: ['APLICADO'] },
  { id: 'hechos', label: 'Hechos', estados: ['HECHO'] },
];

/** Primero lo que pide algo a quien lo lleva. */
const ORDEN: EstadoBloque[] = ['APLICADO', 'BORRADOR', 'SIN_CAMBIOS', 'EN_CURSO', 'ENVIADO', 'HECHO'];

export function PlanSeo({ bloques, tareaDe, onAbrir, puedeCrear }: PlanSeoProps) {
  const [filtro, setFiltro] = useState<Filtro>('abiertos');
  const [buscar, setBuscar] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const [verSecciones, setVerSecciones] = useState(false);

  const filas = bloques
    .map((b) => {
      const tarea = tareaDe(b);
      return { b, tarea, estado: estadoDelBloque(b, tarea) };
    })
    .filter((f) => enElPlan(f.b, f.estado));
  const cuenta = (estados: EstadoBloque[]) => filas.filter((f) => estados.includes(f.estado)).length;
  const actual = FILTROS.find((f) => f.id === filtro)!;
  const palabras = normalizar(buscar.trim()).split(/\s+/).filter(Boolean);
  const visibles = filas
    .filter((f) => actual.estados.includes(f.estado))
    .filter((f) => {
      if (!palabras.length) return true;
      const texto = normalizar(
        [f.b.nombre, f.b.comentario, nombreDePagina(f.b.pagina), ...f.b.detalles.palabras, ...f.b.detalles.trabajos.map((t) => TRABAJO_LABEL[t])].join(' '),
      );
      return palabras.every((p) => texto.includes(p));
    })
    .sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado) || b.b.actualizado_en.localeCompare(a.b.actualizado_en));

  const secciones = bloques.filter((b) => b.origen === 'WEB');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar el plan">
          {FILTROS.map((f) => {
            const n = cuenta(f.estados);
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={filtro === f.id}
                onClick={() => setFiltro(f.id)}
                className={`inline-flex h-8 items-center gap-2 rounded-md border px-3 text-[13px] font-medium transition-colors ${
                  filtro === f.id ? 'border-accent bg-accent/10 text-ink-primary' : 'border-line text-ink-secondary hover:border-line-strong'
                }`}
              >
                {f.label}
                <span className={`num text-[11px] ${f.id === 'revisar' && n > 0 ? 'text-accent-text' : 'text-ink-muted'}`}>{n}</span>
              </button>
            );
          })}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          <label className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
            <span className="sr-only">Buscar en el plan</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
              placeholder="Buscar en el plan…"
              className="glass-input h-9 w-full rounded-md pl-8 pr-2.5 text-[13px] text-ink-primary outline-none placeholder:text-ink-muted"
            />
          </label>
          {puedeCrear && (
            <Button size="sm" onClick={() => setNuevo(true)}>
              <Plus className="h-4 w-4" /> Nuevo trabajo
            </Button>
          )}
        </div>
      </div>

      {visibles.length === 0 ? (
        <div className="glass-panel rounded-lg px-6 py-12 text-center">
          <p className="text-sm font-medium text-ink-primary">
            {filas.length === 0 ? 'El plan está vacío' : palabras.length ? 'Nada coincide con la búsqueda' : 'No hay trabajos en esta vista'}
          </p>
          {filas.length === 0 && (
            <p className="mx-auto mt-1 max-w-[46ch] text-[13px] text-ink-muted">
              Anota con «Nuevo trabajo» todo lo que vas a hacer, o elige más abajo una sección de la web para cambiar sus textos.
            </p>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {visibles.map(({ b, tarea, estado }) => (
            <Fila key={b.id} bloque={b} tarea={tarea} estado={estado} onAbrir={() => onAbrir(b.id)} />
          ))}
        </ul>
      )}

      {secciones.length > 0 && (
        <section className="glass-panel rounded-lg">
          <button type="button" aria-expanded={verSecciones} onClick={() => setVerSecciones((v) => !v)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-ink-primary">Secciones de la web y sus textos de hoy</span>
              <span className="block text-[12px] text-ink-muted">{secciones.length} secciones. Abre una para proponer el texto nuevo.</span>
            </span>
            <ChevronDown className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${verSecciones ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          {verSecciones && (
            <div className="space-y-5 border-t border-line px-4 py-4">
              {paginasDe(secciones)
                .filter((p) => secciones.some((b) => b.pagina === p.ruta))
                .map((p) => (
                  <div key={p.ruta}>
                    <div className="mb-2 flex items-center gap-3">
                      <h3 className="eyebrow">{p.nombre}</h3>
                      <a href={`${WEB_PUBLICA}${p.ruta}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent-text hover:underline">
                        <ExternalLink className="h-3 w-3" aria-hidden /> Ver la página
                      </a>
                    </div>
                    <ul className="divide-hair rounded-md border border-line">
                      {bloquesDePagina(secciones, p.ruta).map((b) => {
                        const estado = estadoDelBloque(b, tareaDe(b));
                        const texto = b.campos.map((c) => c.actual).filter(Boolean)[0] ?? '';
                        return (
                          <li key={b.id}>
                            <button type="button" onClick={() => onAbrir(b.id)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left transition-colors hover:bg-veil/[0.04]">
                              <span className="w-full min-w-0 truncate text-[13px] font-medium text-ink-primary sm:w-52">{b.nombre}</span>
                              <span className="min-w-0 flex-1 truncate text-[12px] text-ink-muted">{texto}</span>
                              {estado !== 'SIN_CAMBIOS' && <ChipBloque estado={estado} corto />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
            </div>
          )}
        </section>
      )}

      <NuevoTrabajo
        open={nuevo}
        bloques={bloques}
        onClose={() => setNuevo(false)}
        onCreado={(b) => {
          setNuevo(false);
          setFiltro('abiertos');
          onAbrir(b.id);
        }}
      />
    </div>
  );
}

function Fila({ bloque, tarea, estado, onAbrir }: { bloque: SeoBloque; tarea: Task | null; estado: EstadoBloque; onAbrir: () => void }) {
  const textos = camposCambiados(bloque).length;
  const pasos = progresoChecklist(bloque.pasos);
  const n = bloque.detalles.palabras.length;
  return (
    <li>
      <button
        type="button"
        onClick={onAbrir}
        className="glass-panel flex h-full w-full flex-col gap-2 rounded-lg px-4 py-3 text-left transition-colors hover:border-accent/50 focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        <span className="flex w-full items-start gap-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold leading-snug text-ink-primary">{bloque.nombre}</span>
            <span className="block text-[12px] text-ink-muted">
              {nombreDePagina(bloque.pagina)}
              {bloque.origen === 'WEB' ? ' · sección de la web' : ''}
            </span>
          </span>
          <ChipBloque estado={estado} corto seccion={bloque.origen === 'WEB'} />
        </span>
        <EtiquetasTrabajo trabajos={bloque.detalles.trabajos} />
        {bloque.comentario.trim() && <span className="line-clamp-2 text-[12.5px] leading-relaxed text-ink-secondary">{bloque.comentario}</span>}
        <span className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-ink-muted">
          {textos > 0 && (
            <span className="inline-flex items-center gap-1">
              <Type className="h-3 w-3" aria-hidden /> {textos === 1 ? '1 texto' : `${textos} textos`}
            </span>
          )}
          {n > 0 && (
            <span className="inline-flex items-center gap-1">
              <Tags className="h-3 w-3" aria-hidden /> {n === 1 ? '1 palabra clave' : `${n} palabras clave`}
            </span>
          )}
          {pasos.total > 0 && (
            <span className={`inline-flex items-center gap-1.5 ${pasos.completa ? 'text-success' : ''}`}>
              <ListChecks className="h-3 w-3" aria-hidden /> {pasos.hechos} de {pasos.total} pasos
              <span className="h-1 w-12 overflow-hidden rounded-full bg-surface-elevated" aria-hidden>
                <span className={`block h-full ${pasos.completa ? 'bg-success' : 'bg-accent'}`} style={{ width: `${pasos.ratio * 100}%` }} />
              </span>
            </span>
          )}
          {tarea?.fecha_limite && estado !== 'HECHO' && (
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="h-3 w-3" aria-hidden /> Entrega {fmtDate(tarea.fecha_limite)}
            </span>
          )}
          {estado === 'HECHO' && bloque.publicado_en && <span>Hecho el {fmtDate(bloque.publicado_en)}</span>}
        </span>
      </button>
    </li>
  );
}

interface NuevoTrabajoProps {
  open: boolean;
  bloques: SeoBloque[];
  onClose: () => void;
  onCreado: (b: SeoBloque) => void;
}

function NuevoTrabajo({ open, bloques, onClose, onCreado }: NuevoTrabajoProps) {
  const crear = useCrearSeoBloque();
  const [nombre, setNombre] = useState('');
  const [ruta, setRuta] = useState('/');
  const [trabajos, setTrabajos] = useState<SeoTrabajo[]>([]);
  const [comentario, setComentario] = useState('');

  // Se reinicia al abrir.
  useEffect(() => {
    if (!open) return;
    setNombre('');
    setRuta('/');
    setTrabajos([]);
    setComentario('');
  }, [open]);

  const listo = nombre.trim() !== '' && rutaValida(ruta);

  async function submit() {
    if (!listo) return;
    try {
      const b = await crear.mutateAsync({
        pagina: ruta,
        nombre: nombre.trim(),
        tipo: 'TEXTO',
        orden: siguienteOrden(bloques, ruta),
        campos: camposIniciales(trabajos),
        comentario: comentario.trim(),
        detalles: { ...DETALLES_VACIOS, trabajos },
        pasos: [],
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
      title="Nuevo trabajo de SEO"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={crear.isPending} disabled={!listo} onClick={() => void submit()}>
            Crear y completar
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Input id="seo-nt-nombre" label="¿Qué vas a hacer?" value={nombre} maxLength={120} autoFocus onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Aparecer cuando buscan «menú digital»" />
        <Input
          id="seo-nt-ruta"
          label="Página de la web"
          list="seo-paginas"
          value={ruta}
          maxLength={120}
          onChange={(e) => setRuta(e.target.value.trim().toLowerCase())}
          error={ruta && !rutaValida(ruta) ? 'Empieza con «/» y usa solo minúsculas, números y guiones.' : undefined}
        />
        <datalist id="seo-paginas">
          {PAGINAS_WEB.map((p) => (
            <option key={p.ruta} value={p.ruta}>
              {p.nombre}
            </option>
          ))}
        </datalist>
        <p className="-mt-2 text-[11.5px] text-ink-muted">«/» es Inicio. Para una página que todavía no existe, escribe su dirección, por ejemplo «/preguntas».</p>
        <SelectorTrabajos valor={trabajos} onChange={setTrabajos} />
        <Textarea
          id="seo-nt-com"
          label="Explicación (puedes completarla después)"
          rows={4}
          maxLength={LIMITE_COMENTARIO}
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          placeholder="Qué hay que cambiar y por qué"
        />
      </form>
    </Modal>
  );
}
