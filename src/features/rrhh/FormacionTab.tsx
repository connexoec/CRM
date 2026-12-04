import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, ClipboardCheck, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, ConfirmModal, Switch } from '@/components/ui';
import { useDeleteChecklistItem, useUpdateChecklistItem } from '@/hooks/useHub';
import { ETAPA_AYUDA, FORMATO_MATERIAL_LABEL } from '@/lib/labels';
import { itemsDeEtapa } from '@/lib/rrhh';
import { notify } from '@/store/uiStore';
import { ETAPAS_VENDEDOR } from '@/types/domain';
import type { Candidate, CandidateCheck, ChecklistItem, EtapaVendedor, TipoItem } from '@/types/domain';
import { EtapaChip } from './parts';

interface Props {
  items: ChecklistItem[];
  checks: CandidateCheck[];
  candidatos: Candidate[];
  puedeCrear: boolean;
  puedeEditar: boolean;
  puedeEliminar: boolean;
  onNuevo: (etapa: EtapaVendedor, tipo: TipoItem) => void;
  onEditar: (item: ChecklistItem) => void;
}

/**
 * «Formación y listas»: lo que el equipo de RR.HH. y los líderes revisan en cada etapa (verificaciones) y el
 * material que el candidato debe estudiar. Lo obligatorio y activo frena el avance; lo demás es una guía.
 */
export function FormacionTab({ items, checks, candidatos, puedeCrear, puedeEditar, puedeEliminar, onNuevo, onEditar }: Props) {
  const update = useUpdateChecklistItem();
  const del = useDeleteChecklistItem();
  const [borrar, setBorrar] = useState<ChecklistItem | null>(null);

  // Cuántos de los candidatos que están HOY en la etapa ya cumplieron cada elemento.
  const avance = useMemo(() => {
    const porItem = new Map<string, Set<string>>();
    for (const k of checks) {
      const s = porItem.get(k.item_id);
      if (s) s.add(k.candidate_id);
      else porItem.set(k.item_id, new Set([k.candidate_id]));
    }
    const enEtapa = new Map<EtapaVendedor, Candidate[]>();
    for (const c of candidatos) {
      if (c.estado !== 'EN_CURSO') continue;
      const arr = enEtapa.get(c.etapa);
      if (arr) arr.push(c);
      else enEtapa.set(c.etapa, [c]);
    }
    return (i: ChecklistItem) => {
      const cands = enEtapa.get(i.etapa) ?? [];
      const hechos = cands.filter((c) => porItem.get(i.id)?.has(c.id)).length;
      return { hechos, total: cands.length };
    };
  }, [checks, candidatos]);

  async function alternar(i: ChecklistItem, patch: { activo?: boolean; obligatorio?: boolean }) {
    try {
      await update.mutateAsync({ id: i.id, patch });
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function mover(lista: ChecklistItem[], idx: number, delta: -1 | 1) {
    const a = lista[idx];
    const b = lista[idx + delta];
    if (!a || !b) return;
    // Si dos elementos compartían número de orden, se separan para que el cambio sea visible.
    const nuevoA = b.orden !== a.orden ? b.orden : b.orden + delta;
    try {
      await Promise.all([update.mutateAsync({ id: a.id, patch: { orden: nuevoA } }), update.mutateAsync({ id: b.id, patch: { orden: a.orden } })]);
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  async function eliminar() {
    if (!borrar) return;
    try {
      await del.mutateAsync(borrar.id);
      notify('Elemento eliminado de la lista.', 'success');
      setBorrar(null);
    } catch {
      /* el aviso lo muestra la mutación */
    }
  }

  return (
    <div className="space-y-5">
      <p className="max-w-3xl text-sm leading-relaxed text-ink-secondary">
        Cada etapa tiene su lista. Lo <strong className="font-medium text-ink-primary">obligatorio y activo</strong> debe estar marcado antes de que el candidato avance; lo opcional es una guía. Puedes cambiar las listas cuando el proceso cambie: lo ya marcado no se pierde al desactivar un elemento.
      </p>

      {ETAPAS_VENDEDOR.map((etapa) => {
        const lista = itemsDeEtapa(items, etapa);
        const obligatorios = lista.filter((i) => i.activo && i.obligatorio).length;
        return (
          <section key={etapa} className="glass-panel rounded-lg" aria-labelledby={`f-${etapa}`}>
            <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 border-b border-line px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <h2 id={`f-${etapa}`} className="card-title flex items-center gap-2">
                  <EtapaChip etapa={etapa} />
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  {ETAPA_AYUDA[etapa]} · <span className="num">{obligatorios}</span> {obligatorios === 1 ? 'obligatorio' : 'obligatorios'} para avanzar
                </p>
              </div>
              {puedeCrear && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => onNuevo(etapa, 'VERIFICACION')}>
                    <Plus className="h-3.5 w-3.5" /> Verificación
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => onNuevo(etapa, 'MATERIAL')}>
                    <Plus className="h-3.5 w-3.5" /> Material
                  </Button>
                </div>
              )}
            </header>

            {lista.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-ink-muted">Esta etapa no tiene elementos: los candidatos pasarán sin requisitos. {puedeCrear ? 'Agrega una verificación o un material.' : ''}</p>
            ) : (
              <ul className="divide-hair">
                {lista.map((i, idx) => {
                  const av = avance(i);
                  const Icono = i.tipo === 'MATERIAL' ? BookOpen : ClipboardCheck;
                  return (
                    <li key={i.id} className={`flex flex-wrap items-start gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5 ${i.activo ? '' : 'opacity-60'}`}>
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-line bg-veil/[0.04] text-ink-muted" title={i.tipo === 'MATERIAL' ? 'Material de formación' : 'Verificación'}>
                        <Icono className="h-3.5 w-3.5" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1 basis-60">
                        <p className="text-[13px] font-medium leading-snug text-ink-primary">{i.titulo}</p>
                        {i.descripcion && <p className="mt-0.5 text-[12px] leading-snug text-ink-muted">{i.descripcion}</p>}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <Badge variant={i.obligatorio ? 'primary' : 'default'}>{i.obligatorio ? 'Obligatorio' : 'Opcional'}</Badge>
                          {!i.activo && <Badge variant="warning">Inactivo</Badge>}
                          {i.tipo === 'MATERIAL' && i.formato && (
                            <span className="text-[11.5px] text-ink-muted">
                              {FORMATO_MATERIAL_LABEL[i.formato]}
                              {i.duracion_min != null && <span className="num"> · {i.duracion_min} min</span>}
                            </span>
                          )}
                          {i.url ? (
                            <a href={i.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[12px] font-medium text-accent-text hover:underline">
                              Abrir <ExternalLink className="h-3 w-3" aria-hidden />
                            </a>
                          ) : i.tipo === 'MATERIAL' ? (
                            <span className="text-[11.5px] text-warning">Falta el enlace</span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 sm:ml-auto">
                        <p className="num w-28 text-right text-[11.5px] leading-tight text-ink-muted" title="Candidatos que están hoy en esta etapa y ya cumplieron este elemento">
                          {av.total === 0 ? 'Nadie en la etapa' : `${av.hechos} de ${av.total} en la etapa`}
                        </p>
                        {puedeEditar && (
                          <div className="flex items-center gap-1.5">
                            <button type="button" aria-label={`Subir «${i.titulo}»`} disabled={idx === 0 || update.isPending} onClick={() => void mover(lista, idx, -1)} className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-veil/[0.06] hover:text-ink-primary disabled:opacity-30">
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" aria-label={`Bajar «${i.titulo}»`} disabled={idx === lista.length - 1 || update.isPending} onClick={() => void mover(lista, idx, 1)} className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-veil/[0.06] hover:text-ink-primary disabled:opacity-30">
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <Switch checked={i.activo} onChange={() => void alternar(i, { activo: !i.activo })} label={`${i.activo ? 'Desactivar' : 'Activar'} «${i.titulo}»`} disabled={update.isPending} />
                          </div>
                        )}
                        <div className="flex items-center gap-1">
                          <button type="button" aria-label={`${puedeEditar ? 'Editar' : 'Ver'} «${i.titulo}»`} onClick={() => onEditar(i)} className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-veil/[0.06] hover:text-ink-primary">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {puedeEliminar && (
                            <button type="button" aria-label={`Eliminar «${i.titulo}»`} onClick={() => setBorrar(i)} className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}

      <ConfirmModal
        open={!!borrar}
        title="Eliminar elemento"
        message={`«${borrar?.titulo ?? ''}» se quitará de la lista y de lo que ya marcaron los candidatos. No se puede deshacer. Si solo quieres que deje de pedirse, desactívalo: así se conserva.`}
        loading={del.isPending}
        onConfirm={() => void eliminar()}
        onClose={() => setBorrar(null)}
      />
    </div>
  );
}

