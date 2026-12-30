import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildConversationTitle,
  loadActiveConversationId,
  loadConversations,
  saveActiveConversationId,
  saveConversations,
} from '../services/storage';
import type { ChatMessage, Conversation } from '../types/chat';

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createMessage(
  role: ChatMessage['role'],
  content: string,
  extra?: Partial<ChatMessage>
): ChatMessage {
  return {
    id: generateId('msg'),
    role,
    content,
    createdAt: Date.now(),
    ...extra,
  };
}

export function useConversations() {
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeId, setActiveId] = useState<string | null>(() => {
    const loaded = loadConversations();
    const savedActive = loadActiveConversationId();
    if (savedActive && loaded.some((c) => c.id === savedActive)) {
      return savedActive;
    }
    return loaded[0]?.id ?? null;
  });
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveActiveConversationId(activeId);
  }, [activeId]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      if (conv.title.toLowerCase().includes(q)) return true;
      return conv.messages.some((m) => m.content.toLowerCase().includes(q));
    });
  }, [conversations, searchQuery]);

  const createConversation = useCallback((initialPrompt?: string): Conversation => {
    const now = Date.now();
    const newConv: Conversation = {
      id: generateId('conv'),
      title: initialPrompt ? buildConversationTitle(initialPrompt) : 'Nova conversa',
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    setConversations((prev) => [newConv, ...prev]);
    setActiveId(newConv.id);
    return newConv;
  }, []);

  const ensureActiveConversation = useCallback(
    (initialPrompt?: string): string => {
      if (activeId && conversations.some((c) => c.id === activeId)) {
        return activeId;
      }
      const created = createConversation(initialPrompt);
      return created.id;
    },
    [activeId, conversations, createConversation]
  );

  const selectConversation = useCallback((id: string) => {
    setActiveId(id);
  }, []);

  const renameConversation = useCallback((id: string, nextTitle: string) => {
    const cleaned = nextTitle.trim().slice(0, 80);
    if (!cleaned) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: cleaned, updatedAt: Date.now() } : c))
    );
  }, []);

  const deleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        setActiveId((current) => {
          if (current !== id) return current;
          return remaining[0]?.id ?? null;
        });
        return remaining;
      });
    },
    []
  );

  const clearAllConversations = useCallback(() => {
    setConversations([]);
    setActiveId(null);
  }, []);

  const appendMessage = useCallback(
    (conversationId: string, message: ChatMessage, autoTitleFromPrompt?: string) => {
      setConversations((prev) => {
        const next = prev.map((c) => {
          if (c.id !== conversationId) return c;
          const shouldAutoTitle =
            Boolean(autoTitleFromPrompt) &&
            c.messages.length === 0 &&
            (c.title === 'Nova conversa' || !c.title.trim());
          return {
            ...c,
            title: shouldAutoTitle ? buildConversationTitle(autoTitleFromPrompt!) : c.title,
            updatedAt: Date.now(),
            messages: [...c.messages, message],
          };
        });
        return next.sort((a, b) => b.updatedAt - a.updatedAt);
      });
    },
    []
  );

  const updateMessage = useCallback(
    (
      conversationId: string,
      messageId: string,
      updater: (current: ChatMessage) => ChatMessage
    ) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== conversationId) return c;
          return {
            ...c,
            updatedAt: Date.now(),
            messages: c.messages.map((m) => (m.id === messageId ? updater(m) : m)),
          };
        })
      );
    },
    []
  );

  const replaceMessagesFrom = useCallback(
    (conversationId: string, nextMessages: ChatMessage[]) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, updatedAt: Date.now(), messages: nextMessages }
            : c
        )
      );
    },
    []
  );

  const importConversations = useCallback((incoming: Conversation[]) => {
    if (incoming.length === 0) return;
    setConversations((prev) => {
      const existingIds = new Set(prev.map((c) => c.id));
      const merged = [...incoming.filter((c) => !existingIds.has(c.id)), ...prev];
      return merged.sort((a, b) => b.updatedAt - a.updatedAt);
    });
    setActiveId(incoming[0].id);
  }, []);

  return {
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
    clearAllConversations,
    appendMessage,
    updateMessage,
    replaceMessagesFrom,
    importConversations,
  };
}
