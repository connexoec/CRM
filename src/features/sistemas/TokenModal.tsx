import { useState } from 'react';
import { Check, Copy, KeyRound, TriangleAlert } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { isDemo } from '@/lib/data';
import { snippetReporte } from '@/lib/sistemas';
import { notify } from '@/store/uiStore';

interface TokenModalProps {
  open: boolean;
  onClose: () => void;
  appNombre: string;
  /** El token completo: solo existe en esta ventana; después queda únicamente su prefijo. */
  token: string | null;
}

const URL_PROYECTO = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://TU-PROYECTO.supabase.co';

async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

/** Muestra el token una sola vez, con el código listo para pegar en la aplicación. */
export function TokenModal({ open, onClose, appNombre, token }: TokenModalProps) {
  const [copiado, setCopiado] = useState<'token' | 'codigo' | null>(null);

  async function hacer(que: 'token' | 'codigo', texto: string) {
    if (await copiar(texto)) {
      setCopiado(que);
      window.setTimeout(() => setCopiado((c) => (c === que ? null : c)), 2000);
    } else notify('No se pudo copiar. Selecciona el texto y cópialo a mano.', 'warning');
  }

  const codigo = token ? snippetReporte(URL_PROYECTO, token) : '';

  return (
    <Modal
      open={open}
      onClose={() => {
        setCopiado(null);
        onClose();
      }}
      title={`Token de ${appNombre}`}
      size="lg"
      footer={<Button onClick={onClose}>Ya lo guardé</Button>}
    >
      {token && (
        <div className="space-y-5">
          <div className="flex items-start gap-2.5 rounded-md border border-warning/30 bg-warning/[0.08] px-3.5 py-3 text-[12.5px] leading-snug text-ink-secondary">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            <p>
              <strong className="font-medium text-ink-primary">Cópialo ahora: no se vuelve a mostrar.</strong> El Hub solo guarda una huella, no el token. Si lo pierdes,
              genera uno nuevo (el anterior deja de funcionar).
            </p>
          </div>

          <section>
            <p className="eyebrow mb-2">Token</p>
            <div className="flex items-center gap-2">
              <code className="num min-w-0 flex-1 truncate rounded-md border border-line bg-surface-inset px-3 py-2.5 text-[13px] text-ink-primary">
                <KeyRound className="mr-2 inline h-3.5 w-3.5 text-accent-text" aria-hidden />
                {token}
              </code>
              <Button variant="secondary" size="sm" onClick={() => void hacer('token', token)}>
                {copiado === 'token' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiado === 'token' ? 'Copiado' : 'Copiar'}
              </Button>
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="eyebrow">Código para pegar en la aplicación</p>
              <Button variant="ghost" size="sm" onClick={() => void hacer('codigo', codigo)}>
                {copiado === 'codigo' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiado === 'codigo' ? 'Copiado' : 'Copiar código'}
              </Button>
            </div>
            <pre className="max-h-72 overflow-auto rounded-md border border-line bg-surface-inset p-3 font-mono text-[11.5px] leading-relaxed text-ink-secondary">{codigo}</pre>
            <p className="mt-2 text-xs leading-snug text-ink-muted">
              Reemplaza <code className="num">&lt;ANON_KEY&gt;</code> por la clave pública (anon) del proyecto. Llama a <code className="num">reportarError</code> desde los{' '}
              <code className="num">catch</code> de la aplicación y el error aparecerá en la pestaña Errores al instante.
            </p>
            {isDemo && <p className="mt-2 text-xs leading-snug text-ink-muted">Estás en modo demo: este token es solo de muestra y no conecta con nada.</p>}
          </section>
        </div>
      )}
    </Modal>
  );
}
