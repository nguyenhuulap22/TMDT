import assert from 'node:assert/strict';
import test from 'node:test';
import { getRegistrationPasswordError } from './registrationValidation.js';

test('matches Backend password requirements', () => {
  assert.equal(getRegistrationPasswordError('Mascot#2026'), '');
  assert.match(getRegistrationPasswordError('short'), /8 ký tự/);
  assert.match(getRegistrationPasswordError('lowercase#2026'), /chữ hoa/);
  assert.match(getRegistrationPasswordError('Uppercase2026'), /ký tự đặc biệt/);
  assert.match(getRegistrationPasswordError(`Aa#${'é'.repeat(35)}`), /72 byte/);
});
