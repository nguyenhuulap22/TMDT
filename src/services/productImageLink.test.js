import assert from 'node:assert/strict';
import test from 'node:test';
import { ensureCatalogImageLinked } from './productImageLink.js';

function createCatalogService(initialImages = []) {
  const images = [...initialImages];
  const added = [];
  return {
    images,
    added,
    async getAdminCatalog() {
      return { data: { images: [...images] } };
    },
    async addCatalogImage(productId, url, isPrimary) {
      added.push({ productId, url, isPrimary });
      images.push({ id: String(images.length + 1), url, isPrimary });
    }
  };
}

test('links a Cloudinary URL once and verifies the ProductImage record', async () => {
  const catalog = createCatalogService();
  const images = await ensureCatalogImageLinked(
    'product-1',
    'https://res.cloudinary.com/demo/products/new.png',
    catalog
  );

  assert.equal(catalog.added.length, 1);
  assert.deepEqual(catalog.added[0], {
    productId: 'product-1',
    url: 'https://res.cloudinary.com/demo/products/new.png',
    isPrimary: true
  });
  assert.equal(images.length, 1);
});

test('does not add the image again when a retry finds its saved URL', async () => {
  const url = 'https://res.cloudinary.com/demo/products/retry.png';
  const catalog = createCatalogService([{ id: 'existing', imageUrl: url }]);
  const images = await ensureCatalogImageLinked('product-1', url, catalog);

  assert.equal(catalog.added.length, 0);
  assert.equal(images.length, 1);
});

test('does not report success when the ProductImage record is not persisted', async () => {
  const catalog = {
    async getAdminCatalog() {
      return { data: { images: [] } };
    },
    async addCatalogImage() {}
  };

  await assert.rejects(
    ensureCatalogImageLinked('product-1', 'https://res.cloudinary.com/demo/products/lost.png', catalog),
    /Chưa xác nhận được ảnh/
  );
});
