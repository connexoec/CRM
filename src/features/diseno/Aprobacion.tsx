import { useEffect, useState, type ReactNode } from 'react';
import { BadgeCheck, Check, Hourglass, Undo2 } from 'lucide-react';
import { Button, Textarea } from '@/components/ui';
import { useAddComment, useUpdateTask } from '@/hooks/useHub';
import { notify } from '@/store/uiStore';
import type { Task } from '@/types/domain';

const NOTA_MAX = 2000;

interface AprobacionProps {
  task: Task;
  esDireccion: boolean;
  /** Hay cambios sin guardar en el formulario: decidir los borraría. */
  hayCambios: boolean;
  /** Lo que Dirección necesita ver para decidir (los entregables). */
  children: ReactNode;
  /** Qué se aprueba, para el aviso («Diseño» o «Video»). */
  cosa?: 'Diseño' | 'Video';
}

/**
 * La decisión sobre un diseño o un video en revisión. Dirección General aprueba o lo devuelve con una nota; el resto del equipo
 * solo ve que está esperando. La base impone lo mismo (migraciones 0018 y 0025).
 */
export function Aprobacion({ task, esDireccion, hayCambios, children, cosa = 'Diseño' }: AprobacionProps) {
  const update = useUpdateTask();
  const comentar = useAddComment(task.id);
  const [pidiendo, setPidiendo] = useState(false);
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string>();
  const ocupado = update.isPending || comentar.isPending;

  useEffect(() => {
    setPidiendo(false);
    setNota('');
    setError(undefined);
  }, [task.id]);

  if (task.estado === 'APROBADO' && !esDireccion) {
    return (
      <p className="flex items-center gap-2.5 rounded-md border border-success/25 bg-success/[0.07] px-3.5 py-2.5 text-[12.5px] text-ink-secondary">
        <BadgeCheck className="h-4 w-4 shrink-0 text-success" aria-hidden />
        Aprobado. Solo Dirección General puede cambiar su estado.
      </p>
    );
  }
  if (task.estado !== 'EN_REVISION') return null;
  if (!esDireccion) {
    return (
      <p className="flex items-center gap-2.5 rounded-md border border-info/25 bg-info/[0.07] px-3.5 py-2.5 text-[12.5px] text-ink-secondary">
        <Hourglass className="h-4 w-4 shrink-0 text-info" aria-hidden />
        Esperando la aprobación de Dirección General.
      </p>
    );
  }

  async function aprobar() {
    try {
      await update.mutateAsync({ id: task.id, patch: { estado: 'APROBADO' } });
      notify(`${cosa} aprobado.`, 'success');
    } catch {
      /* el aviso de error ya lo muestra la mutación */
    }
  }

  async function devolver() {
    const texto = nota.trim();
    if (!texto) {
      setError('Escribe qué hay que ajustar.');
      return;
    }
    try {
      // Primero la nota: así nunca queda una pieza devuelta sin explicación.
      await comentar.mutateAsync({ contenido: `Ajustes pedidos: ${texto}` });
      await update.mutateAsync({ id: task.id, patch: { estado: 'AJUSTES' } });
      setNota('');
      setPidiendo(false);
      notify('Devuelto con tus observaciones.', 'success');
    } catch {
      /* el aviso de error ya lo muestra la mutación */
    }
  }

  return (
    <section aria-labelledby="titulo-aprobacion" className="space-y-3 rounded-lg border border-accent/35 bg-accent/[0.06] p-4">
      <h3 id="titulo-aprobacion" className="flex items-center gap-2 text-[13.5px] font-semibold text-ink-primary">
        <BadgeCheck className="h-4 w-4 text-accent-text" aria-hidden /> Espera tu aprobación
      </h3>

      {children}

      {hayCambios && <p className="text-xs text-warning">Guarda o descarta los cambios del formulario antes de decidir.</p>}

      {pidiendo ? (
        <div className="space-y-2">
          <Textarea
            id="nota-ajustes"
            label="¿Qué hay que ajustar?"
            value={nota}
            onChange={(e) => {
              setNota(e.target.value);
              setError(undefined);
            }}
            maxLength={NOTA_MAX}
            rows={3}
            error={error}
            autoFocus
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={ocupado} disabled={hayCambios} onClick={() => void devolver()}>
              Enviar ajustes
            </Button>
            <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => setPidiendo(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" loading={update.isPending} disabled={hayCambios} onClick={() => void aprobar()}>
            <Check className="h-3.5 w-3.5" /> Aprobar
          </Button>
          <Button size="sm" variant="secondary" disabled={hayCambios || ocupado} onClick={() => setPidiendo(true)}>
            <Undo2 className="h-3.5 w-3.5" /> Pedir ajustes
          </Button>
        </div>
      )}
    </section>
  );
}
