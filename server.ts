import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_REQUEST_TIMEOUT_MS = 90_000;

const MAX_MESSAGES = 60;
const MAX_MESSAGE_CHARS = 24_000;
const MAX_TOTAL_CHARS = 120_000;
const MAX_SYSTEM_PROMPT_CHARS = 2_000;

type AllowedRole = 'user' | 'assistant' | 'system';

interface IncomingMessage {
  role: AllowedRole;
  content: string;
}

interface ModelMappingEntry {
  alias: string;
  label: string;
  provider: string;
  targetModel: string;
  fallbackModels: string[];
}

const DEFAULT_GROQ_FLASH_MODEL =
  (process.env.GROQ_MODEL_DOG_FLASH_SC || process.env.GROQ_MODEL || '').trim() ||
  'openai/gpt-oss-20b';

const DEFAULT_GROQ_PRO_MODEL =
  (process.env.GROQ_MODEL_DOG_FLASH_PRO || '').trim() || 'openai/gpt-oss-120b';

const MODEL_MAP: Record<string, ModelMappingEntry> = {
  'dog-flash-sc': {
    alias: 'dog-flash-sc',
    label: 'dog-flash-sc',
    provider: 'Groq API',
    targetModel: DEFAULT_GROQ_FLASH_MODEL,
    fallbackModels: ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
  },
  'dog-flash-sc-pro': {
    alias: 'dog-flash-sc-pro',
    label: 'dog-flash-sc pro',
    provider: 'Groq API',
    targetModel: DEFAULT_GROQ_PRO_MODEL,
    fallbackModels: ['openai/gpt-oss-20b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
  },
};

const DEFAULT_SYSTEM_PROMPT = [
  'Você é a DOG AI, executando sobre o modelo dog-flash-sc.',
  'Responda sempre no mesmo idioma do usuário (português do Brasil por padrão), com clareza, precisão técnica e tom profissional, direto e natural.',
  'Use Markdown bem estruturado e blocos de código com especificação de linguagem quando apropriado.',
  'Não invente métricas de sistema, status fictícios ou informações falsas.',
].join(' ');

// Simple in-memory rate limit per IP to protect the Groq API quota.
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 40;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(clientKey);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(clientKey, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  existing.count += 1;
  return true;
}

function getGroqKey(): string {
  return (process.env.GROQ_API_KEY || '').trim();
}

function isAllowedRole(value: unknown): value is AllowedRole {
  return value === 'user' || value === 'assistant' || value === 'system';
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function sendSse(res: Response, payload: Record<string, unknown>): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function sanitizeMessages(rawMessages: unknown, userSystemPrompt?: string): {
  messages?: IncomingMessage[];
  error?: string;
} {
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return { error: 'Envie ao menos uma mensagem válida.' };
  }

  if (rawMessages.length > MAX_MESSAGES) {
    return { error: `A conversa excedeu o limite de ${MAX_MESSAGES} mensagens enviadas no contexto.` };
  }

  const cleaned: IncomingMessage[] = [];
  let totalChars = 0;

  const trimmedSystem = (userSystemPrompt || '').trim().slice(0, MAX_SYSTEM_PROMPT_CHARS);
  const combinedSystem = trimmedSystem
    ? `${DEFAULT_SYSTEM_PROMPT}\n\nInstruções adicionais do usuário:\n${trimmedSystem}`
    : DEFAULT_SYSTEM_PROMPT;

  cleaned.push({ role: 'system', content: combinedSystem });
  totalChars += combinedSystem.length;

  for (const item of rawMessages) {
    if (!item || typeof item !== 'object') {
      return { error: 'Formato de mensagem inválido.' };
    }
    const candidate = item as { role?: unknown; content?: unknown };
    if (!isAllowedRole(candidate.role) || candidate.role === 'system') {
      continue;
    }
    if (typeof candidate.content !== 'string') {
      return { error: 'Conteúdo da mensagem deve ser texto.' };
    }
    const text = candidate.content.trim();
    if (!text) continue;
    if (text.length > MAX_MESSAGE_CHARS) {
      return { error: `Uma mensagem excede o limite de ${MAX_MESSAGE_CHARS} caracteres.` };
    }
    totalChars += text.length;
    if (totalChars > MAX_TOTAL_CHARS) {
      continue;
    }
    cleaned.push({ role: candidate.role, content: text });
  }

  const hasUserMessage = cleaned.some((m) => m.role === 'user');
  if (!hasUserMessage) {
    return { error: 'Nenhuma mensagem do usuário foi encontrada.' };
  }

  return { messages: cleaned };
}

type ReasoningEffort = 'low' | 'medium' | 'high';

function mapReasoningEffort(level: unknown): ReasoningEffort {
  if (level === 'leve') return 'low';
  if (level === 'medio') return 'medium';
  return 'high';
}

async function callGroqStream(params: {
  apiKey: string;
  groqModel: string;
  messages: IncomingMessage[];
  temperature: number;
  maxTokens: number;
  reasoningEffort?: ReasoningEffort;
  signal: AbortSignal;
}): Promise<globalThis.Response> {
  const payload: Record<string, unknown> = {
    model: params.groqModel,
    messages: params.messages,
    temperature: params.temperature,
    max_tokens: params.maxTokens,
    stream: true,
  };
  if (params.reasoningEffort && params.groqModel.startsWith('openai/gpt-oss')) {
    payload.reasoning_effort = params.reasoningEffort;
  }

  return fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(payload),
    signal: params.signal,
  });
}

function mapGroqHttpError(status: number, rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (status === 401 || lower.includes('invalid api key') || lower.includes('authentication')) {
    return 'A chave da API da Groq configurada no servidor é inválida ou expirou.';
  }
  if (status === 429 || lower.includes('rate limit')) {
    return 'Limite de requisições da Groq atingido temporariamente. Aguarde alguns instantes e tente novamente.';
  }
  if (status === 404 || lower.includes('model_not_found') || lower.includes('does not exist')) {
    return 'O modelo mapeado para dog-flash-sc não está disponível nesta conta da Groq.';
  }
  if (status === 400 && lower.includes('context_length')) {
    return 'O histórico da conversa ultrapassou a janela de contexto suportada. Inicie uma nova conversa ou reduza o texto.';
  }
  return 'A API da Groq não conseguiu concluir esta solicitação no momento.';
}

async function createServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const groqConfigured = getGroqKey().length > 0;
    const entry = MODEL_MAP['dog-flash-sc'];
    res.json({
      ok: true,
      service: 'DOG AI',
      activeModel: entry.alias,
      provider: entry.provider,
      configured: groqConfigured,
    });
  });

  app.get('/api/config', (_req: Request, res: Response) => {
    const models = Object.values(MODEL_MAP).map(({ alias, label, provider }) => ({
      id: alias,
      label,
      provider,
    }));
    res.json({
      defaultModel: 'dog-flash-sc',
      models,
      groqConfigured: getGroqKey().length > 0,
    });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Muitas mensagens enviadas em sequência. Aguarde um minuto e tente novamente.',
      });
      return;
    }

    const apiKey = getGroqKey();
    if (!apiKey) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error:
          'A chave GROQ_API_KEY ainda não foi configurada no servidor. Defina a variável de ambiente GROQ_API_KEY no painel de segredos do ambiente para ativar o modelo dog-flash-sc.',
      });
      return;
    }

    const body = (req.body || {}) as {
      model?: unknown;
      reasoningLevel?: unknown;
      messages?: unknown;
      temperature?: unknown;
      maxTokens?: unknown;
      systemPrompt?: unknown;
    };

    const requestedAlias = typeof body.model === 'string' ? body.model.trim() : 'dog-flash-sc';
    const mapping = Object.prototype.hasOwnProperty.call(MODEL_MAP, requestedAlias)
      ? MODEL_MAP[requestedAlias]
      : null;

    if (!mapping) {
      res.status(400).json({ error: 'Modelo solicitado não reconhecido pelo servidor.' });
      return;
    }

    const reasoningEffort = mapReasoningEffort(body.reasoningLevel);
    const defaultTempByReasoning =
      reasoningEffort === 'low' ? 0.45 : reasoningEffort === 'medium' ? 0.65 : 0.75;
    const temperature = clampNumber(body.temperature, defaultTempByReasoning, 0, 1.5);
    const maxTokens = Math.round(clampNumber(body.maxTokens, 2560, 128, 8192));
    const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : undefined;

    const validation = sanitizeMessages(body.messages, systemPrompt);
    if (!validation.messages) {
      res.status(400).json({ error: validation.error || 'Solicitação inválida.' });
      return;
    }

    const abortController = new AbortController();
    const timeoutId = setTimeout(() => abortController.abort('timeout'), GROQ_REQUEST_TIMEOUT_MS);

    let clientDisconnected = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
        abortController.abort('client_disconnected');
      }
    });

    try {
      let upstream = await callGroqStream({
        apiKey,
        groqModel: mapping.targetModel,
        messages: validation.messages,
        temperature,
        maxTokens,
        reasoningEffort,
        signal: abortController.signal,
      });

      // If the upstream rejects reasoning_effort on a model variant, retry cleanly without it.
      if (!upstream.ok && upstream.status === 400) {
        const probeText = await upstream.clone().text().catch(() => '');
        if (probeText.toLowerCase().includes('reasoning_effort')) {
          upstream = await callGroqStream({
            apiKey,
            groqModel: mapping.targetModel,
            messages: validation.messages,
            temperature,
            maxTokens,
            signal: abortController.signal,
          });
        }
      }

      // If the primary mapped Groq model is decommissioned or unavailable, try the configured fallback chain.
      if (!upstream.ok && (upstream.status === 404 || upstream.status === 400)) {
        const probeText = await upstream.clone().text().catch(() => '');
        const lowerProbe = probeText.toLowerCase();
        const isModelIssue =
          lowerProbe.includes('model_not_found') ||
          lowerProbe.includes('decommissioned') ||
          lowerProbe.includes('does not exist') ||
          lowerProbe.includes('access to model');

        if (isModelIssue) {
          for (const fallbackId of mapping.fallbackModels) {
            if (fallbackId === mapping.targetModel || clientDisconnected) continue;
            const retryUpstream = await callGroqStream({
              apiKey,
              groqModel: fallbackId,
              messages: validation.messages,
              temperature,
              maxTokens,
              reasoningEffort,
              signal: abortController.signal,
            });
            upstream = retryUpstream;
            if (upstream.ok) break;
          }
        }
      }

      if (!upstream.ok) {
        const errPayload = (await upstream.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        const detail = typeof errPayload?.error?.message === 'string' ? errPayload.error.message : '';
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          error: mapGroqHttpError(upstream.status, detail),
        });
        return;
      }

      if (!upstream.body) {
        res.status(502).json({ error: 'Resposta vazia recebida da API da Groq.' });
        return;
      }

      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      sendSse(res, { type: 'meta', model: mapping.alias });

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let finishReason: string | null = null;
      let emittedAny = false;

      while (true) {
        if (clientDisconnected) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || !line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (!dataStr) continue;
          if (dataStr === '[DONE]') {
            continue;
          }

          try {
            const parsed = JSON.parse(dataStr) as {
              choices?: Array<{
                delta?: { content?: string };
                finish_reason?: string | null;
              }>;
              error?: { message?: string };
            };

            if (parsed.error?.message) {
              sendSse(res, {
                type: 'error',
                error: mapGroqHttpError(502, parsed.error.message),
              });
              break;
            }

            const choice = parsed.choices?.[0];
            if (choice?.delta?.content) {
              emittedAny = true;
              sendSse(res, { type: 'delta', content: choice.delta.content });
            }
            if (choice?.finish_reason) {
              finishReason = choice.finish_reason;
            }
          } catch {
            // Skip malformed partial keep-alive chunks.
          }
        }
      }

      if (!clientDisconnected) {
        if (!emittedAny) {
          sendSse(res, {
            type: 'error',
            error: 'O modelo não retornou conteúdo para esta mensagem. Tente novamente.',
          });
        } else {
          sendSse(res, { type: 'done', finishReason: finishReason || 'stop' });
        }
        res.end();
      }
    } catch (error) {
      if (clientDisconnected) {
        return;
      }

      const isTimeout =
        abortController.signal.reason === 'timeout' ||
        (error instanceof Error && error.name === 'AbortError');

      const message = isTimeout
        ? 'A resposta da Groq excedeu o tempo limite. Tente novamente.'
        : 'Não foi possível estabelecer conexão com a API da Groq no momento.';

      if (!res.headersSent) {
        res.status(isTimeout ? 504 : 502).json({ error: message });
      } else {
        sendSse(res, { type: 'error', error: message });
        res.end();
      }
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // Catch unknown API routes cleanly.
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint não encontrado.' });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexPath = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexPath) && indexPath.startsWith(distDir + path.sep)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DOG AI server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start DOG AI server:', err);
  process.exit(1);
});
