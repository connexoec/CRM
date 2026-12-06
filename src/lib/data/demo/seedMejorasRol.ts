import type { Candidate, ModulePermission, Notificacion, Profile, Rol, SocialIdea, SocialPost, Task, TaskComment } from '@/types/domain';

/** Lo que `ensureMejorasRol` necesita de la base de la demo (sin importar `DemoDB`, para no crear un ciclo). */
export interface BaseConMejorasRol {
  profiles: Profile[];
  permissions: ModulePermission[];
  tasks: Task[];
  comments: TaskComment[];
  posts: SocialPost[];
  candidates: Candidate[];
  notificaciones: Notificacion[];
  ideas?: SocialIdea[];
}

const HORA = 3_600_000;
const DIA = 24 * HORA;

const ACCION_POR_ETAPA: Partial<Record<Candidate['etapa'], string>> = {
  POSTULANTE: 'Llamar para agendar la entrevista',
  VALIDACION_DOCS: 'Pedir el RUC y la cédula escaneada',
  CAPACITACION: 'Confirmar su asistencia a la capacitación grupal',
  PRACTICA: 'Acompañarlo en su primera llamada de venta',
  PRIMERA_VENTA: 'Preguntar cómo va con su primer cliente',
};
/** Horas respecto de ahora: negativas = ya venció, positivas = por venir. Una mezcla para que se vea de todo. */
const DESFASES_H = [-30, -6, 3, 20, 52, -2, 5, 70, -50];

/**
 * Añade a una base de la demo ya guardada lo del paso 4 («mejoras por rol»): próxima acción en los candidatos de RR.HH., el banco de
 * ideas de Redes y unas solicitudes a Sistemas de otras áreas. Sin subir `DEMO_VERSION`. Nada con fecha de creación futura (las
 * *próximas acciones* sí pueden ser futuras: son lo que viene). Devuelve `true` si cambió algo.
 */
export function ensureMejorasRol(db: BaseConMejorasRol): boolean {
  if (db.ideas) return false;
  const ahora = Date.now();
  const iso = (offsetMs: number) => new Date(ahora + offsetMs).toISOString();
  const quien = (rol: Rol) => db.profiles.find((p) => p.rol_principal === rol && p.activo)?.id;

  // ── RR.HH.: próxima acción ──────────────────────────────────────────────
  let n = 0;
  db.candidates.forEach((c, i) => {
    c.proxima_accion = null;
    c.proxima_accion_en = null;
    if (c.estado !== 'EN_CURSO' || n >= DESFASES_H.length || i % 2 !== 0) return;
    const texto = ACCION_POR_ETAPA[c.etapa];
    if (!texto) return;
    c.proxima_accion = texto;
    c.proxima_accion_en = iso(DESFASES_H[n] * HORA);
    n += 1;
  });

  // ── Redes: banco de ideas ───────────────────────────────────────────────
  const redes = quien('REDES') ?? quien('CEO');
  const ceo = quien('CEO');
  const mkt = quien('MARKETING');
  const autores = [redes, redes, mkt ?? redes, redes, ceo ?? redes, redes, mkt ?? redes, redes];
  const [post1, post2] = db.posts;
  const base: Omit<SocialIdea, 'id' | 'creado_por' | 'creado_en' | 'actualizado_en'>[] = [
    { titulo: 'Reel «Un día en la vida de un vendedor Connexo»', nota: 'Seguirlo desde que abre su Connexo Sellers hasta la primera comisión. Con música animada y subtítulos.', red_social: 'TIKTOK', formato: 'Reel 9:16', estado: 'ABIERTA', post_id: null },
    { titulo: 'Carrusel: 5 errores al cobrar en tu negocio', nota: 'Gancho en la primera lámina. Cierre con el enlace a la prueba gratuita.', red_social: 'INSTAGRAM', formato: 'Carrusel', estado: 'ABIERTA', post_id: null },
    { titulo: 'Testimonio en video de la Hostería Los Pinos', nota: 'Pedir permiso al dueño. Máximo 45 segundos.', red_social: 'INSTAGRAM', formato: 'Reel 9:16', estado: 'ABIERTA', post_id: null },
    { titulo: 'Encuesta en historias: ¿cómo cobras hoy?', nota: null, red_social: 'INSTAGRAM', formato: 'Story', estado: 'ABIERTA', post_id: null },
    { titulo: 'Hilo en LinkedIn sobre digitalizar negocios pequeños', nota: 'Datos de nuestros clientes del último trimestre.', red_social: 'LINKEDIN', formato: 'Post', estado: 'ABIERTA', post_id: null },
    { titulo: 'Sorteo de fin de año con premios para vendedores', nota: 'Descartada: se cruza con la campaña de reclutamiento.', red_social: null, formato: null, estado: 'DESCARTADA', post_id: null },
    { titulo: 'Difusión por WhatsApp con la agenda de capacitaciones', nota: 'Ya se publicó.', red_social: 'WHATSAPP', formato: 'Difusión', estado: 'USADA', post_id: post1?.id ?? null },
    { titulo: 'Post de bienvenida a nuevos vendedores', nota: 'Ya se publicó.', red_social: 'LINKEDIN', formato: 'Post', estado: 'USADA', post_id: post2?.id ?? null },
  ];
  db.ideas = base.map((b, i) => {
    const hace = (3 + i * 2.5) * DIA;
    const usada = b.estado === 'USADA' && b.post_id;
    return {
      id: `idea-${String(i + 1).padStart(2, '0')}`,
      ...b,
      // Si no hubo publicación a la que enlazar, no se deja una idea «usada» sin sentido.
      estado: b.estado === 'USADA' && !usada ? 'ABIERTA' : b.estado,
      creado_por: autores[i] ?? ceo ?? db.profiles[0].id,
      creado_en: iso(-hace),
      actualizado_en: iso(-hace + DIA),
    };
  });

  // ── Solicitudes a Sistemas de otras áreas ───────────────────────────────
  const sistemas = quien('SISTEMAS');
  const ventas = quien('VENTAS');
  if (sistemas && (ventas || mkt || redes)) {
    const tareas: Omit<Task, 'id'>[] = [];
    const nuevaTarea = (t: Omit<Task, 'id'>) => tareas.push(t);
    if (ventas) {
      nuevaTarea({
        area: 'SISTEMAS',
        titulo: 'Reporte semanal de ventas por vendedor en Excel',
        descripcion: 'Necesito cada lunes el total vendido por cada vendedor de la semana anterior, con plan y monto, para revisarlo en la reunión comercial.',
        estado: 'EN_DISENO',
        prioridad: 'ALTA',
        creado_por: ventas,
        asignado_a: sistemas,
        fecha_inicio: null,
        fecha_limite: iso(6 * DIA),
        etiquetas: [],
        metadata_json: { categoria: 'DESARROLLO', solicitud: true },
        creado_en: iso(-3 * DIA),
        actualizado_en: iso(-1 * DIA),
      });
    }
    if (mkt) {
      nuevaTarea({
        area: 'SISTEMAS',
        titulo: 'Instalar el píxel de Meta en la página de registro de vendedores',
        descripcion: 'Para medir cuántos postulantes llegan desde cada campaña. El código lo entrega Marketing.',
        estado: 'PENDIENTE',
        prioridad: 'MEDIA',
        creado_por: mkt,
        asignado_a: null,
        fecha_inicio: null,
        fecha_limite: null,
        etiquetas: [],
        metadata_json: { categoria: 'INFRAESTRUCTURA', solicitud: true },
        creado_en: iso(-30 * HORA),
        actualizado_en: iso(-30 * HORA),
      });
    }
    if (redes) {
      nuevaTarea({
        area: 'SISTEMAS',
        titulo: 'Acortador de enlaces con UTM para las biografías',
        descripcion: null,
        estado: 'APROBADO',
        prioridad: 'BAJA',
        creado_por: redes,
        asignado_a: sistemas,
        fecha_inicio: null,
        fecha_limite: null,
        etiquetas: [],
        metadata_json: { categoria: 'DESARROLLO', solicitud: true },
        creado_en: iso(-9 * DIA),
        actualizado_en: iso(-4 * DIA),
      });
    }
    const creadas = tareas.map((t, i) => ({ id: `sol-${String(i + 1).padStart(2, '0')}`, ...t }) as Task);
    db.tasks.push(...creadas);

    const primera = creadas.find((t) => t.creado_por === ventas);
    if (primera && ventas) {
      const comentario = (suf: string, user: string, contenido: string, hace: number): TaskComment => ({
        id: `sol-c-${suf}`,
        task_id: primera.id,
        user_id: user,
        contenido,
        creado_en: iso(-hace),
        menciones: [],
      });
      db.comments.push(
        comentario('1', sistemas, '¿Lo quieres como archivo descargable o como una pantalla dentro del Hub?', 2 * DIA),
        comentario('2', ventas, 'Descargable en Excel está bien, lo abro en la reunión.', 2 * DIA - 3 * HORA),
        comentario('3', sistemas, 'Perfecto. Te lo dejo listo en pruebas esta semana.', 22 * HORA),
      );
      // La campana de quien pidió: Sistemas le contestó hace unas horas (sin leer).
      db.notificaciones.unshift({
        id: 'n-sol-1',
        user_id: ventas,
        tipo: 'REQ_COMENTARIO',
        entidad_tipo: 'TAREA',
        entidad_id: primera.id,
        actor_id: sistemas,
        datos: { titulo: primera.titulo, area: 'SISTEMAS', fragmento: 'Perfecto. Te lo dejo listo en pruebas esta semana.' },
        creado_en: iso(-22 * HORA),
        leido_en: null,
      });
    }
  }
  return true;
}
