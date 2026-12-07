import { ETAPA_LEAD_LABEL } from '@/lib/labels';
import { diasEnEtapaLead, horasSinContacto, leadEstancado, resumenClientes, seguimientoVencido, UMBRAL_LEAD_DIAS } from '@/lib/crm';
import type { Cliente, CrmConfig, Lead, SyncRun, Vendedor, Venta } from '@/types/domain';

export type TabCrm = 'resumen' | 'leads' | 'calendario' | 'clientes' | 'ventas' | 'vendedores' | 'comisiones' | 'puente' | 'guia';

export interface AlertaCrm {
  id: string;
  tono: 'danger' | 'warning' | 'info';
  titulo: string;
  detalle: string;
  /** Abre este lead… */
  leadId?: string;
  /** …o este cliente… */
  clienteId?: string;
  /** …o lleva a esta pestaña. */
  tab?: TabCrm;
}

const ORDEN = { danger: 0, warning: 1, info: 2 } as const;
const HORA = 3_600_000;
const DIA = 86_400_000;
const MAX_POR_TIPO = 3;
/** Pasado este tiempo sin sincronizar, el espejo de Sellers se considera desactualizado. */
export const HORAS_SYNC_CAIDO = 2;

interface Entrada {
  leads: Lead[];
  vendedores: Vendedor[];
  clientes: Cliente[];
  ventas: Venta[];
  config: CrmConfig | undefined;
  runs: SyncRun[];
  hoy?: Date;
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Lo que necesita atención en el CRM, ordenado por gravedad. Lógica pura (igual que en Marketing y RR.HH.):
 * la usan el Resumen del módulo y el Inicio, así las dos pantallas dicen lo mismo.
 */
export function calcularAlertasCrm({ leads, vendedores, clientes, ventas, config, runs, hoy = new Date() }: Entrada): AlertaCrm[] {
  const out: AlertaCrm[] = [];
  const abiertos = leads.filter((l) => l.estado === 'EN_CURSO');
  const sla = config?.sla_contacto_horas ?? 24;

  // 1. Desatendidos: pasó el plazo de primer contacto sin que nadie les escribiera.
  const desatendidos = abiertos
    .map((l) => ({ l, h: horasSinContacto(l, hoy) }))
    .filter((x): x is { l: Lead; h: number } => x.h != null && x.h > sla)
    .sort((a, b) => b.h - a.h);
  for (const d of desatendidos.slice(0, MAX_POR_TIPO)) {
    out.push({
      id: `desatendido-${d.l.id}`,
      tono: d.h > sla * 2 ? 'danger' : 'warning',
      titulo: `${d.l.nombre} lleva ${Math.floor(d.h)} h sin contacto`,
      detalle: d.l.vendedor_id ? `El plazo para el primer contacto es de ${sla} h.` : `Además no tiene vendedor asignado. El plazo para el primer contacto es de ${sla} h.`,
      leadId: d.l.id,
    });
  }
  if (desatendidos.length > MAX_POR_TIPO) {
    out.push({ id: 'desatendidos-mas', tono: 'danger', titulo: `${desatendidos.length - MAX_POR_TIPO} prospectos más están sin contacto`, detalle: `Pasaron las ${sla} h del primer contacto. Revisa la columna «Nuevo».`, tab: 'leads' });
  }

  // 2. Sin asignar (y que no estén ya en la lista de desatendidos).
  const yaListados = new Set(desatendidos.slice(0, MAX_POR_TIPO).map((d) => d.l.id));
  const sinVendedor = abiertos.filter((l) => !l.vendedor_id);
  if (sinVendedor.length > 0) {
    const nuevos = sinVendedor.filter((l) => !yaListados.has(l.id));
    if (nuevos.length > 0) {
      out.push({
        id: 'sin-asignar',
        tono: 'warning',
        titulo: nuevos.length === 1 ? 'Un prospecto espera vendedor' : `${nuevos.length} prospectos esperan vendedor`,
        detalle: config?.modo_distribucion === 'MANUAL' ? 'La distribución es manual: asígnalos desde su ficha.' : 'Reparte los pendientes con un clic desde el tablero de Prospectos.',
        leadId: nuevos.length === 1 ? nuevos[0].id : undefined,
        tab: 'leads',
      });
    }
  }

  // 3. Estancados: se pasaron del umbral de su etapa. El más rezagado (en proporción) primero.
  const estancados = abiertos
    .filter((l) => leadEstancado(l, hoy) && l.etapa !== 'NUEVO')
    .map((l) => ({ l, dias: diasEnEtapaLead(l, hoy), umbral: UMBRAL_LEAD_DIAS[l.etapa] }))
    .sort((a, b) => b.dias / b.umbral - a.dias / a.umbral);
  for (const e of estancados.slice(0, MAX_POR_TIPO)) {
    out.push({
      id: `estancado-${e.l.id}`,
      tono: e.dias / e.umbral >= 2 ? 'danger' : 'warning',
      titulo: `${e.l.nombre} lleva ${e.dias} días en «${ETAPA_LEAD_LABEL[e.l.etapa]}»`,
      detalle: `Lo habitual es resolver esta etapa en ${e.umbral} días.`,
      leadId: e.l.id,
    });
  }
  if (estancados.length > MAX_POR_TIPO) {
    out.push({ id: 'estancados-mas', tono: 'warning', titulo: `${estancados.length - MAX_POR_TIPO} prospectos más están estancados`, detalle: 'Las tarjetas con reloj ámbar pasaron el tiempo esperado.', tab: 'leads' });
  }

  // 4. Seguimientos que ya tocaba hacer.
  const vencidos = abiertos.filter((l) => seguimientoVencido(l, hoy)).sort((a, b) => (a.proxima_accion_en ?? '').localeCompare(b.proxima_accion_en ?? ''));
  if (vencidos.length > 0) {
    out.push({
      id: 'seguimientos',
      tono: 'warning',
      titulo: vencidos.length === 1 ? `Seguimiento vencido con ${vencidos[0].nombre}` : `${vencidos.length} seguimientos vencidos`,
      detalle: vencidos[0].proxima_accion ? `Pendiente: ${vencidos[0].proxima_accion}` : 'Tenían una próxima acción con fecha que ya pasó.',
      leadId: vencidos.length === 1 ? vencidos[0].id : undefined,
      tab: 'leads',
    });
  }

  // 5. Clientes: pruebas por vencer o vencidas (hay que convertirlas) y renovaciones cercanas.
  const resumen = resumenClientes(clientes, ventas, hoy);
  const porVencer = resumen.filter((r) => r.estado === 'EN_PRUEBA' && r.diasParaVencer != null && r.diasParaVencer <= 2);
  if (porVencer.length > 0) {
    out.push({
      id: 'pruebas-por-vencer',
      tono: 'info',
      titulo: porVencer.length === 1 ? `La prueba de ${porVencer[0].cliente.nombre} termina pronto` : `${porVencer.length} pruebas terminan en 2 días o menos`,
      detalle: 'Es el momento de llamarlos para proponerles el plan de pago.',
      clienteId: porVencer.length === 1 ? porVencer[0].cliente.id : undefined,
      tab: 'clientes',
    });
  }
  const pruebaVencida = resumen.filter((r) => r.estado === 'PRUEBA_VENCIDA' && r.diasParaVencer != null && r.diasParaVencer >= -3);
  if (pruebaVencida.length > 0) {
    out.push({
      id: 'pruebas-vencidas',
      tono: 'warning',
      titulo: plural(pruebaVencida.length, 'prueba terminó', 'pruebas terminaron') + ' sin convertirse',
      detalle: 'Terminaron hace 3 días o menos: todavía están a tiempo de decidir.',
      clienteId: pruebaVencida.length === 1 ? pruebaVencida[0].cliente.id : undefined,
      tab: 'clientes',
    });
  }
  const renovar = resumen.filter((r) => r.estado === 'POR_RENOVAR');
  if (renovar.length > 0) {
    out.push({
      id: 'renovaciones',
      tono: 'info',
      titulo: renovar.length === 1 ? `${renovar[0].cliente.nombre} renueva en ${renovar[0].diasParaVencer} días` : `${renovar.length} planes anuales se renuevan este mes`,
      detalle: 'Contáctalos antes de que venzan para no perder el ingreso recurrente.',
      clienteId: renovar.length === 1 ? renovar[0].cliente.id : undefined,
      tab: 'clientes',
    });
  }

  // 6. Vendedores certificados que llevan un mes sin vender.
  const ultimaVenta = new Map<string, number>();
  for (const v of ventas) {
    if (v.anulada_en || v.monto <= 0) continue;
    const t = new Date(v.creado_en).getTime();
    if (t > (ultimaVenta.get(v.vendedor_id) ?? 0)) ultimaVenta.set(v.vendedor_id, t);
  }
  const inactivos = vendedores.filter((v) => v.en_sellers && v.certificado && !v.pausado && hoy.getTime() - (ultimaVenta.get(v.id) ?? 0) > 30 * DIA);
  if (inactivos.length > 0) {
    out.push({
      id: 'vendedores-inactivos',
      tono: 'info',
      titulo: plural(inactivos.length, 'vendedor certificado lleva', 'vendedores certificados llevan') + ' un mes sin vender',
      detalle: inactivos.slice(0, 3).map((v) => v.nombre).join(' · ') + (inactivos.length > 3 ? ' …' : ''),
      tab: 'vendedores',
    });
  }

  // 7. El puente: si no sincroniza, todo lo anterior se calcula con datos viejos.
  const ultimo = runs[0];
  if (!ultimo) {
    out.push({ id: 'sync-nunca', tono: 'warning', titulo: 'Aún no se ha sincronizado con Connexo Sellers', detalle: 'Hasta entonces el CRM no tiene vendedores, ventas ni clientes.', tab: 'puente' });
  } else if (ultimo.estado === 'ERROR') {
    out.push({ id: 'sync-error', tono: 'danger', titulo: 'La última sincronización con Sellers falló', detalle: ultimo.error ?? 'Revisa el historial del puente.', tab: 'puente' });
  } else {
    const horas = (hoy.getTime() - new Date(ultimo.terminado_en).getTime()) / HORA;
    if (horas > HORAS_SYNC_CAIDO) {
      out.push({ id: 'sync-vieja', tono: 'warning', titulo: `Hace ${Math.floor(horas)} h que no se sincroniza con Sellers`, detalle: 'Las ventas y los vendedores pueden estar desactualizados. Sincroniza desde la pestaña Puente.', tab: 'puente' });
    } else if (ultimo.estado === 'PARCIAL') {
      out.push({ id: 'sync-parcial', tono: 'warning', titulo: 'La última sincronización fue parcial', detalle: ultimo.error ?? 'Algunas filas se omitieron. Revisa el historial del puente.', tab: 'puente' });
    }
  }

  return out.sort((a, b) => ORDEN[a.tono] - ORDEN[b.tono]);
}
