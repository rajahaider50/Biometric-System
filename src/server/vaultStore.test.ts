import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VaultStore } from './vaultStore.ts';
import { normalizeVector } from '../lib/biometricMath.ts';

function createTempStore(): { store: VaultStore; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'biovault-test-'));
  const filePath = path.join(dir, 'vault.json');
  const store = new VaultStore(filePath);
  return {
    store,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

test('Full registration, strict biometric verification, PIN check, and CNIC-locked PIN reset', () => {
  const { store, cleanup } = createTempStore();
  try {
    const faceA = normalizeVector([0.92, 0.31, 0.14, 0.77, 0.25, 0.61, 0.41, 0.88, 0.19, 0.52, 0.63, 0.29, 0.74, 0.11, 0.48, 0.81]);
    const fingerA = normalizeVector([0.21, 0.84, 0.62, 0.19, 0.77, 0.33, 0.91, 0.44, 0.12, 0.68, 0.55, 0.27, 0.83, 0.39, 0.71, 0.15]);
    const impostorFace = normalizeVector([0.11, 0.92, 0.85, 0.12, 0.91, 0.18, 0.84, 0.12, 0.79, 0.15, 0.11, 0.88, 0.16, 0.91, 0.12, 0.14]);

    const reg = store.registerUser({
      username: 'ali_raza',
      phone: '03001234567',
      cnic: '35202-1234567-1',
      pin: '135790',
      confirmPin: '135790',
      faceEmbedding: faceA,
      fingerTemplates: {
        rightFour: fingerA,
        leftFour: fingerA,
        rightThumb: fingerA,
        leftThumb: fingerA,
      },
    });

    assert.equal(reg.ok, true);
    if (!reg.ok) return;
    assert.equal(reg.user.maskedCnic, '35202-*******-1');

    // Impostor face must fail
    const badBio = store.verifyBiometric({
      identifier: 'ali_raza',
      modality: 'face',
      embedding: impostorFace,
    });
    assert.equal(badBio.ok, false);

    // Real face passes and yields challengeToken
    const goodBio = store.verifyBiometric({
      identifier: '03001234567',
      modality: 'face',
      embedding: faceA,
    });
    assert.equal(goodBio.ok, true);
    if (!goodBio.ok) return;

    // Wrong PIN fails
    const badPin = store.verifyPinAndLogin({
      challengeToken: goodBio.challengeToken,
      pin: '999999',
    });
    assert.equal(badPin.ok, false);

    // Correct PIN logs in
    const goodPin = store.verifyPinAndLogin({
      challengeToken: goodBio.challengeToken,
      pin: '135790',
    });
    assert.equal(goodPin.ok, true);

    // Wrong CNIC must block Forgot PIN reset
    const blockedReset = store.resetPinWithCnic({
      identifier: 'ali_raza',
      cnic: '35202-9999999-9',
      newPin: '246810',
      confirmNewPin: '246810',
    });
    assert.equal(blockedReset.ok, false);

    // Matching CNIC resets PIN
    const okReset = store.resetPinWithCnic({
      identifier: 'ali_raza',
      cnic: '35202-1234567-1',
      newPin: '246810',
      confirmNewPin: '246810',
    });
    assert.equal(okReset.ok, true);

    // Finger login + new PIN works
    const fingerBio = store.verifyBiometric({
      identifier: '35202-1234567-1',
      modality: 'finger',
      embedding: fingerA,
    });
    assert.equal(fingerBio.ok, true);
    if (!fingerBio.ok) return;

    const newPinLogin = store.verifyPinAndLogin({
      challengeToken: fingerBio.challengeToken,
      pin: '246810',
    });
    assert.equal(newPinLogin.ok, true);
  } finally {
    cleanup();
  }
});
