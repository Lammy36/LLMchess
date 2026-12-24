import type { ApiErrorState, BoardTheme, ReasoningEffort, TimeControl } from './types';

export const PROVIDER_PRESETS = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1' },
  { id: 'gemini', label: 'Gemini OpenAI', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' },
] as const;

export const BOARD_THEMES: Record<BoardTheme['id'], BoardTheme> = {
  green: {
    id: 'green',
    name: 'Classic Green',
    light: '#ebecd0',
    dark: '#739552',
    lightLabel: '#739552',
    darkLabel: '#ebecd0',
    lastMoveLight: '#f5f682',
    lastMoveDark: '#b9ca43',
    selectedLight: '#f7f769',
    selectedDark: '#bbcb2b',
  },
  walnut: {
    id: 'walnut',
    name: 'Walnut',
    light: '#f0d9b5',
    dark: '#b58863',
    lightLabel: '#9f704c',
    darkLabel: '#f0d9b5',
    lastMoveLight: '#e8d76e',
    lastMoveDark: '#c5b449',
    selectedLight: '#ead968',
    selectedDark: '#c9b43c',
  },
  slate: {
    id: 'slate',
    name: 'Slate',
    light: '#dee3e6',
    dark: '#788a94',
    lightLabel: '#60737d',
    darkLabel: '#dee3e6',
    lastMoveLight: '#b9dced',
    lastMoveDark: '#6ca0bb',
    selectedLight: '#a9d4eb',
    selectedDark: '#5d95b3',
  },
  navy: {
    id: 'navy',
    name: 'Club Navy',
    light: '#e8edf2',
    dark: '#4b6584',
    lightLabel: '#4b6584',
    darkLabel: '#e8edf2',
    lastMoveLight: '#e3e491',
    lastMoveDark: '#879f5e',
    selectedLight: '#dbdd75',
    selectedDark: '#7f9b4d',
  },
  coral: {
    id: 'coral',
    name: 'Coral Wood',
    light: '#f5e6d3',
    dark: '#b05a4b',
    lightLabel: '#99483b',
    darkLabel: '#f5e6d3',
    lastMoveLight: '#f6df7f',
    lastMoveDark: '#c98842',
    selectedLight: '#f3d259',
    selectedDark: '#be7a33',
  },
};

export const ANIMATION_SPEEDS = [
  { id: 'fast', label: 'Fast', durationMs: 120 },
  { id: 'normal', label: 'Normal', durationMs: 240 },
  { id: 'slow', label: 'Slow', durationMs: 400 },
  { id: 'off', label: 'Off', durationMs: 0 },
] as const;

export const TIME_CONTROLS: TimeControl[] = [
  { id: 'untimed', label: 'Untimed', initialSeconds: 0, incrementSeconds: 0 },
  { id: '10+0', label: '10 min', initialSeconds: 600, incrementSeconds: 0 },
  { id: '5+0', label: '5 min', initialSeconds: 300, incrementSeconds: 0 },
  { id: '3+2', label: '3 | 2', initialSeconds: 180, incrementSeconds: 2 },
  { id: '1+0', label: '1 min', initialSeconds: 60, incrementSeconds: 0 },
];

export const EFFORT_OPTIONS: { id: ReasoningEffort; label: string; description: string }[] = [
  { id: 'auto', label: 'Auto', description: 'Use provider default' },
  { id: 'none', label: 'None', description: 'Disable reasoning effort' },
  { id: 'low', label: 'Low', description: 'Fast replies' },
  { id: 'medium', label: 'Medium', description: 'Balanced play' },
  { id: 'high', label: 'High', description: 'Deeper search' },
  { id: 'xhigh', label: 'XHigh', description: 'Maximum effort' },
  { id: 'max', label: 'Max', description: 'Maximum possible reasoning' },
];

export const MAX_OUTPUT_TOKENS_MIN = 16;
export const MAX_OUTPUT_TOKENS_MAX = 131_072;

export const MAX_OUTPUT_TOKENS_PRESETS: { value: number | null; label: string; description: string }[] = [
  { value: null, label: 'Auto', description: 'Use provider default' },
  { value: 256, label: '256', description: 'Compact replies' },
  { value: 1024, label: '1024', description: 'Short reasoning' },
  { value: 4096, label: '4096', description: 'Balanced reasoning' },
  { value: 8192, label: '8192', description: 'Extended reasoning' },
];

/**
 * Parses and validates an optional max output tokens setting.
 * Empty/null/undefined returns { ok: true, value: null } (use provider default).
 */
export function validateMaxOutputTokens(
  raw: unknown
): { ok: true; value: number | null } | { ok: false; message: string } {
  if (raw === null || raw === undefined || raw === '') {
    return { ok: true, value: null };
  }
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw.trim()) : NaN;
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return { ok: false, message: 'Enter a whole number or leave blank for Auto.' };
  }
  if (num < MAX_OUTPUT_TOKENS_MIN || num > MAX_OUTPUT_TOKENS_MAX) {
    return {
      ok: false,
      message: `Enter a value between ${MAX_OUTPUT_TOKENS_MIN} and ${MAX_OUTPUT_TOKENS_MAX.toLocaleString()}.`,
    };
  }
  return { ok: true, value: num };
}

/**
 * Normalizes a persisted or incoming max output tokens value to a safe integer or null.
 */
export function normalizeMaxOutputTokens(raw: unknown): number | null {
  const checked = validateMaxOutputTokens(raw);
  return checked.ok ? checked.value : null;
}

/**
 * Normalizes a user-supplied OpenAI-compatible base URL (trims whitespace and trailing slashes).
 */
export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  // If user pasted a full endpoint path like /chat/completions or /models, trim it cleanly.
  return trimmed
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/models$/i, '')
    .replace(/\/+$/, '');
}

/**
 * Detects whether a hostname is a private, loopback, or cloud-metadata address.
 */
export function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '::' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal' ||
    lower === 'metadata'
  ) {
    return true;
  }

  // IPv6 private / link-local / loopback / unique-local
  if (lower.includes(':')) {
    if (
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('::ffff:')
    ) {
      const mappedIpv4 = lower.replace(/^::ffff:/, '');
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(mappedIpv4)) {
        return isBlockedIpv4(mappedIpv4);
      }
      return true;
    }
    return false;
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower)) {
    return isBlockedIpv4(lower);
  }

  // Integer or hex IP tricks
  if (/^(0x[0-9a-f]+|\d+)$/i.test(lower)) {
    return true;
  }

  return false;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

/**
 * Validates that a base URL is a safe public http/https URL.
 */
export function validateBaseUrl(raw: string): { ok: true; url: string } | { ok: false; message: string } {
  const normalized = normalizeBaseUrl(raw);
  if (!normalized) {
    return { ok: false, message: 'Enter a Base URL (for example, https://api.openai.com/v1).' };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, message: 'Invalid Base URL format. Include https:// (for example, https://api.openai.com/v1).' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, message: 'Base URL must start with https:// or http://.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, message: 'Base URL must not embed credentials. Put your key in the API Key field.' };
  }

  if (isBlockedHostname(parsed.hostname)) {
    return {
      ok: false,
      message: 'Private, local, and internal network URLs are not reachable from this server. Use a public HTTPS API endpoint.',
    };
  }

  return { ok: true, url: normalized };
}

/**
 * Suggests whether a model likely supports reasoning_effort based on its model ID.
 */
export function modelLikelySupportsEffort(modelId: string): boolean {
  const id = modelId.toLowerCase();
  return (
    /(^|\/)(o1|o3|o4)([-.:]|$)/.test(id) ||
    /gpt-5/.test(id) ||
    /reasoning/.test(id) ||
    /think/.test(id) ||
    /r1/.test(id) ||
    /gemini-2\.5|gemini-3/.test(id) ||
    /claude-.*(3-7|3\.7|4)/.test(id)
  );
}

/**
 * Builds a clear, user-facing error message from an HTTP status and provider response body.
 */
export function classifyProviderError(status: number, providerMessage?: string): ApiErrorState {
  const detail = providerMessage ? ` (${providerMessage.slice(0, 140)})` : '';
  if (status === 401) {
    return {
      code: 'auth',
      status,
      message: `Invalid API key. Please check your key and re-enter it.${detail}`,
    };
  }
  if (status === 403) {
    return {
      code: 'forbidden',
      status,
      message: `Access denied for this API key or model. Verify permissions and re-enter your key.${detail}`,
    };
  }
  if (status === 404) {
    return {
      code: 'not_found',
      status,
      message: `Endpoint or model not found. Check your Base URL (usually ends with /v1) and model selection.${detail}`,
    };
  }
  if (status === 429) {
    return {
      code: 'rate_limit',
      status,
      message: `Rate limit or quota exceeded on this API key. Check your billing or try again shortly.${detail}`,
    };
  }
  if (status >= 500) {
    return {
      code: 'server',
      status,
      message: `The API provider returned a server error (${status}). Try again or pick another model.`,
    };
  }
  return {
    code: 'bad_response',
    status,
    message: `API request failed with status ${status}.${detail}`,
  };
}
