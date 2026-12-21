import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getRegistrationPasswordError,
  getRegistrationPhoneError
} from './registrationValidation.js';

test('matches Backend password requirements', () => {
  assert.equal(getRegistrationPasswordError('Mascot#2026'), '');
  assert.match(getRegistrationPasswordError('short'), /8 ký tự/);
  assert.match(getRegistrationPasswordError('lowercase#2026'), /chữ hoa/);
  assert.match(getRegistrationPasswordError('Uppercase2026'), /ký tự đặc biệt/);
  assert.match(getRegistrationPasswordError(`Aa#${'é'.repeat(35)}`), /72 byte/);
});

test('allows an omitted phone number but validates one when provided', () => {
  assert.equal(getRegistrationPhoneError(''), '');
  assert.equal(getRegistrationPhoneError('090 123 4567'), '');
  assert.match(getRegistrationPhoneError('not-a-phone'), /không hợp lệ/);
});
