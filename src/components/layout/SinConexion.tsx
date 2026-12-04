import { ServerCrash } from 'lucide-react';

/**
 * Pantalla de un despliegue de producción al que le faltan las variables de conexión. Sin ella la app arrancaría en
 * modo demo (datos de ejemplo y «entrar como» cualquier rol), que en un sitio público parece operativo y no lo es.
 * Se muestra a cualquiera que abra el sitio, por eso el texto es neutro y no nombra variables ni servicios.
 */
export function SinConexion() {
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <div className="max-w-md text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-lg border border-line-strong bg-surface-elevated text-ink-muted">
          <ServerCrash className="h-5 w-5" />
        </span>
        <p className="mt-5 font-heading text-lg font-semibold tracking-[0.25em] text-ink-primary">CONNEXO</p>
        <h1 className="mt-3 font-heading text-2xl font-semibold text-ink-primary">Hub no disponible</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Este sitio todavía no está conectado a su base de datos. Avisa a Sistemas para que termine la configuración.
        </p>
      </div>
    </div>
  );
}
