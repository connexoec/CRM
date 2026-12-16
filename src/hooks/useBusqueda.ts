import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import {
  useCampaigns,
  useCandidates,
  useCrmClientes,
  useEvents,
  useLeads,
  usePosts,
  useProfiles,
  useSysApps,
  useSysErrors,
  useTasks,
  useVendedores,
} from '@/hooks/useHub';
import { useMiEspacio, useMisNotas } from '@/hooks/useMiEspacio';
import { useSeoBloques, useSeoDisponible } from '@/hooks/useSeo';
import { agregarReciente, indexar, leerRecientes, type EntradaIndexada, type Reciente } from '@/lib/busqueda';
import {
  entradasAplicaciones,
  entradasBloquesWeb,
  entradasCampanas,
  entradasCandidatos,
  entradasClientes,
  entradasErrores,
  entradasEventos,
  entradasMisNotas,
  entradasMisTareas,
  entradasProspectos,
  entradasPublicaciones,
  entradasRequerimientos,
  entradasTareasSeo,
  entradasTareasSistemas,
  entradasVendedores,
  entradasVideos,
  nombreDePerfiles,
} from '@/lib/busquedaIndice';
import { entradasPaginas } from '@/features/busqueda/paginas';

/**
 * Todo lo que el buscador puede encontrar: las páginas que la persona puede abrir y los datos de los módulos donde tiene
 * «ver». Mientras el buscador está cerrado (`activo` = false) no se pide nada; al abrirlo se leen las listas que faltan
 * (las mismas que usan las pantallas, así que quedan en caché y no se repiten).
 */
export function useIndiceBusqueda(activo: boolean): { indice: EntradaIndexada[]; cargando: boolean } {
  const { profile, perms, can } = useAuth();
  const ver = (m: Parameters<typeof can>[0]) => activo && can(m, 'ver');
  const verDiseno = ver('DISENO');
  const verVideos = ver('AUDIOVISUAL');
  const verRedes = ver('REDES_SOCIALES');
  const verCal = ver('CALENDARIO');
  const verMkt = ver('MARKETING');
  const verRrhh = ver('RRHH');
  const verVentas = ver('VENTAS');
  const verSis = ver('SISTEMAS');
  const seoOk = useSeoDisponible(ver('SEO'));
  const verSeo = ver('SEO') && seoOk.data === true;

  const perfilesQ = useProfiles();
  const disenoQ = useTasks('DISENO', verDiseno);
  const videosQ = useTasks('AUDIOVISUAL', verVideos);
  const sistemasQ = useTasks('SISTEMAS', verSis);
  const seoQ = useTasks('SEO', verSeo);
  const bloquesQ = useSeoBloques(verSeo);
  const postsQ = usePosts(verRedes);
  const eventosQ = useEvents(verCal);
  const campanasQ = useCampaigns(verMkt);
  const candidatosQ = useCandidates(verRrhh);
  const leadsQ = useLeads(verVentas);
  const clientesQ = useCrmClientes(verVentas);
  const vendedoresQ = useVendedores(verVentas);
  const appsQ = useSysApps(verSis);
  const erroresQ = useSysErrors(verSis);
  const mi = useMiEspacio();
  const notasQ = useMisNotas(activo && mi.disponible);

  const consultas = [disenoQ, videosQ, sistemasQ, postsQ, eventosQ, campanasQ, candidatosQ, leadsQ, clientesQ, vendedoresQ, appsQ, erroresQ, notasQ, seoQ, bloquesQ];
  // Solo cuenta la primera carga: con datos en caché se busca al instante y se refresca por detrás.
  const cargando = activo && (mi.cargando || consultas.some((q) => q.isFetching && q.data === undefined));

  const indice = useMemo(() => {
    const nombre = nombreDePerfiles(perfilesQ.data ?? []);
    const entradas = [
      ...entradasPaginas(profile, perms),
      ...entradasMisTareas(mi.tareas, mi.yo, nombre),
      ...entradasMisNotas(notasQ.data ?? []),
      ...entradasRequerimientos(disenoQ.data ?? [], nombre),
      ...entradasVideos(videosQ.data ?? [], nombre),
      ...entradasPublicaciones(postsQ.data ?? [], nombre),
      ...entradasEventos(eventosQ.data ?? []),
      ...entradasCampanas(campanasQ.data ?? []),
      ...entradasCandidatos(candidatosQ.data ?? []),
      ...entradasProspectos(leadsQ.data ?? [], (id) => vendedoresQ.data?.find((v) => v.id === id)?.nombre ?? null),
      ...entradasClientes(clientesQ.data ?? [], (id) => vendedoresQ.data?.find((v) => v.id === id)?.nombre ?? null),
      ...entradasVendedores(vendedoresQ.data ?? []),
      ...entradasTareasSistemas(sistemasQ.data ?? [], nombre),
      ...entradasBloquesWeb(bloquesQ.data ?? []),
      ...entradasTareasSeo(seoQ.data ?? [], nombre),
      ...entradasAplicaciones(appsQ.data ?? []),
      ...entradasErrores(erroresQ.data ?? [], appsQ.data ?? []),
    ];
    return indexar(entradas);
  }, [
    profile,
    perms,
    perfilesQ.data,
    mi.tareas,
    mi.yo,
    notasQ.data,
    disenoQ.data,
    videosQ.data,
    postsQ.data,
    eventosQ.data,
    campanasQ.data,
    candidatosQ.data,
    leadsQ.data,
    clientesQ.data,
    vendedoresQ.data,
    sistemasQ.data,
    appsQ.data,
    erroresQ.data,
    seoQ.data,
    bloquesQ.data,
  ]);

  return { indice, cargando };
}

// ── Recientes (por persona, en este navegador) ─────────────────────────────

const claveRecientes = (userId: string) => `connexo-hub:busqueda-recientes:${userId}`;

function leer(userId: string | undefined): Reciente[] {
  if (!userId) return [];
  try {
    const crudo = localStorage.getItem(claveRecientes(userId));
    return crudo ? leerRecientes(JSON.parse(crudo)) : [];
  } catch {
    return [];
  }
}

/** Lo último que la persona abrió desde el buscador. Se guarda solo en este navegador y por cuenta. */
export function useRecientesBusqueda() {
  const { profile } = useAuth();
  const userId = profile?.id;
  const [lista, setLista] = useState<Reciente[]>(() => leer(userId));
  const [dueno, setDueno] = useState(userId);

  // Si cambia la cuenta (p. ej. «Ver como» en la demo), se leen los de esa cuenta.
  if (dueno !== userId) {
    setDueno(userId);
    setLista(leer(userId));
  }

  const recordar = useCallback(
    (r: Reciente) => {
      if (!userId) return;
      setLista((prev) => {
        const nueva = agregarReciente(prev, r);
        try {
          localStorage.setItem(claveRecientes(userId), JSON.stringify(nueva));
        } catch {
          /* sin espacio o bloqueado: los recientes son una comodidad, no un dato */
        }
        return nueva;
      });
    },
    [userId],
  );

  const olvidar = useCallback(() => {
    if (!userId) return;
    setLista([]);
    try {
      localStorage.removeItem(claveRecientes(userId));
    } catch {
      /* igual que arriba */
    }
  }, [userId]);

  return useMemo(() => ({ recientes: lista, recordar, olvidar }), [lista, recordar, olvidar]);
}
