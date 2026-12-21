import assert from 'node:assert/strict';
import test from 'node:test';
import {
  shouldAutoSaveStudioDraft,
  studioDesignPayload
} from './mascotStudioAdapter.js';

const baseDesign = {
  templateId: '1',
  sizeId: '2',
  name: 'Mascot test',
  components: [],
  items: []
};

test('rounds design transforms to the database decimal precision', () => {
  const payload = studioDesignPayload({
    ...baseDesign,
    components: [{
      componentId: '1',
      supportsRecolor: false,
      positionX: 123.7109375,
      positionY: 168.046875,
      scale: 1.2345,
      rotation: 8.126,
      layerOrder: 20
    }],
    items: [{
      variant_id: '9',
      quantity: 1,
      position_x: -2.346,
      position_y: 4.567,
      scale: 0.876,
      rotation: -12.345,
      layer_order: 30
    }]
  });

  assert.deepEqual(payload.components[0], {
    componentId: '1',
    selectedColor: null,
    positionX: 123.71,
    positionY: 168.05,
    scale: 1.23,
    rotation: 8.13,
    layerOrder: 20
  });
  assert.deepEqual(payload.items[0], {
    variantId: '9',
    quantity: 1,
    selectedColor: null,
    positionX: -2.35,
    positionY: 4.57,
    scale: 0.88,
    rotation: -12.35,
    layerOrder: 30
  });
});

test('rejects non-finite design transforms before sending them to the API', () => {
  assert.throws(() => studioDesignPayload({
    ...baseDesign,
    components: [{
      componentId: '1',
      positionX: Number.NaN
    }]
  }), /Thông số vị trí hoặc biến đổi/);
});

test('does not auto-save while an incompatible device draft is being preserved', () => {
  const design = { id: '' };

  assert.equal(shouldAutoSaveStudioDraft({
    design,
    designReady: true,
    hasDraftConflict: true
  }), false);
  assert.equal(shouldAutoSaveStudioDraft({
    design,
    designReady: true,
    hasDraftConflict: false
  }), true);
  assert.equal(shouldAutoSaveStudioDraft({
    design: { id: 'saved-design' },
    designReady: true,
    hasDraftConflict: false
  }), false);
});
