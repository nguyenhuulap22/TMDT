import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const manifestPath = fileURLToPath(new URL('../public/models/ready-made/idolmate_ready_mascots.json', import.meta.url));
const assetRoot = path.dirname(manifestPath);
const readyMascots = JSON.parse(readFileSync(manifestPath, 'utf8'));

test('ready-made catalog contains four complete, non-customizable GLB products', () => {
  assert.equal(readyMascots.length, 4);
  assert.equal(new Set(readyMascots.map(item => item.id)).size, 4);

  for (const product of readyMascots) {
    assert.equal(product.productType, 'ready-made');
    assert.equal(product.isCustomizable, false);
    assert.equal(product.gallery.length, 3);

    const modelPath = path.join(assetRoot, path.basename(product.modelUrl));
    const model = readFileSync(modelPath);
    assert.equal(model.toString('ascii', 0, 4), 'glTF');
    assert.equal(model.readUInt32LE(4), 2);
    assert.equal(model.readUInt32LE(8), model.length);

    for (const imageUrl of [product.image, ...product.gallery]) {
      const imagePath = path.join(assetRoot, ...imageUrl.replace('/models/ready-made/', '').split('/'));
      assert.ok(readFileSync(imagePath).length > 0, `Missing product image: ${imageUrl}`);
    }
  }
});
