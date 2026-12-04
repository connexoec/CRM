// GENERADO por rrhh_gen.py — no editar a mano.
// Lista de verificación y materiales por defecto de cada etapa (misma fuente que supabase/seed.sql;
// aquí los materiales llevan un enlace de ejemplo para el demo).
import type { EtapaVendedor, FormatoMaterial, TipoItem } from '@/types/domain';

export interface ItemSemilla {
  etapa: EtapaVendedor;
  tipo: TipoItem;
  titulo: string;
  descripcion: string;
  formato: FormatoMaterial | null;
  duracion_min: number | null;
  obligatorio: boolean;
  url: string | null;
}

export const ITEMS_SEMILLA: ItemSemilla[] = [
  { etapa: 'POSTULANTE', tipo: 'VERIFICACION', titulo: 'Llamada de bienvenida realizada', descripcion: 'Confirma su interés, su disponibilidad y que entiende el modelo de ingresos por comisión.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'POSTULANTE', tipo: 'VERIFICACION', titulo: 'Perfil mínimo confirmado', descripcion: 'Mayor de 18 años, con celular propio y acceso a internet.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'POSTULANTE', tipo: 'VERIFICACION', titulo: 'Expectativas aclaradas', descripcion: 'Se le explicó que no es un empleo con sueldo fijo: gana por comisión.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'VALIDACION_DOCS', tipo: 'VERIFICACION', titulo: 'Copia de cédula recibida y legible', descripcion: 'Ambos lados, sin cortes ni reflejos.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'VALIDACION_DOCS', tipo: 'VERIFICACION', titulo: 'RUC consultado en el SRI y activo', descripcion: 'El Hub solo valida el formato del RUC: confirma en el portal del SRI que existe y está activo.', formato: null, duracion_min: null, obligatorio: true, url: 'https://srienlinea.sri.gob.ec/' },
  { etapa: 'VALIDACION_DOCS', tipo: 'VERIFICACION', titulo: 'Contrato de vendedor firmado', descripcion: 'Contrato de vendedor independiente, firmado por ambas partes.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'VALIDACION_DOCS', tipo: 'VERIFICACION', titulo: 'Cuenta para el pago de comisiones registrada', descripcion: 'Se registra en el sistema de pagos, nunca en el Hub.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'CAPACITACION', tipo: 'MATERIAL', titulo: 'Bienvenida a Connexo y propuesta de valor', descripcion: 'Qué es Connexo, a quién le sirve y por qué se vende solo.', formato: 'VIDEO', duracion_min: 12, obligatorio: true, url: 'https://drive.google.com/file/d/demo-bienvenida-connexo' },
  { etapa: 'CAPACITACION', tipo: 'MATERIAL', titulo: 'Planes y comisiones (BASIC, PRO y ULTRA)', descripcion: 'Qué incluye cada plan y cuánto gana el vendedor en cada venta.', formato: 'PRESENTACION', duracion_min: 20, obligatorio: true, url: 'https://drive.google.com/file/d/demo-planes-y-comisiones' },
  { etapa: 'CAPACITACION', tipo: 'MATERIAL', titulo: 'Cómo presentar Connexo en 3 minutos', descripcion: 'Demostración corta con una tarjeta real, de principio a fin.', formato: 'VIDEO', duracion_min: 15, obligatorio: true, url: 'https://drive.google.com/file/d/demo-presentacion-3-minutos' },
  { etapa: 'CAPACITACION', tipo: 'MATERIAL', titulo: 'Manejo de objeciones frecuentes', descripcion: 'Las diez dudas más comunes de los negocios y cómo responderlas.', formato: 'DOCUMENTO', duracion_min: 10, obligatorio: false, url: 'https://drive.google.com/file/d/demo-objeciones' },
  { etapa: 'CAPACITACION', tipo: 'VERIFICACION', titulo: 'Asistió a la jornada grupal de capacitación', descripcion: 'Sesión en vivo con el equipo de RR.HH. (aparece en el Calendario).', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'CAPACITACION', tipo: 'VERIFICACION', titulo: 'Evaluación inicial aprobada (80 % o más)', descripcion: 'Cuestionario corto sobre planes, comisiones y proceso de venta.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'PRACTICA', tipo: 'VERIFICACION', titulo: 'Líder de equipo asignado', descripcion: 'Anota su nombre en la ficha del candidato.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'PRACTICA', tipo: 'VERIFICACION', titulo: 'Primera demostración acompañada por el líder', descripcion: 'El líder escucha la presentación y deja sus observaciones.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'PRACTICA', tipo: 'VERIFICACION', titulo: 'Perfil Connexo de práctica creado y compartido', descripcion: 'Con su propio perfil aprende a mostrar el producto.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'PRACTICA', tipo: 'VERIFICACION', titulo: 'Al menos 10 contactos de práctica', descripcion: 'Mensajes o llamadas a negocios de su entorno.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'PRACTICA', tipo: 'MATERIAL', titulo: 'Guion de prospección por WhatsApp', descripcion: 'Mensajes de apertura y seguimiento listos para adaptar.', formato: 'DOCUMENTO', duracion_min: 8, obligatorio: false, url: 'https://drive.google.com/file/d/demo-guion-whatsapp' },
  { etapa: 'PRIMERA_VENTA', tipo: 'VERIFICACION', titulo: 'Venta registrada y verificada por el líder', descripcion: 'La venta existe, está pagada y el cliente confirma el servicio.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'PRIMERA_VENTA', tipo: 'VERIFICACION', titulo: 'Comisión de la primera venta explicada', descripcion: 'Cuándo y cómo se paga; qué pasa si hay devolución.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'PRIMERA_VENTA', tipo: 'VERIFICACION', titulo: 'Acceso a las herramientas de venta', descripcion: 'Panel de vendedor, material de marca y canal de soporte.', formato: null, duracion_min: null, obligatorio: true, url: null },
  { etapa: 'ACTIVO', tipo: 'VERIFICACION', titulo: 'Seguimiento a los 30 días realizado', descripcion: 'Conversación con el vendedor y su líder: qué funciona y qué necesita.', formato: null, duracion_min: null, obligatorio: false, url: null },
];
