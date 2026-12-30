import { DEFAULT_SETTINGS } from '../config/models';
import type { ChatMessage, Conversation, DogSettings } from '../types/chat';

const CONVERSATIONS_KEY = 'dog_ai_conversations_v1';
const SETTINGS_KEY = 'dog_ai_settings_v1';
const ACTIVE_ID_KEY = 'dog_ai_active_conversation_v1';
const INTRO_SEEN_KEY = 'dog_ai_intro_seen_session_v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeMessage(raw: unknown): ChatMessage | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.content !== 'string') return null;
  if (raw.role !== 'user' && raw.role !== 'assistant') return null;
  return {
    id: raw.id,
    role: raw.role,
    content: raw.content,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    model: typeof raw.model === 'string' ? raw.model : undefined,
    status: raw.status === 'streaming' ? 'stopped' : (raw.status as ChatMessage['status']),
    errorMessage: typeof raw.errorMessage === 'string' ? raw.errorMessage : undefined,
  };
}

export function sanitizeConversationList(raw: unknown): Conversation[] {
  if (!Array.isArray(raw)) return [];
  const result: Conversation[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== 'string' || typeof item.title !== 'string') continue;
    const rawMessages = Array.isArray(item.messages) ? item.messages : [];
    const messages = rawMessages
      .map(sanitizeMessage)
      .filter((m): m is ChatMessage => m !== null);
    result.push({
      id: item.id,
      title: item.title.trim() || 'Nova conversa',
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      messages,
    });
  }
  return result.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadConversations(): Conversation[] {
  try {
    const raw = window.localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    return sanitizeConversationList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveConversations(list: Conversation[]): void {
  try {
    window.localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(list));
  } catch {
    // Storage quota or privacy mode fallback.
  }
}

export function loadActiveConversationId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_ID_KEY);
  } catch {
    return null;
  }
}

export function saveActiveConversationId(id: string | null): void {
  try {
    if (id) window.localStorage.setItem(ACTIVE_ID_KEY, id);
    else window.localStorage.removeItem(ACTIVE_ID_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function loadSettings(): DogSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<DogSettings>;
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      reducedMotion: Boolean(parsed.reducedMotion),
      preset:
        parsed.preset === 'precise' || parsed.preset === 'creative' ? parsed.preset : 'balanced',
      model: parsed.model === 'dog-flash-sc-pro' ? 'dog-flash-sc-pro' : 'dog-flash-sc',
      reasoningLevel:
        parsed.reasoningLevel === 'leve' ||
        parsed.reasoningLevel === 'medio' ||
        parsed.reasoningLevel === 'alto'
          ? parsed.reasoningLevel
          : 'alto',
      temperature:
        typeof parsed.temperature === 'number' && Number.isFinite(parsed.temperature)
          ? Math.min(1.5, Math.max(0, parsed.temperature))
          : DEFAULT_SETTINGS.temperature,
      maxTokens:
        typeof parsed.maxTokens === 'number' && Number.isFinite(parsed.maxTokens)
          ? Math.min(8192, Math.max(128, Math.round(parsed.maxTokens)))
          : DEFAULT_SETTINGS.maxTokens,
      systemPrompt:
        typeof parsed.systemPrompt === 'string'
          ? parsed.systemPrompt.slice(0, 2000)
          : DEFAULT_SETTINGS.systemPrompt,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: DogSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors.
  }
}

export function hasSeenIntroInSession(): boolean {
  try {
    return window.sessionStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markIntroSeenInSession(): void {
  try {
    window.sessionStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // Ignore storage errors.
  }
}

export function buildConversationTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Nova conversa';
  if (cleaned.length <= 44) return cleaned;
  return `${cleaned.slice(0, 44).trimEnd()}…`;
}

export function exportConversationsJson(conversations: Conversation[]): void {
  const blob = new Blob([JSON.stringify({ app: 'DOG AI', exportedAt: new Date().toISOString(), conversations }, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `dog-ai-historico-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
