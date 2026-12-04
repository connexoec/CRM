import { initials } from '@/lib/format';

interface AvatarProps {
  name: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  title?: string;
}

const SIZES = {
  xs: 'h-5 w-5 text-[9px] rounded',
  sm: 'h-7 w-7 text-[11px] rounded-md',
  md: 'h-9 w-9 text-sm rounded-md',
};

/** Iniciales sobre fondo de acento tenue — mismo lenguaje que el usuario del sidebar. */
export function Avatar({ name, size = 'sm', className = '', title }: AvatarProps) {
  return (
    <span
      title={title ?? name}
      className={`inline-grid shrink-0 place-items-center border border-accent/30 bg-accent/10 font-heading font-semibold text-accent-text ${SIZES[size]} ${className}`}
    >
      {initials(name)}
    </span>
  );
}

/** Persona sin asignar. */
export function AvatarEmpty({ size = 'sm', title = 'Sin asignar' }: { size?: 'xs' | 'sm' | 'md'; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-grid shrink-0 place-items-center border border-dashed border-line-strong text-ink-muted ${SIZES[size]}`}
    >
      ?
    </span>
  );
}
