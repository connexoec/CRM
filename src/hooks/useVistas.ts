import { useCallback, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { agregarVista, leerVistas, marcarPredeterminada, quitarVista, type ValoresVista, type VistaGuardada } from '@/lib/vistas';

/**
 * Las vistas guardadas de una pantalla (`clave`: «diseno», «crm-leads»…) de la persona que tiene la sesión.
 *
 * Viven en este navegador (localStorage), una lista por cuenta y por pantalla: son una preferencia de comodidad, no un dato
 * del negocio. Quien entre desde otro equipo o navegador empieza sin vistas.
 */

const claveAlmacen = (userId: string, clave: string) => `connexo-hub:vistas:${userId}:${clave}`;

function leer(almacen: string | null, porDefecto: ValoresVista): VistaGuardada[] {
  if (!almacen) return [];
  try {
    const crudo = localStorage.getItem(almacen);
    return crudo ? leerVistas(JSON.parse(crudo), porDefecto) : [];
  } catch {
    return [];
  }
}

export function useVistas(clave: string, porDefecto: ValoresVista) {
  const { profile } = useAuth();
  const almacen = profile?.id ? claveAlmacen(profile.id, clave) : null;
  const defecto = useRef(porDefecto);
  defecto.current = porDefecto;

  const [lista, setLista] = useState<VistaGuardada[]>(() => leer(almacen, porDefecto));
  const [dueno, setDueno] = useState(almacen);
  const actual = useRef(lista);

  // Si cambia la cuenta (p. ej. «Ver como» en la demo), se leen las vistas de esa cuenta.
  if (dueno !== almacen) {
    const nuevas = leer(almacen, porDefecto);
    setDueno(almacen);
    setLista(nuevas);
    actual.current = nuevas;
  }

  const poner = useCallback(
    (nueva: VistaGuardada[]) => {
      actual.current = nueva;
      setLista(nueva);
      if (!almacen) return;
      try {
        localStorage.setItem(almacen, JSON.stringify(nueva));
      } catch {
        /* sin espacio o bloqueado: la vista sirve en esta sesión aunque no se guarde */
      }
    },
    [almacen],
  );

  /** Devuelve qué corregir, o `null` si quedó guardada. */
  const guardar = useCallback(
    (nombre: string, valores: ValoresVista): string | null => {
      const r = agregarVista(actual.current, nombre, valores, defecto.current, crypto.randomUUID(), new Date());
      if (r.error) return r.error;
      poner(r.lista);
      return null;
    },
    [poner],
  );

  const borrar = useCallback((id: string) => poner(quitarVista(actual.current, id)), [poner]);
  const predeterminar = useCallback((id: string | null) => poner(marcarPredeterminada(actual.current, id)), [poner]);

  return useMemo(() => ({ vistas: lista, guardar, borrar, predeterminar }), [lista, guardar, borrar, predeterminar]);
}
