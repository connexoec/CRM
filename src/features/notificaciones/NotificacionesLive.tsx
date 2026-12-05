import { useNotificacionesLive } from '@/hooks/useNotificaciones';

/** No pinta nada: mantiene viva la campana (tiempo real, avisos del navegador y la cifra del título) desde cualquier pantalla. */
export function NotificacionesLive() {
  useNotificacionesLive();
  return null;
}
