import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createVault,
  decryptSecret,
  encryptSecret,
  evaluatePassphraseStrength,
  isValidVaultMetadata,
  unlockVault,
} from './cryptoVault';

test('evaluatePassphraseStrength enforces minimum length and scores strength', () => {
  assert.equal(evaluatePassphraseStrength('').valid, false);
  assert.equal(evaluatePassphraseStrength('short').valid, false);
  assert.equal(evaluatePassphraseStrength('abcdefgh').valid, true);
  assert.equal(evaluatePassphraseStrength('CorrectHorse9!Battery').score, 4);
});

test('AES-256-GCM vault roundtrips secrets and uses unique IVs', async () => {
  const { metadata, key } = await createVault('StrongVaultPass#2026', 100_000);
  assert.equal(isValidVaultMetadata(metadata), true);
  assert.equal(key.extractable, false);

  const secret = 'demo-api-credential-example-9876';
  const blob1 = await encryptSecret(key, secret);
  const blob2 = await encryptSecret(key, secret);

  assert.notEqual(blob1.iv, blob2.iv);
  assert.notEqual(blob1.cipher, blob2.cipher);
  assert.ok(!blob1.cipher.includes('demo-api-credential'));

  assert.equal(await decryptSecret(key, blob1), secret);
  assert.equal(await decryptSecret(key, blob2), secret);
});

test('unlockVault accepts correct passphrase and rejects wrong passphrase or tampered ciphertext', async () => {
  const { metadata } = await createVault('MyChessVaultKey!42', 100_000);

  const wrong = await unlockVault('WrongPassphrase!42', metadata);
  assert.equal(wrong, null);

  const right = await unlockVault('MyChessVaultKey!42', metadata);
  assert.ok(right);

  const enc = await encryptSecret(right, 'demo-secret-1234');
  // Tamper with ciphertext
  const flipped = enc.cipher.slice(0, -2) + (enc.cipher.endsWith('AA') ? 'BB' : 'AA');
  await assert.rejects(() => decryptSecret(right, { cipher: flipped, iv: enc.iv }));
});
