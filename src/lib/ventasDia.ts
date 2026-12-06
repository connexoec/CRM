/**
 * «Mi día» de Ventas: lo que hay que hacer hoy en el CRM, en una sola lista ordenada. Lógica pura (igual que `features/crm/alertas.ts`,
 * que mira lo mismo pero para avisar; aquí se arma una cola de trabajo con la hora de cada cosa).
 *
 * Reutiliza las reglas que ya existen en `lib/crm.ts` (plazo de primer contacto, seguimiento vencido, estado de cada cliente) para
 * que el Inicio y el módulo nunca digan cosas distintas.
 */
import { fmtDay, fmtTime } from '@/lib/format';
import { ETAPA_LEAD_LABEL } from '@/lib/labels';
import { horasSinContacto, resumenClientes, seguimientoVencido } from '@/lib/crm';
import type { Cliente, CrmConfig, Lead, Venta } from '@/types/domain';

export type TipoPendienteVentas = 'SIN_CONTACTO' | 'SEGUIMIENTO' | 'PRUEBA' | 'RENOVACION';

export interface PendienteVentas {
  id: string;
  tipo: TipoPendienteVentas;
  /** Pasó su plazo: va primero y se pinta en rojo. */
  urgente: boolean;
  titulo: string;
  detalle: string;
  /** Abre este prospecto… */
  leadId?: string;
  /** …o este cliente. */
  clienteId?: string;
  /** Para ordenar dentro de un mismo grupo (menor = antes). */
  cuando: number;
}

export interface MiDiaVentas {
  /** La cola completa, lo más urgente primero. */
  pendientes: PendienteVentas[];
  sinContacto: number;
  seguimientosVencidos: number;
  seguimientosHoy: number;
  /** Prospectos abiertos que aún no tienen vendedor (para «Repartir ahora»). */
  sinVendedor: number;
  pruebas: number;
  renovaciones: number;
}

interface Entrada {
  leads: Lead[];
  clientes: Cliente[];
  ventas: Venta[];
  config: CrmConfig | undefined;
  hoy?: Date;
}

/** Orden de los grupos: lo urgente primero y, entre lo que no lo es, lo que se pierde antes. */
const PESO: Record<TipoPendienteVentas, [urgente: number, normal: number]> = {
  SIN_CONTACTO: [0, 2],
  SEGUIMIENTO: [1, 3],
  PRUEBA: [1, 4],
  RENOVACION: [5, 5],
};

const finDelDia = (d: Date) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x.getTime();
};

const enDias = (n: number) => (n <= 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);

export function colaDeVentas({ leads, clientes, ventas, config, hoy = new Date() }: Entrada): MiDiaVentas {
  const out: PendienteVentas[] = [];
  const abiertos = leads.filter((l) => l.estado === 'EN_CURSO');
  const sla = config?.sla_contacto_horas ?? 24;
  const limiteHoy = finDelDia(hoy);

  // 1. Primer contacto pasado de plazo.
  let sinContacto = 0;
  for (const l of abiertos) {
    const h = horasSinContacto(l, hoy);
    if (h == null || h <= sla) continue;
    sinContacto += 1;
    out.push({
      id: `contacto-${l.id}`,
      tipo: 'SIN_CONTACTO',
      urgente: h > sla * 2,
      titulo: `${l.nombre} lleva ${Math.floor(h)} h sin contacto`,
      detalle: l.vendedor_id ? `Escríbele ya: el plazo es de ${sla} h.` : `Sin vendedor asignado y el plazo es de ${sla} h.`,
      leadId: l.id,
      cuando: -h,
    });
  }

  // 2. Seguimientos que tocan hoy o ya se pasaron.
  let seguimientosVencidos = 0;
  let seguimientosHoy = 0;
  for (const l of abiertos) {
    if (!l.proxima_accion_en) continue;
    const t = new Date(l.proxima_accion_en).getTime();
    if (t > limiteHoy) continue;
    const vencido = seguimientoVencido(l, hoy);
    if (vencido) seguimientosVencidos += 1;
    else seguimientosHoy += 1;
    out.push({
      id: `seguimiento-${l.id}`,
      tipo: 'SEGUIMIENTO',
      urgente: vencido,
      titulo: `${l.nombre}: ${l.proxima_accion?.trim() || 'dar seguimiento'}`,
      detalle: vencido ? `Tocaba el ${fmtDay(l.proxima_accion_en)} a las ${fmtTime(l.proxima_accion_en)} · ${ETAPA_LEAD_LABEL[l.etapa]}` : `Hoy a las ${fmtTime(l.proxima_accion_en)} · ${ETAPA_LEAD_LABEL[l.etapa]}`,
      leadId: l.id,
      cuando: t,
    });
  }

  // 3. Clientes: pruebas por vencer o recién vencidas, y renovaciones cercanas.
  let pruebas = 0;
  let renovaciones = 0;
  for (const r of resumenClientes(clientes, ventas, hoy)) {
    const d = r.diasParaVencer;
    if (d == null) continue;
    if (r.estado === 'EN_PRUEBA' && d <= 2) {
      pruebas += 1;
      out.push({
        id: `prueba-${r.cliente.id}`,
        tipo: 'PRUEBA',
        urgente: d <= 0,
        titulo: `La prueba de ${r.cliente.nombre} termina ${enDias(d)}`,
        detalle: 'Es el momento de proponerle el plan de pago.',
        clienteId: r.cliente.id,
        cuando: d,
      });
    } else if (r.estado === 'PRUEBA_VENCIDA' && d >= -3) {
      pruebas += 1;
      out.push({
        id: `prueba-${r.cliente.id}`,
        tipo: 'PRUEBA',
        urgente: true,
        titulo: `La prueba de ${r.cliente.nombre} terminó hace ${Math.abs(d)} ${Math.abs(d) === 1 ? 'día' : 'días'}`,
        detalle: 'Todavía está a tiempo de decidir: llámalo hoy.',
        clienteId: r.cliente.id,
        cuando: d,
      });
    } else if (r.estado === 'POR_RENOVAR') {
      renovaciones += 1;
      out.push({
        id: `renovar-${r.cliente.id}`,
        tipo: 'RENOVACION',
        urgente: false,
        titulo: `${r.cliente.nombre} renueva ${enDias(d)}`,
        detalle: 'Contáctalo antes de que venza para no perder el ingreso recurrente.',
        clienteId: r.cliente.id,
        cuando: d,
      });
    }
  }

  out.sort((a, b) => PESO[a.tipo][a.urgente ? 0 : 1] - PESO[b.tipo][b.urgente ? 0 : 1] || a.cuando - b.cuando || a.id.localeCompare(b.id));

  return {
    pendientes: out,
    sinContacto,
    seguimientosVencidos,
    seguimientosHoy,
    sinVendedor: abiertos.filter((l) => !l.vendedor_id).length,
    pruebas,
    renovaciones,
  };
}
