import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getProductImageFileError,
  MAX_PRODUCT_IMAGE_BYTES
} from './productImageValidation.js';

test('accepts supported image types up to the Media API size limit', () => {
  for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
    assert.equal(
      getProductImageFileError({ type, size: MAX_PRODUCT_IMAGE_BYTES }),
      ''
    );
  }
});

test('rejects unsupported, empty, and oversized image files', () => {
  assert.match(getProductImageFileError({ type: 'image/gif', size: 10 }), /JPEG|JPG/);
  assert.match(getProductImageFileError({ type: 'image/png', size: 0 }), /trống/);
  assert.match(
    getProductImageFileError({ type: 'image/jpeg', size: MAX_PRODUCT_IMAGE_BYTES + 1 }),
    /5 MiB/
  );
});
