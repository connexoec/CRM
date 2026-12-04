/**
 * El logo de Connexo (el isotipo CX tal cual, sin recolorear ni deformar) sobre su fondo negro.
 * Usa `/connexo-mark.png` (el PNG sin fondo) dentro de un cuadro negro, la misma composición que el favicon.
 */
const TAMANOS = {
  /** Barra lateral. */
  sm: 'h-11 w-11 rounded-xl shadow-[0_0_20px_rgb(var(--c-accent)/0.28)]',
  /** Pantallas de primer ingreso y login en móvil. */
  md: 'h-16 w-16 rounded-2xl shadow-[0_0_28px_rgb(var(--c-accent)/0.3)]',
  /** Portada del login en escritorio. */
  lg: 'h-36 w-36 rounded-[2rem] shadow-[0_0_48px_rgb(var(--c-accent)/0.3)]',
} as const;

interface Props {
  tamano?: keyof typeof TAMANOS;
  /** Texto alternativo; vacío si el nombre «Connexo» ya está escrito al lado. */
  alt?: string;
  className?: string;
}

export function MarcaConnexo({ tamano = 'md', alt = 'Connexo', className = '' }: Props) {
  return (
    <span className={`grid shrink-0 place-items-center bg-black ring-1 ring-white/10 ${TAMANOS[tamano]} ${className}`}>
      <img src="/connexo-mark.png" alt={alt} className="w-[66%] select-none object-contain" draggable={false} />
    </span>
  );
}
