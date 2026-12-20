import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_GLB_SIZE,
  MAX_MASCOT_IMAGE_SIZE,
  validateGLBFile,
  validateMascotImage
} from '../src/utils/mascotAssetValidation.js';

function glbFile({ name = 'model.glb', type = 'model/gltf-binary', size = 12, magic = 0x46546c67, version = 2, length = 12 } = {}) {
  const buffer = new ArrayBuffer(12);
  const view = new DataView(buffer);
  view.setUint32(0, magic, true);
  view.setUint32(4, version, true);
  view.setUint32(8, length, true);
  return {
    name,
    type,
    size,
    slice: () => ({ arrayBuffer: async () => buffer })
  };
}

test('accepts GLB 2.0 with a matching file length', async () => {
  const file = glbFile();
  assert.equal(await validateGLBFile(file), file);
});

test('rejects a wrong extension, invalid GLB header, and oversized file', async () => {
  await assert.rejects(validateGLBFile(glbFile({ name: 'model.gltf' })), /\.glb/);
  await assert.rejects(validateGLBFile(glbFile({ magic: 0 })), /GLB 2\.0/);
  await assert.rejects(validateGLBFile(glbFile({ size: MAX_GLB_SIZE + 1 })), /50 MB/);
  await assert.rejects(validateGLBFile(glbFile({ length: 11 })), /không khớp/);
});

test('accepts supported image types and rejects unsupported or oversized files', () => {
  const image = { type: 'image/webp', size: 128 };
  assert.equal(validateMascotImage(image), image);
  assert.throws(() => validateMascotImage({ type: 'image/svg+xml', size: 128 }), /PNG, JPEG hoặc WebP/);
  assert.throws(() => validateMascotImage({ type: 'image/png', size: MAX_MASCOT_IMAGE_SIZE + 1 }), /5 MB/);
});
