import assert from 'node:assert/strict';
import test from 'node:test';
import { isAuthenticationSessionError } from './authSession.js';

test('identifies expired or invalid authentication sessions but not credential errors', () => {
  for (const error of [
    'Authentication required',
    'Invalid or expired token',
    'Session expired. Please sign in again.'
  ]) {
    assert.equal(isAuthenticationSessionError({
      response: { status: 401, data: { error } }
    }), true);
  }

  assert.equal(isAuthenticationSessionError({
    response: { status: 401, data: { error: 'Invalid email or password' } }
  }), false);
  assert.equal(isAuthenticationSessionError({
    response: { status: 403, data: { error: 'Insufficient permissions' } }
  }), false);
});
