import type { ReactNode } from 'react';

interface TabItem<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  count?: number;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** Control segmentado: la pestaña activa lleva el relleno de panel y un hilo de brasa. */
export function Tabs<T extends string>({ items, value, onChange, className = '' }: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-md border border-line bg-surface-base/70 p-0.5 ${className}`}
    >
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={`relative inline-flex h-8 shrink-0 items-center gap-2 rounded-[7px] px-3 text-[13px] font-medium transition-colors ${
              active
                ? 'bg-surface-elevated text-ink-primary shadow-panel'
                : 'text-ink-secondary hover:bg-veil/[0.05] hover:text-ink-primary'
            }`}
          >
            {it.icon && <span className={active ? 'text-accent-text' : 'text-ink-muted'}>{it.icon}</span>}
            {it.label}
            {typeof it.count === 'number' && (
              <span className="num rounded bg-veil/[0.08] px-1.5 text-[10.5px] text-ink-muted">{it.count}</span>
            )}
            {active && (
              <span aria-hidden className="absolute inset-x-3 -bottom-px h-px bg-gradient-to-r from-transparent via-accent to-transparent" />
            )}
          </button>
        );
      })}
    </div>
  );
}
