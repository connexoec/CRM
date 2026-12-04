import { useEffect, useState } from 'react';
import { BookOpen, Pencil } from 'lucide-react';
import { Button, Markdown, Spinner, Textarea } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useProfiles, useSaveWiki, useWiki } from '@/hooks/useHub';
import { fmtDate } from '@/lib/format';
import { notify } from '@/store/uiStore';
import type { Modulo } from '@/types/domain';

/** Brand Wiki: identidad de marca, formatos y checklist — Markdown guardado en `wiki_docs`. */
export function BrandWiki() {
  return <WikiDocs area="DISENO" titulo="Brand Wiki" vacio="Todavía no hay documentos en la wiki de marca." />;
}

interface WikiDocsProps {
  /** El área de un documento es el módulo que gobierna quién lo ve y lo edita. */
  area: Modulo;
  titulo: string;
  vacio: string;
}

/** Lector/editor de documentos Markdown de un área (Diseño, Marketing…). */
export function WikiDocs({ area, titulo, vacio }: WikiDocsProps) {
  const { can } = useAuth();
  const canEdit = can(area, 'editar');
  const { data: docs = [], isLoading } = useWiki(area);
  const { data: profiles = [] } = useProfiles();
  const save = useSaveWiki(area);

  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const doc = docs.find((d) => d.id === selected) ?? docs[0];

  useEffect(() => {
    setEditing(false);
  }, [doc?.id]);

  if (isLoading) {
    return (
      <div className="grid place-items-center py-24 text-ink-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (!doc) {
    return <div className="glass-panel rounded-lg px-6 py-14 text-center text-sm text-ink-muted">{vacio}</div>;
  }

  const autor = profiles.find((p) => p.id === doc.actualizado_por);

  return (
    <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
      <nav aria-label="Documentos de la wiki" className="glass-panel h-fit rounded-lg p-1.5">
        <p className="eyebrow flex items-center gap-2 px-2.5 pb-2 pt-2.5">
          <BookOpen className="h-3.5 w-3.5" /> {titulo}
        </p>
        {docs.map((d) => (
          <button
            key={d.id}
            onClick={() => setSelected(d.id)}
            aria-current={d.id === doc.id ? 'page' : undefined}
            className={`block w-full rounded-md px-2.5 py-2 text-left text-[13px] transition-colors ${
              d.id === doc.id ? 'bg-accent/10 font-medium text-ink-primary' : 'text-ink-secondary hover:bg-veil/[0.05] hover:text-ink-primary'
            }`}
          >
            {d.titulo}
          </button>
        ))}
      </nav>

      <article className="glass-panel panel-ember min-w-0 rounded-lg">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-3.5">
          <p className="text-xs text-ink-muted">
            Actualizado el <span className="num text-ink-secondary">{fmtDate(doc.actualizado_en)}</span>
            {autor && <> por <span className="text-ink-secondary">{autor.nombre}</span></>}
          </p>
          {canEdit &&
            (editing ? (
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  loading={save.isPending}
                  onClick={async () => {
                    await save.mutateAsync({ id: doc.id, patch: { contenido_markdown: draft } });
                    setEditing(false);
                    notify('Documento guardado.', 'success');
                  }}
                >
                  Guardar
                </Button>
              </div>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDraft(doc.contenido_markdown);
                  setEditing(true);
                }}
              >
                <Pencil className="h-3.5 w-3.5" /> Editar
              </Button>
            ))}
        </header>
        <div className="px-6 py-6">
          {editing ? (
            <Textarea
              aria-label="Contenido en Markdown"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="!min-h-[480px] font-mono !text-[12.5px] leading-relaxed"
            />
          ) : (
            <Markdown>{doc.contenido_markdown}</Markdown>
          )}
        </div>
      </article>
    </div>
  );
}
