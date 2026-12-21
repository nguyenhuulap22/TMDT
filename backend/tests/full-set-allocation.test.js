import assert from 'node:assert/strict';
import test from 'node:test';
import {
  rollSecret,
  secretRateBasisPoints
} from '../src/blind-boxes/full-set-allocation.js';

test('interprets Secret rate values as percentages, including the 5 percent boundary', () => {
  assert.equal(secretRateBasisPoints('5'), 500);
  assert.equal(rollSecret('5', 499), true);
  assert.equal(rollSecret('5', 500), false);
  assert.equal(rollSecret('0', 0), false);
  assert.equal(rollSecret('100', 9999), true);
});

test('rejects invalid Secret rates and rolls', () => {
  assert.throws(() => secretRateBasisPoints('100.01'), /Secret rate is invalid/);
  assert.throws(() => rollSecret('5', 10000), /0 to 9999/);
});
