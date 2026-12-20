import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'favorites-test-secret-long-enough-for-hs256';

function makeProduct(id, overrides = {}) {
  const category = {
    categoryId: BigInt(id + 100),
    categoryName: overrides.categoryName ?? 'Mascots',
    slug: overrides.categorySlug ?? 'mascots',
    status: overrides.categoryStatus ?? 'ACTIVE'
  };
  return {
    productId: BigInt(id),
    categoryId: category.categoryId,
    productCode: `P-${id}`,
    productName: overrides.productName ?? `Product ${id}`,
    slug: `product-${id}`,
    description: 'Public product description',
    price: overrides.price ?? '10000.00',
    isCustomizable: false,
    isHidden: overrides.isHidden ?? false,
    status: overrides.status ?? 'ACTIVE',
    category,
    images: [
      { imageUrl: `/images/${id}-primary.png`, isPrimary: true, displayOrder: 0 },
      { imageUrl: `/images/${id}-secondary.png`, isPrimary: false, displayOrder: 1 }
    ],
    variants: [
      { stockQuantity: overrides.stockQuantity ?? 3, status: 'ACTIVE' },
      { stockQuantity: 100, status: 'INACTIVE' }
    ]
  };
}

function makeFavoritesApp({ products = [], favorites = [] } = {}) {
  const storedProducts = products.map(product => ({ ...product }));
  const storedFavorites = favorites.map(favorite => ({ ...favorite }));
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'CUSTOMER' },
    { userId: 2n, status: 'ACTIVE', role: 'CUSTOMER' }
  ];

  function isPublicProduct(product) {
    return product
      && product.status === 'ACTIVE'
      && !product.isHidden
      && product.category.status === 'ACTIVE';
  }

  function matchesFavorite(favorite, where = {}) {
    if (where.userId !== undefined && favorite.userId !== where.userId) return false;
    if (where.productId !== undefined && favorite.productId !== where.productId) return false;
    const product = storedProducts.find(item => item.productId === favorite.productId);
    if (where.product && !isPublicProduct(product)) return false;
    return true;
  }

  function hydrateFavorite(favorite) {
    if (!favorite) return null;
    const product = storedProducts.find(item => item.productId === favorite.productId);
    return {
      ...favorite,
      product: {
        ...product,
        variants: product.variants.filter(variant => variant.status === 'ACTIVE')
      }
    };
  }

  const prismaClient = {
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      }
    },
    product: {
      async findFirst({ where }) {
        return storedProducts.find(product => (
          product.productId === where.productId
          && product.status === where.status
          && product.isHidden === where.isHidden
          && product.category.status === where.category.status
        )) ?? null;
      }
    },
    userFavorite: {
      async count({ where }) {
        return storedFavorites.filter(favorite => matchesFavorite(favorite, where)).length;
      },
      async findMany({ where, orderBy, skip = 0, take = storedFavorites.length }) {
        const found = storedFavorites.filter(favorite => matchesFavorite(favorite, where));
        found.sort((left, right) => {
          const firstOrder = orderBy[0];
          if (firstOrder.product) {
            const field = Object.keys(firstOrder.product)[0];
            const direction = firstOrder.product[field];
            const leftProduct = storedProducts.find(item => item.productId === left.productId);
            const rightProduct = storedProducts.find(item => item.productId === right.productId);
            const comparison = leftProduct[field] < rightProduct[field] ? -1 : 1;
            if (leftProduct[field] !== rightProduct[field]) {
              return direction === 'desc' ? -comparison : comparison;
            }
          } else {
            const field = Object.keys(firstOrder)[0];
            const direction = firstOrder[field];
            if (left[field] !== right[field]) {
              const comparison = left[field] < right[field] ? -1 : 1;
              return direction === 'desc' ? -comparison : comparison;
            }
          }
          return left.productId < right.productId ? -1 : 1;
        });
        return found.slice(skip, skip + take).map(hydrateFavorite);
      },
      async findUnique({ where }) {
        const { userId, productId } = where.userId_productId;
        return hydrateFavorite(storedFavorites.find(favorite => (
          favorite.userId === userId && favorite.productId === productId
        )));
      },
      async create({ data }) {
        if (storedFavorites.some(favorite => (
          favorite.userId === data.userId && favorite.productId === data.productId
        ))) {
          const error = new Error('Unique constraint');
          error.code = 'P2002';
          throw error;
        }
        const favorite = { ...data };
        storedFavorites.push(favorite);
        return hydrateFavorite(favorite);
      },
      async deleteMany({ where }) {
        const index = storedFavorites.findIndex(favorite => (
          favorite.userId === where.userId && favorite.productId === where.productId
        ));
        if (index < 0) return { count: 0 };
        storedFavorites.splice(index, 1);
        return { count: 1 };
      }
    }
  };
  const app = createApp({ prismaClient, jwtSecret });
  const tokenFor = userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' });
  return { app, tokenFor, storedFavorites };
}

test('adds and lists public favorites for the authenticated user', async () => {
  const appState = makeFavoritesApp({ products: [makeProduct(1)] });
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const created = await request(appState.app)
    .post('/api/v1/favorites')
    .set(headers)
    .send({ productId: '1' });
  const list = await request(appState.app)
    .get('/api/v1/favorites')
    .set(headers);

  assert.equal(created.status, 201);
  assert.equal(created.body.favorite.product.id, '1');
  assert.equal(created.body.alreadyFavorited, false);
  assert.equal(list.status, 200);
  assert.equal(list.body.total, 1);
  assert.equal(list.body.favorites[0].product.productName, 'Product 1');
  assert.equal(list.body.favorites[0].product.availability, 'IN_STOCK');
  assert.equal('status' in list.body.favorites[0].product, false);
  assert.equal('isHidden' in list.body.favorites[0].product, false);
});

test('does not create duplicate favorites and responds with the existing favorite', async () => {
  const appState = makeFavoritesApp({ products: [makeProduct(1)] });
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  await request(appState.app).post('/api/v1/favorites').set(headers).send({ productId: '1' });
  const duplicate = await request(appState.app)
    .post('/api/v1/favorites')
    .set(headers)
    .send({ productId: '1' });

  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.body.alreadyFavorited, true);
  assert.equal(appState.storedFavorites.length, 1);
});

test('marks a public favorite as out of stock when no active variants have inventory', async () => {
  const appState = makeFavoritesApp({
    products: [makeProduct(1, { stockQuantity: 0 })],
    favorites: [{
      userId: 1n,
      productId: 1n,
      createdAt: new Date('2026-01-01T00:00:00.000Z')
    }]
  });
  const response = await request(appState.app)
    .get('/api/v1/favorites')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.favorites[0].product.availability, 'OUT_OF_STOCK');
  assert.equal(response.body.favorites[0].product.stockQuantity, 0);
});

test('isolates favorite lists by JWT user and requires valid authentication', async () => {
  const appState = makeFavoritesApp({
    products: [makeProduct(1)],
    favorites: [
      { userId: 1n, productId: 1n, createdAt: new Date('2026-01-01T00:00:00.000Z') },
      { userId: 2n, productId: 1n, createdAt: new Date('2026-01-02T00:00:00.000Z') }
    ]
  });
  const firstUserList = await request(appState.app)
    .get('/api/v1/favorites')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`);
  const noToken = await request(appState.app).get('/api/v1/favorites');
  const invalidToken = await request(appState.app)
    .get('/api/v1/favorites')
    .set('Authorization', 'Bearer invalid-token');

  assert.equal(firstUserList.status, 200);
  assert.equal(firstUserList.body.total, 1);
  assert.equal(firstUserList.body.favorites.length, 1);
  assert.equal(noToken.status, 401);
  assert.equal(invalidToken.status, 401);
});

test('rejects missing, hidden, inactive and unavailable-category products', async () => {
  const appState = makeFavoritesApp({
    products: [
      makeProduct(1),
      makeProduct(2, { status: 'INACTIVE' }),
      makeProduct(3, { isHidden: true }),
      makeProduct(4, { categoryStatus: 'INACTIVE' })
    ]
  });
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const unavailableIds = ['999', '2', '3', '4'];
  const responses = [];
  for (const productId of unavailableIds) {
    responses.push(await request(appState.app)
      .post('/api/v1/favorites')
      .set(headers)
      .send({ productId }));
  }

  assert.deepEqual(responses.map(response => response.status), [404, 404, 404, 404]);
  assert.equal(appState.storedFavorites.length, 0);
});

test('supports database pagination and sorting by product name', async () => {
  const appState = makeFavoritesApp({
    products: [
      makeProduct(1, { productName: 'Zebra' }),
      makeProduct(2, { productName: 'Alpha' }),
      makeProduct(3, { productName: 'Mochi' })
    ],
    favorites: [
      { userId: 1n, productId: 1n, createdAt: new Date('2026-01-01T00:00:00.000Z') },
      { userId: 1n, productId: 2n, createdAt: new Date('2026-01-02T00:00:00.000Z') },
      { userId: 1n, productId: 3n, createdAt: new Date('2026-01-03T00:00:00.000Z') }
    ]
  });
  const response = await request(appState.app)
    .get('/api/v1/favorites?page=2&limit=1&sortBy=name&sortOrder=asc')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.total, 3);
  assert.equal(response.body.page, 2);
  assert.equal(response.body.favorites[0].product.productName, 'Mochi');
});

test('removes only the current user favorite and returns 404 when absent', async () => {
  const appState = makeFavoritesApp({
    products: [makeProduct(1)],
    favorites: [{ userId: 2n, productId: 1n, createdAt: new Date() }]
  });
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const foreignFavorite = await request(appState.app)
    .delete('/api/v1/favorites/1')
    .set(headers);
  await request(appState.app)
    .post('/api/v1/favorites')
    .set(headers)
    .send({ productId: '1' });
  const deleted = await request(appState.app)
    .delete('/api/v1/favorites/1')
    .set(headers);

  assert.equal(foreignFavorite.status, 404);
  assert.equal(deleted.status, 200);
  assert.equal(appState.storedFavorites.length, 1);
  assert.equal(appState.storedFavorites[0].userId, 2n);
});

test('validates product IDs, request body and pagination', async () => {
  const appState = makeFavoritesApp({ products: [makeProduct(1)] });
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const invalidPath = await request(appState.app)
    .delete('/api/v1/favorites/0')
    .set(headers);
  const invalidBody = await request(appState.app)
    .post('/api/v1/favorites')
    .set(headers)
    .send({ productId: '1', userId: '2' });
  const invalidQuery = await request(appState.app)
    .get('/api/v1/favorites?limit=999')
    .set(headers);

  assert.equal(invalidPath.status, 400);
  assert.equal(invalidBody.status, 400);
  assert.equal(invalidQuery.status, 400);
});
