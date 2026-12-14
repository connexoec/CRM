import type { ReactNode } from 'react';
import { cambia, textoFinal } from '@/lib/seo';
import type { SeoBloque, SeoCampo } from '@/types/domain';

/**
 * Cómo se ve un bloque en connexoapp.com (fondo negro y naranja de la web, no los colores del Hub). Los estilos `.web-*` viven en
 * `styles/index.css`. Es una maqueta para ubicar y leer los textos, no una copia exacta de la web.
 */

export type ModoVista = 'actual' | 'cambios';

interface VistaBloqueProps {
  bloque: Pick<SeoBloque, 'tipo' | 'campos'>;
  modo: ModoVista;
  /** Versión reducida para el mapa. */
  compacta?: boolean;
}

interface Pieza {
  campo: SeoCampo;
  texto: string;
  cambiado: boolean;
}

export function VistaBloque({ bloque, modo, compacta }: VistaBloqueProps) {
  const piezas: Pieza[] = bloque.campos
    .map((campo) => ({ campo, texto: modo === 'cambios' ? textoFinal(campo) : campo.actual, cambiado: modo === 'cambios' && cambia(campo) }))
    .filter((p) => p.texto.trim() !== '');

  if (!piezas.length) return <div className="web-preview web-vacio">Este bloque todavía no tiene textos.</div>;

  if (bloque.tipo === 'GOOGLE') return <VistaGoogle piezas={piezas} />;

  return (
    <div className={`web-preview web-${bloque.tipo.toLowerCase()} ${compacta ? 'web-compacta' : ''}`}>{agrupar(piezas).map(dibujar)}</div>
  );
}

/** Une lo que va junto: las tarjetas en rejilla, los elementos en lista y los botones o enlaces en fila. */
function agrupar(piezas: Pieza[]): Pieza[][] {
  const clave = (p: Pieza) => {
    const r = p.campo.rol;
    if (r === 'TARJETA_TITULO' || r === 'TARJETA_TEXTO') return 'TARJETA';
    if (r === 'ITEM' || r === 'BOTON' || r === 'ENLACE') return r;
    return null;
  };
  const out: Pieza[][] = [];
  for (const p of piezas) {
    const previa = out[out.length - 1];
    const k = clave(p);
    if (k && previa && clave(previa[0]) === k) previa.push(p);
    else out.push([p]);
  }
  return out;
}

const T = ({ p, className, como: Como = 'p' }: { p: Pieza; className: string; como?: 'p' | 'h3' | 'h4' | 'span' | 'li' }) => (
  <Como className={`${className} ${p.cambiado ? 'web-cambiado' : ''}`}>{p.texto}</Como>
);

function dibujar(grupo: Pieza[]): ReactNode {
  const [primero] = grupo;
  const key = primero.campo.id;
  switch (primero.campo.rol) {
    case 'ETIQUETA':
      return <T key={key} p={primero} className="web-etiqueta" />;
    case 'TITULO':
      return <T key={key} p={primero} className="web-titulo" como="h3" />;
    case 'SUBTITULO':
      return <T key={key} p={primero} className="web-subtitulo" como="h4" />;
    case 'PARRAFO':
    case 'META_DESCRIPCION':
    case 'META_TITULO':
      return <T key={key} p={primero} className="web-parrafo" />;
    case 'BOTON':
      return (
        <div key={key} className="web-botones">
          {grupo.map((p, i) => (
            <T key={p.campo.id} p={p} className={i === 0 ? 'web-boton' : 'web-boton web-boton-linea'} como="span" />
          ))}
        </div>
      );
    case 'ENLACE':
      return (
        <div key={key} className="web-enlaces">
          {grupo.map((p) => (
            <T key={p.campo.id} p={p} className="web-enlace" como="span" />
          ))}
        </div>
      );
    case 'ITEM':
      return (
        <ul key={key} className="web-lista">
          {grupo.map((p) => (
            <T key={p.campo.id} p={p} className="web-item" como="li" />
          ))}
        </ul>
      );
    case 'TARJETA_TITULO':
    case 'TARJETA_TEXTO': {
      const tarjetas = new Map<string, Pieza[]>();
      for (const p of grupo) {
        const k = p.campo.grupo != null ? `g${p.campo.grupo}` : p.campo.id;
        tarjetas.set(k, [...(tarjetas.get(k) ?? []), p]);
      }
      return (
        <div key={key} className="web-tarjetas">
          {[...tarjetas.entries()].map(([k, lista]) => (
            <div key={k} className="web-tarjeta">
              {lista.map((p) => (
                <T key={p.campo.id} p={p} className={p.campo.rol === 'TARJETA_TITULO' ? 'web-tarjeta-titulo' : 'web-tarjeta-texto'} />
              ))}
            </div>
          ))}
        </div>
      );
    }
  }
}

/** Así sale en los resultados de Google. */
function VistaGoogle({ piezas }: { piezas: Pieza[] }) {
  const titulo = piezas.find((p) => p.campo.rol === 'META_TITULO');
  const descripcion = piezas.find((p) => p.campo.rol === 'META_DESCRIPCION');
  const resto = piezas.filter((p) => p !== titulo && p !== descripcion);
  return (
    <div className="web-google">
      <p className="web-google-url">
        <span className="web-google-favicon" aria-hidden /> connexoapp.com
      </p>
      {titulo && <T p={titulo} className="web-google-titulo" />}
      {descripcion && <T p={descripcion} className="web-google-desc" />}
      {resto.map((p) => (
        <T key={p.campo.id} p={p} className="web-google-desc" />
      ))}
    </div>
  );
}
