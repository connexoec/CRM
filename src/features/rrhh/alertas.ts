import { ETAPA_LABEL } from '@/lib/labels';
import { accionParaHoy, accionVencida, diasEnEtapa, enProceso, estaEstancado, hechosDe, pendientesParaAvanzar, progresoEtapa, retencion, UMBRAL_ESTANCADO_DIAS } from '@/lib/rrhh';
import type { Candidate, CandidateCheck, ChecklistItem } from '@/types/domain';

export type TabRrhh = 'resumen' | 'pipeline' | 'calendario' | 'formacion' | 'guia';

export interface AlertaRrhh {
  id: string;
  tono: 'danger' | 'warning' | 'info';
  titulo: string;
  detalle: string;
  /** Abre a este candidato. */
  candidatoId?: string;
  /** O lleva a esta pestaña. */
  tab?: TabRrhh;
}

const ORDEN = { danger: 0, warning: 1, info: 2 } as const;
const MAX_ESTANCADOS = 4;

interface Entrada {
  candidatos: Candidate[];
  items: ChecklistItem[];
  checks: CandidateCheck[];
  hoy?: Date;
}

/**
 * Lo que necesita atención del equipo de RR.HH., ordenado por gravedad. Lógica pura, igual que en
 * Marketing: la usan el resumen del módulo y el inicio, así las dos pantallas dicen lo mismo.
 * Las alertas viven en la aplicación (no salen por correo ni WhatsApp: eso llega con las integraciones).
 */
export function calcularAlertasRrhh({ candidatos, items, checks, hoy = new Date() }: Entrada): AlertaRrhh[] {
  const out: AlertaRrhh[] = [];
  const activos = candidatos.filter((c) => c.estado === 'EN_CURSO');

  // 1. Estancados: se pasaron del umbral de su etapa. El más rezagado (en proporción) primero.
  const estancados = activos
    .filter((c) => estaEstancado(c, hoy))
    .map((c) => {
      const umbral = UMBRAL_ESTANCADO_DIAS[c.etapa] as number;
      const dias = diasEnEtapa(c, hoy);
      return { c, dias, umbral, exceso: dias / umbral };
    })
    .sort((a, b) => b.exceso - a.exceso);
  for (const e of estancados.slice(0, MAX_ESTANCADOS)) {
    out.push({
      id: `estancado-${e.c.id}`,
      tono: e.exceso >= 2 ? 'danger' : 'warning',
      titulo: `${e.c.nombre} lleva ${e.dias} días en «${ETAPA_LABEL[e.c.etapa]}»`,
      detalle: `Lo habitual es resolver esta etapa en ${e.umbral} días.`,
      candidatoId: e.c.id,
    });
  }
  if (estancados.length > MAX_ESTANCADOS) {
    out.push({
      id: 'estancados-mas',
      tono: 'warning',
      titulo: `${estancados.length - MAX_ESTANCADOS} candidatos más están estancados`,
      detalle: 'Revisa el tablero: las tarjetas con reloj ámbar pasaron el tiempo esperado.',
      tab: 'pipeline',
    });
  }

  // 1b. Próximas acciones (0010): las que ya vencieron y las que tocan hoy. Sin la migración el campo no existe y no sale nada.
  const vencidas = activos.filter((c) => accionVencida(c, hoy)).sort((x, y) => (x.proxima_accion_en ?? '').localeCompare(y.proxima_accion_en ?? ''));
  if (vencidas.length > 0) {
    out.push({
      id: 'acciones-vencidas',
      tono: 'danger',
      titulo: vencidas.length === 1 ? `Acción vencida con ${vencidas[0].nombre}` : `${vencidas.length} acciones pendientes ya vencieron`,
      detalle: vencidas.length === 1 ? `«${vencidas[0].proxima_accion}»` : vencidas.slice(0, 2).map((c) => c.nombre).join(' · ') + (vencidas.length > 2 ? ' …' : ''),
      candidatoId: vencidas.length === 1 ? vencidas[0].id : undefined,
      tab: 'pipeline',
    });
  }
  const paraHoy = activos.filter((c) => accionParaHoy(c, hoy) && !accionVencida(c, hoy));
  if (paraHoy.length > 0) {
    out.push({
      id: 'acciones-hoy',
      tono: 'info',
      titulo: paraHoy.length === 1 ? `Hoy toca: ${paraHoy[0].nombre}` : `${paraHoy.length} acciones para hoy`,
      detalle: paraHoy.length === 1 ? `«${paraHoy[0].proxima_accion}»` : paraHoy.slice(0, 2).map((c) => c.nombre).join(' · ') + (paraHoy.length > 2 ? ' …' : ''),
      candidatoId: paraHoy.length === 1 ? paraHoy[0].id : undefined,
      tab: 'pipeline',
    });
  }

  // 2. Listos para avanzar: cumplieron todo lo obligatorio y siguen esperando el siguiente paso.
  const listos = activos.filter((c) => {
    if (c.etapa === 'ACTIVO') return false;
    const hechos = hechosDe(c.id, checks);
    const { total } = progresoEtapa(c, items, hechos);
    return total > 0 && pendientesParaAvanzar(c, items, hechos).length === 0;
  });
  if (listos.length > 0) {
    out.push({
      id: 'listos',
      tono: 'info',
      titulo: listos.length === 1 ? `${listos[0].nombre} ya puede avanzar` : `${listos.length} candidatos ya pueden avanzar`,
      detalle: listos.length === 1 ? `Cumplió lo obligatorio de «${ETAPA_LABEL[listos[0].etapa]}».` : 'Cumplieron lo obligatorio de su etapa y esperan pasar a la siguiente.',
      candidatoId: listos.length === 1 ? listos[0].id : undefined,
      tab: 'pipeline',
    });
  }

  // 3. Sin responsable: nadie les da seguimiento.
  const sinResponsable = candidatos.filter((c) => enProceso(c) && !c.responsable_id);
  if (sinResponsable.length > 0) {
    out.push({
      id: 'sin-responsable',
      tono: 'warning',
      titulo: sinResponsable.length === 1 ? 'Un candidato no tiene responsable' : `${sinResponsable.length} candidatos no tienen responsable`,
      detalle: sinResponsable
        .slice(0, 2)
        .map((c) => c.nombre)
        .join(' · ') + (sinResponsable.length > 2 ? ' …' : ''),
      candidatoId: sinResponsable.length === 1 ? sinResponsable[0].id : undefined,
      tab: 'pipeline',
    });
  }

  // 4. Retención baja (solo con una cohorte que diga algo).
  const r30 = retencion(candidatos, 30, hoy);
  if (r30.cohorte >= 4 && r30.tasa != null && r30.tasa < 0.7) {
    out.push({
      id: 'retencion-baja',
      tono: 'danger',
      titulo: `Retención a 30 días baja: ${Math.round(r30.tasa * 100)} %`,
      detalle: `${r30.cohorte - r30.retenidos} de ${r30.cohorte} vendedores salieron antes de cumplir el mes. Revisa los motivos de baja.`,
      tab: 'resumen',
    });
  }

  return out.sort((a, b) => ORDEN[a.tono] - ORDEN[b.tono]);
}
