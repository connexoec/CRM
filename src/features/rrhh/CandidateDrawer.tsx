import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, CircleAlert, ExternalLink, Mail, MessageCircle, Pencil, Phone, RotateCcw, Send, Trash2, UserX } from 'lucide-react';
import { Badge, Button, ConfirmModal, Drawer, Input, Textarea } from '@/components/ui';
import { Field } from '@/components/shared';
import { useAuth } from '@/hooks/useAuth';
import { Link } from 'react-router-dom';
import { useAddCandidateNote, useCrmVentas, useDeleteCandidate, useProfiles, useSetCandidateCheck, useUpdateCandidate, useVendedores } from '@/hooks/useHub';
import { esDePago } from '@/lib/crm';
import { fmtDate, relativeTime } from '@/lib/format';
import { ESTADO_CANDIDATO_LABEL, ETAPA_AYUDA, ETAPA_CORTA, ETAPA_LABEL, FORMATO_MATERIAL_LABEL, MOTIVO_SALIDA_LABEL, ORIGEN_LABEL } from '@/lib/labels';
import { ACCION_MAX, diaDeAccion, diasEnEtapa, estaEstancado, etapaAnterior, evaluarCambioEtapa, fechaDeAccion, hechosDe, idxEtapa, itemsDeEtapa, normalizarAccion, pendientesParaAvanzar, siguienteEtapa, soportaAccion, UMBRAL_ESTANCADO_DIAS, validarAccion } from '@/lib/rrhh';
import { notify } from '@/store/uiStore';
import { ETAPAS_VENDEDOR } from '@/types/domain';
import type { Candidate, CandidateCheck, CandidateEvent, ChecklistItem, EtapaVendedor } from '@/types/domain';
import { Aviso, EstadoCandidatoBadge, enlaceWhatsApp, ProximaAccionChip } from './parts';

interface Props {
  candidato: Candidate | null;
  items: ChecklistItem[];
  checks: CandidateCheck[];
  eventos: CandidateEvent[];
  onClose: () => void;
  onEditar: (c: Candidate) => void;
  onSalida: (c: Candidate) => void;
}

export function CandidateDrawer({ candidato, items, checks, eventos, onClose, onEditar, onSalida }: Props) {
  const { can } = useAuth();
  const { data: perfiles = [] } = useProfiles();
  const update = useUpdateCandidate();
  const setCheck = useSetCandidateCheck();
  const addNota = useAddCandidateNote();
  const del = useDeleteCandidate();
  const [nota, setNota] = useState('');
  const [verAnteriores, setVerAnteriores] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);

  // Su cuenta en Connexo Sellers (la une el puente por correo o RUC): solo con acceso al CRM.
  const verCrm = can('VENTAS', 'ver');
  const { data: vendedoresCrm = [] } = useVendedores(verCrm);
  const { data: ventasCrm = [] } = useCrmVentas(verCrm);
  const enSellers = useMemo(() => {
    if (!candidato) return null;
    const v = vendedoresCrm.find((x) => x.candidate_id === candidato.id);
    if (!v) return null;
    const propias = ventasCrm.filter((x) => x.vendedor_id === v.id && esDePago(x));
    const ultima = propias.reduce<string | null>((m, x) => (m === null || x.creado_en > m ? x.creado_en : m), null);
    return { vendedor: v, planes: propias.length, ultima };
  }, [candidato, vendedoresCrm, ventasCrm]);

  const hechos = useMemo(() => (candidato ? hechosDe(candidato.id, checks) : new Set<string>()), [candidato, checks]);
  const propios = useMemo(() => (candidato ? eventos.filter((e) => e.candidate_id === candidato.id).sort((a, b) => a.creado_en.localeCompare(b.creado_en)) : []), [eventos, candidato]);

  if (!candidato) return <Drawer open={false} onClose={onClose}>{null}</Drawer>;

  const c = candidato;
  const nombreDe = (id: string | null) => perfiles.find((p) => p.id === id)?.nombre ?? null;
  const puedeEditar = can('RRHH', 'editar');
  const abierto = c.estado === 'EN_CURSO';
  const pos = idxEtapa(c.etapa);
  const sig = siguienteEtapa(c.etapa);
  const ant = etapaAnterior(c.etapa);
  const pendientes = abierto ? pendientesParaAvanzar(c, items, hechos) : [];
  const itemsEtapa = itemsDeEtapa(items, c.etapa).filter((i) => i.activo);
  const estancado = estaEstancado(c);
  const umbral = UMBRAL_ESTANCADO_DIAS[c.etapa];
  const dias = diasEnEtapa(c);
  const ultimoCierre = [...propios].reverse().find((e) => e.estado && e.estado !== 'EN_CURSO');

  async function mover(destino: EtapaVendedor) {
    const r = evaluarCambioEtapa(c, destino, items, hechos);
    if (!r.ok) return notify(r.error ?? 'No se puede mover al candidato.', 'warning');
    try {
      await update.mutateAsync({ id: c.id, patch: { etapa: destino } });
      notify(idxEtapa(destino) > pos ? `${c.nombre} pasó a «${ETAPA_LABEL[destino]}».` : `${c.nombre} volvió a «${ETAPA_LABEL[destino]}».`, 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function reabrir() {
    try {
      await update.mutateAsync({ id: c.id, patch: { estado: 'EN_CURSO' } });
      notify(`${c.nombre} volvió al proceso en «${ETAPA_LABEL[c.etapa]}».`, 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function guardarNota() {
    const texto = nota.trim();
    if (!texto) return;
    try {
      await addNota.mutateAsync({ candidateId: c.id, contenido: texto });
      setNota('');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function eliminar() {
    try {
      await del.mutateAsync(c.id);
      notify('Candidato eliminado.', 'success');
      setConfirmarBorrar(false);
      onClose();
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  const wa = c.telefono ? enlaceWhatsApp(c.telefono) : null;
  const anteriores = ETAPAS_VENDEDOR.slice(0, pos);

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        width="max-w-[640px]"
        eyebrow={`${ETAPA_LABEL[c.etapa]} · ${ORIGEN_LABEL[c.origen]}`}
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="min-w-0">{c.nombre}</span>
            <EstadoCandidatoBadge estado={c.estado} />
          </span>
        }
        footer={
          <>
            {can('RRHH', 'eliminar') && (
              <Button variant="danger" size="sm" className="mr-auto" onClick={() => setConfirmarBorrar(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            )}
            {puedeEditar && (
              <Button variant="secondary" onClick={() => onEditar(c)}>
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
            <ol className="grid grid-cols-6" aria-label="Etapas del proceso">
              {ETAPAS_VENDEDOR.map((e, i) => {
                const hecho = i < pos || (i === pos && c.etapa === 'ACTIVO' && abierto);
                const actual = i === pos && !hecho;
                const tono = actual ? (abierto ? 'border-accent bg-accent/15 text-accent-text' : 'border-line-strong bg-veil/[0.06] text-ink-muted') : hecho ? 'border-success/60 bg-success/15 text-success' : 'border-line-strong text-ink-muted';
                return (
                  <li key={e} className="relative flex flex-col items-center gap-1.5 px-0.5" aria-current={actual ? 'step' : undefined}>
                    {i > 0 && <span aria-hidden className={`absolute left-[calc(-50%+16px)] right-[calc(50%+16px)] top-3 h-px ${i <= pos ? 'bg-success/50' : 'bg-line-strong'}`} />}
                    <span className={`relative grid h-6 w-6 place-items-center rounded-full border text-[10.5px] font-semibold ${tono}`}>{hecho ? <Check className="h-3 w-3" /> : i + 1}</span>
                    <span className={`hidden text-center text-[10.5px] leading-tight sm:block ${actual ? 'font-medium text-ink-primary' : 'text-ink-muted'}`}>{ETAPA_CORTA[e]}</span>
                  </li>
                );
              })}
            </ol>
            <p className="mt-2.5 text-center text-[12px] text-ink-secondary sm:hidden">
              Etapa {pos + 1} de {ETAPAS_VENDEDOR.length}: <strong className="font-medium text-ink-primary">{ETAPA_LABEL[c.etapa]}</strong>
            </p>
          </div>

          {/* Salida del proceso */}
          {!abierto && (
            <div className={`rounded-md border px-3.5 py-3 ${c.estado === 'BAJA' ? 'border-danger/30 bg-danger/[0.07]' : 'border-line-strong bg-veil/[0.04]'}`}>
              <p className="text-[12.5px] font-medium text-ink-primary">
                {ESTADO_CANDIDATO_LABEL[c.estado]}
                {c.salida_en && ` el ${fmtDate(c.salida_en)}`}
                {c.motivo_salida && ` · ${MOTIVO_SALIDA_LABEL[c.motivo_salida]}`}
              </p>
              {(c.detalle_salida ?? ultimoCierre?.contenido) && <p className="mt-1 text-[13px] leading-snug text-ink-secondary">«{c.detalle_salida ?? ultimoCierre?.contenido}»</p>}
              {puedeEditar && (
                <Button variant="secondary" size="sm" className="mt-3" loading={update.isPending} onClick={() => void reabrir()}>
                  <RotateCcw className="h-3.5 w-3.5" /> Reabrir en «{ETAPA_CORTA[c.etapa]}»
                </Button>
              )}
            </div>
          )}

          {/* Dónde está y qué falta */}
          {abierto && (
            <section aria-labelledby="h-avance">
              <h3 id="h-avance" className="eyebrow mb-2">
                {c.etapa === 'ACTIVO' ? 'Vendedor activo' : 'Para pasar a la siguiente etapa'}
              </h3>
              <p className="text-[12.5px] leading-snug text-ink-muted">{ETAPA_AYUDA[c.etapa]}</p>
              <p className={`mt-1.5 flex items-center gap-1.5 text-[12.5px] ${estancado ? 'font-medium text-warning' : 'text-ink-muted'}`}>
                {estancado && <CircleAlert className="h-3.5 w-3.5" aria-hidden />}
                {c.etapa === 'ACTIVO'
                  ? c.activado_en
                    ? `Activo desde el ${fmtDate(c.activado_en)}.`
                    : 'Activo.'
                  : `${dias === 0 ? 'Entró hoy a esta etapa' : `Lleva ${dias} ${dias === 1 ? 'día' : 'días'} en esta etapa`}${umbral != null ? ` (lo habitual: ${umbral})` : ''}.`}
              </p>

              {c.etapa !== 'ACTIVO' && (
                <div className="mt-3">
                  {pendientes.length === 0 ? (
                    <p className="flex items-center gap-2 rounded-md border border-success/25 bg-success/[0.06] px-3.5 py-2.5 text-[12.5px] text-ink-secondary">
                      <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
                      Cumple todo lo obligatorio de esta etapa: ya puede avanzar.
                    </p>
                  ) : (
                    <div className="rounded-md border border-warning/25 bg-warning/[0.06] px-3.5 py-3">
                      <p className="text-[12.5px] font-medium text-ink-primary">Falta para poder avanzar:</p>
                      <ul className="mt-1.5 space-y-1">
                        {pendientes.map((p) => (
                          <li key={p} className="flex items-start gap-2 text-[12.5px] text-ink-secondary">
                            <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-warning" />
                            {p}
                          </li>
                        ))}
                      </ul>
                      {c.etapa === 'VALIDACION_DOCS' && !c.ruc && puedeEditar && (
                        <Button variant="secondary" size="sm" className="mt-3" onClick={() => onEditar(c)}>
                          <Pencil className="h-3.5 w-3.5" /> Registrar RUC
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {puedeEditar ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {sig && (
                    <Button onClick={() => void mover(sig)} disabled={pendientes.length > 0 || update.isPending} loading={update.isPending && update.variables?.patch.etapa === sig} title={pendientes.length > 0 ? 'Completa antes lo que falta.' : undefined}>
                      <ArrowRight className="h-4 w-4" /> Avanzar a «{ETAPA_LABEL[sig]}»
                    </Button>
                  )}
                  {ant && (
                    <Button variant="secondary" onClick={() => void mover(ant)} disabled={update.isPending} loading={update.isPending && update.variables?.patch.etapa === ant}>
                      <ArrowLeft className="h-4 w-4" /> Volver a «{ETAPA_CORTA[ant]}»
                    </Button>
                  )}
                  <Button variant="danger" onClick={() => onSalida(c)} disabled={update.isPending}>
                    <UserX className="h-4 w-4" /> {c.etapa === 'ACTIVO' ? 'Dar de baja' : 'Descartar'}
                  </Button>
                </div>
              ) : (
                <div className="mt-4">
                  <Aviso tono="info">Tienes acceso de lectura: solo quien edita RR.HH. puede mover candidatos.</Aviso>
                </div>
              )}
            </section>
          )}

          {/* Próxima acción (0010): quién hace qué y para cuándo */}
          {abierto && soportaAccion(c) && <SeccionAccion key={`${c.id}|${c.proxima_accion ?? ''}|${c.proxima_accion_en ?? ''}`} c={c} editable={puedeEditar} />}

          {/* Lista de la etapa actual */}
          <section aria-labelledby="h-lista">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h3 id="h-lista" className="eyebrow">
                Lista de «{ETAPA_LABEL[c.etapa]}»
              </h3>
              {itemsEtapa.length > 0 && (
                <span className="num text-[11.5px] text-ink-muted">
                  {itemsEtapa.filter((i) => hechos.has(i.id)).length}/{itemsEtapa.length}
                </span>
              )}
            </div>
            {itemsEtapa.length === 0 ? (
              <p className="rounded-md border border-dashed border-line px-3.5 py-4 text-center text-[12.5px] text-ink-muted">Esta etapa no tiene elementos en su lista.</p>
            ) : (
              <ul className="divide-hair rounded-md border border-line">
                {itemsEtapa.map((i) => (
                  <FilaChequeo key={i.id} item={i} hecho={hechos.has(i.id)} check={checks.find((k) => k.candidate_id === c.id && k.item_id === i.id)} nombreDe={nombreDe} editable={puedeEditar && abierto} onToggle={() => setCheck.mutate({ candidateId: c.id, itemId: i.id, hecho: !hechos.has(i.id) })} />
                ))}
              </ul>
            )}
            {!abierto && itemsEtapa.length > 0 && <p className="mt-2 text-[11.5px] text-ink-muted">La lista queda congelada mientras el candidato está fuera del proceso.</p>}

            {anteriores.length > 0 && (
              <div className="mt-3">
                <button type="button" onClick={() => setVerAnteriores((v) => !v)} aria-expanded={verAnteriores} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-accent-text hover:underline">
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${verAnteriores ? 'rotate-180' : ''}`} />
                  {verAnteriores ? 'Ocultar etapas anteriores' : 'Ver etapas anteriores'}
                </button>
                {verAnteriores && (
                  <div className="mt-2 space-y-3">
                    {anteriores.map((e) => {
                      const lista = itemsDeEtapa(items, e).filter((i) => i.activo);
                      return (
                        <div key={e}>
                          <p className="mb-1 text-[12px] font-medium text-ink-secondary">
                            {ETAPA_LABEL[e]} <span className="num font-normal text-ink-muted">· {lista.filter((i) => hechos.has(i.id)).length}/{lista.length}</span>
                          </p>
                          {lista.length === 0 ? (
                            <p className="text-[12px] text-ink-muted">Sin elementos.</p>
                          ) : (
                            <ul className="space-y-1">
                              {lista.map((i) => (
                                <li key={i.id} className="flex items-start gap-2 text-[12.5px]">
                                  <span className={`mt-0.5 grid h-3.5 w-3.5 shrink-0 place-items-center rounded-sm border ${hechos.has(i.id) ? 'border-success/60 bg-success/15 text-success' : 'border-line-strong text-transparent'}`} aria-hidden>
                                    <Check className="h-2.5 w-2.5" />
                                  </span>
                                  <span className={hechos.has(i.id) ? 'text-ink-secondary' : 'text-ink-muted'}>
                                    {i.titulo}
                                    {!hechos.has(i.id) && ' (sin marcar)'}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Datos */}
          <section aria-labelledby="h-datos">
            <h3 id="h-datos" className="eyebrow mb-3">
              Datos
            </h3>
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Field label="Teléfono">
                {c.telefono ? (
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <a href={`tel:${c.telefono.replace(/[^0-9+]/g, '')}`} className="num inline-flex items-center gap-1.5 hover:text-accent-text">
                      <Phone className="h-3.5 w-3.5 text-ink-muted" aria-hidden /> {c.telefono}
                    </a>
                    {wa && (
                      <a href={wa} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[12px] text-accent-text hover:underline">
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
                      </a>
                    )}
                  </span>
                ) : (
                  <span className="text-ink-muted">—</span>
                )}
              </Field>
              <Field label="Correo">
                {c.email ? (
                  <a href={`mailto:${c.email}`} className="inline-flex min-w-0 items-center gap-1.5 hover:text-accent-text">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden /> <span className="truncate">{c.email}</span>
                  </a>
                ) : (
                  <span className="text-ink-muted">—</span>
                )}
              </Field>
              <Field label="Ciudad">{c.ciudad ?? <span className="text-ink-muted">—</span>}</Field>
              <Field label="RUC">{c.ruc ? <span className="num">{c.ruc}</span> : <span className="text-ink-muted">Sin registrar</span>}</Field>
              <Field label="Origen">
                {ORIGEN_LABEL[c.origen]}
                {c.utm_campaign && <span className="mt-0.5 block truncate font-mono text-[11.5px] text-ink-muted">{c.utm_campaign}</span>}
              </Field>
              <Field label="Líder de equipo">{c.lider ?? <span className="text-ink-muted">—</span>}</Field>
              <Field label="Responsable en RR.HH.">{nombreDe(c.responsable_id) ?? <span className="text-ink-muted">Sin asignar</span>}</Field>
              <Field label="Registrado">
                {fmtDate(c.creado_en)}
                {nombreDe(c.creado_por) && <span className="block text-[12px] text-ink-muted">por {nombreDe(c.creado_por)}</span>}
              </Field>
            </div>
          </section>

          {/* En Connexo Sellers */}
          {verCrm && (enSellers || (abierto && ['PRACTICA', 'PRIMERA_VENTA', 'ACTIVO'].includes(c.etapa))) && (
            <section aria-labelledby="h-sellers">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 id="h-sellers" className="eyebrow">
                  En Connexo Sellers
                </h3>
                {enSellers && (
                  <Link to={`/crm?tab=vendedores&vendedor=${enSellers.vendedor.id}`} className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline">
                    Ver en el CRM <ExternalLink className="h-3 w-3" aria-hidden />
                  </Link>
                )}
              </div>
              {enSellers ? (
                <div className="rounded-md border border-line px-3.5 py-3">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-primary">
                    <span className="font-medium">{enSellers.vendedor.nombre}</span>
                    <Badge variant={enSellers.vendedor.certificado ? 'success' : 'warning'}>{enSellers.vendedor.certificado ? 'Certificado' : 'Sin certificar'}</Badge>
                    {!enSellers.vendedor.en_sellers && <Badge variant="default">Ya no está en Sellers</Badge>}
                  </p>
                  <p className="mt-1.5 text-[12.5px] leading-snug text-ink-muted">
                    {enSellers.planes > 0 ? (
                      <>
                        <span className="num text-ink-secondary">{enSellers.planes}</span> {enSellers.planes === 1 ? 'plan vendido' : 'planes vendidos'}
                        {enSellers.ultima ? ` · última venta el ${fmtDate(enSellers.ultima)}` : ''}.
                      </>
                    ) : (
                      'Todavía no registra ventas de pago en Sellers.'
                    )}
                  </p>
                </div>
              ) : (
                <p className="rounded-md border border-dashed border-line px-3.5 py-3 text-[12.5px] leading-snug text-ink-muted">Aún no aparece en Connexo Sellers. El puente lo une por correo o RUC; revisa que coincidan con los de su cuenta de Sellers.</p>
              )}
            </section>
          )}

          {/* Actividad */}
          <section aria-labelledby="h-act">
            <h3 id="h-act" className="eyebrow mb-3">
              Actividad
            </h3>
            {puedeEditar && (
              <div className="mb-4 space-y-2">
                <Textarea id="h-nota" aria-label="Nueva nota" value={nota} onChange={(e) => setNota(e.target.value)} rows={2} maxLength={2000} placeholder="Agrega una nota: llamada, acuerdo, observación…" className="!min-h-[64px]" />
                <div className="flex justify-end">
                  <Button size="sm" variant="secondary" loading={addNota.isPending} disabled={!nota.trim()} onClick={() => void guardarNota()}>
                    <Send className="h-3.5 w-3.5" /> Guardar nota
                  </Button>
                </div>
              </div>
            )}
            <Linea eventos={propios} nombreDe={nombreDe} />
          </section>
        </div>
      </Drawer>

      <ConfirmModal
        open={confirmarBorrar}
        title="Eliminar candidato"
        message={`Se eliminará a ${c.nombre} con su checklist y su historial. No se puede deshacer. Si solo salió del proceso, es mejor descartarlo: así se conserva para los indicadores.`}
        loading={del.isPending}
        onConfirm={() => void eliminar()}
        onClose={() => setConfirmarBorrar(false)}
      />
    </>
  );
}

// ── Próxima acción ──────────────────────────────────────────────────────────

/**
 * Lo siguiente que hay que hacer con este candidato («llamar el jueves para confirmar el RUC»). Un texto corto y, si se quiere, el
 * día. Se vuelve a montar (por `key`) cada vez que cambia lo guardado, así los campos nunca quedan con valores viejos.
 */
function SeccionAccion({ c, editable }: { c: Candidate; editable: boolean }) {
  const update = useUpdateCandidate();
  const addNota = useAddCandidateNote();
  const [texto, setTexto] = useState(c.proxima_accion ?? '');
  const [dia, setDia] = useState(diaDeAccion(c.proxima_accion_en));
  const guardada = c.proxima_accion ?? '';
  const sucio = texto.trim() !== guardada || (texto.trim() !== '' && dia !== diaDeAccion(c.proxima_accion_en));
  const ocupado = update.isPending || addNota.isPending;

  async function guardar() {
    const error = validarAccion(texto);
    if (error) return notify(error, 'warning');
    try {
      await update.mutateAsync({ id: c.id, patch: normalizarAccion(texto, fechaDeAccion(dia), c.estado) });
      notify(texto.trim() ? 'Próxima acción guardada.' : 'Se quitó la próxima acción.', 'success');
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function quitar() {
    try {
      await update.mutateAsync({ id: c.id, patch: { proxima_accion: null, proxima_accion_en: null } });
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  /** «Hecha»: se quita de pendientes y queda una nota en la actividad para no perder el rastro de lo que se hizo. */
  async function hecha() {
    const que = c.proxima_accion;
    if (!que) return;
    try {
      await update.mutateAsync({ id: c.id, patch: { proxima_accion: null, proxima_accion_en: null } });
    } catch {
      return;
    }
    try {
      await addNota.mutateAsync({ candidateId: c.id, contenido: `Acción hecha: ${que}` });
    } catch {
      /* la acción ya se quitó; si la nota falla, el aviso lo muestra la mutación */
    }
    notify('Acción marcada como hecha.', 'success');
  }

  return (
    <section aria-labelledby="h-accion">
      <h3 id="h-accion" className="eyebrow mb-2">
        Próxima acción
      </h3>
      {!editable ? (
        c.proxima_accion ? (
          <div className="rounded-md border border-line px-3.5 py-3">
            <ProximaAccionChip c={c} lineas={2} />
          </div>
        ) : (
          <p className="text-[12.5px] text-ink-muted">Sin acción pendiente.</p>
        )
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_168px]">
            <Input id="h-accion-texto" label="¿Qué sigue?" value={texto} maxLength={ACCION_MAX} onChange={(e) => setTexto(e.target.value)} placeholder="Ej.: llamar para confirmar su RUC" />
            <Input id="h-accion-dia" type="date" label="Para el día" value={dia} onChange={(e) => setDia(e.target.value)} disabled={!texto.trim()} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" loading={update.isPending && sucio} disabled={!sucio || ocupado} onClick={() => void guardar()}>
              <Check className="h-3.5 w-3.5" /> Guardar
            </Button>
            {c.proxima_accion && !sucio && (
              <>
                <Button size="sm" variant="secondary" loading={ocupado} onClick={() => void hecha()}>
                  <Check className="h-3.5 w-3.5" /> Marcar como hecha
                </Button>
                <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => void quitar()}>
                  Quitar
                </Button>
              </>
            )}
            {c.proxima_accion && (
              <span className="ml-auto min-w-0 max-w-full">
                <ProximaAccionChip c={c} />
              </span>
            )}
          </div>
          {!c.proxima_accion && <p className="text-[11.5px] leading-snug text-ink-muted">Anota lo siguiente que hay que hacer con esta persona; aparecerá en el tablero y en el Resumen cuando llegue el día.</p>}
        </div>
      )}
    </section>
  );
}

// ── Fila del checklist ──────────────────────────────────────────────────────

function FilaChequeo({ item: i, hecho, check, nombreDe, editable, onToggle }: { item: ChecklistItem; hecho: boolean; check?: CandidateCheck; nombreDe: (id: string | null) => string | null; editable: boolean; onToggle: () => void }) {
  const quien = check ? nombreDe(check.hecho_por || null) : null;
  return (
    <li className="flex items-start gap-3 px-3.5 py-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={hecho}
        aria-label={`${i.titulo}${hecho ? ' (hecho)' : ''}`}
        disabled={!editable}
        onClick={onToggle}
        className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-[5px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed ${
          hecho ? 'border-success bg-success/20 text-success' : 'border-line-strong bg-surface-inset text-transparent hover:border-accent/60'
        } ${editable && !hecho ? 'hover:text-ink-muted' : ''}`}
      >
        <Check className="h-3.5 w-3.5" />
      </button>
      <div className="min-w-0 flex-1">
        <p className={`text-[13px] leading-snug ${hecho ? 'text-ink-secondary' : 'font-medium text-ink-primary'}`}>{i.titulo}</p>
        {i.descripcion && <p className="mt-0.5 text-[12px] leading-snug text-ink-muted">{i.descripcion}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Badge variant={i.obligatorio ? 'primary' : 'default'}>{i.obligatorio ? 'Obligatorio' : 'Opcional'}</Badge>
          {i.tipo === 'MATERIAL' && i.formato && (
            <span className="text-[11.5px] text-ink-muted">
              {FORMATO_MATERIAL_LABEL[i.formato]}
              {i.duracion_min != null && <span className="num"> · {i.duracion_min} min</span>}
            </span>
          )}
          {i.url && (
            <a href={i.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline">
              {i.tipo === 'MATERIAL' ? 'Abrir material' : 'Ver guía'} <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          )}
          {check && (
            <span className="text-[11.5px] text-ink-muted">
              {quien ? `${quien} · ` : ''}
              {relativeTime(check.hecho_en)}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

// ── Línea de tiempo ─────────────────────────────────────────────────────────

function describir(e: CandidateEvent, previo: CandidateEvent | undefined): { texto: string; tono: 'neutro' | 'bueno' | 'malo' } {
  if (e.tipo === 'NOTA') return { texto: e.contenido ?? '', tono: 'neutro' };
  const etapa = e.etapa ? ETAPA_LABEL[e.etapa] : '';
  if (e.estado && e.estado !== 'EN_CURSO') {
    const motivo = e.motivo ? MOTIVO_SALIDA_LABEL[e.motivo as keyof typeof MOTIVO_SALIDA_LABEL] ?? e.motivo : null;
    return { texto: `${e.estado === 'BAJA' ? 'Dado de baja' : 'Descartado'} en «${etapa}»${motivo ? ` · ${motivo}` : ''}`, tono: 'malo' };
  }
  if (!previo) return { texto: 'Se registró como postulante', tono: 'neutro' };
  if (previo.estado && previo.estado !== 'EN_CURSO') return { texto: `Reabierto en «${etapa}»`, tono: 'neutro' };
  const sube = e.etapa && previo.etapa ? idxEtapa(e.etapa) > idxEtapa(previo.etapa) : true;
  return { texto: `${sube ? 'Avanzó a' : 'Volvió a'} «${etapa}»`, tono: sube && e.etapa === 'ACTIVO' ? 'bueno' : 'neutro' };
}

function Linea({ eventos, nombreDe }: { eventos: CandidateEvent[]; nombreDe: (id: string | null) => string | null }) {
  if (eventos.length === 0) return <p className="text-[12.5px] text-ink-muted">Todavía no hay actividad registrada.</p>;
  let previoEtapa: CandidateEvent | undefined;
  const filas = eventos.map((e) => {
    const d = describir(e, e.tipo === 'ETAPA' ? previoEtapa : undefined);
    if (e.tipo === 'ETAPA') previoEtapa = e;
    return { e, d };
  });
  return (
    <ol className="space-y-3.5">
      {[...filas].reverse().map(({ e, d }) => (
        <li key={e.id} className="flex gap-3">
          <span aria-hidden className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${e.tipo === 'NOTA' ? 'bg-info' : d.tono === 'bueno' ? 'bg-success' : d.tono === 'malo' ? 'bg-danger' : 'bg-ink-muted'}`} />
          <div className="min-w-0">
            {e.tipo === 'NOTA' ? <p className="whitespace-pre-wrap text-[13px] leading-snug text-ink-primary">{d.texto}</p> : <p className="text-[13px] leading-snug text-ink-primary">{d.texto}</p>}
            {e.tipo === 'ETAPA' && e.contenido && <p className="mt-0.5 text-[12px] leading-snug text-ink-secondary">«{e.contenido}»</p>}
            <p className="mt-0.5 text-[11.5px] text-ink-muted">
              {e.tipo === 'NOTA' && 'Nota · '}
              {nombreDe(e.por) ? `${nombreDe(e.por)} · ` : ''}
              {relativeTime(e.creado_en)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
