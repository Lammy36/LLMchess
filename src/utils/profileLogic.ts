import type { ApiProfile, EncryptedApiProfileRecord, ReasoningEffort } from '../game/types';
import { normalizeBaseUrl, validateBaseUrl } from '../game/validation';

const ALLOWED_EFFORTS: ReadonlySet<string> = new Set([
  'auto',
  'none',
  'low',
  'medium',
  'high',
  'xhigh',
]);

const MAX_NAME_LEN = 48;
const MAX_MODEL_LEN = 160;
const MAX_KEY_LEN = 512;

function stripControlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      out += value[i];
    }
  }
  return out;
}

export function generateProfileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `prof_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function maskApiKey(apiKey: string): string {
  const cleaned = apiKey.trim();
  if (!cleaned) return 'No key';
  if (cleaned.length <= 6) return '••••';
  return `••••${cleaned.slice(-4)}`;
}

export function extractHostLabel(baseUrl: string): string {
  const normalized = normalizeBaseUrl(baseUrl);
  try {
    const u = new URL(normalized);
    return u.host.replace(/^www\./, '');
  } catch {
    return normalized.replace(/^https?:\/\//i, '').split('/')[0] || 'Custom endpoint';
  }
}

export function deriveProfileName(baseUrl: string, model: string): string {
  const host = extractHostLabel(baseUrl);
  const shortHost = host
    .replace(/^api\./i, '')
    .split('.')[0]
    .replace(/^\w/, (c) => c.toUpperCase());
  const cleanModel = stripControlChars(model).trim().split('/').pop() || '';
  if (cleanModel) {
    const combined = `${shortHost || 'LLM'} · ${cleanModel}`;
    return combined.slice(0, MAX_NAME_LEN);
  }
  return (shortHost || 'Saved Profile').slice(0, MAX_NAME_LEN);
}

export interface ProfileInput {
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  effort: ReasoningEffort;
}

export interface ValidatedProfileInput {
  name: string;
  baseUrl: string;
  apiKey: string;
  keyHint: string;
  model: string;
  effort: ReasoningEffort;
}

export type ProfileValidationResult =
  | { ok: true; value: ValidatedProfileInput }
  | { ok: false; message: string };

export function validateProfileInput(input: ProfileInput): ProfileValidationResult {
  const rawName = stripControlChars(input.name).trim();
  const baseUrlCheck = validateBaseUrl(input.baseUrl);
  if (!baseUrlCheck.ok) {
    return { ok: false, message: baseUrlCheck.message };
  }

  const cleanModel = stripControlChars(input.model).trim().slice(0, MAX_MODEL_LEN);
  const cleanKey = stripControlChars(input.apiKey).trim().slice(0, MAX_KEY_LEN);
  const effort: ReasoningEffort = ALLOWED_EFFORTS.has(input.effort) ? input.effort : 'auto';
  const finalName = (rawName || deriveProfileName(baseUrlCheck.url, cleanModel)).slice(0, MAX_NAME_LEN);

  if (!cleanKey) {
    return { ok: false, message: 'Enter an API key before saving this profile.' };
  }

  return {
    ok: true,
    value: {
      name: finalName,
      baseUrl: baseUrlCheck.url,
      apiKey: cleanKey,
      keyHint: maskApiKey(cleanKey),
      model: cleanModel,
      effort,
    },
  };
}

export function sanitizeProfileName(raw: string): string {
  return stripControlChars(raw).trim().slice(0, MAX_NAME_LEN);
}

export function validateEncryptedRecord(raw: unknown): EncryptedApiProfileRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id.trim() || r.id.length > 128) return null;
  if (typeof r.ownerId !== 'string' || !r.ownerId.trim() || r.ownerId.length > 128) return null;
  if (typeof r.name !== 'string' || !r.name.trim()) return null;
  if (typeof r.baseUrl !== 'string' || !r.baseUrl.trim()) return null;
  if (typeof r.cipherKey !== 'string' || r.cipherKey.length < 16 || r.cipherKey.length > 2048) return null;
  if (typeof r.iv !== 'string' || r.iv.length < 12 || r.iv.length > 64) return null;
  // Never accept records that carry a raw plaintext apiKey field.
  if ('apiKey' in r && typeof r.apiKey === 'string' && r.apiKey.length > 0) return null;

  const urlCheck = validateBaseUrl(r.baseUrl);
  if (!urlCheck.ok) return null;

  const model = typeof r.model === 'string' ? stripControlChars(r.model).trim().slice(0, MAX_MODEL_LEN) : '';
  const effort: ReasoningEffort =
    typeof r.effort === 'string' && ALLOWED_EFFORTS.has(r.effort)
      ? (r.effort as ReasoningEffort)
      : 'auto';
  const keyHint =
    typeof r.keyHint === 'string' && r.keyHint.trim() ? stripControlChars(r.keyHint).trim().slice(0, 12) : '••••';
  const now = Date.now();
  const createdAt = typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : now;
  const updatedAt = typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : createdAt;
  const lastUsedAt = typeof r.lastUsedAt === 'number' && Number.isFinite(r.lastUsedAt) ? r.lastUsedAt : updatedAt;

  return {
    id: r.id.trim(),
    ownerId: r.ownerId.trim(),
    name: stripControlChars(r.name).trim().slice(0, MAX_NAME_LEN),
    baseUrl: urlCheck.url,
    model,
    effort,
    keyHint,
    cipherKey: r.cipherKey,
    iv: r.iv,
    createdAt,
    updatedAt,
    lastUsedAt,
  };
}

export function sortProfiles(profiles: ApiProfile[]): ApiProfile[] {
  return [...profiles].sort((a, b) => {
    if (b.lastUsedAt !== a.lastUsedAt) return b.lastUsedAt - a.lastUsedAt;
    if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt;
    return a.name.localeCompare(b.name);
  });
}

export function isProfileDirty(
  active: ApiProfile | null,
  current: { baseUrl: string; apiKey: string; model: string; effort: ReasoningEffort }
): boolean {
  if (!active) return false;
  return (
    normalizeBaseUrl(current.baseUrl) !== normalizeBaseUrl(active.baseUrl) ||
    current.apiKey.trim() !== active.apiKey.trim() ||
    current.model.trim() !== active.model.trim() ||
    current.effort !== active.effort
  );
}
