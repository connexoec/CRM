import { useSistemasLive } from '@/hooks/useSistemasLive';

/** No pinta nada: mantiene vivo el canal de Sistemas y lanza los avisos de errores desde cualquier pantalla. */
export function SistemasLive() {
  useSistemasLive();
  return null;
}
