import { MotionConfig, motion } from 'motion/react';
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { ChatWorkspace } from './components/chat/ChatWorkspace';
import { SettingsModal } from './components/settings/SettingsModal';
import { Sidebar } from './components/sidebar/Sidebar';
import { ToastStack } from './components/ui/ToastStack';
import { useChatStream } from './hooks/useChatStream';
import { useConversations } from './hooks/useConversations';
import { useOsReducedMotion } from './hooks/useReducedMotionPref';
import {
  hasSeenIntroInSession,
  loadSettings,
  markIntroSeenInSession,
  saveSettings,
} from './services/storage';
import type { DogSettings, ToastItem } from './types/chat';

const CinematicIntro = lazy(() => import('./components/intro/CinematicIntro'));

export default function App() {
  const osReducedMotion = useOsReducedMotion();
  const [settings, setSettings] = useState<DogSettings>(() => loadSettings());
  const effectiveReducedMotion = osReducedMotion || settings.reducedMotion;

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      markIntroSeenInSession();
      return false;
    }
    return !hasSeenIntroInSession();
  });
  const [workspaceRevealed, setWorkspaceRevealed] = useState<boolean>(() => !showIntro);

  const [isSidebarOpenDesktop, setIsSidebarOpenDesktop] = useState(false);
  const [isSidebarOpenMobile, setIsSidebarOpenMobile] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [focusComposerSignal, setFocusComposerSignal] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, tone: 'default' | 'error' = 'default') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  const {
    conversations,
    filteredConversations,
    activeConversation,
    activeId,
    searchQuery,
    setSearchQuery,
    createConversation,
    ensureActiveConversation,
    selectConversation,
    renameConversation,
    deleteConversation,
    appendMessage,
    updateMessage,
    replaceMessagesFrom,
  } = useConversations();

  const {
    isGenerating,
    streamingConversationId,
    streamingMessageId,
    hasReceivedFirstToken,
    lastDispatchStamp,
    sendMessage,
    stopGeneration,
    retryFromMessage,
  } = useChatStream({
    settings,
    activeConversation,
    ensureActiveConversation,
    appendMessage,
    updateMessage,
    replaceMessagesFrom,
    onNotify: notify,
  });

  // Sync theme & reduced motion classes on root HTML element.
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (effectiveReducedMotion) {
      root.classList.add('dog-reduced-motion');
    } else {
      root.classList.remove('dog-reduced-motion');
    }
    saveSettings(settings);
  }, [settings, effectiveReducedMotion]);

  const handleUpdateSettings = useCallback((patch: Partial<DogSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleNewChat = useCallback(() => {
    if (isGenerating) {
      stopGeneration();
    }
    createConversation();
    setFocusComposerSignal((n) => n + 1);
  }, [createConversation, isGenerating, stopGeneration]);

  const handleToggleSidebar = useCallback(() => {
    if (window.innerWidth < 768) {
      setIsSidebarOpenMobile((v) => !v);
    } else {
      setIsSidebarOpenDesktop((v) => !v);
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        handleNewChat();
      } else if ((event.metaKey || event.ctrlKey) && event.key === ',') {
        event.preventDefault();
        setIsSettingsOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNewChat]);

  const handleIntroReveal = useCallback(() => {
    setWorkspaceRevealed(true);
  }, []);

  const handleIntroComplete = useCallback(() => {
    markIntroSeenInSession();
    setWorkspaceRevealed(true);
    setShowIntro(false);
    setFocusComposerSignal((n) => n + 1);
  }, []);

  return (
    <MotionConfig reducedMotion={effectiveReducedMotion ? 'always' : 'user'}>
      <div className="relative flex h-dvh w-screen overflow-hidden bg-canvas text-ink">
        <motion.div
          initial={false}
          animate={
            workspaceRevealed
              ? { opacity: 1, scale: 1 }
              : { opacity: 0.01, scale: effectiveReducedMotion ? 1 : 0.965 }
          }
          transition={{
            duration: effectiveReducedMotion ? 0.12 : 0.65,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="flex h-full w-full overflow-hidden"
        >
          <Sidebar
            conversations={filteredConversations}
            activeId={activeId}
            selectedModel={settings.model}
            searchQuery={searchQuery}
            isOpenDesktop={isSidebarOpenDesktop}
            isOpenMobile={isSidebarOpenMobile}
            reducedMotion={effectiveReducedMotion}
            onSearchChange={setSearchQuery}
            onNewChat={handleNewChat}
            onSelectConversation={selectConversation}
            onRenameConversation={(id, title) => {
              renameConversation(id, title);
              notify('Conversa renomeada.');
            }}
            onDeleteConversation={(id) => {
              deleteConversation(id);
              notify('Conversa excluída.');
            }}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onCloseDesktop={() => setIsSidebarOpenDesktop(false)}
            onCloseMobile={() => setIsSidebarOpenMobile(false)}
          />

          <ChatWorkspace
            conversation={activeConversation}
            reasoningLevel={settings.reasoningLevel}
            isSidebarOpenDesktop={isSidebarOpenDesktop}
            isGenerating={isGenerating}
            streamingConversationId={streamingConversationId}
            streamingMessageId={streamingMessageId}
            hasReceivedFirstToken={hasReceivedFirstToken}
            lastDispatchStamp={lastDispatchStamp}
            reducedMotion={effectiveReducedMotion}
            focusComposerSignal={focusComposerSignal}
            onToggleSidebar={handleToggleSidebar}
            onNewChat={handleNewChat}
            onSelectReasoning={(reasoningLevel) => handleUpdateSettings({ reasoningLevel })}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onSendMessage={sendMessage}
            onStopGeneration={stopGeneration}
            onRetryMessage={retryFromMessage}
            onNotify={notify}
          />
        </motion.div>

        <SettingsModal
          isOpen={isSettingsOpen}
          selectedModel={settings.model}
          reducedMotion={effectiveReducedMotion}
          onClose={() => setIsSettingsOpen(false)}
          onSelectModel={(model) => {
            handleUpdateSettings({ model });
            notify(`Modelo alterado para ${model === 'dog-flash-sc-pro' ? 'dog-flash-sc pro' : 'dog-flash-sc'}.`);
          }}
        />

        <ToastStack toasts={toasts} reducedMotion={effectiveReducedMotion} />

        {showIntro && (
          <Suspense fallback={<div className="fixed inset-0 z-50 bg-[#0b0b0d]" />}>
            <CinematicIntro
              onRevealWorkspace={handleIntroReveal}
              onComplete={handleIntroComplete}
            />
          </Suspense>
        )}
      </div>
    </MotionConfig>
  );
}
