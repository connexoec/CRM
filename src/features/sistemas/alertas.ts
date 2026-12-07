import { relativeTime } from '@/lib/format';
import { VENCIMIENTO_LABEL } from '@/lib/labels';
import { diasParaVencer, nivelVencimiento, sinAtender, tareaBloqueada, tareaHecha, tareaVencida, textoVencimiento } from '@/lib/sistemas';
import type { SysApp, SysError, Task } from '@/types/domain';

export type TabSistemas = 'resumen' | 'errores' | 'tareas' | 'calendario' | 'aplicaciones' | 'guia';

export interface AlertaSistemas {
  id: string;
  tono: 'danger' | 'warning' | 'info';
  titulo: string;
  detalle: string;
  /** Abre este error. */
  errorId?: string;
  /** Abre esta aplicación. */
  activoId?: string;
  /** Abre esta tarea. */
  tareaId?: string;
  /** O lleva a esta pestaña. */
  tab?: TabSistemas;
}

const ORDEN = { danger: 0, warning: 1, info: 2 } as const;
const MAX_CRITICOS = 3;
const MAX_VENCIMIENTOS = 4;

interface Entrada {
  activos: SysApp[];
  errores: SysError[];
  /** Tareas del área de Sistemas. */
  tareas: Task[];
  hoy?: Date;
}

const corto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Lo que necesita atención del equipo de Sistemas, ordenado por gravedad. Lógica pura, igual que en
 * Marketing y RR.HH.: la usan el Resumen del módulo y el Inicio, así las dos pantallas dicen lo mismo.
 */
export function calcularAlertasSistemas({ activos, errores, tareas, hoy = new Date() }: Entrada): AlertaSistemas[] {
  const out: AlertaSistemas[] = [];
  const vigentes = activos.filter((a) => !a.archivada);
  const nombre = new Map(activos.map((a) => [a.id, a.nombre]));

  // 1. Aplicaciones caídas o degradadas.
  for (const a of vigentes.filter((x) => x.estado === 'CAIDO')) {
    out.push({
      id: `caida-${a.id}`,
      tono: 'danger',
      titulo: `${a.nombre} está caído`,
      detalle: a.estado_nota ?? `Marcado como caído ${relativeTime(a.estado_desde)}.`,
      activoId: a.id,
    });
  }
  for (const a of vigentes.filter((x) => x.estado === 'DEGRADADO')) {
    out.push({
      id: `degradada-${a.id}`,
      tono: 'warning',
      titulo: `${a.nombre} está degradado`,
      detalle: a.estado_nota ?? `Degradado ${relativeTime(a.estado_desde)}.`,
      activoId: a.id,
    });
  }

  // 2. Errores críticos nuevos (primero los que más se repiten) y resumen del resto.
  const sinVer = errores.filter(sinAtender);
  const criticos = sinVer.filter((e) => e.nivel === 'CRITICO').sort((a, b) => b.ocurrencias - a.ocurrencias);
  for (const e of criticos.slice(0, MAX_CRITICOS)) {
    out.push({
      id: `critico-${e.id}`,
      tono: 'danger',
      titulo: `Crítico en ${nombre.get(e.app_id) ?? 'una aplicación'}: ${corto(e.mensaje, 70)}`,
      detalle: `${e.ocurrencias} ${e.ocurrencias === 1 ? 'ocurrencia' : 'ocurrencias'} · última ${relativeTime(e.ultima_vez)}${e.regresiones > 0 ? ' · es una regresión' : ''}.`,
      errorId: e.id,
    });
  }
  if (criticos.length > MAX_CRITICOS) {
    out.push({ id: 'criticos-mas', tono: 'danger', titulo: `${criticos.length - MAX_CRITICOS} errores críticos más sin atender`, detalle: 'Revisa la pestaña Errores.', tab: 'errores' });
  }
  const comunes = sinVer.filter((e) => e.nivel === 'ERROR');
  if (comunes.length > 0) {
    out.push({
      id: 'errores-nuevos',
      tono: 'warning',
      titulo: comunes.length === 1 ? '1 error nuevo sin atender' : `${comunes.length} errores nuevos sin atender`,
      detalle: comunes.length === 1 ? corto(comunes[0].mensaje, 90) : 'Nadie los ha reconocido todavía.',
      errorId: comunes.length === 1 ? comunes[0].id : undefined,
      tab: 'errores',
    });
  }

  // 3. Vencimientos (dominio, certificados, licencias, claves): el más cercano primero.
  const vencen = vigentes
    .map((a) => ({ a, dias: diasParaVencer(a.vence_en, hoy) }))
    .filter((x): x is { a: SysApp; dias: number } => x.dias !== null && (nivelVencimiento(x.dias) ?? 'ok') !== 'ok')
    .sort((x, y) => x.dias - y.dias);
  for (const { a, dias } of vencen.slice(0, MAX_VENCIMIENTOS)) {
    const nivel = nivelVencimiento(dias);
    out.push({
      id: `vence-${a.id}`,
      tono: nivel === 'vencido' || nivel === 'urgente' ? 'danger' : 'warning',
      titulo: `${VENCIMIENTO_LABEL[a.tipo]}: ${a.nombre}`,
      detalle: `${textoVencimiento(dias)}.`,
      activoId: a.id,
    });
  }
  if (vencen.length > MAX_VENCIMIENTOS) {
    out.push({ id: 'vencen-mas', tono: 'warning', titulo: `${vencen.length - MAX_VENCIMIENTOS} vencimientos más en los próximos 30 días`, detalle: 'Míralos en Aplicaciones o en el Calendario.', tab: 'aplicaciones' });
  }

  // 4. Tareas: vencidas, urgentes sin responsable y bloqueadas.
  const abiertas = tareas.filter((t) => !tareaHecha(t));
  const vencidas = abiertas.filter((t) => tareaVencida(t, hoy));
  if (vencidas.length > 0) {
    const importante = vencidas.some((t) => t.prioridad === 'ALTA' || t.prioridad === 'URGENTE');
    out.push({
      id: 'tareas-vencidas',
      tono: importante ? 'danger' : 'warning',
      titulo: vencidas.length === 1 ? `Tarea vencida: ${corto(vencidas[0].titulo, 70)}` : `${vencidas.length} tareas vencidas`,
      detalle: vencidas.length === 1 ? 'Pasó su fecha límite.' : `La más atrasada: ${corto([...vencidas].sort((a, b) => (a.fecha_limite ?? '').localeCompare(b.fecha_limite ?? ''))[0].titulo, 70)}.`,
      tareaId: vencidas.length === 1 ? vencidas[0].id : undefined,
      tab: 'tareas',
    });
  }
  const sinResponsable = abiertas.filter((t) => !t.asignado_a && (t.prioridad === 'ALTA' || t.prioridad === 'URGENTE'));
  if (sinResponsable.length > 0) {
    out.push({
      id: 'tareas-sin-responsable',
      tono: 'warning',
      titulo: sinResponsable.length === 1 ? 'Una tarea importante no tiene responsable' : `${sinResponsable.length} tareas importantes no tienen responsable`,
      detalle: corto(sinResponsable[0].titulo, 90),
      tareaId: sinResponsable.length === 1 ? sinResponsable[0].id : undefined,
      tab: 'tareas',
    });
  }
  const bloqueadas = abiertas.filter(tareaBloqueada);
  if (bloqueadas.length > 0) {
    out.push({
      id: 'tareas-bloqueadas',
      tono: 'info',
      titulo: bloqueadas.length === 1 ? `Tarea bloqueada: ${corto(bloqueadas[0].titulo, 70)}` : `${bloqueadas.length} tareas bloqueadas`,
      detalle: 'Esperan algo externo; revisa si ya se puede avanzar.',
      tareaId: bloqueadas.length === 1 ? bloqueadas[0].id : undefined,
      tab: 'tareas',
    });
  }

  return out.map((a, i) => ({ a, i })).sort((x, y) => ORDEN[x.a.tono] - ORDEN[y.a.tono] || x.i - y.i).map((x) => x.a);
}
