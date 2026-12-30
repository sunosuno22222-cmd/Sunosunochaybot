import { motion } from 'motion/react';
import { AlertCircle, Check, Copy, RotateCcw } from 'lucide-react';
import React, { useState } from 'react';
import { ACTIVE_MODEL_ID } from '../../config/models';
import type { ChatMessage } from '../../types/chat';
import { DogAiMark } from '../brand/DogAiMark';
import { MarkdownContent } from './MarkdownContent';

interface MessageItemProps {
  message: ChatMessage;
  isStreamingThis: boolean;
  isAwaitingFirstToken: boolean;
  reducedMotion: boolean;
  onRetry: (messageId: string) => void;
  onNotify: (text: string) => void;
}

function formatMessageTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  isStreamingThis,
  isAwaitingFirstToken,
  reducedMotion,
  onRetry,
  onNotify,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      onNotify('Mensagem copiada.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Não foi possível copiar o texto.');
    }
  };

  if (message.role === 'user') {
    return (
      <motion.article
        layout="position"
        initial={reducedMotion ? false : { opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reducedMotion ? 0.01 : 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="group flex w-full justify-end"
      >
        <div className="flex max-w-[min(86%,680px)] flex-col items-end">
          <div className="rounded-2xl rounded-br-sm border border-border-subtle bg-surface-strong px-4 py-3 text-[0.95rem] leading-relaxed text-ink">
            <p className="m-0 whitespace-pre-wrap break-words">{message.content}</p>
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-ink-muted opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
            <span className="tabular-nums">{formatMessageTime(message.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handleCopy}
              className="flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-ink-muted transition-colors hover:text-ink whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
              aria-label="Copiar sua mensagem"
            >
              {copied ? <Check size={11} /> : <Copy size={11} />}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
        </div>
      </motion.article>
    );
  }

  const isError = message.status === 'error';
  const showThinking = isAwaitingFirstToken && message.content.length === 0;

  return (
    <motion.article
      layout="position"
      initial={reducedMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0.01 : 0.42, ease: [0.16, 1, 0.3, 1] }}
      className="group flex w-full items-start gap-3.5 sm:gap-4"
    >
      <div
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
          isStreamingThis
            ? 'border-border-strong bg-surface-strong text-ink'
            : 'border-border-subtle bg-surface text-ink-secondary'
        }`}
      >
        <DogAiMark size={18} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <span className="font-display font-semibold text-ink">DOG AI</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px]">{message.model || ACTIVE_MODEL_ID}</span>
          {message.status === 'stopped' && (
            <>
              <span aria-hidden="true">·</span>
              <span>Interrompido</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatMessageTime(message.createdAt)}</span>
        </div>

        {showThinking ? (
          <div className="flex max-w-md flex-col gap-2.5 py-2" aria-live="polite">
            <div className="flex items-center gap-3 text-xs text-ink-muted">
              <span>Processando resposta</span>
            </div>
            <div className="dog-processing-beam h-[2px] w-full rounded-full bg-border-subtle" />
            <div className="space-y-2 pt-1">
              <div className="h-2.5 w-[88%] rounded-sm bg-surface" />
              <div className="h-2.5 w-[64%] rounded-sm bg-surface" />
            </div>
          </div>
        ) : (
          <>
            {message.content.length > 0 && (
              <motion.div
                initial={false}
                animate={
                  !reducedMotion && message.status === 'complete'
                    ? { opacity: [0.92, 1] }
                    : { opacity: 1 }
                }
                transition={{ duration: 0.35 }}
              >
                <MarkdownContent content={message.content} isStreaming={isStreamingThis} />
              </motion.div>
            )}

            {isError && (
              <div
                role="alert"
                className="mt-3 flex flex-col gap-3 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-ink sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle size={16} className="mt-0.5 shrink-0 text-danger" />
                  <p className="m-0 leading-relaxed text-ink-secondary">
                    {message.errorMessage || 'Ocorreu um erro ao gerar esta resposta.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRetry(message.id)}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-canvas-elevated px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-hover whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <RotateCcw size={13} />
                  <span>Tentar novamente</span>
                </button>
              </div>
            )}

            {!isStreamingThis && message.content.length > 0 && (
              <div className="mt-3 flex items-center gap-1 text-xs text-ink-muted opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-ink-muted transition-colors hover:bg-surface hover:text-ink whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                  aria-label="Copiar resposta"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copied ? 'Copiado' : 'Copiar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRetry(message.id)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-ink-muted transition-colors hover:bg-surface hover:text-ink whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                  aria-label="Gerar resposta novamente"
                >
                  <RotateCcw size={13} />
                  <span>Tentar novamente</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </motion.article>
  );
};
