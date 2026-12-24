import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  EncryptedApiProfileRecord,
  ReasoningEffort,
  UserAccountProfile,
} from '../game/types';
import type { VaultMetadata } from './cryptoVault';
import { DEFAULT_AVATAR_PRESET, isAvatarPresetId, validatePhotoUrl } from './avatarStore';

const MAX_PROFILES_FETCH = 50;
const ALLOWED_EFFORTS = new Set<ReasoningEffort>(['auto', 'none', 'low', 'medium', 'high', 'xhigh']);

function toEpochMs(value: unknown, fallback: number): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

export async function getOrCreateCloudUserProfile(params: {
  uid: string;
  defaultDisplayName: string;
  googlePhotoUrl: string | null;
}): Promise<UserAccountProfile> {
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const safeGooglePhoto = validatePhotoUrl(params.googlePhotoUrl) || validatePhotoUrl(data.googlePhotoUrl);
      const avatarKind =
        data.avatarKind === 'google' || data.avatarKind === 'custom' || data.avatarKind === 'preset'
          ? data.avatarKind
          : safeGooglePhoto
            ? 'google'
            : 'preset';
      const avatarPreset =
        typeof data.avatarPreset === 'string' && isAvatarPresetId(data.avatarPreset)
          ? data.avatarPreset
          : DEFAULT_AVATAR_PRESET;

      return {
        uid: params.uid,
        displayName:
          typeof data.displayName === 'string' && data.displayName.trim()
            ? data.displayName.trim().slice(0, 60)
            : params.defaultDisplayName.slice(0, 60) || 'Player',
        avatarKind,
        avatarPreset,
        googlePhotoUrl: safeGooglePhoto,
        vaultSalt: typeof data.vaultSalt === 'string' ? data.vaultSalt : '',
        vaultVerifierCipher:
          typeof data.vaultVerifierCipher === 'string' ? data.vaultVerifierCipher : '',
        vaultVerifierIv: typeof data.vaultVerifierIv === 'string' ? data.vaultVerifierIv : '',
        vaultIterations:
          typeof data.vaultIterations === 'number' && Number.isFinite(data.vaultIterations)
            ? data.vaultIterations
            : 0,
      };
    }

    const safePhoto = validatePhotoUrl(params.googlePhotoUrl);
    const initialDisplayName = (params.defaultDisplayName.trim() || 'Player').slice(0, 60);
    const initialAvatarKind = safePhoto ? 'google' : 'preset';

    await setDoc(ref, {
      uid: params.uid,
      displayName: initialDisplayName,
      avatarKind: initialAvatarKind,
      avatarPreset: DEFAULT_AVATAR_PRESET,
      googlePhotoUrl: safePhoto,
      vaultSalt: '',
      vaultVerifierCipher: '',
      vaultVerifierIv: '',
      vaultIterations: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid: params.uid,
      displayName: initialDisplayName,
      avatarKind: initialAvatarKind,
      avatarPreset: DEFAULT_AVATAR_PRESET,
      googlePhotoUrl: safePhoto,
      vaultSalt: '',
      vaultVerifierCipher: '',
      vaultVerifierIv: '',
      vaultIterations: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudUserDisplay(
  uid: string,
  updates: {
    displayName: string;
    avatarKind: 'google' | 'preset' | 'custom';
    avatarPreset: string;
    googlePhotoUrl: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      displayName: (updates.displayName.trim() || 'Player').slice(0, 60),
      avatarKind: updates.avatarKind,
      avatarPreset: isAvatarPresetId(updates.avatarPreset) ? updates.avatarPreset : DEFAULT_AVATAR_PRESET,
      googlePhotoUrl: validatePhotoUrl(updates.googlePhotoUrl),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudVaultMetadata(
  uid: string,
  metadata: VaultMetadata
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      vaultSalt: metadata.salt,
      vaultVerifierCipher: metadata.verifierCipher,
      vaultVerifierIv: metadata.verifierIv,
      vaultIterations: metadata.iterations,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listCloudEncryptedProfiles(
  uid: string
): Promise<EncryptedApiProfileRecord[]> {
  const path = `users/${uid}/profiles`;
  try {
    const colRef = collection(db, 'users', uid, 'profiles');
    const q = query(colRef, orderBy('lastUsedAt', 'desc'), limit(MAX_PROFILES_FETCH));
    const snap = await getDocs(q);
    const now = Date.now();
    const rows: EncryptedApiProfileRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (
        typeof d.ownerId !== 'string' ||
        d.ownerId !== uid ||
        typeof d.name !== 'string' ||
        typeof d.baseUrl !== 'string' ||
        typeof d.cipherKey !== 'string' ||
        typeof d.iv !== 'string'
      ) {
        return;
      }
      const effort: ReasoningEffort =
        typeof d.effort === 'string' && ALLOWED_EFFORTS.has(d.effort as ReasoningEffort)
          ? (d.effort as ReasoningEffort)
          : 'auto';
      rows.push({
        id: docSnap.id,
        ownerId: uid,
        name: d.name.slice(0, 48),
        baseUrl: d.baseUrl.slice(0, 300),
        model: typeof d.model === 'string' ? d.model.slice(0, 160) : '',
        effort,
        keyHint: typeof d.keyHint === 'string' ? d.keyHint.slice(0, 12) : '••••',
        cipherKey: d.cipherKey,
        iv: d.iv,
        createdAt: toEpochMs(d.createdAt, now),
        updatedAt: toEpochMs(d.updatedAt, now),
        lastUsedAt: typeof d.lastUsedAt === 'number' && Number.isFinite(d.lastUsedAt) ? d.lastUsedAt : now,
      });
    });
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudEncryptedProfile(
  uid: string,
  record: EncryptedApiProfileRecord
): Promise<void> {
  const path = `users/${uid}/profiles/${record.id}`;
  try {
    const ref = doc(db, 'users', uid, 'profiles', record.id);
    await setDoc(ref, {
      ownerId: uid,
      name: record.name.slice(0, 48),
      baseUrl: record.baseUrl.slice(0, 300),
      model: record.model.slice(0, 160),
      effort: record.effort,
      keyHint: record.keyHint.slice(0, 12),
      cipherKey: record.cipherKey,
      iv: record.iv,
      lastUsedAt: Math.max(0, Math.floor(record.lastUsedAt)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudEncryptedProfile(
  uid: string,
  profileId: string,
  updates: Partial<{
    name: string;
    baseUrl: string;
    model: string;
    effort: ReasoningEffort;
    keyHint: string;
    cipherKey: string;
    iv: string;
    lastUsedAt: number;
  }>
): Promise<void> {
  const path = `users/${uid}/profiles/${profileId}`;
  try {
    const ref = doc(db, 'users', uid, 'profiles', profileId);
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.name !== undefined) payload.name = updates.name.slice(0, 48);
    if (updates.baseUrl !== undefined) payload.baseUrl = updates.baseUrl.slice(0, 300);
    if (updates.model !== undefined) payload.model = updates.model.slice(0, 160);
    if (updates.effort !== undefined) payload.effort = updates.effort;
    if (updates.keyHint !== undefined) payload.keyHint = updates.keyHint.slice(0, 12);
    if (updates.cipherKey !== undefined) payload.cipherKey = updates.cipherKey;
    if (updates.iv !== undefined) payload.iv = updates.iv;
    if (updates.lastUsedAt !== undefined) payload.lastUsedAt = Math.max(0, Math.floor(updates.lastUsedAt));
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudEncryptedProfile(
  uid: string,
  profileId: string
): Promise<void> {
  const path = `users/${uid}/profiles/${profileId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'profiles', profileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
