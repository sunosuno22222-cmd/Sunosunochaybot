import { useCallback, useEffect, useRef, useState } from 'react';
import { ACTIVE_MODEL_ID } from '../config/models';
import { streamChatCompletion } from '../services/chatApi';
import type { ChatMessage, Conversation, DogSettings } from '../types/chat';
import { createMessage } from './useConversations';

interface UseChatStreamOptions {
  settings: DogSettings;
  activeConversation: Conversation | null;
  ensureActiveConversation: (initialPrompt?: string) => string;
  appendMessage: (conversationId: string, message: ChatMessage, autoTitleFromPrompt?: string) => void;
  updateMessage: (
    conversationId: string,
    messageId: string,
    updater: (current: ChatMessage) => ChatMessage
  ) => void;
  replaceMessagesFrom: (conversationId: string, nextMessages: ChatMessage[]) => void;
  onNotify: (message: string, tone?: 'default' | 'error') => void;
}

export function useChatStream({
  settings,
  activeConversation,
  ensureActiveConversation,
  appendMessage,
  updateMessage,
  replaceMessagesFrom,
  onNotify,
}: UseChatStreamOptions) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingConversationId, setStreamingConversationId] = useState<string | null>(null);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [hasReceivedFirstToken, setHasReceivedFirstToken] = useState(false);
  const [lastDispatchStamp, setLastDispatchStamp] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const activeStreamMetaRef = useRef<{ conversationId: string; messageId: string } | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const stopGeneration = useCallback(() => {
    const controller = abortRef.current;
    const meta = activeStreamMetaRef.current;
    if (!controller) return;
    controller.abort();
    abortRef.current = null;
    if (meta) {
      updateMessage(meta.conversationId, meta.messageId, (msg) => ({
        ...msg,
        status: msg.content.trim().length > 0 ? 'stopped' : 'error',
        errorMessage:
          msg.content.trim().length > 0 ? undefined : 'Geração interrompida antes da resposta.',
      }));
    }
    activeStreamMetaRef.current = null;
    setIsGenerating(false);
    setStreamingConversationId(null);
    setStreamingMessageId(null);
    setHasReceivedFirstToken(false);
    onNotify('Geração interrompida.');
  }, [onNotify, updateMessage]);

  const runStream = useCallback(
    async (conversationId: string, contextMessages: ChatMessage[]) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }

      const assistantMsg = createMessage('assistant', '', {
        model: settings.model || ACTIVE_MODEL_ID,
        status: 'streaming',
      });

      appendMessage(conversationId, assistantMsg);

      const controller = new AbortController();
      abortRef.current = controller;
      activeStreamMetaRef.current = { conversationId, messageId: assistantMsg.id };

      setIsGenerating(true);
      setStreamingConversationId(conversationId);
      setStreamingMessageId(assistantMsg.id);
      setHasReceivedFirstToken(false);

      let firstChunkSeen = false;

      await streamChatCompletion(contextMessages, settings, controller.signal, {
        onMeta: (model) => {
          updateMessage(conversationId, assistantMsg.id, (msg) => ({ ...msg, model }));
        },
        onDelta: (chunk) => {
          if (!firstChunkSeen) {
            firstChunkSeen = true;
            setHasReceivedFirstToken(true);
          }
          updateMessage(conversationId, assistantMsg.id, (msg) => ({
            ...msg,
            content: msg.content + chunk,
            status: 'streaming',
          }));
        },
        onDone: () => {
          updateMessage(conversationId, assistantMsg.id, (msg) => ({
            ...msg,
            status: 'complete',
          }));
          if (abortRef.current === controller) {
            abortRef.current = null;
            activeStreamMetaRef.current = null;
            setIsGenerating(false);
            setStreamingConversationId(null);
            setStreamingMessageId(null);
            setHasReceivedFirstToken(false);
          }
        },
        onError: (errorMessage) => {
          updateMessage(conversationId, assistantMsg.id, (msg) => ({
            ...msg,
            status: 'error',
            errorMessage,
          }));
          if (abortRef.current === controller) {
            abortRef.current = null;
            activeStreamMetaRef.current = null;
            setIsGenerating(false);
            setStreamingConversationId(null);
            setStreamingMessageId(null);
            setHasReceivedFirstToken(false);
          }
          onNotify(errorMessage, 'error');
        },
      });
    },
    [appendMessage, onNotify, settings, updateMessage]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isGenerating) return;

      const conversationId = ensureActiveConversation(text);
      const userMsg = createMessage('user', text, { status: 'complete' });
      const priorMessages =
        activeConversation && activeConversation.id === conversationId
          ? activeConversation.messages
          : [];

      setLastDispatchStamp(Date.now());
      appendMessage(conversationId, userMsg, text);

      await runStream(conversationId, [...priorMessages, userMsg]);
    },
    [activeConversation, appendMessage, ensureActiveConversation, isGenerating, runStream]
  );

  const retryFromMessage = useCallback(
    async (targetMessageId: string) => {
      if (!activeConversation || isGenerating) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === targetMessageId);
      if (idx === -1) return;

      const target = activeConversation.messages[idx];
      let contextMessages: ChatMessage[];

      if (target.role === 'assistant') {
        contextMessages = activeConversation.messages.slice(0, idx);
      } else {
        contextMessages = activeConversation.messages.slice(0, idx + 1);
      }

      if (contextMessages.length === 0 || !contextMessages.some((m) => m.role === 'user')) {
        return;
      }

      replaceMessagesFrom(activeConversation.id, contextMessages);
      setLastDispatchStamp(Date.now());
      await runStream(activeConversation.id, contextMessages);
    },
    [activeConversation, isGenerating, replaceMessagesFrom, runStream]
  );

  return {
    isGenerating,
    streamingConversationId,
    streamingMessageId,
    hasReceivedFirstToken,
    lastDispatchStamp,
    sendMessage,
    stopGeneration,
    retryFromMessage,
  };
}
