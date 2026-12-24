import type { EncryptedApiProfileRecord } from '../game/types';
import { isValidVaultMetadata, type VaultMetadata } from './cryptoVault';
import { validateEncryptedRecord } from './profileLogic';

const DB_NAME = 'gambit_arena_vault_v2';
const LEGACY_DB_NAME = 'gambit_arena_db';
const DB_VERSION = 1;
const STORE_PROFILES = 'encrypted_profiles';
const STORE_META = 'vault_meta';
const META_KEY = 'guest_vault';

export type ProfileStorageMode = 'indexeddb' | 'memory' | 'cloud';

const memoryProfiles = new Map<string, EncryptedApiProfileRecord>();
let memoryMeta: VaultMetadata | null = null;
let dbPromise: Promise<IDBDatabase | null> | null = null;
let legacyPurged = false;
let storageMode: ProfileStorageMode = 'indexeddb';

function purgeLegacyPlaintextDb(): void {
  if (legacyPurged || typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return;
  }
  legacyPurged = true;
  try {
    window.indexedDB.deleteDatabase(LEGACY_DB_NAME);
  } catch {
    // Ignore errors if legacy DB never existed or browser blocks deletion.
  }
}

function openVaultDb(): Promise<IDBDatabase | null> {
  purgeLegacyPlaintextDb();

  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    storageMode = 'memory';
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_PROFILES)) {
          const store = db.createObjectStore(STORE_PROFILES, { keyPath: 'id' });
          store.createIndex('lastUsedAt', 'lastUsedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        storageMode = 'indexeddb';
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        storageMode = 'memory';
        resolve(null);
      };

      request.onblocked = () => {
        storageMode = 'memory';
        resolve(null);
      };
    } catch {
      storageMode = 'memory';
      resolve(null);
    }
  });

  return dbPromise;
}

export function getProfileStorageMode(): ProfileStorageMode {
  return storageMode;
}

export async function loadLocalVaultMetadata(): Promise<VaultMetadata | null> {
  const db = await openVaultDb();
  if (!db) return memoryMeta;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(META_KEY);
      req.onsuccess = () => {
        const raw = req.result as { metadata?: unknown } | undefined;
        resolve(isValidVaultMetadata(raw?.metadata) ? raw.metadata : null);
      };
      req.onerror = () => resolve(memoryMeta);
    } catch {
      resolve(memoryMeta);
    }
  });
}

export async function saveLocalVaultMetadata(metadata: VaultMetadata): Promise<ProfileStorageMode> {
  if (!isValidVaultMetadata(metadata)) {
    throw new Error('Invalid vault metadata.');
  }
  memoryMeta = metadata;
  const db = await openVaultDb();
  if (!db) return 'memory';

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ id: META_KEY, metadata, updatedAt: Date.now() });
      tx.oncomplete = () => resolve('indexeddb');
      tx.onerror = () => resolve('memory');
    } catch {
      resolve('memory');
    }
  });
}

export async function listLocalEncryptedProfiles(): Promise<{
  profiles: EncryptedApiProfileRecord[];
  mode: ProfileStorageMode;
}> {
  const db = await openVaultDb();
  if (!db) {
    const sorted = Array.from(memoryProfiles.values()).sort((a, b) => b.lastUsedAt - a.lastUsedAt);
    return { profiles: sorted, mode: 'memory' };
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROFILES, 'readonly');
      const req = tx.objectStore(STORE_PROFILES).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        const valid: EncryptedApiProfileRecord[] = [];
        for (const row of rows) {
          const parsed = validateEncryptedRecord(row);
          if (parsed) valid.push(parsed);
        }
        valid.sort((a, b) => b.lastUsedAt - a.lastUsedAt);
        resolve({ profiles: valid, mode: 'indexeddb' });
      };
      req.onerror = () => {
        const sorted = Array.from(memoryProfiles.values()).sort((a, b) => b.lastUsedAt - a.lastUsedAt);
        resolve({ profiles: sorted, mode: 'memory' });
      };
    } catch {
      const sorted = Array.from(memoryProfiles.values()).sort((a, b) => b.lastUsedAt - a.lastUsedAt);
      resolve({ profiles: sorted, mode: 'memory' });
    }
  });
}

export async function putLocalEncryptedProfile(
  record: EncryptedApiProfileRecord
): Promise<ProfileStorageMode> {
  const validated = validateEncryptedRecord(record);
  if (!validated) {
    throw new Error('Invalid encrypted profile record.');
  }
  memoryProfiles.set(validated.id, validated);
  const db = await openVaultDb();
  if (!db) return 'memory';

  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_PROFILES, 'readwrite');
      tx.objectStore(STORE_PROFILES).put(validated);
      tx.oncomplete = () => resolve('indexeddb');
      tx.onerror = () => resolve('memory');
      tx.onabort = () => reject(new Error('Could not save encrypted profile locally.'));
    } catch {
      resolve('memory');
    }
  });
}

export async function deleteLocalEncryptedProfile(id: string): Promise<ProfileStorageMode> {
  const cleanId = id.trim();
  if (!cleanId) return storageMode;
  memoryProfiles.delete(cleanId);
  const db = await openVaultDb();
  if (!db) return 'memory';

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROFILES, 'readwrite');
      tx.objectStore(STORE_PROFILES).delete(cleanId);
      tx.oncomplete = () => resolve('indexeddb');
      tx.onerror = () => resolve('memory');
    } catch {
      resolve('memory');
    }
  });
}

export async function clearAllLocalEncryptedProfiles(): Promise<ProfileStorageMode> {
  memoryProfiles.clear();
  const db = await openVaultDb();
  if (!db) return 'memory';

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROFILES, 'readwrite');
      tx.objectStore(STORE_PROFILES).clear();
      tx.oncomplete = () => resolve('indexeddb');
      tx.onerror = () => resolve('memory');
    } catch {
      resolve('memory');
    }
  });
}
