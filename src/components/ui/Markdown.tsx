import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Renderiza Markdown de la Brand Wiki. Seguro por defecto (sin HTML crudo).
 * Un código que sea un color HEX (`#ff6600`) se muestra con su muestra de color.
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ children: c, className }) {
            const text = String(c);
            if (!className && HEX.test(text)) {
              return (
                <span className="inline-flex items-center gap-1.5 align-middle">
                  <span
                    aria-hidden
                    className="inline-block h-3.5 w-3.5 rounded-[4px] border border-line-strong"
                    style={{ background: text }}
                  />
                  <code>{text.toUpperCase()}</code>
                </span>
              );
            }
            return <code className={className}>{c}</code>;
          },
          a({ href, children: c }) {
            return (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {c}
              </a>
            );
          },
          input({ type, checked }) {
            if (type === 'checkbox') return <input type="checkbox" checked={!!checked} readOnly className="mr-2" />;
            return null;
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
