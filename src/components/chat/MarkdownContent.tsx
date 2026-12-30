import { Check, Copy } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import type { Components } from 'react-markdown';

interface MarkdownContentProps {
  content: string;
  isStreaming?: boolean;
}

function sanitizeHref(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed, 'https://example.com');
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return trimmed;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function extractTextFromChildren(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextFromChildren).join('');
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractTextFromChildren(node.props.children);
  }
  return '';
}

const CodeBlockFrame: React.FC<{
  language: string;
  rawCode: string;
  children: React.ReactNode;
}> = ({ language, rawCode, children }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode.replace(/\n$/, ''));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable.
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-white/10 bg-[var(--dog-code-bg)] text-[var(--dog-code-ink)]">
      <div className="flex items-center justify-between gap-4 border-b border-white/8 bg-[var(--dog-code-header)] px-4 py-2">
        <span className="font-mono text-[11px] font-medium tracking-wide text-[#9ca0aa]">
          {language || 'código'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-[#b8bcc6] transition-colors hover:bg-white/8 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/60"
          aria-label="Copiar código"
        >
          {copied ? (
            <>
              <Check size={12} />
              <span>Copiado</span>
            </>
          ) : (
            <>
              <Copy size={12} />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>
      <div className="dog-scroll overflow-x-auto px-4 py-3.5">{children}</div>
    </div>
  );
};

export const MarkdownContent: React.FC<MarkdownContentProps> = ({
  content,
  isStreaming = false,
}) => {
  const components = useMemo<Components>(
    () => ({
      a: ({ href, children, ...props }) => {
        const safeHref = sanitizeHref(href);
        if (!safeHref) {
          return <span>{children}</span>;
        }
        return (
          <a
            {...props}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
          >
            {children}
          </a>
        );
      },
      pre: ({ children }) => {
        const codeChild = React.isValidElement<{
          className?: string;
          children?: React.ReactNode;
        }>(children)
          ? children
          : null;
        const className = codeChild?.props?.className || '';
        const langMatch = /language-([\w-]+)/.exec(className);
        const language = langMatch ? langMatch[1] : '';
        const rawCode = extractTextFromChildren(codeChild?.props?.children ?? children);
        return (
          <CodeBlockFrame language={language} rawCode={rawCode}>
            <pre className="m-0 bg-transparent p-0">{children}</pre>
          </CodeBlockFrame>
        );
      },
      table: ({ children, ...props }) => (
        <div className="dog-scroll my-4 overflow-x-auto rounded-lg border border-border-subtle">
          <table {...props} className="m-0 w-full border-collapse">
            {children}
          </table>
        </div>
      ),
    }),
    []
  );

  return (
    <div className="dog-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
        components={components}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && <span className="dog-stream-caret" aria-hidden="true" />}
    </div>
  );
};
