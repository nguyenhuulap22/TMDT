import test from 'node:test';
import assert from 'node:assert/strict';
import { isLegacy2DMascotProduct } from '../src/utils/productVisibility.js';

test('identifies only generated Mascot Idol and Doll Idol products as legacy 2D', () => {
  assert.equal(isLegacy2DMascotProduct({ category: 'mascot', artwork_source: 'generated' }), true);
  assert.equal(isLegacy2DMascotProduct({ category: 'doll', artwork_source: 'generated' }), true);
  assert.equal(isLegacy2DMascotProduct({ category: 'outfit', artwork_source: 'generated' }), false);
  assert.equal(isLegacy2DMascotProduct({ category: 'mascot', artwork_source: '3d-model' }), false);
});
