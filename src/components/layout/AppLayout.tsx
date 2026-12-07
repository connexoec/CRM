import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { FlaskConical } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { SistemasLive } from '@/features/sistemas/SistemasLive';
import { JornadaLive } from '@/features/jornada/JornadaPill';
import { NotificacionesLive } from '@/features/notificaciones/NotificacionesLive';
import { PaletaBusqueda } from '@/features/busqueda/PaletaBusqueda';

/** Shell autenticado: sidebar fija + topbar + contenido. El fondo atmosférico vive en <body>. */
export function AppLayout() {
  const { pathname } = useLocation();
  const { mode } = useAuth();
  return (
    <div className="min-h-screen">
      {/* Escucha los errores que reportan las aplicaciones y avisa desde cualquier pantalla (solo con permiso en Sistemas). */}
      <SistemasLive />
      {/* Abre la jornada al primer ingreso del día, manda los latidos de actividad y, a Dirección General, avisa entradas y salidas. */}
      <JornadaLive />
      {/* La campana: escucha los avisos de cada persona en tiempo real y los anuncia desde cualquier pantalla. */}
      <NotificacionesLive />
      {/* El buscador global: Ctrl + K (o «/») desde cualquier pantalla. Cerrado no pide ni indexa nada. */}
      <PaletaBusqueda />
      <Sidebar />
      <div className="flex min-h-screen flex-col lg:pl-60 print:!pl-0">
        <Topbar />
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:!p-0">
          {mode === 'demo' && (
            <div className="mb-5 flex items-start gap-2.5 rounded-md border border-warning/25 bg-warning/[0.07] px-3.5 py-2.5 text-[12.5px] text-ink-secondary print:hidden">
              <FlaskConical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
              <p>
                <strong className="font-semibold text-warning">Modo demo.</strong> Los datos son de ejemplo y viven solo en este
                navegador. Usa <em className="not-italic text-ink-primary">«Ver como»</em> para recorrer el sistema con cada rol.
              </p>
            </div>
          )}
          {/* Fundido suave al cambiar de pantalla */}
          <div key={pathname} className="animate-fade-in">
            {/* Las pantallas pesadas se cargan bajo demanda; el marco (menú y barra) no parpadea. */}
            <Suspense
              fallback={
                <div className="grid place-items-center py-24 text-ink-muted">
                  <Spinner className="h-6 w-6" />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
