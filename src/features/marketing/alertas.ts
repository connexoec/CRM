import { addDays, fmtDay, fmtMes, parseDia, startOfDay, toDateInput } from '@/lib/format';
import { CANAL_LABEL } from '@/lib/labels';
import { diasSinResultados, nivelPresupuesto, periodoDe, porCampana, ritmoCampana, enPeriodo } from '@/lib/marketing';
import type { Campaign, ChannelBudget, MarketingMetric } from '@/types/domain';
import { CANALES_PAUTA } from '@/types/domain';

export type TabMarketing = 'resumen' | 'campanas' | 'calendario' | 'presupuestos' | 'utm' | 'guia';

export interface Alerta {
  id: string;
  tono: 'danger' | 'warning' | 'info';
  titulo: string;
  detalle: string;
  /** Abre esta campaña. */
  campanaId?: string;
  /** O lleva a esta pestaña. */
  tab?: TabMarketing;
  /** Recordatorio de resultados: el día más viejo sin cargar de la campaña (`YYYY-MM-DD`), para abrir el registro directo. */
  registrarDia?: string;
}

const ORDEN = { danger: 0, warning: 1, info: 2 } as const;

interface Entrada {
  campanas: Campaign[];
  metricas: MarketingMetric[];
  presupuestos: ChannelBudget[];
  esCeo: boolean;
  puedeEditar: boolean;
  hoy?: Date;
}

/**
 * Lo que necesita atención, ordenado por gravedad. Es lógica pura: la usan el resumen de Marketing
 * y el inicio, así las dos pantallas siempre dicen lo mismo.
 */
export function calcularAlertas({ campanas, metricas, presupuestos, esCeo, puedeEditar, hoy = new Date() }: Entrada): Alerta[] {
  const out: Alerta[] = [];
  const hoyDia = startOfDay(hoy);
  const ayer = toDateInput(addDays(hoyDia, -1));
  const porC = porCampana(metricas);
  const gastoDe = (id: string) => (porC.get(id) ?? []).reduce((s, m) => s + m.gasto, 0);

  // 1. Dirección General: presupuestos esperando aprobación.
  if (esCeo) {
    const pend = campanas.filter((c) => c.estado === 'PENDIENTE_APROBACION');
    if (pend.length > 0) {
      out.push({
        id: 'por-aprobar',
        tono: 'warning',
        titulo: pend.length === 1 ? 'Una campaña espera tu aprobación' : `${pend.length} campañas esperan tu aprobación`,
        detalle: pend
          .slice(0, 2)
          .map((c) => c.nombre)
          .join(' · ') + (pend.length > 2 ? ' …' : ''),
        campanaId: pend.length === 1 ? pend[0].id : undefined,
        tab: 'campanas',
      });
    }
  }

  // 2. Quien edita Marketing: decisiones recientes sobre sus propuestas.
  if (puedeEditar && !esCeo) {
    for (const c of campanas) {
      if (c.estado !== 'RECHAZADA' || !c.decidido_en) continue;
      const dias = (hoyDia.getTime() - startOfDay(new Date(c.decidido_en)).getTime()) / 86_400_000;
      if (dias > 14) continue;
      out.push({ id: `rechazada-${c.id}`, tono: 'danger', titulo: `Rechazada: ${c.nombre}`, detalle: c.nota_decision ?? 'Revisa la nota de Dirección General.', campanaId: c.id });
    }
    for (const c of campanas) {
      if (c.estado === 'APROBADA' && parseDia(c.fecha_inicio) <= hoyDia) {
        out.push({ id: `sin-lanzar-${c.id}`, tono: 'warning', titulo: `Aprobada y sin lanzar: ${c.nombre}`, detalle: `Debía empezar el ${fmtDay(parseDia(c.fecha_inicio))}.`, campanaId: c.id });
      }
    }
  }

  // 3. Presupuesto mensual por canal.
  const periodo = periodoDe(hoy);
  const mes = fmtMes(parseDia(periodo));
  const canalDe = new Map(campanas.map((c) => [c.id, c.canal]));
  for (const canal of CANALES_PAUTA) {
    const asignado = presupuestos.find((b) => b.canal === canal && enPeriodo(b.periodo, periodo))?.monto ?? 0;
    const gastado = metricas.filter((m) => canalDe.get(m.campaign_id) === canal && enPeriodo(m.fecha, periodo)).reduce((s, m) => s + m.gasto, 0);
    const nivel = nivelPresupuesto(gastado, asignado);
    if (nivel === 'excedido') {
      out.push({ id: `pres-${canal}`, tono: 'danger', titulo: `${CANAL_LABEL[canal]} superó su presupuesto de ${mes.toLowerCase()}`, detalle: asignado > 0 ? 'Revisa el gasto o pide a Dirección General ampliar el tope.' : 'No hay presupuesto asignado a este canal este mes.', tab: 'presupuestos' });
    } else if (nivel === 'cerca') {
      out.push({ id: `pres-${canal}`, tono: 'warning', titulo: `${CANAL_LABEL[canal]} va por encima del 80 % de ${mes.toLowerCase()}`, detalle: 'Queda poco margen en el presupuesto del canal.', tab: 'presupuestos' });
    }
  }

  // 4. Campañas en curso: ritmo y datos al día.
  for (const c of campanas) {
    if (c.estado !== 'ACTIVA') continue;
    const gastado = gastoDe(c.id);
    if (gastado > c.presupuesto) {
      out.push({ id: `exceso-${c.id}`, tono: 'danger', titulo: `${c.nombre} superó su presupuesto`, detalle: 'El gasto registrado ya es mayor que lo aprobado.', campanaId: c.id });
    } else if (gastado > 0 && ritmoCampana(c, gastado, hoy).tono === 'rapido') {
      out.push({ id: `ritmo-${c.id}`, tono: 'warning', titulo: `${c.nombre} gasta más rápido de lo previsto`, detalle: 'A este ritmo se agotará antes de la fecha de fin.', campanaId: c.id });
    }
    // Recordatorio: los resultados se cargan a mano, así que se avisa desde el primer día que falte (ayer), no a los 3.
    const faltan = diasSinResultados(c, porC.get(c.id) ?? [], hoy);
    if (puedeEditar && faltan.length > 0) {
      const dias = faltan.map((d) => fmtDay(parseDia(d)));
      out.push({
        id: `sin-datos-${c.id}`,
        // Un día suelto es un recordatorio; si se acumulan, ya es un hueco en los datos que mueve CPA y ROAS.
        tono: faltan.length >= 3 ? 'warning' : 'info',
        titulo: faltan.length === 1 ? `${c.nombre}: falta cargar los resultados ${faltan[0] === ayer ? 'de ayer' : `del ${dias[0]}`}` : `${c.nombre}: faltan los resultados de ${faltan.length} días`,
        detalle: faltan.length === 1 ? 'Cópialos del administrador de anuncios para que el gasto y el CPA estén al día.' : `Sin cargar: ${dias.length > 4 ? `${dias.slice(0, 3).join(', ')} … ${dias[dias.length - 1]}` : dias.join(', ')}.`,
        campanaId: c.id,
        registrarDia: faltan[0],
      });
    }
  }

  return out.sort((a, b) => ORDEN[a.tono] - ORDEN[b.tono]);
}
