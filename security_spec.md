# Gambit Security Rules Specification

## Overview
All Firestore records belong exclusively to a single authenticated account (`request.auth.uid == userId`). No user can read, list, create, update, or delete another user's profile or encrypted API presets. No plaintext API keys are ever persisted to Firestore; only client-side AES-256-GCM ciphertext (`cipherKey`), random IV (`iv`), and a masked suffix (`keyHint`) are accepted.

## Data Model & Invariants

### 1. `/users/{userId}` (`UserProfile`)
- **Access**: Private owner-only (`request.auth != null && request.auth.uid == userId`).
  - `get`: owner only.
  - `list`: denied (no enumerating accounts).
  - `create`: verified email owner only; `uid == userId`; exact field set via `hasAll` + `hasOnly`; `createdAt == request.time` and `updatedAt == request.time`.
  - `update`: verified email owner only; `uid` and `createdAt` immutable; only mutable profile/vault fields via `affectedKeys().hasOnly(...)`; `updatedAt == request.time`.
  - `delete`: owner only.
- **Validation**:
  - `uid`: string, 1..128 chars, matches `^[a-zA-Z0-9_\-]+$`, equals path `userId`.
  - `displayName`: string, 1..60 chars.
  - `avatarKind`: enum `['google', 'preset', 'custom']`.
  - `avatarPreset`: string, 0..32 chars, matches `^[a-z0-9_\-]*$`.
  - `googlePhotoUrl`: empty string or HTTPS URL <= 512 chars.
  - `vaultSalt`: string, 0..64 chars.
  - `vaultVerifierCipher`: string, 0..256 chars.
  - `vaultVerifierIv`: string, 0..64 chars.
  - `vaultIterations`: integer/number, `0` (vault uninitialized) or `100000..1000000`.
  - `createdAt`, `updatedAt`: Firestore timestamps.

### 2. `/users/{userId}/profiles/{profileId}` (`EncryptedApiProfile`)
- **Access**: Private owner-only (`request.auth != null && request.auth.uid == userId`).
  - `get`, `list`: owner only (`list` strictly scoped inside the owner's subcollection).
  - `create`: verified email owner only; `isValidId(profileId)`; `ownerId == userId`; exact field set via `hasAll` + `hasOnly`; `createdAt == request.time` and `updatedAt == request.time`.
  - `update`: verified email owner only; `ownerId` and `createdAt` immutable; only mutable preset fields via `affectedKeys().hasOnly(...)`; `updatedAt == request.time`.
  - `delete`: owner only.
- **Validation**:
  - `ownerId`: string, 1..128 chars, equals path `userId`.
  - `name`: string, 1..48 chars.
  - `baseUrl`: string, 8..300 chars, matches `^https?://.+`.
  - `model`: string, 0..160 chars.
  - `effort`: enum `['auto', 'none', 'low', 'medium', 'high', 'xhigh']`.
  - `keyHint`: string, 0..12 chars (masked suffix only).
  - `cipherKey`: string, 16..2048 chars (Base64 AES-256-GCM ciphertext).
  - `iv`: string, 12..64 chars (Base64 12-byte random IV).
  - `lastUsedAt`: number `>= 0`.
  - `createdAt`, `updatedAt`: Firestore timestamps.

## Adversarial Payloads ("Dirty Dozen")
1. **Cross-user read**: User B attempts `get` on `/users/userA`. -> Denied.
2. **Cross-user subcollection list**: User B attempts `list` on `/users/userA/profiles`. -> Denied.
3. **Account enumeration**: Any user attempts `list` on `/users`. -> Denied.
4. **Unverified email write**: Signed-in user with `email_verified == false` attempts `create` on `/users/{uid}/profiles/{id}`. -> Denied.
5. **Owner spoofing**: User A creates `/users/userA/profiles/p1` with `ownerId: "userB"`. -> Denied.
6. **Privilege / extra field injection**: Create includes `isAdmin: true` or `rawApiKey: "sk-..."`. -> Denied by `hasOnly`.
7. **Immutable timestamp tampering**: Update changes `createdAt` or sends backdated `updatedAt`. -> Denied.
8. **Plaintext short key smuggling**: Create sends `cipherKey: "short"` (< 16 chars) or empty `iv`. -> Denied.
9. **Oversized document DoS**: `displayName` > 60 chars, `name` > 48 chars, `cipherKey` > 2048 chars, or `googlePhotoUrl` > 512 chars. -> Denied.
10. **JavaScript URL in avatar**: `googlePhotoUrl: "javascript:alert(1)"` or `http://...`. -> Denied by `^https://.+`.
11. **Weak PBKDF2 iteration downgrade**: `vaultIterations: 1`. -> Denied (must be `0` or `>= 100000`).
12. **Path ID traversal / weird chars**: `profileId` contains `.` or `/` or exceeds 128 chars. -> Denied by `isValidId`.
