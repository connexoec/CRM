import { Lock } from 'lucide-react';

/** La fecha de la tarea la manda Dirección General: se pide el cambio por comentarios. */
export function AvisoFechaDireccion() {
  return (
    <p className="flex items-start gap-2 rounded-md border border-line bg-surface-base/50 px-3 py-2.5 text-xs leading-snug text-ink-secondary">
      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden />
      <span>La fecha la puso Dirección General y solo ellos la cambian. Si necesitas otra, pídela en un comentario y menciona con @ a Dirección General para que le llegue.</span>
    </p>
  );
}
