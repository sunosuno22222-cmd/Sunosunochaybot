import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, PanelLeft, Plus } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Conversation, ReasoningLevel } from '../../types/chat';
import { DogAiMark } from '../brand/DogAiMark';
import { Composer } from './Composer';
import { EmptyState } from './EmptyState';
import { MessageItem } from './MessageItem';

interface ChatWorkspaceProps {
  conversation: Conversation | null;
  reasoningLevel: ReasoningLevel;
  isSidebarOpenDesktop: boolean;
  isGenerating: boolean;
  streamingConversationId: string | null;
  streamingMessageId: string | null;
  hasReceivedFirstToken: boolean;
  lastDispatchStamp: number;
  reducedMotion: boolean;
  focusComposerSignal: number;
  onToggleSidebar: () => void;
  onNewChat: () => void;
  onSelectReasoning: (level: ReasoningLevel) => void;
  onOpenSettings: () => void;
  onSendMessage: (text: string) => void;
  onStopGeneration: () => void;
  onRetryMessage: (messageId: string) => void;
  onNotify: (message: string, tone?: 'default' | 'error') => void;
}

const SCROLL_BOTTOM_THRESHOLD = 110;

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  conversation,
  reasoningLevel,
  isSidebarOpenDesktop,
  isGenerating,
  streamingConversationId,
  streamingMessageId,
  hasReceivedFirstToken,
  lastDispatchStamp,
  reducedMotion,
  focusComposerSignal,
  onToggleSidebar,
  onNewChat,
  onSelectReasoning,
  onOpenSettings,
  onSendMessage,
  onStopGeneration,
  onRetryMessage,
  onNotify,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const messageCount = conversation?.messages.length ?? 0;
  const hasMessages = messageCount > 0;
  const lastContentLength =
    conversation && conversation.messages.length > 0
      ? conversation.messages[conversation.messages.length - 1].content.length
      : 0;

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el || !hasMessages) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= SCROLL_BOTTOM_THRESHOLD;
    stickToBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom);
  }, [hasMessages]);

  // Reset scroll state when switching conversations.
  useEffect(() => {
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
    if (hasMessages) {
      window.requestAnimationFrame(() => scrollToBottom('auto'));
    }
  }, [conversation?.id, hasMessages, scrollToBottom]);

  // Smart auto-scroll while streaming only if the user hasn't scrolled up.
  useEffect(() => {
    if (hasMessages && stickToBottomRef.current) {
      scrollToBottom('auto');
    }
  }, [hasMessages, messageCount, lastContentLength, scrollToBottom]);

  // Jump cleanly to bottom when user dispatches a new message.
  useEffect(() => {
    if (lastDispatchStamp > 0 && hasMessages) {
      window.requestAnimationFrame(() =>
        scrollToBottom(reducedMotion ? 'auto' : 'smooth')
      );
    }
  }, [lastDispatchStamp, hasMessages, reducedMotion, scrollToBottom]);

  return (
    <main className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
      {/* Ultra-Minimal Top Bar (matching reference layout) */}
      <header
        className={`relative z-20 flex h-14 shrink-0 items-center justify-between gap-4 px-3.5 sm:px-5 ${
          hasMessages ? 'border-b border-border-subtle bg-canvas/95' : 'bg-transparent'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleSidebar}
            className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink ${
              isSidebarOpenDesktop ? 'md:hidden' : 'md:flex'
            }`}
            aria-label="Abrir barra lateral"
            title="Histórico e conversas"
          >
            <PanelLeft size={19} strokeWidth={1.7} />
          </button>

          {hasMessages && conversation && (
            <span className="truncate font-display text-[0.92rem] font-medium text-ink">
              {conversation.title}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {hasMessages && (
            <button
              type="button"
              onClick={onNewChat}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
              aria-label="Nova conversa"
              title="Nova conversa (Ctrl+K)"
            >
              <Plus size={19} strokeWidth={1.8} />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
            aria-label="Configurações e modelo DOG AI"
            title="Configurações"
          >
            <DogAiMark size={22} />
          </button>
        </div>
      </header>

      {/* Main Viewport: strictly non-scrollable when empty, scrollable only once messages exist */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className={`relative z-10 min-h-0 flex-1 ${
          hasMessages ? 'dog-scroll overflow-y-auto overflow-x-hidden' : 'overflow-hidden'
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          {!hasMessages ? (
            <motion.div
              key="empty"
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -12 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="h-full w-full overflow-hidden"
            >
              <EmptyState reducedMotion={reducedMotion} />
            </motion.div>
          ) : (
            <motion.div
              key={conversation?.id ?? 'thread'}
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.2 }}
              className="mx-auto flex w-full max-w-[740px] flex-col gap-7 px-4 pb-8 pt-6 sm:px-6 sm:pt-8"
            >
              {conversation?.messages.map((message) => {
                const isStreamingThis =
                  isGenerating &&
                  streamingConversationId === conversation.id &&
                  streamingMessageId === message.id;

                return (
                  <MessageItem
                    key={message.id}
                    message={message}
                    isStreamingThis={isStreamingThis}
                    isAwaitingFirstToken={isStreamingThis && !hasReceivedFirstToken}
                    reducedMotion={reducedMotion}
                    onRetry={onRetryMessage}
                    onNotify={(txt) => onNotify(txt)}
                  />
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Floating Scroll-to-Bottom Button (only when conversation has scroll) */}
      <AnimatePresence>
        {hasMessages && showScrollBottom && (
          <motion.button
            type="button"
            onClick={() => scrollToBottom(reducedMotion ? 'auto' : 'smooth')}
            initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.92 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="absolute bottom-[120px] left-1/2 z-30 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-border-strong bg-canvas-elevated px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-hover whitespace-nowrap"
            style={{ boxShadow: 'var(--dog-shadow-panel)' }}
            aria-label="Voltar ao final da conversa"
          >
            <ArrowDown size={13} />
            <span>Voltar ao final</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Rounded Floating Bottom Composer Dock */}
      <div className="relative z-20 shrink-0">
        <Composer
          reasoningLevel={reasoningLevel}
          isGenerating={isGenerating}
          reducedMotion={reducedMotion}
          lastDispatchStamp={lastDispatchStamp}
          focusSignal={focusComposerSignal}
          onSelectReasoning={onSelectReasoning}
          onNewChat={onNewChat}
          onSend={onSendMessage}
          onStop={onStopGeneration}
          onNotify={onNotify}
        />
      </div>
    </main>
  );
};
