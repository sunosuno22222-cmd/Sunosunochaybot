import { ACTIVE_MODEL_ID } from '../config/models';
import type { ChatMessage, DogSettings, HealthStatus } from '../types/chat';

export interface StreamCallbacks {
  onMeta?: (model: string) => void;
  onDelta: (chunk: string) => void;
  onDone: (finishReason: string) => void;
  onError: (message: string, code?: string) => void;
}

export async function fetchServerHealth(signal?: AbortSignal): Promise<HealthStatus> {
  const response = await fetch('/api/health', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) {
    throw new Error('Não foi possível consultar o servidor.');
  }
  return (await response.json()) as HealthStatus;
}

export async function streamChatCompletion(
  history: ChatMessage[],
  settings: DogSettings,
  signal: AbortSignal,
  callbacks: StreamCallbacks
): Promise<void> {
  const payloadMessages = history
    .filter((msg) => msg.content.trim().length > 0 && msg.status !== 'error')
    .map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        model: settings.model || ACTIVE_MODEL_ID,
        reasoningLevel: settings.reasoningLevel || 'alto',
        messages: payloadMessages,
        temperature: settings.temperature,
        maxTokens: settings.maxTokens,
        systemPrompt: settings.systemPrompt,
      }),
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return;
    }
    callbacks.onError('Falha de rede ao conectar com o servidor da DOG AI.');
    return;
  }

  if (!response.ok) {
    let errorMessage = 'Não foi possível gerar uma resposta agora.';
    let errorCode: string | undefined;
    try {
      const data = (await response.json()) as { error?: string; code?: string };
      if (typeof data?.error === 'string' && data.error.trim()) {
        errorMessage = data.error;
      }
      if (typeof data?.code === 'string') {
        errorCode = data.code;
      }
    } catch {
      // Ignore parse failures and keep clean fallback message.
    }
    callbacks.onError(errorMessage, errorCode);
    return;
  }

  if (!response.body) {
    callbacks.onError('O servidor não retornou um fluxo de dados válido.');
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let receivedDone = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const lines = block.split(/\r?\n/);
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const event = JSON.parse(jsonStr) as {
              type: 'meta' | 'delta' | 'done' | 'error';
              model?: string;
              content?: string;
              finishReason?: string;
              error?: string;
            };

            if (event.type === 'meta' && event.model) {
              callbacks.onMeta?.(event.model);
            } else if (event.type === 'delta' && typeof event.content === 'string') {
              callbacks.onDelta(event.content);
            } else if (event.type === 'done') {
              receivedDone = true;
              callbacks.onDone(event.finishReason || 'stop');
            } else if (event.type === 'error') {
              receivedDone = true;
              callbacks.onError(event.error || 'Erro durante a transmissão da resposta.');
            }
          } catch {
            // Skip malformed chunks without breaking active stream.
          }
        }
      }
    }

    if (!receivedDone && !signal.aborted) {
      callbacks.onDone('stop');
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return;
    }
    callbacks.onError('A conexão foi interrompida antes da conclusão da resposta.');
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Already released.
    }
  }
}
