import { Check } from 'lucide-react';

export interface OpcionMarcable {
  valor: string;
  etiqueta: string;
  /** Punto de color junto al nombre. */
  color?: string;
}

interface Props {
  etiqueta: string;
  opciones: OpcionMarcable[];
  valor: readonly string[];
  onChange: (siguiente: string[]) => void;
  disabled?: boolean;
  /** Elegir una reemplaza a la anterior. */
  unaSola?: boolean;
  error?: string;
}

/** Opciones que se marcan y desmarcan: cada una es un botón con su estado (`aria-pressed`) y un visto, no solo color. */
export function SelectorVarias({ etiqueta, opciones, valor, onChange, disabled, unaSola, error }: Props) {
  const alternar = (v: string) => {
    if (unaSola) return onChange([v]);
    const marcadas = valor.includes(v) ? valor.filter((x) => x !== v) : [...valor, v];
    onChange(opciones.map((o) => o.valor).filter((x) => marcadas.includes(x)));
  };

  return (
    <div role="group" aria-label={etiqueta}>
      <p className="mb-1.5 text-xs font-medium text-ink-secondary">
        {etiqueta}
        {!unaSola && !disabled && <span className="font-normal text-ink-muted"> · puedes marcar varias</span>}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {opciones.map((o) => {
          const marcada = valor.includes(o.valor);
          return (
            <button
              key={o.valor}
              type="button"
              aria-pressed={marcada}
              disabled={disabled}
              onClick={() => alternar(o.valor)}
              className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-[12.5px] font-medium transition-colors disabled:cursor-default disabled:opacity-60 ${
                marcada ? 'border-accent/60 bg-accent/10 text-ink-primary' : 'border-line bg-surface-base/60 text-ink-secondary enabled:hover:border-line-strong enabled:hover:text-ink-primary'
              }`}
            >
              {o.color && <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: o.color }} />}
              {o.etiqueta}
              {marcada && <Check className="h-3.5 w-3.5 text-accent-text" aria-hidden />}
            </button>
          );
        })}
      </div>
      {error && (
        <p className="mt-1.5 text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
