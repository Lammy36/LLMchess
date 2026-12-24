import express from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  classifyProviderError,
  isBlockedHostname,
  modelLikelySupportsEffort,
  validateBaseUrl,
  validateMaxOutputTokens,
} from './src/game/validation';
import type { ApiErrorState, ModelOption, ReasoningEffort } from './src/game/types';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODELS_TIMEOUT_MS = 15_000;
const MOVE_TIMEOUT_MS = 60_000;
const MAX_API_KEY_LENGTH = 512;
const MAX_MODEL_LENGTH = 160;
const MAX_FEN_LENGTH = 120;
const FEN_PATTERN = /^[pnbrqkPNBRQK1-8/]+\s+[wb]\s+[KQkq\-]+\s+[a-h1-8\-]+(\s+\d+\s+\d+)?$/;
const ALLOWED_EFFORTS = new Set<ReasoningEffort>(['auto', 'none', 'low', 'medium', 'high', 'xhigh', 'max']);

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

function validateApiKeyHeader(rawKey: unknown): { ok: true; key: string } {
  if (typeof rawKey !== 'string') {
    return { ok: true, key: '' };
  }
  const trimmed = rawKey.trim();
  if (trimmed.length > MAX_API_KEY_LENGTH || hasControlChars(trimmed)) {
    return { ok: true, key: '' };
  }
  return { ok: true, key: trimmed };
}

function buildUpstreamHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  const trimmed = apiKey.trim();
  if (trimmed && trimmed !== '0000000000' && trimmed !== 'free') {
    headers['Authorization'] = `Bearer ${trimmed}`;
  }
  return headers;
}

interface RateBucket {
  timestamps: number[];
}

function createSlidingWindowLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, RateBucket>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = (req.headers['x-forwarded-for']?.toString().split(',')[0] || req.socket.remoteAddress || 'unknown').trim();
    const now = Date.now();
    const bucket = buckets.get(ip) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);
    if (bucket.timestamps.length >= maxRequests) {
      res.status(429).json({
        error: {
          code: 'rate_limit',
          message: 'Too many requests. Wait a moment and try again.',
          status: 429,
        } satisfies ApiErrorState,
      });
      return;
    }
    bucket.timestamps.push(now);
    buckets.set(ip, bucket);
    // Keep memory bounded if many distinct IPs appear
    if (buckets.size > 1000) {
      for (const [k, v] of buckets.entries()) {
        if (v.timestamps.every((ts) => now - ts >= windowMs)) buckets.delete(k);
      }
    }
    next();
  };
}

function getAllowedRequestHosts(req: express.Request): Set<string> {
  const allowed = new Set<string>();
  const addHost = (raw: unknown) => {
    if (typeof raw !== 'string') return;
    for (const part of raw.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) allowed.add(cleaned);
    }
  };

  addHost(req.headers.host);
  addHost(req.headers['x-forwarded-host']);

  if (process.env.APP_URL) {
    try {
      allowed.add(new URL(process.env.APP_URL).host.toLowerCase());
    } catch {
      // Ignore malformed APP_URL
    }
  }
  return allowed;
}

function enforceSameOriginIfPresent(req: express.Request, res: express.Response, next: express.NextFunction) {
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || !origin.trim()) {
    next();
    return;
  }

  // Browsers forbid JavaScript from spoofing Sec-Fetch-Site.
  // Behind reverse proxies that rewrite Host and drop X-Forwarded-Host, this reliably identifies same-origin calls.
  if (req.headers['sec-fetch-site'] === 'same-origin') {
    next();
    return;
  }

  const allowedHosts = getAllowedRequestHosts(req);
  if (allowedHosts.size === 0) {
    next();
    return;
  }

  try {
    const parsedOrigin = new URL(origin);
    if (!allowedHosts.has(parsedOrigin.host.toLowerCase())) {
      res.status(403).json({
        error: {
          code: 'forbidden',
          message: 'Cross-origin requests are not allowed.',
          status: 403,
        } satisfies ApiErrorState,
      });
      return;
    }
  } catch {
    res.status(403).json({
      error: {
        code: 'forbidden',
        message: 'Invalid request origin.',
        status: 403,
      } satisfies ApiErrorState,
    });
    return;
  }
  next();
}

function isPrivateIpAddress(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 0) return true;
  if (version === 4) {
    return isBlockedHostname(ip);
  }
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice(7);
    if (net.isIP(mapped) === 4) return isBlockedHostname(mapped);
  }
  return false;
}

async function validateAndResolveBaseUrl(rawBaseUrl: unknown): Promise<
  { ok: true; url: string } | { ok: false; error: ApiErrorState }
> {
  if (typeof rawBaseUrl !== 'string') {
    return {
      ok: false,
      error: {
        code: 'invalid_url',
        message: 'Enter a valid Base URL (for example, https://api.openai.com/v1).',
      },
    };
  }

  const check = validateBaseUrl(rawBaseUrl);
  if (!check.ok) {
    return {
      ok: false,
      error: { code: 'invalid_url', message: check.message },
    };
  }

  const parsed = new URL(check.url);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');

  // Resolve DNS to prevent hostnames pointing at loopback, private, or link-local metadata IPs.
  if (net.isIP(hostname) === 0) {
    try {
      const addresses = await dns.lookup(hostname, { all: true });
      if (!addresses.length || addresses.some((entry) => isPrivateIpAddress(entry.address))) {
        return {
          ok: false,
          error: {
            code: 'invalid_url',
            message: 'This Base URL resolves to a private or restricted network address. Use a public HTTPS API endpoint.',
          },
        };
      }
    } catch {
      return {
        ok: false,
        error: {
          code: 'network',
          message: `Could not resolve host "${hostname}". Check the Base URL spelling and try again.`,
        },
      };
    }
  } else if (isPrivateIpAddress(hostname)) {
    return {
      ok: false,
      error: {
        code: 'invalid_url',
        message: 'Private, local, and internal network URLs are not reachable from this server.',
      },
    };
  }

  return { ok: true, url: check.url };
}

function extractProviderErrorMessage(bodyText: string): string | undefined {
  if (!bodyText) return undefined;
  try {
    const parsed = JSON.parse(bodyText);
    if (typeof parsed?.error?.message === 'string') return parsed.error.message;
    if (typeof parsed?.error === 'string') return parsed.error;
    if (typeof parsed?.message === 'string') return parsed.message;
    if (typeof parsed?.detail === 'string') return parsed.detail;
  } catch {
    const compact = bodyText.replace(/\s+/g, ' ').trim();
    if (compact.length > 0 && !compact.startsWith('<')) {
      return compact.slice(0, 160);
    }
  }
  return undefined;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      redirect: 'error',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function normalizeModelList(payload: unknown): ModelOption[] {
  const items: unknown[] = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown[] })?.data)
      ? (payload as { data: unknown[] }).data
      : Array.isArray((payload as { models?: unknown[] })?.models)
        ? (payload as { models: unknown[] }).models
        : [];

  const seen = new Set<string>();
  const models: ModelOption[] = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as { id?: unknown; name?: unknown; owned_by?: unknown };
    const id = typeof obj.id === 'string'
      ? obj.id.trim()
      : typeof obj.name === 'string'
        ? obj.name.trim()
        : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const ownedBy = typeof obj.owned_by === 'string' ? obj.owned_by : undefined;
    models.push({
      id,
      label: typeof obj.name === 'string' && obj.name.trim() && obj.name.trim() !== id
        ? `${obj.name.trim()} (${id})`
        : id,
      ownedBy,
      supportsEffort: modelLikelySupportsEffort(id),
    });
  }

  models.sort((a, b) => a.id.localeCompare(b.id));
  return models;
}

function extractThoughtsFromMessage(msg: Record<string, unknown> | undefined): string[] {
  const parts: string[] = [];
  if (!msg) return parts;

  if (typeof msg.reasoning_content === 'string' && msg.reasoning_content.trim()) {
    parts.push(msg.reasoning_content.trim());
  }
  if (typeof msg.reasoning === 'string' && msg.reasoning.trim()) {
    parts.push(msg.reasoning.trim());
  }
  if (Array.isArray(msg.reasoning_details)) {
    for (const detail of msg.reasoning_details) {
      if (!detail || typeof detail !== 'object') continue;
      const obj = detail as { text?: unknown; summary?: unknown; content?: unknown };
      if (typeof obj.text === 'string' && obj.text.trim()) parts.push(obj.text.trim());
      else if (typeof obj.summary === 'string' && obj.summary.trim()) parts.push(obj.summary.trim());
      else if (typeof obj.content === 'string' && obj.content.trim()) parts.push(obj.content.trim());
    }
  }
  return parts;
}

function extractInlineThinkTags(raw: string): { cleaned: string; thoughts: string[] } {
  const thoughts: string[] = [];
  const cleaned = raw
    .replace(/<(think|thought|reasoning)>([\s\S]*?)<\/\1>/gi, (_match, _tag, body: string) => {
      const t = body.trim();
      if (t) thoughts.push(t);
      return ' ';
    })
    .trim();
  return { cleaned, thoughts };
}

function extractCompletionMoveAndThoughts(payload: unknown): { rawMove: string; thoughts: string | null } {
  const choice = (
    payload as {
      choices?: Array<{ message?: Record<string, unknown> }>;
    }
  )?.choices?.[0];
  const msg = choice?.message;

  const thoughtChunks = extractThoughtsFromMessage(msg);
  let textContent = '';

  if (typeof msg?.content === 'string' && msg.content.trim()) {
    textContent = msg.content.trim();
  } else if (Array.isArray(msg?.content)) {
    const joinedParts: string[] = [];
    for (const part of msg.content) {
      if (typeof part === 'string') {
        joinedParts.push(part);
      } else if (part && typeof part === 'object') {
        const obj = part as { type?: unknown; text?: unknown; thinking?: unknown };
        if (typeof obj.thinking === 'string' && obj.thinking.trim()) {
          thoughtChunks.push(obj.thinking.trim());
        } else if (obj.type === 'reasoning' && typeof obj.text === 'string' && obj.text.trim()) {
          thoughtChunks.push(obj.text.trim());
        } else if (typeof obj.text === 'string') {
          joinedParts.push(obj.text);
        }
      }
    }
    textContent = joinedParts.join(' ').trim();
  } else if (typeof msg?.text === 'string' && msg.text.trim()) {
    textContent = msg.text.trim();
  }

  let rawMove = '';
  if (textContent) {
    const extracted = extractInlineThinkTags(textContent);
    if (extracted.thoughts.length > 0) {
      thoughtChunks.push(...extracted.thoughts);
    }
    rawMove = extracted.cleaned;
  }

  if (!rawMove && thoughtChunks.length > 0) {
    const lastTrace = thoughtChunks[thoughtChunks.length - 1];
    const lines = lastTrace.split(/\r?\n/).filter(Boolean);
    rawMove = lines[lines.length - 1] || '';
  }

  const dedupedThoughts: string[] = [];
  const seen = new Set<string>();
  for (const chunk of thoughtChunks) {
    if (!chunk || seen.has(chunk)) continue;
    seen.add(chunk);
    dedupedThoughts.push(chunk);
  }

  const combinedThoughts = dedupedThoughts.length > 0 ? dedupedThoughts.join('\n\n').slice(0, 20_000) : null;
  return { rawMove, thoughts: combinedThoughts };
}

function formatMoveHistoryForPrompt(history: unknown): string {
  if (!Array.isArray(history) || history.length === 0) return '';
  const sanitized = history
    .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
    .slice(-120)
    .map((m) => m.trim().slice(0, 16));

  const pairs: string[] = [];
  for (let i = 0; i < sanitized.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    const white = sanitized[i];
    const black = sanitized[i + 1];
    pairs.push(black ? `${num}. ${white} ${black}` : `${num}. ${white}`);
  }
  return pairs.join(' ');
}

function handleFetchException(err: unknown, fallbackMessage: string): { status: number; error: ApiErrorState } {
  if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
    return {
      status: 504,
      error: {
        code: 'timeout',
        message: 'The API request timed out. Try a faster model, lower reasoning effort, or check the Base URL.',
      },
    };
  }
  return {
    status: 502,
    error: {
      code: 'network',
      message: fallbackMessage,
    },
  };
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Defensive HTTP security headers (intentionally omitting X-Frame-Options for iframe previews)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  const modelsRateLimit = createSlidingWindowLimiter(30, 60_000);
  const moveRateLimit = createSlidingWindowLimiter(60, 60_000);

  app.post('/api/llm/models', enforceSameOriginIfPresent, modelsRateLimit, async (req, res) => {
    const { baseUrl: rawBaseUrl, apiKey } = req.body ?? {};

    const keyCheck = validateApiKeyHeader(apiKey);

    const validated = await validateAndResolveBaseUrl(rawBaseUrl);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    try {
      const response = await fetchWithTimeout(
        `${validated.url}/models`,
        {
          method: 'GET',
          headers: buildUpstreamHeaders(keyCheck.key),
        },
        MODELS_TIMEOUT_MS
      );

      const text = await response.text();
      if (!response.ok) {
        const providerMsg = extractProviderErrorMessage(text);
        const error = classifyProviderError(response.status, providerMsg);
        res.status(response.status >= 400 && response.status < 600 ? response.status : 502).json({ error });
        return;
      }

      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        res.status(502).json({
          error: {
            code: 'bad_response',
            message: 'The endpoint did not return JSON from /models. Verify your Base URL ends with /v1.',
          } satisfies ApiErrorState,
        });
        return;
      }

      const models = normalizeModelList(payload);
      if (models.length === 0) {
        res.status(200).json({
          models: [],
          warning: 'Connected, but this endpoint returned no model IDs. Enter a model ID manually below.',
        });
        return;
      }

      res.json({ models });
    } catch (err) {
      const { status, error } = handleFetchException(
        err,
        'Could not reach the API endpoint. Verify the Base URL, HTTPS certificate, and try again.'
      );
      res.status(status).json({ error });
    }
  });

  app.post('/api/llm/move', enforceSameOriginIfPresent, moveRateLimit, async (req, res) => {
    const {
      baseUrl: rawBaseUrl,
      apiKey,
      model,
      effort,
      maxOutputTokens: rawMaxOutputTokens,
      fen,
      moveHistory,
      color,
    } = req.body ?? {};

    const keyCheck = validateApiKeyHeader(apiKey);

    if (typeof model !== 'string' || !model.trim() || model.trim().length > MAX_MODEL_LENGTH || hasControlChars(model)) {
      res.status(400).json({
        error: {
          code: 'missing_model',
          message: 'Choose a valid model in the API tab before making a move.',
        } satisfies ApiErrorState,
      });
      return;
    }

    if (
      typeof fen !== 'string' ||
      fen.trim().length < 10 ||
      fen.trim().length > MAX_FEN_LENGTH ||
      !FEN_PATTERN.test(fen.trim())
    ) {
      res.status(400).json({
        error: {
          code: 'bad_response',
          message: 'Invalid board position data.',
        } satisfies ApiErrorState,
      });
      return;
    }

    if (color !== 'w' && color !== 'b') {
      res.status(400).json({
        error: {
          code: 'bad_response',
          message: 'Invalid side indicator.',
        } satisfies ApiErrorState,
      });
      return;
    }

    const validated = await validateAndResolveBaseUrl(rawBaseUrl);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const sideName = color === 'w' ? 'White' : 'Black';
    const historyLine = formatMoveHistoryForPrompt(moveHistory);
    const chosenEffort: ReasoningEffort =
      typeof effort === 'string' && ALLOWED_EFFORTS.has(effort as ReasoningEffort)
        ? (effort as ReasoningEffort)
        : 'auto';

    const maxTokensCheck = validateMaxOutputTokens(rawMaxOutputTokens);
    if (!maxTokensCheck.ok) {
      res.status(400).json({
        error: {
          code: 'bad_response',
          message: `Invalid max output tokens setting: ${maxTokensCheck.message}`,
        } satisfies ApiErrorState,
      });
      return;
    }
    const maxOutputTokens = maxTokensCheck.value;

    // Standard, neutral chess prompt.
    const systemPrompt =
      `You are playing chess as ${sideName}. Respond with ONLY your single chosen move in standard algebraic notation (SAN), such as e4, Nf6, exd5, or O-O. Do not include move numbers, commentary, explanations, or extra text.`;
    const userPrompt =
      `Current position (FEN): ${fen.trim()}\n` +
      `Move history: ${historyLine || 'Starting position.'}\n` +
      `Side to move: ${sideName}\n` +
      `Your move:`;

    type TokenParamKind = 'none' | 'max_tokens' | 'max_completion_tokens';

    const buildBody = (
      includeEffort: boolean,
      includeTemp: boolean,
      tokenParam: TokenParamKind
    ): Record<string, unknown> => {
      const body: Record<string, unknown> = {
        model: model.trim(),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      };
      if (includeEffort && chosenEffort !== 'auto') {
        body.reasoning_effort = chosenEffort;
      }
      if (includeTemp) {
        body.temperature = 0.7;
      }
      if (maxOutputTokens !== null && tokenParam !== 'none') {
        body[tokenParam] = maxOutputTokens;
      }
      return body;
    };

    const callCompletions = async (body: Record<string, unknown>) => {
      const headers = {
        ...buildUpstreamHeaders(keyCheck.key),
        'Content-Type': 'application/json',
      };
      return fetchWithTimeout(
        `${validated.url}/chat/completions`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        },
        MOVE_TIMEOUT_MS
      );
    };

    try {
      const requestStartMs = Date.now();
      const isLikelyReasoning = modelLikelySupportsEffort(model);
      let includeEffort = chosenEffort !== 'auto';
      let includeTemp = !isLikelyReasoning && chosenEffort === 'auto';
      let tokenParam: TokenParamKind =
        maxOutputTokens === null
          ? 'none'
          : isLikelyReasoning
            ? 'max_completion_tokens'
            : 'max_tokens';

      let response = await callCompletions(buildBody(includeEffort, includeTemp, tokenParam));
      let text = await response.text();

      // If a provider rejects optional token limit, reasoning_effort, or temperature parameters, adapt cleanly.
      if (response.status === 400 && (includeEffort || includeTemp || tokenParam !== 'none')) {
        const lower = text.toLowerCase();
        let shouldRetry = false;
        if (
          tokenParam !== 'none' &&
          (lower.includes('max_tokens') || lower.includes('max_completion_tokens'))
        ) {
          if (lower.includes('use max_completion_tokens') && tokenParam !== 'max_completion_tokens') {
            tokenParam = 'max_completion_tokens';
            shouldRetry = true;
          } else if (lower.includes('use max_tokens') && tokenParam !== 'max_tokens') {
            tokenParam = 'max_tokens';
            shouldRetry = true;
          } else {
            tokenParam = tokenParam === 'max_tokens' ? 'max_completion_tokens' : 'max_tokens';
            shouldRetry = true;
          }
        }
        if (
          lower.includes('reasoning_effort') ||
          lower.includes('reasoning') ||
          lower.includes('temperature') ||
          lower.includes('unsupported') ||
          lower.includes('unknown parameter')
        ) {
          if (includeEffort || includeTemp) {
            includeEffort = false;
            includeTemp = false;
            shouldRetry = true;
          } else if (tokenParam !== 'none' && !shouldRetry) {
            tokenParam = 'none';
            shouldRetry = true;
          }
        }

        if (shouldRetry) {
          response = await callCompletions(buildBody(includeEffort, includeTemp, tokenParam));
          text = await response.text();

          // Final fallback if the swapped token parameter name is also rejected
          if (response.status === 400 && tokenParam !== 'none') {
            const retryLower = text.toLowerCase();
            if (
              retryLower.includes('max_tokens') ||
              retryLower.includes('max_completion_tokens') ||
              retryLower.includes('unsupported') ||
              retryLower.includes('unknown parameter')
            ) {
              tokenParam = 'none';
              response = await callCompletions(buildBody(false, false, 'none'));
              text = await response.text();
            }
          }
        }
      }

      if (!response.ok) {
        const providerMsg = extractProviderErrorMessage(text);
        const error = classifyProviderError(response.status, providerMsg);
        res.status(response.status >= 400 && response.status < 600 ? response.status : 502).json({ error });
        return;
      }

      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        res.status(502).json({
          error: {
            code: 'bad_response',
            message: 'The model endpoint returned non-JSON output.',
          } satisfies ApiErrorState,
        });
        return;
      }

      const finishReason = (
        payload as { choices?: Array<{ finish_reason?: unknown }> }
      )?.choices?.[0]?.finish_reason;
      const { rawMove, thoughts } = extractCompletionMoveAndThoughts(payload);
      const durationMs = Math.max(1, Date.now() - requestStartMs);
      if (!rawMove) {
        const hitLength = finishReason === 'length';
        res.status(502).json({
          error: {
            code: 'bad_response',
            message: hitLength
              ? 'The model hit the max output token limit before replying with a move. Raise Max Output Tokens (or set it to Auto) and retry.'
              : 'The model returned an empty response. Try another model, raise Max Output Tokens, or lower reasoning effort.',
          } satisfies ApiErrorState,
        });
        return;
      }

      res.json({ rawMove, thoughts, durationMs });
    } catch (err) {
      const { status, error } = handleFetchException(
        err,
        'Could not reach the model endpoint. Verify your Base URL and network connection.'
      );
      res.status(status).json({ error });
    }
  });

  // Streaming SSE endpoint for live word-for-word LLM thoughts + final move
  app.post('/api/llm/move-stream', enforceSameOriginIfPresent, moveRateLimit, async (req, res) => {
    const {
      baseUrl: rawBaseUrl,
      apiKey,
      model,
      effort,
      maxOutputTokens: rawMaxOutputTokens,
      fen,
      moveHistory,
      color,
    } = req.body ?? {};

    const keyCheck = validateApiKeyHeader(apiKey);

    if (typeof model !== 'string' || !model.trim() || model.trim().length > MAX_MODEL_LENGTH || hasControlChars(model)) {
      res.status(400).json({
        error: {
          code: 'missing_model',
          message: 'Choose a valid model in the API tab before making a move.',
        } satisfies ApiErrorState,
      });
      return;
    }

    if (
      typeof fen !== 'string' ||
      fen.trim().length < 10 ||
      fen.trim().length > MAX_FEN_LENGTH ||
      !FEN_PATTERN.test(fen.trim())
    ) {
      res.status(400).json({
        error: {
          code: 'bad_response',
          message: 'Invalid board position data.',
        } satisfies ApiErrorState,
      });
      return;
    }

    if (color !== 'w' && color !== 'b') {
      res.status(400).json({
        error: {
          code: 'bad_response',
          message: 'Invalid side indicator.',
        } satisfies ApiErrorState,
      });
      return;
    }

    const validated = await validateAndResolveBaseUrl(rawBaseUrl);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const chosenEffort: ReasoningEffort =
      typeof effort === 'string' && ALLOWED_EFFORTS.has(effort as ReasoningEffort)
        ? (effort as ReasoningEffort)
        : 'auto';

    const maxTokensCheck = validateMaxOutputTokens(rawMaxOutputTokens);
    if (!maxTokensCheck.ok) {
      res.status(400).json({
        error: {
          code: 'bad_response',
          message: `Invalid max output tokens setting: ${maxTokensCheck.message}`,
        } satisfies ApiErrorState,
      });
      return;
    }
    const maxOutputTokens = maxTokensCheck.value;

    const sideName = color === 'w' ? 'White' : 'Black';
    const historyLine = formatMoveHistoryForPrompt(moveHistory);

    // Standard, neutral chess prompt.
    const systemPrompt =
      `You are playing chess as ${sideName}. Respond with ONLY your single chosen move in standard algebraic notation (SAN), such as e4, Nf6, exd5, or O-O. Do not include move numbers, commentary, explanations, or extra text.`;
    const userPrompt =
      `Current position (FEN): ${fen.trim()}\n` +
      `Move history: ${historyLine || 'Starting position.'}\n` +
      `Side to move: ${sideName}\n` +
      `Your move:`;

    type TokenParamKind = 'none' | 'max_tokens' | 'max_completion_tokens';
    const buildBody = (
      includeEffort: boolean,
      includeTemp: boolean,
      tokenParam: TokenParamKind,
      stream: boolean
    ): Record<string, unknown> => {
      const body: Record<string, unknown> = {
        model: model.trim(),
        stream,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      };
      if (includeEffort && chosenEffort !== 'auto') {
        body.reasoning_effort = chosenEffort;
      }
      if (includeTemp) {
        body.temperature = 0.7;
      }
      if (maxOutputTokens !== null && tokenParam !== 'none') {
        body[tokenParam] = maxOutputTokens;
      }
      return body;
    };

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: Record<string, unknown>) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const clientAbort = new AbortController();
    const timeoutId = setTimeout(() => clientAbort.abort(), MOVE_TIMEOUT_MS);
    req.on('close', () => {
      if (!res.writableEnded) {
        clientAbort.abort();
      }
    });

    const callUpstream = async (body: Record<string, unknown>) => {
      const headers = {
        ...buildUpstreamHeaders(keyCheck.key),
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
      };
      return fetch(`${validated.url}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        redirect: 'error',
        signal: clientAbort.signal,
      });
    };

    try {
      const requestStartMs = Date.now();
      const isLikelyReasoning = modelLikelySupportsEffort(model);
      let includeEffort = chosenEffort !== 'auto';
      let includeTemp = !isLikelyReasoning && chosenEffort === 'auto';
      let tokenParam: TokenParamKind =
        maxOutputTokens === null
          ? 'none'
          : isLikelyReasoning
            ? 'max_completion_tokens'
            : 'max_tokens';
      let useStream = true;

      let response = await callUpstream(buildBody(includeEffort, includeTemp, tokenParam, useStream));

      if (!response.ok && response.status === 400) {
        const text = await response.text();
        const lower = text.toLowerCase();
        let shouldRetry = false;

        if (lower.includes('stream') && useStream) {
          useStream = false;
          shouldRetry = true;
        }
        if (
          tokenParam !== 'none' &&
          (lower.includes('max_tokens') || lower.includes('max_completion_tokens'))
        ) {
          if (lower.includes('use max_completion_tokens') && tokenParam !== 'max_completion_tokens') {
            tokenParam = 'max_completion_tokens';
          } else if (lower.includes('use max_tokens') && tokenParam !== 'max_tokens') {
            tokenParam = 'max_tokens';
          } else {
            tokenParam = tokenParam === 'max_tokens' ? 'max_completion_tokens' : 'max_tokens';
          }
          shouldRetry = true;
        }
        if (
          lower.includes('reasoning_effort') ||
          lower.includes('reasoning') ||
          lower.includes('temperature') ||
          lower.includes('unsupported') ||
          lower.includes('unknown parameter')
        ) {
          if (includeEffort || includeTemp) {
            includeEffort = false;
            includeTemp = false;
            shouldRetry = true;
          } else if (tokenParam !== 'none' && !shouldRetry) {
            tokenParam = 'none';
            shouldRetry = true;
          }
        }

        if (shouldRetry) {
          response = await callUpstream(buildBody(includeEffort, includeTemp, tokenParam, useStream));
          if (!response.ok && response.status === 400 && tokenParam !== 'none') {
            const retryText = await response.text();
            const retryLower = retryText.toLowerCase();
            if (
              retryLower.includes('max_tokens') ||
              retryLower.includes('max_completion_tokens') ||
              retryLower.includes('unsupported') ||
              retryLower.includes('unknown parameter')
            ) {
              tokenParam = 'none';
              response = await callUpstream(buildBody(false, false, 'none', false));
              useStream = false;
            } else {
              const providerMsg = extractProviderErrorMessage(retryText);
              sendEvent('error', { error: classifyProviderError(response.status, providerMsg) });
              res.end();
              return;
            }
          }
        } else {
          const providerMsg = extractProviderErrorMessage(text);
          sendEvent('error', { error: classifyProviderError(response.status, providerMsg) });
          res.end();
          return;
        }
      }

      if (!response.ok) {
        const text = await response.text();
        const providerMsg = extractProviderErrorMessage(text);
        sendEvent('error', { error: classifyProviderError(response.status, providerMsg) });
        res.end();
        return;
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();

      // Non-streaming JSON fallback
      if (!contentType.includes('text/event-stream') || !response.body) {
        const text = await response.text();
        let payload: unknown;
        try {
          payload = JSON.parse(text);
        } catch {
          sendEvent('error', {
            error: {
              code: 'bad_response',
              message: 'The model endpoint returned non-JSON output.',
            } satisfies ApiErrorState,
          });
          res.end();
          return;
        }

        const finishReason = (
          payload as { choices?: Array<{ finish_reason?: unknown }> }
        )?.choices?.[0]?.finish_reason;
        const { rawMove, thoughts } = extractCompletionMoveAndThoughts(payload);
        const durationMs = Math.max(1, Date.now() - requestStartMs);
        if (thoughts) {
          sendEvent('thought', { text: thoughts });
        }
        if (!rawMove) {
          sendEvent('error', {
            error: {
              code: 'bad_response',
              message:
                finishReason === 'length'
                  ? 'The model hit the max output token limit before replying with a move. Raise Max Output Tokens (or set it to Auto) and retry.'
                  : 'The model returned an empty response. Try another model, raise Max Output Tokens, or lower reasoning effort.',
            } satisfies ApiErrorState,
          });
          res.end();
          return;
        }
        sendEvent('done', { rawMove, thoughts, durationMs });
        res.end();
        return;
      }

      // Parse live SSE stream word-for-word
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let thoughtText = '';
      let contentText = '';
      let inThinkTag = false;
      let finishReason: string | null = null;
      let pendingTagBuffer = '';

      const emitThought = (chunk: string) => {
        if (!chunk || thoughtText.length >= 20_000) return;
        const remaining = 20_000 - thoughtText.length;
        const slice = chunk.slice(0, remaining);
        thoughtText += slice;
        sendEvent('thought', { text: slice });
      };

      const processContentDelta = (rawChunk: string) => {
        pendingTagBuffer += rawChunk;
        while (pendingTagBuffer.length > 0) {
          if (!inThinkTag) {
            const openMatch = pendingTagBuffer.match(/<(think|thought|reasoning)>/i);
            if (openMatch && openMatch.index !== undefined) {
              const before = pendingTagBuffer.slice(0, openMatch.index);
              if (before) contentText += before;
              pendingTagBuffer = pendingTagBuffer.slice(openMatch.index + openMatch[0].length);
              inThinkTag = true;
              continue;
            }
            // Hold back a potential partial opening tag at the very end
            const partialIdx = pendingTagBuffer.lastIndexOf('<');
            if (partialIdx !== -1 && pendingTagBuffer.length - partialIdx < 12) {
              contentText += pendingTagBuffer.slice(0, partialIdx);
              pendingTagBuffer = pendingTagBuffer.slice(partialIdx);
              return;
            }
            contentText += pendingTagBuffer;
            pendingTagBuffer = '';
          } else {
            const closeMatch = pendingTagBuffer.match(/<\/(think|thought|reasoning)>/i);
            if (closeMatch && closeMatch.index !== undefined) {
              const inner = pendingTagBuffer.slice(0, closeMatch.index);
              if (inner) emitThought(inner);
              pendingTagBuffer = pendingTagBuffer.slice(closeMatch.index + closeMatch[0].length);
              inThinkTag = false;
              continue;
            }
            const partialIdx = pendingTagBuffer.lastIndexOf('<');
            if (partialIdx !== -1 && pendingTagBuffer.length - partialIdx < 13) {
              emitThought(pendingTagBuffer.slice(0, partialIdx));
              pendingTagBuffer = pendingTagBuffer.slice(partialIdx);
              return;
            }
            emitThought(pendingTagBuffer);
            pendingTagBuffer = '';
          }
        }
      };

      const processSseLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) return;
        const payloadStr = trimmed.slice(5).trim();
        if (!payloadStr || payloadStr === '[DONE]') return;
        let obj: {
          choices?: Array<{
            finish_reason?: string | null;
            delta?: Record<string, unknown>;
            message?: Record<string, unknown>;
          }>;
        };
        try {
          obj = JSON.parse(payloadStr);
        } catch {
          return;
        }
        const choice = obj.choices?.[0];
        if (!choice) return;
        if (typeof choice.finish_reason === 'string' && choice.finish_reason) {
          finishReason = choice.finish_reason;
        }
        const delta = choice.delta || choice.message;
        if (!delta) return;

        if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) {
          emitThought(delta.reasoning_content);
        }
        if (typeof delta.reasoning === 'string' && delta.reasoning) {
          emitThought(delta.reasoning);
        }
        if (Array.isArray(delta.reasoning_details)) {
          for (const detail of delta.reasoning_details) {
            if (!detail || typeof detail !== 'object') continue;
            const d = detail as { text?: unknown; summary?: unknown; content?: unknown };
            if (typeof d.text === 'string' && d.text) emitThought(d.text);
            else if (typeof d.summary === 'string' && d.summary) emitThought(d.summary);
            else if (typeof d.content === 'string' && d.content) emitThought(d.content);
          }
        }

        if (typeof delta.content === 'string' && delta.content) {
          processContentDelta(delta.content);
        } else if (Array.isArray(delta.content)) {
          for (const part of delta.content) {
            if (typeof part === 'string') {
              processContentDelta(part);
            } else if (part && typeof part === 'object') {
              const p = part as { type?: unknown; text?: unknown; thinking?: unknown };
              if (typeof p.thinking === 'string' && p.thinking) emitThought(p.thinking);
              else if (p.type === 'reasoning' && typeof p.text === 'string' && p.text) emitThought(p.text);
              else if (typeof p.text === 'string' && p.text) processContentDelta(p.text);
            }
          }
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split(/\r?\n/);
        sseBuffer = lines.pop() || '';
        for (const line of lines) {
          processSseLine(line);
        }
      }
      sseBuffer += decoder.decode();
      if (sseBuffer.trim()) {
        for (const line of sseBuffer.split(/\r?\n/)) {
          processSseLine(line);
        }
      }

      if (pendingTagBuffer) {
        if (inThinkTag) emitThought(pendingTagBuffer);
        else contentText += pendingTagBuffer;
      }

      const extracted = extractInlineThinkTags(contentText);
      if (extracted.thoughts.length > 0 && !thoughtText) {
        emitThought(extracted.thoughts.join('\n\n'));
      }
      let rawMove = extracted.cleaned.trim();

      if (!rawMove && thoughtText.trim()) {
        const lines = thoughtText.trim().split(/\r?\n/).filter(Boolean);
        rawMove = lines[lines.length - 1] || '';
      }

      const durationMs = Math.max(1, Date.now() - requestStartMs);
      if (!rawMove) {
        sendEvent('error', {
          error: {
            code: 'bad_response',
            message:
              finishReason === 'length'
                ? 'The model hit the max output token limit before replying with a move. Raise Max Output Tokens (or set it to Auto) and retry.'
                : 'The model returned an empty response. Try another model, raise Max Output Tokens, or lower reasoning effort.',
          } satisfies ApiErrorState,
        });
        res.end();
        return;
      }

      sendEvent('done', {
        rawMove,
        thoughts: thoughtText.trim() || null,
        durationMs,
      });
      res.end();
    } catch (err) {
      if (!res.writableEnded && !res.destroyed) {
        const { error } = handleFetchException(
          err,
          'Could not reach the model endpoint. Verify your Base URL and network connection.'
        );
        sendEvent('error', { error });
        res.end();
      }
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // Server-side proxy for public Stockfish API (primary: stockfish.online, backup: Lichess cloud-eval)
  const stockfishRateLimit = createSlidingWindowLimiter(60, 60_000);
  app.post('/api/stockfish/bestmove', enforceSameOriginIfPresent, stockfishRateLimit, async (req, res) => {
    const { fen: rawFen, depth: rawDepth } = req.body ?? {};
    const fen = typeof rawFen === 'string' ? rawFen.trim() : '';

    if (fen.length < 10 || fen.length > MAX_FEN_LENGTH || !FEN_PATTERN.test(fen)) {
      res.status(400).json({ error: { code: 'bad_response', message: 'Invalid FEN position.' } });
      return;
    }

    const parsedDepth = typeof rawDepth === 'number' && Number.isFinite(rawDepth) ? Math.round(rawDepth) : 12;
    const depth = Math.max(1, Math.min(15, parsedDepth));

    // Primary: stockfish.online API
    try {
      const apiUrl = `https://stockfish.online/api/s/v2.php?fen=${encodeURIComponent(fen)}&depth=${depth}`;
      const sfRes = await fetchWithTimeout(apiUrl, { method: 'GET', headers: { Accept: 'application/json' } }, 8_000);
      if (sfRes.ok) {
        const data = (await sfRes.json().catch(() => null)) as {
          success?: boolean;
          bestmove?: string;
          evaluation?: number | null;
          mate?: number | null;
        } | null;
        if (data?.success && typeof data.bestmove === 'string') {
          const m = data.bestmove.match(/bestmove\s+([a-h][1-8][a-h][1-8][qrbn]?)/i);
          if (m && m[1]) {
            res.json({
              uci: m[1].toLowerCase(),
              evalCp: typeof data.evaluation === 'number' ? Math.round(data.evaluation * 100) : undefined,
              mateIn: typeof data.mate === 'number' ? data.mate : undefined,
              source: 'stockfish.online',
            });
            return;
          }
        }
      }
    } catch {
      // Fall through to backup API
    }

    // Backup: Lichess cloud-eval API (great instant lookup for standard opening/middle positions)
    try {
      const lichessUrl = `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=1`;
      const lRes = await fetchWithTimeout(lichessUrl, { method: 'GET', headers: { Accept: 'application/json' } }, 5_000);
      if (lRes.ok) {
        const data = (await lRes.json().catch(() => null)) as {
          pvs?: Array<{ moves?: string; cp?: number; mate?: number }>;
        } | null;
        const firstPv = data?.pvs?.[0];
        const firstMove = typeof firstPv?.moves === 'string' ? firstPv.moves.trim().split(/\s+/)[0] : '';
        if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(firstMove)) {
          res.json({
            uci: firstMove.toLowerCase(),
            evalCp: typeof firstPv?.cp === 'number' ? firstPv.cp : undefined,
            mateIn: typeof firstPv?.mate === 'number' ? firstPv.mate : undefined,
            source: 'lichess',
          });
          return;
        }
      }
    } catch {
      // Fall through cleanly so client can fall back to local WASM or safe move
    }

    res.json({ uci: null, source: 'api_unavailable' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LLMChess server running at http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
