import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus } from 'lucide-react';
import type { Diferencia } from '@/lib/informes';

/** Qué sentido del cambio es bueno: más ventas sí, más errores no, más gasto ni lo uno ni lo otro. */
export type Bueno = 'sube' | 'baja' | 'neutro';

/** El cambio frente al periodo anterior. El tono va en la flecha; el texto, en tinta normal. */
export function Cambio({ cambio, bueno = 'sube' }: { cambio: Diferencia | null; bueno?: Bueno }) {
  if (!cambio) return <span className="text-[11.5px] text-ink-muted">sin comparación</span>;
  const Icono = cambio.sentido === 'sube' ? ArrowUpRight : cambio.sentido === 'baja' ? ArrowDownRight : Minus;
  const tono = cambio.sentido === 'igual' || bueno === 'neutro' ? 'text-ink-muted' : cambio.sentido === bueno ? 'text-success' : 'text-danger';
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11.5px] text-ink-secondary">
      <Icono className={`h-3.5 w-3.5 ${tono}`} aria-hidden />
      {cambio.texto}
    </span>
  );
}

/** Ficha de una cifra del informe. Sin `cambio` es una foto de ahora mismo (no se compara). */
export function Cifra({ etiqueta, valor, cambio, bueno, nota }: { etiqueta: string; valor: ReactNode; cambio?: Diferencia | null; bueno?: Bueno; nota?: string }) {
  return (
    <div className="glass-panel informe-junto min-w-0 rounded-lg p-3.5">
      <p className="eyebrow">{etiqueta}</p>
      <p className="num mt-2 break-words text-[24px] font-medium leading-none text-ink-primary">{valor}</p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {cambio !== undefined && <Cambio cambio={cambio} bueno={bueno} />}
        {nota && <span className="text-[11.5px] text-ink-muted">{nota}</span>}
      </p>
    </div>
  );
}

export function Bloque({ titulo, enlace, enlaceTexto, children }: { titulo: string; enlace?: string; enlaceTexto?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[19px] font-semibold text-ink-primary">{titulo}</h2>
        {enlace && (
          <Link to={enlace} className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline print:hidden">
            {enlaceTexto} <ArrowRight className="h-3 w-3" aria-hidden />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** Tabla del informe: la primera columna es el nombre, las demás son cifras a la derecha. */
export function Tabla({ titulo, columnas, filas, vacio }: { titulo?: string; columnas: string[]; filas: { id: string; celdas: ReactNode[] }[]; vacio: string }) {
  return (
    <div className="glass-panel informe-junto min-w-0 rounded-lg">
      {titulo && <h3 className="card-title border-b border-line px-4 py-3">{titulo}</h3>}
      {filas.length === 0 ? (
        <p className="px-4 py-5 text-[13px] text-ink-muted">{vacio}</p>
      ) : (
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr>
                {columnas.map((c, i) => (
                  <th key={c} className={`eyebrow px-3 py-2 align-bottom first:pl-4 last:pr-4 ${i > 0 ? 'text-right' : ''}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id} className="border-t border-line">
                  {f.celdas.map((celda, i) => (
                    <td key={i} className={`px-3 py-2 first:pl-4 last:pr-4 ${i > 0 ? 'num whitespace-nowrap text-right text-ink-primary' : 'text-ink-secondary'}`}>
                      {celda}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Lista «rótulo · cifra · cambio», para las áreas con muchas cuentas pequeñas. */
export function Cuentas({ titulo, filas }: { titulo: string; filas: { etiqueta: string; valor: ReactNode; cambio?: Diferencia | null; bueno?: Bueno }[] }) {
  return (
    <div className="glass-panel informe-junto min-w-0 rounded-lg">
      <h3 className="card-title border-b border-line px-4 py-3">{titulo}</h3>
      <dl>
        {filas.map((f) => (
          <div key={f.etiqueta} className="flex items-center justify-between gap-3 border-t border-line px-4 py-2 first:border-t-0">
            <dt className="min-w-0 text-[12.5px] text-ink-secondary">{f.etiqueta}</dt>
            <dd className="flex shrink-0 items-center gap-3">
              {f.cambio !== undefined && <Cambio cambio={f.cambio} bueno={f.bueno} />}
              <span className="num min-w-8 text-right text-[15px] font-medium text-ink-primary">{f.valor}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function SinDatos({ children }: { children: ReactNode }) {
  return <p className="glass-panel rounded-lg px-4 py-5 text-[13px] text-ink-muted">{children}</p>;
}
