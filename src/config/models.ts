import type { DogSettings, ModelAliasId, ReasoningLevel, ResponsePresetId } from '../types/chat';

export const ACTIVE_MODEL_ID: ModelAliasId = 'dog-flash-sc';

export interface ModelOption {
  id: ModelAliasId;
  label: string;
  description: string;
}

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'dog-flash-sc',
    label: 'dog-flash-sc',
    description: 'Respostas rápidas para o dia a dia',
  },
  {
    id: 'dog-flash-sc-pro',
    label: 'dog-flash-sc pro',
    description: 'Maior profundidade e raciocínio',
  },
];

export interface ReasoningOption {
  id: ReasoningLevel;
  label: string;
  index: number;
}

export const REASONING_OPTIONS: ReasoningOption[] = [
  { id: 'leve', label: 'Leve', index: 0 },
  { id: 'medio', label: 'Médio', index: 1 },
  { id: 'alto', label: 'Alto', index: 2 },
];

export function getReasoningLabel(level: ReasoningLevel): string {
  return REASONING_OPTIONS.find((item) => item.id === level)?.label || 'Alto';
}

export interface ResponsePreset {
  id: ResponsePresetId;
  label: string;
  description: string;
  temperature: number;
  maxTokens: number;
}

export const RESPONSE_PRESETS: ResponsePreset[] = [
  {
    id: 'precise',
    label: 'Preciso',
    description: 'Respostas objetivas, analíticas e consistentes.',
    temperature: 0.25,
    maxTokens: 2048,
  },
  {
    id: 'balanced',
    label: 'Equilibrado',
    description: 'Clareza técnica com fluidez natural para o dia a dia.',
    temperature: 0.65,
    maxTokens: 2560,
  },
  {
    id: 'creative',
    label: 'Criativo',
    description: 'Exploração ampla de ideias, síntese e escrita autoral.',
    temperature: 1.0,
    maxTokens: 3072,
  },
];

export const DEFAULT_SETTINGS: DogSettings = {
  theme: 'dark',
  reducedMotion: false,
  preset: 'balanced',
  model: 'dog-flash-sc',
  reasoningLevel: 'alto',
  temperature: 0.65,
  maxTokens: 2560,
  systemPrompt: '',
};

export function getGreetingByHour(hour: number = new Date().getHours()): string {
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}
