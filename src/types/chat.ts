export type MessageRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: number;
  model?: string;
  status?: 'streaming' | 'complete' | 'stopped' | 'error';
  errorMessage?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export type ThemeMode = 'dark' | 'light';

export type ResponsePresetId = 'balanced' | 'precise' | 'creative';

export type ModelAliasId = 'dog-flash-sc' | 'dog-flash-sc-pro';

export type ReasoningLevel = 'leve' | 'medio' | 'alto';

export interface DogSettings {
  theme: ThemeMode;
  reducedMotion: boolean;
  preset: ResponsePresetId;
  model: ModelAliasId;
  reasoningLevel: ReasoningLevel;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
}

export interface HealthStatus {
  ok: boolean;
  service: string;
  activeModel: string;
  provider: string;
  configured: boolean;
}

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'default' | 'error';
}
