import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, CircleAlert, Pencil, RotateCcw, Send, Shuffle, ThumbsDown, Trash2, UserCheck } from 'lucide-react';
import { Avatar, Button, ConfirmModal, Drawer, Input, Select, Textarea } from '@/components/ui';
import { Field } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { useAddLeadEvent, useAutoassignLead, useCandidates, useDeleteLead, useProfiles, useUpdateLead } from '@/hooks/useHub';
import { candidatoDe, diasEnEtapaLead, idxEtapaLead, leadEstancado, motivoNoElegible, UMBRAL_LEAD_DIAS, valorAnualPlan } from '@/lib/crm';
import { fmtDate, fmtUsd, relativeTime, toDateTimeInput } from '@/lib/format';
import { ETAPA_LEAD_AYUDA, ETAPA_LEAD_LABEL, MODO_DISTRIBUCION_LABEL, MOTIVO_PERDIDA_LABEL, ORIGEN_LEAD_LABEL, PERFIL_CLIENTE_LABEL, TIPO_EVENTO_LEAD_LABEL } from '@/lib/labels';
import { notify } from '@/store/uiStore';
import { ETAPAS_LEAD, TIPOS_INTERACCION } from '@/types/domain';
import type { Cliente, CrmConfig, EtapaLead, Lead, LeadEvent, TipoInteraccion, Vendedor, Venta } from '@/types/domain';
import { Aviso, Contacto, EstadoLeadBadge, PlanBadge } from './parts';

interface Props {
  lead: Lead | null;
  vendedores: Vendedor[];
  ventas: Venta[];
  clientes: Cliente[];
  eventos: LeadEvent[];
  config: CrmConfig | undefined;
  onClose: () => void;
  onEditar: (l: Lead) => void;
  onPerdido: (l: Lead) => void;
  onGanar: (l: Lead) => void;
  onAbrirCliente: (id: string) => void;
  onAbrirVendedor: (id: string) => void;
}

const INTERACCION_LABEL: Record<TipoInteraccion, string> = { LLAMADA: 'Llamada', WHATSAPP: 'WhatsApp', CORREO: 'Correo', NOTA: 'Nota' };
const MARCA_PROXIMA = 'Ej. Llamar para ver cómo le fue con la prueba';

export function LeadDrawer({ lead, vendedores, ventas, clientes, eventos, config, onClose, onEditar, onPerdido, onGanar, onAbrirCliente, onAbrirVendedor }: Props) {
  const { can } = useAuth();
  const { data: perfiles = [] } = useProfiles();
  const { data: candidatos = [] } = useCandidates(can('RRHH', 'ver'));
  const update = useUpdateLead();
  const auto = useAutoassignLead();
  const addEvento = useAddLeadEvent();
  const del = useDeleteLead();
  const [tipo, setTipo] = useState<TipoInteraccion>('LLAMADA');
  const [texto, setTexto] = useState('');
  const [accion, setAccion] = useState('');
  const [cuando, setCuando] = useState('');
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);

  const propios = useMemo(() => (lead ? eventos.filter((e) => e.lead_id === lead.id).sort((a, b) => a.creado_en.localeCompare(b.creado_en)) : []), [eventos, lead]);

  useEffect(() => {
    setAccion(lead?.proxima_accion ?? '');
    setCuando(toDateTimeInput(lead?.proxima_accion_en));
    setTexto('');
    setTipo('LLAMADA');
  }, [lead?.id, lead?.proxima_accion, lead?.proxima_accion_en, lead]);

  const asignables = useMemo(
    () =>
      vendedores
        .filter((x) => x.en_sellers)
        .map((x) => ({ v: x, motivo: motivoNoElegible(x, candidatoDe(x, candidatos)) }))
        .sort((a, b) => Number(!!a.motivo) - Number(!!b.motivo) || a.v.nombre.localeCompare(b.v.nombre)),
    [vendedores, candidatos],
  );

  if (!lead) return <Drawer open={false} onClose={onClose}>{null}</Drawer>;

  const l = lead;
  const puedeEditar = can('VENTAS', 'editar');
  const abierto = l.estado === 'EN_CURSO';
  const pos = idxEtapaLead(l.etapa);
  const sig: EtapaLead | null = abierto && pos < ETAPAS_LEAD.length - 1 ? ETAPAS_LEAD[pos + 1] : null;
  const ant: EtapaLead | null = abierto && pos > 0 ? ETAPAS_LEAD[pos - 1] : null;
  const vendedor = l.vendedor_id ? vendedores.find((x) => x.id === l.vendedor_id) : undefined;
  const venta = l.venta_id ? ventas.find((x) => x.id === l.venta_id) : undefined;
  const cliente = l.cliente_id ? clientes.find((x) => x.id === l.cliente_id) : undefined;
  const nombreDe = (id: string | null) => (id ? (perfiles.find((p) => p.id === id)?.nombre ?? null) : null);
  const estancado = leadEstancado(l) && l.etapa !== 'NUEVO';
  const dias = diasEnEtapaLead(l);
  const umbral = UMBRAL_LEAD_DIAS[l.etapa];
  const modo = config?.modo_distribucion ?? 'MANUAL';

  async function cambiar(patch: Parameters<typeof update.mutateAsync>[0]['patch'], ok: string) {
    try {
      await update.mutateAsync({ id: l.id, patch });
      notify(ok, 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  const mover = (destino: EtapaLead) => cambiar({ etapa: destino }, `${l.nombre} ${idxEtapaLead(destino) > pos ? 'pasó' : 'volvió'} a «${ETAPA_LEAD_LABEL[destino]}».`);
  const reabrir = () => cambiar({ estado: 'EN_CURSO' }, `${l.nombre} volvió al proceso en «${ETAPA_LEAD_LABEL[l.etapa]}».`);

  async function asignar(id: string) {
    const nuevo = id || null;
    if (nuevo === l.vendedor_id) return;
    const nombre = nuevo ? (vendedores.find((x) => x.id === nuevo)?.nombre ?? 'el vendedor') : null;
    await cambiar({ vendedor_id: nuevo }, nombre ? `${l.nombre} quedó con ${nombre}.` : `${l.nombre} quedó sin vendedor.`);
  }

  async function repartir() {
    try {
      const id = await auto.mutateAsync(l.id);
      const nombre = vendedores.find((x) => x.id === id)?.nombre;
      notify(nombre ? `Se asignó a ${nombre}.` : 'Prospecto asignado.', 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function guardarSeguimiento() {
    await cambiar({ proxima_accion: accion.trim() || null, proxima_accion_en: cuando ? new Date(cuando).toISOString() : null }, 'Seguimiento guardado.');
  }

  async function registrar() {
    const t = texto.trim();
    if (!t) return;
    try {
      await addEvento.mutateAsync({ leadId: l.id, tipo, contenido: t });
      setTexto('');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function eliminar() {
    try {
      await del.mutateAsync(l.id);
      notify('Prospecto eliminado.', 'success');
      setConfirmarBorrar(false);
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  const seguimientoCambio = (accion.trim() || null) !== (l.proxima_accion ?? null) || (cuando ? new Date(cuando).toISOString() : null) !== (l.proxima_accion_en ?? null);

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        width="max-w-[640px]"
        eyebrow={`${ETAPA_LEAD_LABEL[l.etapa]} · ${ORIGEN_LEAD_LABEL[l.origen]}${l.fuente ? ` · ${l.fuente}` : ''}`}
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="min-w-0">{l.nombre}</span>
            <EstadoLeadBadge estado={l.estado} />
          </span>
        }
        footer={
          <>
            {can('VENTAS', 'eliminar') && (
              <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmarBorrar(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            )}
            {puedeEditar && (
              <Button variant="secondary" onClick={() => onEditar(l)}>
                <Pencil className="h-3.5 w-3.5" /> Editar datos
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Cerrar
            </Button>
          </>
        }
      >
        <div className="space-y-6">
          {/* Recorrido por las etapas */}
          <div>
            <ol className="grid grid-cols-5" aria-label="Etapas del prospecto">
              {ETAPAS_LEAD.map((e, i) => {
                const hecho = i < pos || l.estado === 'GANADO';
                const actual = i === pos && l.estado !== 'GANADO';
                const tono = actual ? (abierto ? 'border-accent bg-accent/15 text-accent-text' : 'border-line-strong bg-veil/[0.06] text-ink-muted') : hecho ? 'border-success/60 bg-success/15 text-success' : 'border-line-strong text-ink-muted';
                return (
                  <li key={e} className="relative flex flex-col items-center gap-1.5 px-0.5" aria-current={actual ? 'step' : undefined}>
                    {i > 0 && <span aria-hidden className={`absolute left-[calc(-50%+16px)] right-[calc(50%+16px)] top-3 h-px ${i <= pos || l.estado === 'GANADO' ? 'bg-success/50' : 'bg-line-strong'}`} />}
                    <span className={`relative grid h-6 w-6 place-items-center rounded-full border text-[10.5px] font-semibold ${tono}`}>{hecho ? <Check className="h-3 w-3" /> : i + 1}</span>
                    <span className={`hidden text-center text-[10.5px] leading-tight sm:block ${actual ? 'font-medium text-ink-primary' : 'text-ink-muted'}`}>{ETAPA_LEAD_LABEL[e]}</span>
                  </li>
                );
              })}
            </ol>
            <p className="mt-2.5 text-center text-[12px] text-ink-secondary sm:hidden">
              Etapa {pos + 1} de {ETAPAS_LEAD.length}: <strong className="font-medium text-ink-primary">{ETAPA_LEAD_LABEL[l.etapa]}</strong>
            </p>
          </div>

          {/* Cerrado */}
          {l.estado === 'GANADO' && (
            <div className="rounded-md border border-success/30 bg-success/[0.07] px-3.5 py-3">
              <p className="flex items-center gap-2 text-[12.5px] font-medium text-ink-primary">
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden /> Ganado{l.cerrado_en ? ` el ${fmtDate(l.cerrado_en)}` : ''}
              </p>
              {venta ? (
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-secondary">
                  <PlanBadge plan={venta.plan} frecuencia={venta.frecuencia} />
                  <span className="num font-medium text-ink-primary">{fmtUsd(venta.monto, true)}</span>
                  <span>· venta registrada el {fmtDate(venta.creado_en)} en Connexo Sellers</span>
                </p>
              ) : (
                <p className="mt-1.5 text-[13px] text-ink-secondary">Venta de Connexo Sellers enlazada.</p>
              )}
              <p className="mt-2 text-[11.5px] text-ink-muted">Un prospecto ganado ya no se edita: la venta quedó en Sellers. Si allí la anulan, vuelve solo a «Cierre».</p>
            </div>
          )}
          {l.estado === 'PERDIDO' && (
            <div className="rounded-md border border-line-strong bg-veil/[0.04] px-3.5 py-3">
              <p className="text-[12.5px] font-medium text-ink-primary">
                Perdido{l.cerrado_en ? ` el ${fmtDate(l.cerrado_en)}` : ''}
                {l.motivo_perdida ? ` · ${MOTIVO_PERDIDA_LABEL[l.motivo_perdida]}` : ''}
              </p>
              {l.detalle_perdida && <p className="mt-1 text-[13px] leading-snug text-ink-secondary">«{l.detalle_perdida}»</p>}
              {puedeEditar && (
                <Button variant="secondary" size="sm" className="mt-3" loading={update.isPending} onClick={() => void reabrir()}>
                  <RotateCcw className="h-3.5 w-3.5" /> Reabrir en «{ETAPA_LEAD_LABEL[l.etapa]}»
                </Button>
              )}
            </div>
          )}

          {/* Dónde está y qué sigue */}
          {abierto && (
            <section aria-labelledby="l-avance">
              <h3 id="l-avance" className="eyebrow mb-2">
                Siguiente paso
              </h3>
              <p className="text-[12.5px] leading-snug text-ink-muted">{ETAPA_LEAD_AYUDA[l.etapa]}</p>
              <p className={`mt-1.5 flex items-center gap-1.5 text-[12.5px] ${estancado ? 'font-medium text-warning' : 'text-ink-muted'}`}>
                {estancado && <CircleAlert className="h-3.5 w-3.5" aria-hidden />}
                {dias === 0 ? 'Entró hoy a esta etapa' : `Lleva ${dias} ${dias === 1 ? 'día' : 'días'} en esta etapa`} (lo habitual: {umbral}).
              </p>

              {puedeEditar ? (
                <div className="mt-3 space-y-3">
                  {!l.vendedor_id && (
                    <Aviso tono="info">Asigna un vendedor para poder avanzar el prospecto de «Nuevo». {modo !== 'MANUAL' ? `La distribución es ${MODO_DISTRIBUCION_LABEL[modo].toLowerCase()}: puedes repartirlo ahora.` : ''}</Aviso>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {sig && (
                      <Button onClick={() => void mover(sig)} disabled={!l.vendedor_id || update.isPending} loading={update.isPending && update.variables?.patch.etapa === sig} title={!l.vendedor_id ? 'Asigna antes un vendedor.' : undefined}>
                        <ArrowRight className="h-4 w-4" /> Avanzar a «{ETAPA_LEAD_LABEL[sig]}»
                      </Button>
                    )}
                    {ant && (
                      <Button variant="secondary" onClick={() => void mover(ant)} disabled={update.isPending} loading={update.isPending && update.variables?.patch.etapa === ant}>
                        <ArrowLeft className="h-4 w-4" /> Volver a «{ETAPA_LEAD_LABEL[ant]}»
                      </Button>
                    )}
                    <Button variant="secondary" onClick={() => onGanar(l)} disabled={update.isPending}>
                      <CheckCircle2 className="h-4 w-4" /> Enlazar venta (ganar)
                    </Button>
                    <Button variant="danger" onClick={() => onPerdido(l)} disabled={update.isPending}>
                      <ThumbsDown className="h-4 w-4" /> Marcar perdido
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-3">
                  <Aviso tono="info">Tienes acceso de lectura: solo quien edita el CRM puede mover prospectos.</Aviso>
                </div>
              )}
            </section>
          )}

          {/* Vendedor */}
          <section aria-labelledby="l-vend">
            <h3 id="l-vend" className="eyebrow mb-2">
              Vendedor
            </h3>
            {vendedor && (
              <button type="button" onClick={() => onAbrirVendedor(vendedor.id)} className="mb-3 flex w-full items-center gap-3 rounded-md border border-line px-3.5 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-veil/[0.04]">
                <Avatar name={vendedor.nombre} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink-primary">{vendedor.nombre}</span>
                  <span className="block truncate text-[11.5px] text-ink-muted">
                    {vendedor.rol === 'DISTRIBUTOR' ? 'Distribuidor' : 'Vendedor'}
                    {vendedor.certificado ? ' · certificado' : ' · sin certificar'}
                    {l.asignado_modo ? ` · asignado ${l.asignado_modo === 'AUTO' ? 'automáticamente' : 'a mano'}` : ''}
                    {l.asignado_en ? ` ${relativeTime(l.asignado_en)}` : ''}
                  </span>
                </span>
              </button>
            )}
            {abierto && puedeEditar ? (
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[200px] flex-1">
                  <Select id="l-asignar" aria-label="Asignar vendedor" value={l.vendedor_id ?? ''} onChange={(e) => void asignar(e.target.value)} disabled={update.isPending}>
                    {(l.etapa === 'NUEVO' || !l.vendedor_id) && <option value="">Sin vendedor</option>}
                    {asignables.map(({ v: x, motivo }) => (
                      <option key={x.id} value={x.id} disabled={!!motivo && x.id !== l.vendedor_id}>
                        {x.nombre}
                        {motivo ? ` — ${motivo}` : ''}
                      </option>
                    ))}
                  </Select>
                </div>
                {!l.vendedor_id && modo !== 'MANUAL' && (
                  <Button variant="secondary" loading={auto.isPending} onClick={() => void repartir()}>
                    <Shuffle className="h-3.5 w-3.5" /> Asignar automático
                  </Button>
                )}
              </div>
            ) : (
              !vendedor && <p className="text-[12.5px] text-ink-muted">Sin vendedor asignado.</p>
            )}
            {abierto && (
              <p className="mt-2 text-[11.5px] text-ink-muted">
                Solo reciben prospectos los vendedores certificados en la Academia, que sigan en Sellers, no estén pausados y, si RR.HH. los conoce, no figuren como descartados o dados de baja.
              </p>
            )}
          </section>

          {/* Seguimiento */}
          {abierto && (
            <section aria-labelledby="l-seg">
              <h3 id="l-seg" className="eyebrow mb-2">
                Próxima acción
              </h3>
              <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
                <Input id="l-accion" aria-label="Próxima acción" value={accion} onChange={(e) => setAccion(e.target.value)} placeholder={MARCA_PROXIMA} maxLength={200} disabled={!puedeEditar} />
                <Input id="l-cuando" aria-label="Cuándo" type="datetime-local" value={cuando} onChange={(e) => setCuando(e.target.value)} disabled={!puedeEditar} />
              </div>
              {puedeEditar && seguimientoCambio && (
                <div className="mt-2 flex justify-end">
                  <Button size="sm" variant="secondary" loading={update.isPending} onClick={() => void guardarSeguimiento()}>
                    <Check className="h-3.5 w-3.5" /> Guardar seguimiento
                  </Button>
                </div>
              )}
            </section>
          )}

          {/* Datos */}
          <section aria-labelledby="l-datos">
            <h3 id="l-datos" className="eyebrow mb-3">
              Datos
            </h3>
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Contacto">
                  <Contacto telefono={l.telefono} email={l.email} />
                </Field>
              </div>
              <Field label="Negocio">{l.empresa ?? <span className="text-ink-muted">—</span>}</Field>
              <Field label="Ciudad">{l.ciudad ?? <span className="text-ink-muted">—</span>}</Field>
              <Field label="Tipo de negocio">{l.perfil ? PERFIL_CLIENTE_LABEL[l.perfil] : <span className="text-ink-muted">Sin definir</span>}</Field>
              <Field label="Plan de interés">
                {l.plan_interes ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <PlanBadge plan={l.plan_interes} />
                    {valorAnualPlan(l.plan_interes) > 0 && <span className="num text-[12px] text-ink-muted">≈ {fmtUsd(valorAnualPlan(l.plan_interes))} al año</span>}
                  </span>
                ) : (
                  <span className="text-ink-muted">Sin definir</span>
                )}
              </Field>
              <Field label="Origen">
                {ORIGEN_LEAD_LABEL[l.origen]}
                {l.fuente && <span className="block text-[12px] text-ink-muted">{l.fuente}</span>}
                {l.utm_campaign && <span className="mt-0.5 block truncate font-mono text-[11.5px] text-ink-muted">{l.utm_campaign}</span>}
              </Field>
              <Field label="Llegó">
                {fmtDate(l.creado_en)}
                {nombreDe(l.creado_por) && <span className="block text-[12px] text-ink-muted">por {nombreDe(l.creado_por)}</span>}
              </Field>
              {cliente && (
                <div className="sm:col-span-2">
                  <Field label="Cliente en el CRM">
                    <button type="button" onClick={() => onAbrirCliente(cliente.id)} className="inline-flex items-center gap-1.5 font-medium text-accent-text hover:underline">
                      <UserCheck className="h-3.5 w-3.5" aria-hidden /> {cliente.nombre}
                    </button>
                  </Field>
                </div>
              )}
              {l.mensaje && (
                <div className="sm:col-span-2">
                  <Field label="Lo que dijo">
                    <span className="whitespace-pre-wrap text-[13px] leading-snug text-ink-secondary">{l.mensaje}</span>
                  </Field>
                </div>
              )}
              {l.notas && (
                <div className="sm:col-span-2">
                  <Field label="Notas internas">
                    <span className="whitespace-pre-wrap text-[13px] leading-snug text-ink-secondary">{l.notas}</span>
                  </Field>
                </div>
              )}
            </div>
          </section>

          {/* Actividad */}
          <section aria-labelledby="l-act">
            <h3 id="l-act" className="eyebrow mb-3">
              Actividad
            </h3>
            {puedeEditar && (
              <div className="mb-4 space-y-2">
                <div role="radiogroup" aria-label="Tipo de interacción" className="flex flex-wrap gap-1.5">
                  {TIPOS_INTERACCION.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={tipo === t}
                      onClick={() => setTipo(t)}
                      className={`h-7 rounded-md border px-2.5 text-[12px] font-medium transition-colors ${tipo === t ? 'border-accent/50 bg-accent/10 text-ink-primary' : 'border-line text-ink-secondary hover:border-line-strong hover:text-ink-primary'}`}
                    >
                      {INTERACCION_LABEL[t]}
                    </button>
                  ))}
                </div>
                <Textarea id="l-nota" aria-label="Qué pasó" value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={2000} placeholder={tipo === 'NOTA' ? 'Agrega una nota…' : `¿Qué pasó en la ${INTERACCION_LABEL[tipo].toLowerCase()}? Lo acordado, lo que pidió…`} className="!min-h-[64px]" />
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[11.5px] text-ink-muted">{!l.primer_contacto_en && abierto && tipo !== 'NOTA' ? 'Registrar la primera llamada, WhatsApp o correo marca el primer contacto.' : ''}</p>
                  <Button size="sm" variant="secondary" loading={addEvento.isPending} disabled={!texto.trim()} onClick={() => void registrar()}>
                    <Send className="h-3.5 w-3.5" /> Guardar
                  </Button>
                </div>
              </div>
            )}
            <Linea eventos={propios} nombreDe={nombreDe} vendedorDe={(id) => vendedores.find((x) => x.id === id)?.nombre ?? null} />
          </section>
        </div>
      </Drawer>

      <ConfirmModal
        open={confirmarBorrar}
        title="Eliminar prospecto"
        message={`Se eliminará a ${l.nombre} con su historial. No se puede deshacer. Si solo no compró, es mejor marcarlo como perdido: así cuenta para saber por qué no cerramos.`}
        loading={del.isPending}
        onConfirm={() => void eliminar()}
        onClose={() => setConfirmarBorrar(false)}
      />
    </>
  );
}

// ── Línea de tiempo ─────────────────────────────────────────────────────────

function describir(e: LeadEvent, previa: LeadEvent | undefined, vendedorDe: (id: string) => string | null): { texto: string; tono: 'neutro' | 'bueno' | 'malo' | 'nota' } {
  switch (e.tipo) {
    case 'CREADO':
      return { texto: e.contenido ?? 'Llegó como prospecto', tono: 'neutro' };
    case 'NOTA':
    case 'LLAMADA':
    case 'WHATSAPP':
    case 'CORREO':
      return { texto: e.contenido ?? '', tono: 'nota' };
    case 'DUPLICADO':
      return { texto: e.contenido ? `Volvió a escribir: ${e.contenido}` : 'Volvió a escribir', tono: 'neutro' };
    case 'ASIGNACION': {
      const nombre = e.vendedor_id ? vendedorDe(e.vendedor_id) : null;
      return { texto: nombre ? `Asignado a ${nombre}${e.contenido ? ` (${e.contenido.toLowerCase()})` : ''}` : 'Quedó sin vendedor', tono: 'neutro' };
    }
    case 'VENTA':
      return { texto: `Ganado con una venta de Sellers${e.contenido ? ` · ${e.contenido}` : ''}`, tono: 'bueno' };
    case 'ETAPA': {
      const etapa = e.etapa ? ETAPA_LEAD_LABEL[e.etapa] : '';
      if (e.estado === 'PERDIDO') return { texto: `Perdido en «${etapa}»${e.motivo ? ` · ${MOTIVO_PERDIDA_LABEL[e.motivo]}` : ''}`, tono: 'malo' };
      if (e.contenido === 'Reabierto') return { texto: `Reabierto en «${etapa}»`, tono: 'neutro' };
      if (e.estado === 'EN_CURSO' && e.contenido && e.contenido !== 'Reabierto') return { texto: `${etapa}: ${e.contenido}`, tono: 'neutro' };
      const sube = e.etapa && previa?.etapa ? idxEtapaLead(e.etapa) > idxEtapaLead(previa.etapa) : true;
      return { texto: previa ? `${sube ? 'Avanzó a' : 'Volvió a'} «${etapa}»` : `Quedó en «${etapa}»`, tono: 'neutro' };
    }
  }
}

function Linea({ eventos, nombreDe, vendedorDe }: { eventos: LeadEvent[]; nombreDe: (id: string | null) => string | null; vendedorDe: (id: string) => string | null }) {
  if (eventos.length === 0) return <p className="text-[12.5px] text-ink-muted">Todavía no hay actividad registrada.</p>;
  let previa: LeadEvent | undefined;
  const filas = eventos.map((e) => {
    const d = describir(e, e.tipo === 'ETAPA' ? previa : undefined, vendedorDe);
    if (e.tipo === 'ETAPA' && e.estado !== 'PERDIDO') previa = e;
    return { e, d };
  });
  return (
    <ol className="space-y-3.5">
      {[...filas].reverse().map(({ e, d }) => (
        <li key={e.id} className="flex gap-3">
          <span aria-hidden className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${d.tono === 'nota' ? 'bg-info' : d.tono === 'bueno' ? 'bg-success' : d.tono === 'malo' ? 'bg-danger' : 'bg-ink-muted'}`} />
          <div className="min-w-0">
            <p className={`text-[13px] leading-snug text-ink-primary ${d.tono === 'nota' ? 'whitespace-pre-wrap' : ''}`}>{d.texto}</p>
            {e.tipo === 'ETAPA' && e.estado === 'PERDIDO' && e.contenido && <p className="mt-0.5 text-[12px] leading-snug text-ink-secondary">«{e.contenido}»</p>}
            <p className="mt-0.5 text-[11.5px] text-ink-muted">
              {d.tono === 'nota' && `${TIPO_EVENTO_LEAD_LABEL[e.tipo]} · `}
              {nombreDe(e.por) ? `${nombreDe(e.por)} · ` : e.por === null ? 'Sistema · ' : ''}
              {relativeTime(e.creado_en)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
