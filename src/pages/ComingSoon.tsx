import type { LucideIcon } from 'lucide-react';
import { PageHeader, EmptyState } from '@/components/layout/PageHeader';

interface ComingSoonProps {
  icon: LucideIcon;
  title: string;
  eyebrow: string;
  description: string;
  items: string[];
  phase: string;
}

/** Pantalla de módulo de fases posteriores: qué traerá y en qué fase llega. */
export default function ComingSoon({ icon: Icon, title, eyebrow, description, items, phase }: ComingSoonProps) {
  return (
    <div>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      <EmptyState
        icon={<Icon className="h-5 w-5" />}
        title="Todavía no está construido"
        hint="Esto es lo que llegará:"
        phase={phase}
        action={
          <ul className="space-y-2 text-left text-sm text-ink-secondary">
            {items.map((it) => (
              <li key={it} className="flex items-start gap-2.5">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent shadow-[0_0_8px_rgb(var(--c-accent)/0.7)]" />
                {it}
              </li>
            ))}
          </ul>
        }
      />
    </div>
  );
}
