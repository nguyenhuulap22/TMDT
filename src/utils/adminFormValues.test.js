import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultComponentLayerOrder,
  generateAdminCode,
  isStudioCompatibleCategory,
  mascotComponentTypes,
  nextDisplayOrder
} from './adminFormValues.js';

test('generated admin codes fit the product, SKU, component, and template code fields', () => {
  for (const prefix of ['IDM-PROD', 'IDM-SKU', 'IDM-CMP', 'IDM-TPL']) {
    const first = generateAdminCode(prefix);
    const second = generateAdminCode(prefix);
    assert.match(first, /^[A-Z0-9-]+$/);
    assert.ok(first.length <= 50);
    assert.notEqual(first, second);
  }
});

test('component options and layer defaults match supported mascot composition types', () => {
  assert.deepEqual(mascotComponentTypes.map(({ value }) => value), [
    'body', 'ears', 'eyes', 'mouth', 'hair', 'outfit', 'accessory'
  ]);
  assert.equal(defaultComponentLayerOrder('body'), 1);
  assert.equal(defaultComponentLayerOrder('mouth'), 4);
  assert.equal(defaultComponentLayerOrder('tail', [{ layerOrder: 8 }]), 9);
});

test('display order follows existing entries and Studio categories exclude unrelated groups', () => {
  assert.equal(nextDisplayOrder([{ displayOrder: 3 }, { displayOrder: 1 }]), 4);
  assert.equal(isStudioCompatibleCategory({ slug: 'demo-outfits' }), true);
  assert.equal(isStudioCompatibleCategory({ slug: 'demo-accessories' }), true);
  assert.equal(isStudioCompatibleCategory({ slug: 'demo-mascots' }), false);
});
