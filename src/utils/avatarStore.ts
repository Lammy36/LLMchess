export type AvatarKind = 'google' | 'preset' | 'custom';

export type AvatarPresetId =
  | 'knight'
  | 'crown'
  | 'rook'
  | 'bishop'
  | 'queen'
  | 'king'
  | 'shield'
  | 'flame';

export interface AvatarPresetDef {
  id: AvatarPresetId;
  label: string;
  bg: string;
  accent: string;
  fg: string;
}

export const AVATAR_PRESETS: AvatarPresetDef[] = [
  { id: 'knight', label: 'Emerald Knight', bg: '#2f4520', accent: '#81b64c', fg: '#eef7e2' },
  { id: 'crown', label: 'Gold Crown', bg: '#4a3b18', accent: '#e3b341', fg: '#fff6d6' },
  { id: 'queen', label: 'Royal Slate', bg: '#2b3648', accent: '#6ea8fe', fg: '#e8f1ff' },
  { id: 'rook', label: 'Iron Rook', bg: '#383532', accent: '#a8a29e', fg: '#f5f5f4' },
  { id: 'bishop', label: 'Crimson Bishop', bg: '#4a2324', accent: '#e06c68', fg: '#ffe7e6' },
  { id: 'king', label: 'Amber King', bg: '#4a2f1d', accent: '#eb984e', fg: '#fff0e0' },
  { id: 'shield', label: 'Teal Shield', bg: '#1d3c3d', accent: '#4ecdc4', fg: '#e1faf8' },
  { id: 'flame', label: 'Plum Gambit', bg: '#3d2645', accent: '#c084fc', fg: '#f6ecff' },
];

export const DEFAULT_AVATAR_PRESET: AvatarPresetId = 'knight';
export const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024;
const AVATAR_OUTPUT_SIZE = 160;
const AVATAR_DB_NAME = 'gambit_arena_avatars_v1';
const AVATAR_STORE = 'avatars';

export function isAvatarPresetId(value: string): value is AvatarPresetId {
  return AVATAR_PRESETS.some((p) => p.id === value);
}

export function validatePhotoUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function validateAvatarDataUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (rawUrl.length > 260_000) return null;
  if (!/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(rawUrl)) {
    return null;
  }
  return rawUrl;
}

/**
 * Validates, center-crops, and compresses an uploaded image file locally to a 160x160 data URL.
 * Stored strictly inside browser IndexedDB so Firestore documents stay small and fast.
 */
export async function compressAvatarFile(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Choose a PNG, JPG, or WebP image file.');
  }
  if (file.type === 'image/svg+xml') {
    throw new Error('SVG files are not allowed for profile pictures. Use PNG, JPG, or WebP.');
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error('Image must be 5 MB or smaller.');
  }

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Could not read that image. Try another PNG, JPG, or WebP file.');
  });

  try {
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_OUTPUT_SIZE;
    canvas.height = AVATAR_OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image processing is unavailable in this browser.');
    }

    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);

    let dataUrl = canvas.toDataURL('image/webp', 0.86);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    }
    const safe = validateAvatarDataUrl(dataUrl);
    if (!safe) {
      throw new Error('Processed image was too large. Try a simpler photo.');
    }
    return safe;
  } finally {
    bitmap.close();
  }
}

let avatarDbPromise: Promise<IDBDatabase | null> | null = null;
const memoryAvatars = new Map<string, string>();

function openAvatarDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (avatarDbPromise) return avatarDbPromise;

  avatarDbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(AVATAR_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(AVATAR_STORE)) {
          db.createObjectStore(AVATAR_STORE, { keyPath: 'ownerKey' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          avatarDbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return avatarDbPromise;
}

export async function loadCustomAvatar(ownerKey: string): Promise<string | null> {
  const safeKey = ownerKey.trim() || 'guest';
  const db = await openAvatarDb();
  if (!db) {
    return memoryAvatars.get(safeKey) || null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AVATAR_STORE, 'readonly');
      const req = tx.objectStore(AVATAR_STORE).get(safeKey);
      req.onsuccess = () => {
        const row = req.result as { dataUrl?: unknown } | undefined;
        const valid = typeof row?.dataUrl === 'string' ? validateAvatarDataUrl(row.dataUrl) : null;
        resolve(valid);
      };
      req.onerror = () => resolve(memoryAvatars.get(safeKey) || null);
    } catch {
      resolve(memoryAvatars.get(safeKey) || null);
    }
  });
}

export async function saveCustomAvatar(ownerKey: string, dataUrl: string): Promise<void> {
  const safeKey = ownerKey.trim() || 'guest';
  const valid = validateAvatarDataUrl(dataUrl);
  if (!valid) throw new Error('Invalid avatar image data.');

  memoryAvatars.set(safeKey, valid);
  const db = await openAvatarDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(AVATAR_STORE, 'readwrite');
      tx.objectStore(AVATAR_STORE).put({ ownerKey: safeKey, dataUrl: valid, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteCustomAvatar(ownerKey: string): Promise<void> {
  const safeKey = ownerKey.trim() || 'guest';
  memoryAvatars.delete(safeKey);
  const db = await openAvatarDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(AVATAR_STORE, 'readwrite');
      tx.objectStore(AVATAR_STORE).delete(safeKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

const GUEST_META_KEY = 'gambit_guest_profile_meta_v1';

export interface GuestDisplayMeta {
  displayName: string;
  avatarKind: AvatarKind;
  avatarPreset: AvatarPresetId;
}

export function loadGuestDisplayMeta(): GuestDisplayMeta {
  if (typeof window === 'undefined') {
    return { displayName: 'You', avatarKind: 'preset', avatarPreset: DEFAULT_AVATAR_PRESET };
  }
  try {
    const raw = window.localStorage.getItem(GUEST_META_KEY);
    if (!raw) {
      return { displayName: 'You', avatarKind: 'preset', avatarPreset: DEFAULT_AVATAR_PRESET };
    }
    const parsed = JSON.parse(raw) as Partial<GuestDisplayMeta>;
    const displayName =
      typeof parsed.displayName === 'string' && parsed.displayName.trim()
        ? parsed.displayName.trim().slice(0, 60)
        : 'You';
    const avatarKind: AvatarKind =
      parsed.avatarKind === 'custom' || parsed.avatarKind === 'preset' ? parsed.avatarKind : 'preset';
    const avatarPreset: AvatarPresetId =
      typeof parsed.avatarPreset === 'string' && isAvatarPresetId(parsed.avatarPreset)
        ? parsed.avatarPreset
        : DEFAULT_AVATAR_PRESET;
    return { displayName, avatarKind, avatarPreset };
  } catch {
    return { displayName: 'You', avatarKind: 'preset', avatarPreset: DEFAULT_AVATAR_PRESET };
  }
}

export function saveGuestDisplayMeta(meta: GuestDisplayMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      GUEST_META_KEY,
      JSON.stringify({
        displayName: meta.displayName.trim().slice(0, 60) || 'You',
        avatarKind: meta.avatarKind === 'custom' ? 'custom' : 'preset',
        avatarPreset: isAvatarPresetId(meta.avatarPreset) ? meta.avatarPreset : DEFAULT_AVATAR_PRESET,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}
