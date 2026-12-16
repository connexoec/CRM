import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { repo } from '@/lib/data';
import { notify } from '@/store/uiStore';
import { normalizeFlags, SIN_PERMISOS } from '@/lib/permissions';
import type { NuevoUsuario } from '@/lib/usuarios';
import type {
  CampaignPatch,
  CanalPauta,
  CandidateCheck,
  CandidatePatch,
  ChecklistItemPatch,
  ClientePatch,
  ConceptoPago,
  CrmConfigPatch,
  EnvioVideo,
  Flags,
  IngestSourcePatch,
  LeadPatch,
  Modulo,
  ModulePermission,
  NewCampaign,
  NewCandidate,
  NewChecklistItem,
  NewCliente,
  NewEvent,
  NewIngestSource,
  NewLead,
  NewMetric,
  NewPost,
  NewSocialIdea,
  NewSysApp,
  NewSysErrorReport,
  NewTask,
  NewUtmLink,
  NewWorkSchedule,
  NuevaSolicitud,
  OrigenEntrada,
  PostPatch,
  Rol,
  SocialIdeaPatch,
  SysAppPatch,
  TipoInteraccion,
  VendedorPatch,
  SysErrorPatch,
  Task,
  TaskArea,
  TaskPatch,
  UtmLinkPatch,
} from '@/types/domain';

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
const onError = (e: unknown) => notify(errMsg(e), 'error');

export const qk = {
  tasks: (area?: TaskArea) => ['tasks', area ?? 'all'] as const,
  comments: (taskId: string) => ['comments', taskId] as const,
  posts: ['posts'] as const,
  events: ['events'] as const,
  access: ['event-access'] as const,
  profiles: ['profiles'] as const,
  perms: ['perms-all'] as const,
  wiki: (area: string) => ['wiki', area] as const,
  campaigns: ['mkt-campaigns'] as const,
  metrics: ['mkt-metrics'] as const,
  budgets: ['mkt-budgets'] as const,
  utm: ['mkt-utm'] as const,
  candidates: ['hr-candidates'] as const,
  checklist: ['hr-checklist'] as const,
  checks: ['hr-checks'] as const,
  candEvents: ['hr-cand-events'] as const,
  sysApps: ['sys-apps'] as const,
  sysErrors: ['sys-errors'] as const,
  sedes: ['crm-sedes'] as const,
  vendedores: ['crm-vendedores'] as const,
  clientes: ['crm-clientes'] as const,
  ventas: ['crm-ventas'] as const,
  pagos: ['crm-pagos'] as const,
  leads: ['crm-leads'] as const,
  leadEvents: ['crm-lead-events'] as const,
  crmConfig: ['crm-config'] as const,
  syncRuns: ['crm-sync-runs'] as const,
  fuentes: ['crm-fuentes'] as const,
  outbox: ['crm-outbox'] as const,
  onboarding: (userId: string) => ['onboarding', userId] as const,
  aceptaciones: ['privacy-acceptances'] as const,
  horarios: ['work-schedules'] as const,
  sesiones: (desde: string, hasta: string) => ['work-sessions', desde, hasta] as const,
  actividad: (desde: string, hasta: string) => ['work-activity', desde, hasta] as const,
  // Mi espacio (hooks en useMiEspacio.ts)
  miEspacioOk: ['mi-espacio-ok'] as const,
  miTareas: ['mi-tareas'] as const,
  miTareaComentarios: (taskId: string) => ['mi-tarea-comentarios', taskId] as const,
  misNotas: ['mis-notas'] as const,
  // Pedidos de Dirección (0016)
  pedidosOk: ['pedidos-disponibles'] as const,
  pedidos: ['pedidos-programados'] as const,
  informes: ['informes-escritos'] as const,
  notifOk: ['notificaciones-ok'] as const,
  notificaciones: ['notificaciones'] as const,
  mencionables: (taskId: string) => ['mencionables', taskId] as const,
  // Mejoras por rol (migración 0010)
  ideasOk: ['ideas-ok'] as const,
  redesMultiples: ['redes-multiples'] as const,
  ideas: ['ideas'] as const,
  solicitudesOk: ['solicitudes-ok'] as const,
  audiovisualOk: ['audiovisual-ok'] as const,
  // Calendarios en preparación (migración 0011)
  planesOk: ['planes-ok'] as const,
  planesTareas: ['planes-tareas'] as const,
  planesPublicaciones: ['planes-publicaciones'] as const,
  planes: ['planes'] as const,
  planItems: ['plan-items'] as const,
};

// ── Lecturas ────────────────────────────────────────────────────────────────

export const useTasks = (area?: TaskArea, enabled = true) =>
  useQuery({ queryKey: qk.tasks(area), queryFn: () => repo.listTasks(area), enabled });

export const useComments = (taskId: string | null) =>
  useQuery({ queryKey: qk.comments(taskId ?? '-'), queryFn: () => repo.listComments(taskId!), enabled: !!taskId });

export const usePosts = (enabled = true) => useQuery({ queryKey: qk.posts, queryFn: () => repo.listPosts(), enabled });

export const useEvents = (enabled = true) => useQuery({ queryKey: qk.events, queryFn: () => repo.listEvents(), enabled });
export const useEventAccess = (enabled = true) =>
  useQuery({ queryKey: qk.access, queryFn: () => repo.listEventAccess(), enabled });

export const useProfiles = () => useQuery({ queryKey: qk.profiles, queryFn: () => repo.listProfiles() });
export const useAllPermissions = (enabled = true) =>
  useQuery({ queryKey: qk.perms, queryFn: () => repo.listPermissions(), enabled });

export const useWiki = (area: string, enabled = true) =>
  useQuery({ queryKey: qk.wiki(area), queryFn: () => repo.listWiki(area), enabled });

// Marketing: las lecturas se pausan si la persona no tiene permiso de ver el módulo.
export const useCampaigns = (enabled = true) =>
  useQuery({ queryKey: qk.campaigns, queryFn: () => repo.listCampaigns(), enabled });
export const useMetrics = (enabled = true) =>
  useQuery({ queryKey: qk.metrics, queryFn: () => repo.listMetrics(), enabled });
export const useBudgets = (enabled = true) =>
  useQuery({ queryKey: qk.budgets, queryFn: () => repo.listBudgets(), enabled });
export const useUtmLinks = (enabled = true) =>
  useQuery({ queryKey: qk.utm, queryFn: () => repo.listUtmLinks(), enabled });

// RR.HH.: igual que Marketing, las lecturas se pausan sin permiso de ver el módulo.
export const useCandidates = (enabled = true) =>
  useQuery({ queryKey: qk.candidates, queryFn: () => repo.listCandidates(), enabled });
export const useChecklistItems = (enabled = true) =>
  useQuery({ queryKey: qk.checklist, queryFn: () => repo.listChecklistItems(), enabled });
export const useCandidateChecks = (enabled = true) =>
  useQuery({ queryKey: qk.checks, queryFn: () => repo.listCandidateChecks(), enabled });
export const useCandidateEvents = (enabled = true) =>
  useQuery({ queryKey: qk.candEvents, queryFn: () => repo.listCandidateEvents(), enabled });

// CRM de ventas: las lecturas se pausan sin permiso de ver el módulo. El historial del puente se refresca cada
// minuto: así se nota enseguida si la sincronización se cayó.
export const useSedes = (enabled = true) => useQuery({ queryKey: qk.sedes, queryFn: () => repo.listSedes(), enabled });
export const useVendedores = (enabled = true) =>
  useQuery({ queryKey: qk.vendedores, queryFn: () => repo.listVendedores(), enabled });
export const useCrmClientes = (enabled = true) =>
  useQuery({ queryKey: qk.clientes, queryFn: () => repo.listCrmClientes(), enabled });
export const useCrmVentas = (enabled = true) =>
  useQuery({ queryKey: qk.ventas, queryFn: () => repo.listCrmVentas(), enabled });
export const useCrmPagos = (enabled = true) =>
  useQuery({ queryKey: qk.pagos, queryFn: () => repo.listCrmPagos(), enabled });
export const useLeads = (enabled = true) => useQuery({ queryKey: qk.leads, queryFn: () => repo.listLeads(), enabled });
export const useLeadEvents = (enabled = true) =>
  useQuery({ queryKey: qk.leadEvents, queryFn: () => repo.listLeadEvents(), enabled });
export const useCrmConfig = (enabled = true) =>
  useQuery({ queryKey: qk.crmConfig, queryFn: () => repo.getCrmConfig(), enabled });
export const useSyncRuns = (enabled = true) =>
  useQuery({ queryKey: qk.syncRuns, queryFn: () => repo.listSyncRuns(), enabled, refetchInterval: enabled ? 60_000 : false });
export const useIngestSources = (enabled = true) =>
  useQuery({ queryKey: qk.fuentes, queryFn: () => repo.listIngestSources(), enabled });
export const useOutbox = (enabled = true) =>
  useQuery({ queryKey: qk.outbox, queryFn: () => repo.listOutbox(), enabled });

// Sistemas: las lecturas se pausan sin permiso de ver el módulo. Los errores se refrescan además cada
// minuto: es el respaldo por si el canal en tiempo real se cae sin avisar.
export const useSysApps = (enabled = true) =>
  useQuery({ queryKey: qk.sysApps, queryFn: () => repo.listSysApps(), enabled });
export const useSysErrors = (enabled = true) =>
  useQuery({ queryKey: qk.sysErrors, queryFn: () => repo.listSysErrors(), enabled, refetchInterval: enabled ? 60_000 : false });

// Privacidad, horarios y jornadas. `sesiones` se pide por día local (YYYY-MM-DD) y `actividad` por instantes ISO.
export const useOnboarding = (userId: string | undefined) =>
  useQuery({ queryKey: qk.onboarding(userId ?? '-'), queryFn: () => repo.getOnboarding(), enabled: !!userId, staleTime: 5 * 60_000 });
export const useAceptaciones = (enabled = true) =>
  useQuery({ queryKey: qk.aceptaciones, queryFn: () => repo.listAceptaciones(), enabled });
export const useHorarios = (enabled = true) =>
  useQuery({ queryKey: qk.horarios, queryFn: () => repo.listHorarios(), enabled });
/** `vivo`: se relee cada 30 s además de en cada aviso de tiempo real (respaldo si el canal se cae). */
export const useSesiones = (desde: string, hasta: string, enabled = true, vivo = false) =>
  useQuery({
    queryKey: qk.sesiones(desde, hasta),
    queryFn: () => repo.listSesiones(desde, hasta),
    enabled,
    refetchInterval: enabled && vivo ? 30_000 : false,
  });
export const useActividad = (desde: string, hasta: string, enabled = true, vivo = false) =>
  useQuery({
    queryKey: qk.actividad(desde, hasta),
    queryFn: () => repo.listActividad(desde, hasta),
    enabled,
    refetchInterval: enabled && vivo ? 30_000 : false,
  });

// ── Tareas ──────────────────────────────────────────────────────────────────

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewTask) => repo.createTask(input),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

/**
 * Actualiza una tarea con cambio optimista (arrastrar en el Kanban se siente instantáneo)
 * y revierte si el servidor lo rechaza. Como un trigger puede mover la publicación
 * enlazada, también se refrescan las publicaciones.
 */
export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TaskPatch }) => repo.updateTask(id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: ['tasks'] });
      const snapshots = qc.getQueriesData<Task[]>({ queryKey: ['tasks'] });
      for (const [key, data] of snapshots) {
        if (!data) continue;
        qc.setQueryData<Task[]>(
          key,
          data.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        );
      }
      return { snapshots };
    },
    onError: (e, _vars, ctx) => {
      ctx?.snapshots.forEach(([key, data]) => qc.setQueryData(key, data));
      onError(e);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: qk.posts });
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteTask(id),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: qk.posts });
    },
  });
}

/** `menciones` son los ids de quienes se nombraron con «@»; la base se queda solo con las válidas y les avisa. */
export function useAddComment(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ contenido, menciones }: { contenido: string; menciones?: string[] }) => repo.addComment(taskId, contenido, menciones),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.comments(taskId) });
    },
  });
}

/** Las personas a las que se puede mencionar en este requerimiento (ids). Vacío si todavía no se aplica la migración 0009. */
export const useMencionables = (taskId: string | null, enabled = true) =>
  useQuery({ queryKey: qk.mencionables(taskId ?? '-'), queryFn: () => repo.listMencionables(taskId!), enabled: enabled && !!taskId, staleTime: 60_000 });

// ── Redes ───────────────────────────────────────────────────────────────────

export function useCreatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewPost) => repo.createPost(input),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.posts }),
  });
}

export function useUpdatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: PostPatch }) => repo.updatePost(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.posts }),
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deletePost(id),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.posts }),
  });
}

export function useRequestDesign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, input }: { postId: string; input: NewTask }) => repo.requestDesign(postId, input),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.posts });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

// ── Audiovisual (migración 0025) ────────────────────────────────────────────

/** ¿Está aplicada la 0025? Si no, el área explica qué falta. */
export const useAudiovisualDisponible = (enabled = true) =>
  useQuery({ queryKey: qk.audiovisualOk, queryFn: () => repo.audiovisualDisponible(), staleTime: 5 * 60_000, enabled });

export function useEnviarARedes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, envio }: { taskId: string; envio: EnvioVideo }) => repo.enviarARedes(taskId, envio),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: qk.posts });
    },
  });
}

// ── Redes: banco de ideas (migración 0010) ──────────────────────────────────

/** ¿Está aplicada la 0010? Si no, la pestaña de ideas explica qué falta en vez de fallar. */
export const useRedesMultiples = () => useQuery({ queryKey: qk.redesMultiples, queryFn: () => repo.redesMultiples(), staleTime: 5 * 60_000 });
export const useIdeasDisponible = (enabled = true) =>
  useQuery({ queryKey: qk.ideasOk, queryFn: () => repo.ideasDisponible(), staleTime: 5 * 60_000, enabled });
export const useIdeas = (enabled = true) => useQuery({ queryKey: qk.ideas, queryFn: () => repo.listIdeas(), enabled });

export function useCreateIdea() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewSocialIdea) => repo.createIdea(input),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.ideas }),
  });
}

export function useUpdateIdea() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: SocialIdeaPatch }) => repo.updateIdea(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.ideas }),
  });
}

export function useDeleteIdea() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteIdea(id),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.ideas }),
  });
}

// ── Solicitar a Sistemas (migración 0010) ───────────────────────────────────

export const useSolicitudesDisponibles = () =>
  useQuery({ queryKey: qk.solicitudesOk, queryFn: () => repo.solicitudesDisponibles(), staleTime: 5 * 60_000 });

export function useSolicitarSistemas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NuevaSolicitud) => repo.solicitarSistemas(input),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: qk.notificaciones });
    },
  });
}

// ── Calendario ──────────────────────────────────────────────────────────────

export function useSaveEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: NewEvent }) =>
      id ? repo.updateEvent(id, input) : repo.createEvent(input),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.access });
    },
  });
}

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteEvent(id),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.events });
      void qc.invalidateQueries({ queryKey: qk.access });
    },
  });
}

// ── Marketing ───────────────────────────────────────────────────────────────

export function useCreateCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewCampaign) => repo.createCampaign(input),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.campaigns }),
  });
}

/** Edita datos o cambia el estado (aprobar, lanzar, pausar…). El servidor valida la transición. */
export function useUpdateCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: CampaignPatch }) => repo.updateCampaign(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.campaigns }),
  });
}

export function useDeleteCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteCampaign(id),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.campaigns });
      void qc.invalidateQueries({ queryKey: qk.utm });
    },
  });
}

export function useSaveMetric() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewMetric) => repo.saveMetric(input),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.metrics }),
  });
}

export function useDeleteMetric() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteMetric(id),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.metrics }),
  });
}

export function useSetBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ canal, periodo, monto }: { canal: CanalPauta; periodo: string; monto: number }) =>
      repo.setBudget(canal, periodo, monto),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.budgets }),
  });
}

export function useCreateUtm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewUtmLink) => repo.createUtmLink(input),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.utm }),
  });
}

export function useUpdateUtm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UtmLinkPatch }) => repo.updateUtmLink(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.utm }),
  });
}

export function useDeleteUtm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteUtmLink(id),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.utm }),
  });
}

// ── RR.HH. ──────────────────────────────────────────────────────────────────

export function useCreateCandidate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewCandidate) => repo.createCandidate(input),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.candidates });
      void qc.invalidateQueries({ queryKey: qk.candEvents }); // el servidor registra «Postulante»
    },
  });
}

/**
 * Edita datos o mueve al candidato (avanzar, retroceder, descartar, dar de baja, reabrir).
 * Sin cambio optimista a propósito: el servidor decide si el checklist y el RUC permiten el paso.
 */
export function useUpdateCandidate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: CandidatePatch }) => repo.updateCandidate(id, patch),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.candidates });
      void qc.invalidateQueries({ queryKey: qk.candEvents });
    },
  });
}

export function useDeleteCandidate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteCandidate(id),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.candidates });
      void qc.invalidateQueries({ queryKey: qk.checks });
      void qc.invalidateQueries({ queryKey: qk.candEvents });
    },
  });
}

export function useCreateChecklistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewChecklistItem) => repo.createChecklistItem(input),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.checklist }),
  });
}

export function useUpdateChecklistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ChecklistItemPatch }) => repo.updateChecklistItem(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.checklist }),
  });
}

export function useDeleteChecklistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteChecklistItem(id),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.checklist });
      void qc.invalidateQueries({ queryKey: qk.checks });
    },
  });
}

/** Marcar/desmarcar un elemento del checklist: cambio optimista (se siente instantáneo) con reversión. */
export function useSetCandidateCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ candidateId, itemId, hecho }: { candidateId: string; itemId: string; hecho: boolean }) =>
      repo.setCandidateCheck(candidateId, itemId, hecho),
    onMutate: async ({ candidateId, itemId, hecho }) => {
      await qc.cancelQueries({ queryKey: qk.checks });
      const prev = qc.getQueryData<CandidateCheck[]>(qk.checks);
      if (prev) {
        const sin = prev.filter((k) => !(k.candidate_id === candidateId && k.item_id === itemId));
        qc.setQueryData<CandidateCheck[]>(
          qk.checks,
          hecho ? [...sin, { candidate_id: candidateId, item_id: itemId, hecho_por: '', hecho_en: new Date().toISOString() }] : sin,
        );
      }
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.checks, ctx.prev);
      onError(e);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.checks }),
  });
}

export function useAddCandidateNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ candidateId, contenido }: { candidateId: string; contenido: string }) =>
      repo.addCandidateNote(candidateId, contenido),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.candEvents }),
  });
}

// ── CRM de ventas ───────────────────────────────────────────────────────────

/** Tras tocar leads se refrescan también su bitácora y el cliente enlazado. */
const invalidarLeads = (qc: ReturnType<typeof useQueryClient>) => {
  void qc.invalidateQueries({ queryKey: qk.leads });
  void qc.invalidateQueries({ queryKey: qk.leadEvents });
  void qc.invalidateQueries({ queryKey: qk.outbox });
};

export function useUpdateVendedor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: VendedorPatch }) => repo.updateVendedor(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.vendedores }),
  });
}

export function useCreateCliente() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewCliente) => repo.createCliente(input),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.clientes }),
  });
}

export function useUpdateCliente() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ClientePatch }) => repo.updateCliente(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.clientes }),
  });
}

export function useDeleteCliente() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteCliente(id),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.clientes });
      void qc.invalidateQueries({ queryKey: qk.leads });
    },
  });
}

export function useCreateLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewLead) => repo.createLead(input),
    onError,
    onSuccess: () => invalidarLeads(qc),
  });
}

/**
 * Edita un lead o lo mueve (etapa, vendedor, perdido, ganado, reabrir). Sin cambio optimista a propósito: el
 * servidor decide si el vendedor es elegible y si la venta existe.
 */
export function useUpdateLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: LeadPatch }) => repo.updateLead(id, patch),
    onError,
    onSuccess: () => invalidarLeads(qc),
  });
}

export function useDeleteLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteLead(id),
    onError,
    onSuccess: () => invalidarLeads(qc),
  });
}

export function useAddLeadEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leadId, tipo, contenido }: { leadId: string; tipo: TipoInteraccion; contenido: string }) =>
      repo.addLeadEvent(leadId, tipo, contenido),
    onError,
    onSuccess: () => invalidarLeads(qc),
  });
}

export function useAutoassignLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.autoassignLead(id),
    onError,
    onSuccess: () => invalidarLeads(qc),
  });
}

export function useAutoassignPending() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => repo.autoassignPending(),
    onError,
    onSuccess: () => invalidarLeads(qc),
  });
}

export function useSaveCrmConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: CrmConfigPatch) => repo.saveCrmConfig(patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.crmConfig }),
  });
}

/** Lee Connexo Sellers ahora: cambia vendedores, ventas, clientes, pagos y puede ganar leads. */
export function useRunSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => repo.runSync(),
    onError: (e) => {
      onError(e);
      void qc.invalidateQueries({ queryKey: qk.syncRuns });
    },
    onSuccess: () => {
      for (const key of [qk.sedes, qk.vendedores, qk.clientes, qk.ventas, qk.pagos, qk.syncRuns, qk.outbox]) void qc.invalidateQueries({ queryKey: key });
      invalidarLeads(qc);
    },
  });
}

export function useCreateIngestSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewIngestSource) => repo.createIngestSource(input),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.fuentes }),
  });
}

export function useRotateIngestToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.rotateIngestToken(id),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.fuentes }),
  });
}

export function useUpdateIngestSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: IngestSourcePatch }) => repo.updateIngestSource(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.fuentes }),
  });
}

export function useDeleteIngestSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteIngestSource(id),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.fuentes }),
  });
}

/** Solo demo: hace llegar un prospecto como si lo hubiera enviado una fuente. */
export function useSimulateIncomingLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!repo.simulateIncomingLead) throw new Error('Esta opción solo existe en el modo demo.');
      return repo.simulateIncomingLead();
    },
    onError,
    onSuccess: () => {
      invalidarLeads(qc);
      void qc.invalidateQueries({ queryKey: qk.fuentes });
    },
  });
}

export function useEnqueuePayout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { vendedorId: string; periodo: string; concepto: ConceptoPago; monto: number }) =>
      repo.enqueuePayout(a.vendedorId, a.periodo, a.concepto, a.monto),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.outbox }),
  });
}

export function useCancelOutbox() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.cancelOutbox(id),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.outbox }),
  });
}

// ── Sistemas ────────────────────────────────────────────────────────────────

export function useCreateSysApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewSysApp) => repo.createSysApp(input),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.sysApps }),
  });
}

export function useUpdateSysApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: SysAppPatch }) => repo.updateSysApp(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.sysApps }),
  });
}

export function useDeleteSysApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteSysApp(id),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.sysApps });
      void qc.invalidateQueries({ queryKey: qk.sysErrors }); // sus errores se borran en cascada
    },
  });
}

/** Devuelve el token completo (solo esta vez): quien llama debe mostrarlo y no guardarlo. */
export function useRotateSysAppToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.rotateSysAppToken(id),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.sysApps }),
  });
}

export function useReportSysError() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewSysErrorReport) => repo.reportSysError(input),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.sysErrors });
      void qc.invalidateQueries({ queryKey: qk.sysApps });
    },
  });
}

/** Cambia el estado de un error o lo enlaza a una tarea. El servidor valida la transición. */
export function useUpdateSysError() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: SysErrorPatch }) => repo.updateSysError(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.sysErrors }),
  });
}

export function useDeleteSysError() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repo.deleteSysError(id),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.sysErrors }),
  });
}

// ── Administración ──────────────────────────────────────────────────────────

export function useSetPermission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, modulo, patch }: { userId: string; modulo: Modulo; patch: Partial<Flags> }) =>
      repo.setPermission(userId, modulo, patch),
    // Cambio optimista: el checkbox responde al instante y se revierte si el servidor lo rechaza.
    onMutate: async ({ userId, modulo, patch }) => {
      await qc.cancelQueries({ queryKey: qk.perms });
      const prev = qc.getQueryData<ModulePermission[]>(qk.perms);
      if (prev) {
        const cur = prev.find((p) => p.user_id === userId && p.modulo === modulo);
        const next = normalizeFlags(cur ?? SIN_PERMISOS, patch);
        qc.setQueryData<ModulePermission[]>(
          qk.perms,
          cur
            ? prev.map((p) => (p === cur ? { ...p, ...next } : p))
            : [...prev, { id: `tmp-${userId}-${modulo}`, user_id: userId, modulo, ...next }],
        );
      }
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.perms, ctx.prev);
      onError(e);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.perms }),
  });
}

export function useSetRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, rol }: { userId: string; rol: Rol }) => repo.setProfileRole(userId, rol),
    onError,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.profiles });
      void qc.invalidateQueries({ queryKey: qk.perms });
    },
  });
}

/** Dirección General fija las áreas adicionales de una persona. */
export function useSetAreas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, areas }: { userId: string; areas: Rol[] }) => repo.setProfileAreas(userId, areas),
    onError,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.profiles });
      void qc.invalidateQueries({ queryKey: qk.perms });
      // Quien gana un área tiene que armar su horario: se vuelve a mirar qué le falta.
      void qc.invalidateQueries({ queryKey: ['onboarding'] });
      void qc.invalidateQueries({ queryKey: qk.horarios });
    },
  });
}

export function useSetActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, activo }: { userId: string; activo: boolean }) => repo.setProfileActive(userId, activo),
    onError,
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.profiles }),
  });
}

/** Alta de una persona desde «Equipo y permisos». La clave temporal llega en el resultado y solo vive en el modal. */
export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NuevoUsuario) => repo.crearUsuario(input),
    onError,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.profiles });
      void qc.invalidateQueries({ queryKey: qk.perms });
    },
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (userId: string) => repo.restablecerClave(userId),
    onError,
  });
}

export function useSaveWiki(area: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { titulo?: string; contenido_markdown: string } }) =>
      repo.saveWiki(id, patch),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.wiki(area) }),
  });
}

// ── Privacidad, horarios y jornadas ─────────────────────────────────────────

export function useAceptarPrivacidad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (version: string) => repo.aceptarPrivacidad(version),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['onboarding'] });
      void qc.invalidateQueries({ queryKey: qk.aceptaciones });
    },
  });
}

export function useSaveHorario() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewWorkSchedule) => repo.guardarHorario(input),
    onError,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.horarios });
      void qc.invalidateQueries({ queryKey: ['onboarding'] });
    },
  });
}

export function useConcederCambio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, periodo, area }: { userId: string; periodo: string; area?: Rol }) => repo.concederCambioHorario(userId, periodo, area),
    onError,
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.horarios }),
  });
}

const refrescarJornadas = (qc: ReturnType<typeof useQueryClient>) => {
  void qc.invalidateQueries({ queryKey: ['work-sessions'] });
  void qc.invalidateQueries({ queryKey: ['work-activity'] });
};

export function useAbrirJornada() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ zona, origen, area }: { zona: string; origen: OrigenEntrada; area?: Rol }) => repo.abrirJornada(zona, origen, area),
    onError,
    onSettled: () => refrescarJornadas(qc),
  });
}

/** Pasa de un área a otra con la jornada abierta (se cierra una y se abre otra al instante). */
export function useCambiarAreaJornada() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (area: Rol) => repo.cambiarAreaJornada(area),
    onError,
    onSettled: () => refrescarJornadas(qc),
  });
}

export function useCerrarJornada() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (nota?: string) => repo.cerrarJornada(nota),
    onError,
    onSettled: () => refrescarJornadas(qc),
  });
}
