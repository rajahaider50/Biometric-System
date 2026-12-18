import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cosineSimilarity,
  evaluateDistanceCalibration,
  maskCnic,
  matchBiometricVectors,
  normalizeCnic,
  normalizePhone,
  normalizeVector,
  validatePin,
} from './biometricMath.ts';

test('CNIC normalization and masking work strictly', () => {
  assert.equal(normalizeCnic('3520212345671'), '35202-1234567-1');
  assert.equal(normalizeCnic('35202-1234567-1'), '35202-1234567-1');
  assert.equal(normalizeCnic('12345'), null);
  assert.equal(maskCnic('3520212345671'), '35202-*******-1');
});

test('Phone and 6-digit PIN validation', () => {
  assert.equal(normalizePhone('03001234567'), '+923001234567');
  assert.equal(normalizePhone('+923001234567'), '+923001234567');
  assert.equal(normalizePhone('123'), null);
  assert.equal(validatePin('246810'), true);
  assert.equal(validatePin('12345'), false);
  assert.equal(validatePin('12a456'), false);
});

test('Distance calibration returns -, 0.00 green lock, and + accurately', () => {
  const noHand = evaluateDistanceCalibration(0.05, 0.55, 0.8);
  assert.equal(noHand.status, 'no_hand');
  assert.equal(noHand.displayValue, '--');

  const tooClose = evaluateDistanceCalibration(0.85, 0.55, 0.8);
  assert.equal(tooClose.status, 'too_close');
  assert.ok(tooClose.offset > 0);
  assert.ok(tooClose.displayValue.startsWith('+'));

  const tooFar = evaluateDistanceCalibration(0.28, 0.55, 0.8);
  assert.equal(tooFar.status, 'too_far');
  assert.ok(tooFar.offset < 0);
  assert.ok(tooFar.displayValue.startsWith('-'));

  const locked = evaluateDistanceCalibration(0.55, 0.55, 0.75);
  assert.equal(locked.status, 'locked');
  assert.equal(locked.displayValue, '0.00');
  assert.equal(locked.progressPct, 50);
});

test('Biometric vector matching accepts identical user and rejects impostor', () => {
  const userA = normalizeVector([0.9, 0.4, 0.2, 0.8, 0.1, 0.6, 0.3, 0.7]);
  const userANear = normalizeVector([0.89, 0.41, 0.21, 0.79, 0.11, 0.59, 0.31, 0.69]);
  const impostor = normalizeVector([0.1, 0.9, 0.8, 0.1, 0.9, 0.2, 0.7, 0.1]);

  assert.ok(cosineSimilarity(userA, userANear) > 0.98);
  const pass = matchBiometricVectors(userA, userANear, 'face');
  assert.equal(pass.matched, true);

  const reject = matchBiometricVectors(userA, impostor, 'face');
  assert.equal(reject.matched, false);
});
