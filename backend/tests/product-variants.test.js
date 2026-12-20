import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'product-variant-test-secret-with-more-than-thirty-two-characters';

function makeVariantApp() {
  const product = { productId: 1n, isCustomizable: true };
  const users = [
    { userId: 1n, role: 'ADMIN', status: 'ACTIVE' },
    { userId: 2n, role: 'CUSTOMER', status: 'ACTIVE' }
  ];
  const variants = [];
  const accessories = [];
  let nextId = 1n;
  const productVariant = {
    async create({ data }) {
      if (variants.some(item => item.sku === data.sku)) {
        const error = new Error('Unique constraint');
        error.code = 'P2002';
        throw error;
      }
      const variant = { variantId: nextId++, ...data };
      variants.push(variant);
      return variant;
    },
    async findFirst({ where }) {
      return variants.find(item =>
        item.productId === where.productId && item.variantId === where.variantId
      ) ?? null;
    },
    async update({ where, data }) {
      const variant = variants.find(item => item.variantId === where.variantId);
      if (!variant) throw new Error('Variant not found');
      Object.assign(variant, data);
      return variant;
    },
    async delete() {
      assert.fail('Variant must be deactivated rather than deleted');
    }
  };
  const productMascotAccessory = {
    async upsert({ where, create, update }) {
      let accessory = accessories.find(item => item.productId === where.productId);
      if (accessory) Object.assign(accessory, update);
      else {
        accessory = {
          defaultPositionX: 0,
          defaultPositionY: 0,
          defaultScale: 1,
          defaultRotation: 0,
          defaultLayerOrder: 100,
          isActive: true,
          ...create
        };
        accessories.push(accessory);
      }
      return accessory;
    },
    async updateMany({ where, data }) {
      const matching = accessories.filter(item =>
        item.productId === where.productId
        && (where.isActive === undefined || item.isActive === where.isActive)
      );
      matching.forEach(item => Object.assign(item, data));
      return { count: matching.length };
    }
  };
  const prismaClient = {
    product: {
      async findUnique({ where }) {
        return where.productId === product.productId ? product : null;
      }
    },
    productVariant,
    productMascotAccessory,
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      }
    },
    async $queryRaw() {
      return [];
    },
    async $transaction(operation) {
      return operation(prismaClient);
    }
  };
  const app = createApp({ prismaClient, jwtSecret, jwtExpiresIn: '1h' });
  const tokenFor = userId => jwt.sign({ sub: String(userId) }, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '1h'
  });
  return { app, variants, accessories, tokenFor };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

const variantBody = overrides => ({
  sku: 'IDM-PINK-01',
  variantName: 'Pink',
  colorName: 'Pink',
  colorHex: '#d77ca9',
  price: '125000.00',
  stockQuantity: 4,
  ...overrides
});

test('ADMIN can create/update variants and deactivate without deleting order references', async () => {
  const { app, variants, tokenFor } = makeVariantApp();
  const admin = auth(tokenFor(1));
  const created = await request(app)
    .post('/api/v1/products/1/variants')
    .set(admin)
    .send(variantBody());
  const updated = await request(app)
    .patch(`/api/v1/products/1/variants/${created.body.variant.id}`)
    .set(admin)
    .send({ stockQuantity: 0, price: '130000.00' });
  const deactivated = await request(app)
    .delete(`/api/v1/products/1/variants/${created.body.variant.id}`)
    .set(admin);

  assert.equal(created.status, 201);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.variant.stockQuantity, 0);
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.variant.status, 'INACTIVE');
  assert.equal(variants.length, 1);
});

test('variant management is ADMIN-only and validates input and product ownership', async () => {
  const { app, tokenFor } = makeVariantApp();
  const customer = auth(tokenFor(2));
  const admin = auth(tokenFor(1));
  const forbidden = await request(app)
    .post('/api/v1/products/1/variants')
    .set(customer)
    .send(variantBody());
  const invalid = await request(app)
    .post('/api/v1/products/1/variants')
    .set(admin)
    .send(variantBody({ stockQuantity: -1 }));
  const missingProduct = await request(app)
    .post('/api/v1/products/2/variants')
    .set(admin)
    .send(variantBody());

  assert.equal(forbidden.status, 403);
  assert.equal(invalid.status, 400);
  assert.equal(missingProduct.status, 404);
});

test('Mascot Studio accessory configuration is ADMIN-only and deactivates without deleting', async () => {
  const { app, accessories, tokenFor } = makeVariantApp();
  const admin = auth(tokenFor(1));
  const customer = auth(tokenFor(2));
  const forbidden = await request(app)
    .put('/api/v1/products/1/mascot-accessory')
    .set(customer)
    .send({ studioImageUrl: 'https://cdn.example/transparent.png' });
  const saved = await request(app)
    .put('/api/v1/products/1/mascot-accessory')
    .set(admin)
    .send({ studioImageUrl: 'https://cdn.example/transparent.png' });
  const disabled = await request(app)
    .delete('/api/v1/products/1/mascot-accessory')
    .set(admin);

  assert.equal(forbidden.status, 403);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.accessory.studioImageUrl, 'https://cdn.example/transparent.png');
  assert.equal(disabled.status, 200);
  assert.equal(disabled.body.deactivated, true);
  assert.equal(accessories.length, 1);
  assert.equal(accessories[0].isActive, false);
});
