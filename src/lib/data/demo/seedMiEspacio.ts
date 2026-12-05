import type { EstadoMiTarea, Prioridad, Profile, Rol, UserNote, UserTask, UserTaskComment } from '@/types/domain';

/** Lo que `ensureMiEspacio` necesita de la base de la demo (sin importar `DemoDB`, para no crear un ciclo). */
export interface BaseConMiEspacio {
  profiles: Profile[];
  miTareas?: UserTask[];
  miTareasComentarios?: UserTaskComment[];
  misNotas?: UserNote[];
}

type BaseCompleta = Required<BaseConMiEspacio>;

/** Día local = hoy + `n` (`YYYY-MM-DD`). */
function dia(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Hace `h` horas (nunca en el futuro: la demo no debe delatarse con fechas que aún no ocurrieron). */
const hace = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

/**
 * Añade «Mi espacio» (tareas asignadas y personales, comentarios y notas privadas) a una base de la demo que todavía no
 * lo tiene. Se usa al sembrar y al cargar una base ya guardada, así no hace falta subir `DEMO_VERSION`.
 * Devuelve `true` si cambió algo.
 */
export function ensureMiEspacio(db: BaseConMiEspacio): boolean {
  if (db.miTareas) return false;
  const b = db as BaseCompleta;

  const por = (rol: Rol, n = 0) => b.profiles.filter((p) => p.rol_principal === rol)[n]?.id;
  const ceo = por('CEO');
  const sis = por('SISTEMAS');
  const dis = por('DISENO', 0);
  const dis2 = por('DISENO', 1) ?? dis;
  const red = por('REDES');
  const mkt = por('MARKETING');
  const rrhh = por('RRHH');
  const ven = por('VENTAS');

  b.miTareas = [];
  b.miTareasComentarios = [];
  b.misNotas = [];
  if (!ceo) return true;

  let n = 0;
  const tarea = (
    t: { titulo: string; para: string | undefined; por?: string; prioridad: Prioridad; fecha: number | null; estado?: EstadoMiTarea; visto?: number | null; creadaHace: number; hechaHace?: number; detalle?: string },
  ): string | null => {
    if (!t.para) return null;
    const asignadoPor = t.por ?? t.para;
    const personal = asignadoPor === t.para;
    const id = `mt-${String(++n).padStart(2, '0')}`;
    const estado = t.estado ?? 'PENDIENTE';
    b.miTareas.push({
      id,
      titulo: t.titulo,
      descripcion: t.detalle ?? null,
      estado,
      prioridad: t.prioridad,
      fecha_limite: t.fecha === null ? null : dia(t.fecha),
      creado_por: asignadoPor,
      asignado_a: t.para,
      // Las personales nacen vistas; las asignadas, solo si se indicó cuándo se abrieron.
      visto_en: personal ? hace(t.creadaHace) : t.visto == null ? null : hace(t.visto),
      completada_en: estado === 'HECHA' ? hace(t.hechaHace ?? 6) : null,
      creado_en: hace(t.creadaHace),
      actualizado_en: hace(Math.min(t.creadaHace, t.hechaHace ?? t.visto ?? t.creadaHace)),
    });
    return id;
  };

  // ── Asignadas por Dirección General ───────────────────────────────────────
  const t1 = tarea({
    titulo: 'Entregar el pack de piezas de fin de año',
    detalle: 'Incluye historias, posts y la portada de Facebook. Sube los archivos al Drive de Diseño y avisa aquí cuando estén.',
    para: dis, por: ceo, prioridad: 'ALTA', fecha: 2, estado: 'EN_CURSO', visto: 20, creadaHace: 72,
  });
  tarea({ titulo: 'Revisar la plantilla de historias de enero', para: dis2, por: ceo, prioridad: 'MEDIA', fecha: 1, creadaHace: 3 });
  tarea({
    titulo: 'Armar el calendario de contenido de enero',
    detalle: 'Tres publicaciones por semana por red. Marca cuáles necesitan pieza de Diseño para pedirla con tiempo.',
    para: red, por: ceo, prioridad: 'ALTA', fecha: 4, creadaHace: 5,
  });
  const t4 = tarea({
    titulo: 'Cargar las métricas de la semana',
    detalle: 'Gasto, clics y conversiones de las campañas activas, por día.',
    para: mkt, por: ceo, prioridad: 'ALTA', fecha: -1, visto: 48, creadaHace: 96,
  });
  tarea({
    titulo: 'Llamar a los postulantes que llevan más de una semana quietos',
    para: rrhh, por: ceo, prioridad: 'URGENTE', fecha: 0, estado: 'EN_CURSO', visto: 24, creadaHace: 48,
  });
  tarea({ titulo: 'Preparar la propuesta para la sede de Guayaquil', para: ven, por: ceo, prioridad: 'MEDIA', fecha: 5, creadaHace: 1 });
  tarea({ titulo: 'Rotar las contraseñas de Connexo Sellers', detalle: 'Ver el aviso de seguridad del CRM.', para: sis, por: ceo, prioridad: 'ALTA', fecha: 3, visto: 24, creadaHace: 30 });
  tarea({ titulo: 'Definir el tope de enero por canal', para: mkt, por: ceo, prioridad: 'ALTA', fecha: 8, visto: 5, creadaHace: 10 });
  tarea({
    titulo: 'Logo de la campaña de fin de año',
    para: dis, por: ceo, prioridad: 'MEDIA', fecha: -1, estado: 'HECHA', visto: 90, creadaHace: 120, hechaHace: 30,
  });
  tarea({
    titulo: 'Responder los comentarios de la última publicación',
    para: red, por: ceo, prioridad: 'BAJA', fecha: -3, estado: 'HECHA', visto: 110, creadaHace: 130, hechaHace: 72,
  });

  // ── Personales ────────────────────────────────────────────────────────────
  tarea({ titulo: 'Llamar a los clientes que no renovaron', para: ven, prioridad: 'MEDIA', fecha: 0, estado: 'EN_CURSO', creadaHace: 30 });
  tarea({ titulo: 'Actualizar mi guion de llamada', para: ven, prioridad: 'BAJA', fecha: null, creadaHace: 80 });
  tarea({ titulo: 'Guardar ideas de reels para enero', para: red, prioridad: 'BAJA', fecha: 6, creadaHace: 26 });
  tarea({ titulo: 'Ordenar la carpeta de recursos de marca', para: dis, prioridad: 'BAJA', fecha: null, creadaHace: 60 });
  tarea({ titulo: 'Revisar el presupuesto de enero', para: ceo, prioridad: 'ALTA', fecha: 1, creadaHace: 20 });
  tarea({ titulo: 'Agendar la reunión con el contador', para: ceo, prioridad: 'MEDIA', fecha: 3, creadaHace: 40 });
  tarea({ titulo: 'Preparar las preguntas de las entrevistas', para: rrhh, prioridad: 'MEDIA', fecha: 2, creadaHace: 15 });
  tarea({ titulo: 'Documentar el despliegue del Hub', para: sis, prioridad: 'MEDIA', fecha: -2, creadaHace: 100 });

  // ── Comentarios (solo en las asignadas) ───────────────────────────────────
  const comentario = (taskId: string | null, userId: string | undefined, contenido: string, h: number) => {
    if (!taskId || !userId) return;
    b.miTareasComentarios.push({ id: `mc-${String(b.miTareasComentarios.length + 1).padStart(2, '0')}`, task_id: taskId, user_id: userId, contenido, creado_en: hace(h) });
  };
  comentario(t4, ceo, 'Diego, necesito esto antes del comité del lunes.', 20);
  comentario(t4, mkt, 'Lo cargo hoy en la tarde.', 16);
  comentario(t1, dis, 'Faltan tres historias; las subo mañana temprano.', 8);
  comentario(t1, ceo, 'Perfecto, gracias.', 6);

  // ── Notas privadas ────────────────────────────────────────────────────────
  let k = 0;
  const nota = (user: string | undefined, titulo: string, contenido: string, opts: { fijada?: boolean; editadaHace: number; creadaHace?: number }) => {
    if (!user) return;
    b.misNotas.push({
      id: `mn-${String(++k).padStart(2, '0')}`,
      user_id: user,
      titulo,
      contenido,
      fijada: !!opts.fijada,
      creado_en: hace(opts.creadaHace ?? opts.editadaHace + 48),
      actualizado_en: hace(opts.editadaHace),
    });
  };
  nota(ven, 'Guion de llamada', '## Apertura\n- Saludo y mi nombre\n- ¿Ya usas Connexo en tu negocio?\n\n## Objeciones\n- **Precio**: ofrecer el plan anual\n- **Tiempo**: demo de 10 minutos\n\n- [ ] Enviar el resumen por WhatsApp\n- [ ] Agendar la segunda llamada', { fijada: true, editadaHace: 5 });
  nota(ven, 'Clientes para llamar esta semana', '- Panadería San José (renueva el viernes)\n- Ferretería Andina\n- Boutique Luna\n\nPreguntar por el cambio de sede.', { editadaHace: 30 });
  nota(red, 'Ideas de reels', '- Detrás de cámaras del equipo\n- Testimonio de un vendedor\n- Tutorial rápido: cómo registrar una venta\n- «3 errores al cobrar» (humor)', { fijada: true, editadaHace: 12 });
  nota(red, 'Horarios que mejor funcionan', 'Instagram: 12:30 y 19:00.\nTikTok: 20:00 a 22:00.\nFacebook: mañana, antes de las 9:00.', { editadaHace: 70 });
  nota(ceo, 'Pendientes con proveedores', '- Confirmar la factura del hosting\n- Pedir cotización de impresión\n- Renovar el dominio (revisar el vencimiento en Sistemas)', { fijada: true, editadaHace: 9 });
  nota(rrhh, 'Preguntas para la entrevista', '1. ¿Qué experiencia tienes vendiendo por teléfono?\n2. ¿Cuánto tiempo puedes dedicar a la semana?\n3. ¿Cómo manejas un «no»?', { editadaHace: 22 });
  nota(dis, 'Medidas de formatos', 'Historia 1080×1920\nPost vertical 1080×1350\nPortada de Facebook 820×312\nReel 1080×1920', { fijada: true, editadaHace: 40 });
  nota(mkt, 'Notas de pauta', 'Meta rinde mejor con video corto.\nTikTok: probar dos creativos nuevos antes de subir el tope.', { editadaHace: 18 });

  return true;
}
