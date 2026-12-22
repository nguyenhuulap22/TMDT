import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'cart-test-secret-long-enough-for-hs256';

function makeVariant({
  variantId = 10,
  productId = 1,
  status = 'ACTIVE',
  productStatus = 'ACTIVE',
  isHidden = false,
  categoryStatus = 'ACTIVE',
  stockQuantity = 5,
  price = '1500.00'
} = {}) {
  return {
    variantId: BigInt(variantId),
    productId: BigInt(productId),
    sku: `SKU-${variantId}`,
    variantName: 'Standard',
    price,
    stockQuantity,
    imageUrl: null,
    status,
    product: {
      productId: BigInt(productId),
      productName: `Product ${productId}`,
      price: '2000.00',
      status: productStatus,
      isHidden,
      category: { status: categoryStatus },
      images: [{ imageUrl: `/products/${productId}.png` }]
    }
  };
}

function makeDesign({
  designId = 20,
  userId = 1,
  status = 'DRAFT',
  totalPrice = '12000.00',
  sizeCmSnapshot = 20,
  previewImageUrl = '/designs/20.png'
} = {}) {
  return {
    designId: BigInt(designId),
    userId: BigInt(userId),
    designName: `Design ${designId}`,
    sizeCmSnapshot,
    status,
    totalPrice,
    previewImageUrl
  };
}

function makeSeries({
  seriesId = 30,
  status = 'ACTIVE',
  categoryStatus = 'ACTIVE',
  randomPrice = '2500.00',
  fullSetPrice = '10000.00',
  randomStock = 5,
  fullSetStock = 2
} = {}) {
  return {
    seriesId: BigInt(seriesId),
    seriesName: `Series ${seriesId}`,
    status,
    category: categoryStatus === null ? null : { status: categoryStatus },
    boxImageUrl: `/blindbox/${seriesId}.png`,
    randomPrice,
    fullSetPrice,
    randomStock,
    fullSetStock,
    fullSetEnabled: fullSetStock > 0,
    fullSetRequiresSecret: false,
    randomSecretRemainder: 0,
    secretRate: '0.00'
  };
}

function makeFigure({
  figureId = 40,
  seriesId = 30,
  status = 'ACTIVE',
  selectPrice = '3000.00',
  selectStock = 3,
  isSecret = false
} = {}) {
  return {
    figureId: BigInt(figureId),
    seriesId: BigInt(seriesId),
    figureName: `Figure ${figureId}`,
    imageUrl: `/figures/${figureId}.png`,
    isSecret,
    status,
    selectPrice,
    selectStock,
    physicalStock: selectStock,
    randomStock: selectStock,
    fullSetStock: selectStock
  };
}

function makeCartApp({
  variants = [makeVariant()],
  designs = [makeDesign()],
  series = [makeSeries()],
  figures = [makeFigure()],
  orderDesignIds = []
} = {}) {
  const state = {
    cart: null,
    items: [],
    nextCartId: 1n,
    nextItemId: 1n,
    orderDesignIds: [...orderDesignIds]
  };
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'CUSTOMER' },
    { userId: 2n, status: 'ACTIVE', role: 'CUSTOMER' },
    { userId: 3n, status: 'ACTIVE', role: 'ADMIN' }
  ];

  function cartWithItems(cart) {
    return cart ? {
      ...cart,
      items: state.items
        .filter(item => item.cartId === cart.cartId)
        .sort((left, right) => (left.cartItemId < right.cartItemId ? -1 : 1))
        .map(item => ({
          ...item,
          design: item.designId === null
            ? null
            : {
                sizeCmSnapshot: designs.find(design => design.designId === item.designId)?.sizeCmSnapshot
              }
        }))
    } : null;
  }

  function matchesItem(item, where) {
    return Object.entries(where).every(([key, value]) => {
      if (key === 'cartItemId' && value && typeof value === 'object' && 'not' in value) {
        return item.cartItemId !== value.not;
      }
      return item[key] === value;
    });
  }

  const prismaClient = {
    async $queryRaw() {
      return [];
    },
    async $transaction(callback) {
      const snapshot = structuredClone(state);
      try {
        return await callback(prismaClient);
      } catch (error) {
        Object.assign(state, snapshot);
        throw error;
      }
    },
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      }
    },
    cart: {
      async findUnique({ where }) {
        return state.cart?.userId === where.userId ? cartWithItems(state.cart) : null;
      },
      async upsert({ where, create, update }) {
        if (state.cart?.userId === where.userId) {
          Object.assign(state.cart, update);
          return { ...state.cart };
        }
        state.cart = { cartId: state.nextCartId++, ...create };
        return { ...state.cart };
      },
      async update({ where, data }) {
        if (!state.cart || state.cart.cartId !== where.cartId) throw new Error('Cart not found');
        Object.assign(state.cart, data);
        return { ...state.cart };
      }
    },
    cartItem: {
      async findFirst({ where }) {
        return state.items.find(item => matchesItem(item, where)) ?? null;
      },
      async create({ data }) {
        const item = { cartItemId: state.nextItemId++, ...data };
        state.items.push(item);
        return { ...item };
      },
      async update({ where, data }) {
        const item = state.items.find(row => row.cartItemId === where.cartItemId);
        if (!item) throw new Error('Cart item not found');
        Object.assign(item, data);
        return { ...item };
      },
      async delete({ where }) {
        const index = state.items.findIndex(item => item.cartItemId === where.cartItemId);
        if (index < 0) throw new Error('Cart item not found');
        return state.items.splice(index, 1)[0];
      },
      async deleteMany({ where }) {
        const before = state.items.length;
        state.items = state.items.filter(item => !matchesItem(item, where));
        return { count: before - state.items.length };
      }
    },
    productVariant: {
      async findUnique({ where }) {
        return variants.find(item => item.variantId === where.variantId) ?? null;
      }
    },
    mascotDesign: {
      async findUnique({ where }) {
        return designs.find(item => item.designId === where.designId) ?? null;
      }
    },
    orderItem: {
      async count({ where }) {
        return state.orderDesignIds.includes(where.designId) ? 1 : 0;
      }
    },
    blindboxSeries: {
      async findUnique({ where }) {
        return series.find(item => item.seriesId === where.seriesId) ?? null;
      }
    },
    blindboxFigure: {
      async findFirst({ where }) {
        return figures.find(item => item.figureId === where.figureId
          && item.seriesId === where.seriesId
          && item.status === where.status
          && (where.isSecret === undefined || item.isSecret === where.isSecret)) ?? null;
      }
    },
    blindboxSeriesFullSetFigure: {
      async findMany({ where }) {
        return figures
          .filter(item => item.seriesId === where.seriesId
            && item.status === 'ACTIVE'
            && !item.isSecret)
          .slice(0, 5)
          .map(item => ({
            seriesId: item.seriesId,
            figureId: item.figureId,
            requiredQuantity: 1,
            figure: item
          }));
      }
    }
  };

  return {
    app: createApp({ prismaClient, jwtSecret }),
    tokenFor: userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' }),
    state
  };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

test('requires authentication and returns an empty cart for a new user', async () => {
  const state = makeCartApp();
  const noToken = await request(state.app).get('/api/v1/cart');
  const empty = await request(state.app)
    .get('/api/v1/cart')
    .set(auth(state.tokenFor(1)));

  assert.equal(noToken.status, 401);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.cart, {
    id: null,
    items: [],
    itemCount: 0,
    subtotal: '0.00'
  });
});

test('cart access is limited to authenticated CUSTOMER accounts', async () => {
  const state = makeCartApp();
  const admin = await request(state.app)
    .get('/api/v1/cart')
    .set(auth(state.tokenFor(3)));

  assert.equal(admin.status, 403);
});

test('adds product, custom design and blind box items to one cart with database prices', async () => {
  const state = makeCartApp();
  const headers = auth(state.tokenFor(1));
  const product = await request(state.app)
    .post('/api/v1/cart/items').set(headers)
    .send({ variantId: '10', quantity: 2, price: '0.01' });
  const design = await request(state.app)
    .post('/api/v1/cart/items').set(headers)
    .send({ designId: '20' });
  const blindbox = await request(state.app)
    .post('/api/v1/cart/items').set(headers)
    .send({ seriesId: '30', figureId: '40', blindboxMode: 'SELECT' });
  const cart = await request(state.app).get('/api/v1/cart').set(headers);

  assert.equal(product.status, 400);
  assert.equal(design.status, 201);
  assert.equal(blindbox.status, 201);
  assert.equal(cart.status, 200);
  assert.deepEqual(cart.body.cart.items.map(item => item.type), [
    'MASCOT_DESIGN',
    'BLINDBOX'
  ]);
  assert.equal(cart.body.cart.items[0].unitPrice, '12000.00');
  assert.equal(cart.body.cart.items[0].sizeCm, 20);
  assert.equal(cart.body.cart.items[1].unitPrice, '3000.00');
  assert.equal(cart.body.cart.subtotal, '15000.00');

  const productAdded = await request(state.app)
    .post('/api/v1/cart/items').set(headers)
    .send({ variantId: '10', quantity: 2 });
  assert.equal(productAdded.status, 201);
  assert.equal(productAdded.body.cart.items.length, 3);
  assert.equal(productAdded.body.cart.items[2].unitPrice, '1500.00');
  assert.equal(productAdded.body.cart.items[2].name, 'Product 1');
  assert.equal(productAdded.body.cart.subtotal, '18000.00');
});

test('uses the product price when a variant has no price override', async () => {
  const state = makeCartApp({ variants: [makeVariant({ price: null })] });
  const response = await request(state.app)
    .post('/api/v1/cart/items')
    .set(auth(state.tokenFor(1)))
    .send({ variantId: '10' });

  assert.equal(response.status, 201);
  assert.equal(response.body.cart.items[0].unitPrice, '2000.00');
  assert.equal(response.body.cart.subtotal, '2000.00');
});

test('merges duplicate selections and validates available quantity', async () => {
  const state = makeCartApp({ variants: [makeVariant({ stockQuantity: 3 })] });
  const headers = auth(state.tokenFor(1));
  const first = await request(state.app)
    .post('/api/v1/cart/items').set(headers).send({ variantId: '10', quantity: 2 });
  const merged = await request(state.app)
    .post('/api/v1/cart/items').set(headers).send({ variantId: '10', quantity: 1 });
  const overStock = await request(state.app)
    .post('/api/v1/cart/items').set(headers).send({ variantId: '10', quantity: 1 });

  assert.equal(first.status, 201);
  assert.equal(merged.status, 200);
  assert.equal(merged.body.cart.items.length, 1);
  assert.equal(merged.body.cart.items[0].quantity, 3);
  assert.equal(overStock.status, 409);
  assert.equal(state.state.items.length, 1);
});

test('refreshes current prices and reports unavailable items when the cart is reloaded', async () => {
  const variant = makeVariant();
  const state = makeCartApp({ variants: [variant] });
  const headers = auth(state.tokenFor(1));
  const added = await request(state.app)
    .post('/api/v1/cart/items').set(headers).send({ variantId: '10' });
  variant.price = '1750.00';
  const repriced = await request(state.app).get('/api/v1/cart').set(headers);
  variant.status = 'INACTIVE';
  const unavailable = await request(state.app).get('/api/v1/cart').set(headers);

  assert.equal(added.status, 201);
  assert.equal(repriced.body.cart.items[0].unitPrice, '1750.00');
  assert.equal(repriced.body.cart.subtotal, '1750.00');
  assert.equal(unavailable.body.cart.items[0].availability.available, false);
  assert.match(unavailable.body.cart.items[0].availability.message, /not available/i);
});

test('rejects inactive, hidden and unavailable product variants', async () => {
  const state = makeCartApp({
    variants: [
      makeVariant({ variantId: 11, status: 'INACTIVE' }),
      makeVariant({ variantId: 12, productStatus: 'INACTIVE' }),
      makeVariant({ variantId: 13, isHidden: true }),
      makeVariant({ variantId: 14, categoryStatus: 'INACTIVE' })
    ]
  });
  const headers = auth(state.tokenFor(1));
  const responses = [];
  for (const variantId of ['999', '11', '12', '13', '14']) {
    responses.push(await request(state.app)
      .post('/api/v1/cart/items').set(headers).send({ variantId }));
  }

  assert.deepEqual(responses.map(response => response.status), [404, 404, 404, 404, 404]);
  assert.equal(state.state.items.length, 0);
});

test('enforces design ownership, DRAFT eligibility and order use', async () => {
  const state = makeCartApp({
    designs: [
      makeDesign({ designId: 21, userId: 2 }),
      makeDesign({ designId: 22, status: 'COMPLETED' }),
      makeDesign({ designId: 23 })
    ],
    orderDesignIds: [23n]
  });
  const headers = auth(state.tokenFor(1));
  const foreignDesign = await request(state.app)
    .post('/api/v1/cart/items').set(headers).send({ designId: '21' });
  const completedDesign = await request(state.app)
    .post('/api/v1/cart/items').set(headers).send({ designId: '22' });
  const orderedDesign = await request(state.app)
    .post('/api/v1/cart/items').set(headers).send({ designId: '23' });

  assert.equal(foreignDesign.status, 404);
  assert.equal(completedDesign.status, 409);
  assert.equal(orderedDesign.status, 409);
  assert.equal(state.state.items.length, 0);
});

test('validates blind box modes, series/figure relationship, status and stock', async () => {
  const state = makeCartApp({
    series: [
      makeSeries({ seriesId: 31, status: 'INACTIVE' }),
      makeSeries({ seriesId: 32, randomStock: 1 })
    ],
    figures: [makeFigure({ figureId: 41, seriesId: 32 })]
  });
  const headers = auth(state.tokenFor(1));
  const missingMode = await request(state.app)
    .post('/api/v1/cart/items').set(headers).send({ seriesId: '30' });
  const wrongSeriesFigure = await request(state.app)
    .post('/api/v1/cart/items').set(headers)
    .send({ seriesId: '30', figureId: '41', blindboxMode: 'SELECT' });
  const inactiveSeries = await request(state.app)
    .post('/api/v1/cart/items').set(headers)
    .send({ seriesId: '31', blindboxMode: 'RANDOM' });
  const outOfStock = await request(state.app)
    .post('/api/v1/cart/items').set(headers)
    .send({ seriesId: '32', blindboxMode: 'RANDOM', quantity: 2 });
  const random = await request(state.app)
    .post('/api/v1/cart/items').set(headers)
    .send({ seriesId: '32', blindboxMode: 'RANDOM' });

  assert.equal(missingMode.status, 400);
  assert.equal(wrongSeriesFigure.status, 404);
  assert.equal(inactiveSeries.status, 404);
  assert.equal(outOfStock.status, 409);
  assert.equal(random.status, 201);
  assert.equal(random.body.cart.items[0].blindboxMode, 'RANDOM');
});

test('does not use legacy Full Set stock as inventory when adding a cart item', async () => {
  const state = makeCartApp({
    series: [makeSeries({ fullSetStock: 0 })]
  });
  const response = await request(state.app)
    .post('/api/v1/cart/items').set(auth(state.tokenFor(1)))
    .send({ seriesId: '30', blindboxMode: 'FULL_SET', quantity: 3 });

  assert.equal(response.status, 201);
  assert.equal(response.body.cart.items[0].quantity, 3);
  assert.equal(response.body.cart.items[0].unitPrice, '10000.00');
});

test('rejects selecting a Secret Figure for individual purchase', async () => {
  const state = makeCartApp({
    figures: [
      makeFigure(),
      makeFigure({ figureId: 41, isSecret: true })
    ]
  });
  const response = await request(state.app)
    .post('/api/v1/cart/items').set(auth(state.tokenFor(1)))
    .send({
      seriesId: '30',
      figureId: '41',
      blindboxMode: 'SELECT',
      quantity: 1
    });

  assert.equal(response.status, 404);
  assert.equal(state.state.items.length, 0);
});

test('updates quantity and blind box choice, removes one item, and clears the cart', async () => {
  const state = makeCartApp({
    figures: [makeFigure({ figureId: 41, selectPrice: '4500.00' })]
  });
  const headers = auth(state.tokenFor(1));
  const added = await request(state.app)
    .post('/api/v1/cart/items').set(headers)
    .send({ seriesId: '30', blindboxMode: 'RANDOM' });
  const itemId = added.body.cart.items[0].id;
  const changed = await request(state.app)
    .patch(`/api/v1/cart/items/${itemId}`).set(headers)
    .send({ quantity: 2, blindboxMode: 'SELECT', figureId: '41' });
  const removed = await request(state.app)
    .delete(`/api/v1/cart/items/${itemId}`).set(headers);
  const cleared = await request(state.app).delete('/api/v1/cart').set(headers);

  assert.equal(changed.status, 200);
  assert.equal(changed.body.cart.items[0].unitPrice, '4500.00');
  assert.equal(changed.body.cart.items[0].quantity, 2);
  assert.equal(changed.body.cart.items[0].figureId, '41');
  assert.equal(removed.status, 200);
  assert.equal(removed.body.cart.itemCount, 0);
  assert.equal(cleared.status, 200);
  assert.deepEqual(cleared.body.cart.items, []);
});

test('scopes item updates and deletions to the authenticated user', async () => {
  const state = makeCartApp();
  const userOne = auth(state.tokenFor(1));
  const userTwo = auth(state.tokenFor(2));
  const added = await request(state.app)
    .post('/api/v1/cart/items').set(userOne).send({ variantId: '10' });
  const itemId = added.body.cart.items[0].id;
  const otherUserUpdate = await request(state.app)
    .patch(`/api/v1/cart/items/${itemId}`).set(userTwo).send({ quantity: 2 });
  const otherUserDelete = await request(state.app)
    .delete(`/api/v1/cart/items/${itemId}`).set(userTwo);

  assert.equal(otherUserUpdate.status, 404);
  assert.equal(otherUserDelete.status, 404);
  assert.equal(state.state.items.length, 1);
});

test('validates item IDs and rejects mixed or malformed item selections', async () => {
  const state = makeCartApp();
  const headers = auth(state.tokenFor(1));
  const noType = await request(state.app)
    .post('/api/v1/cart/items').set(headers).send({ quantity: 1 });
  const mixedTypes = await request(state.app)
    .post('/api/v1/cart/items').set(headers).send({ variantId: '10', designId: '20' });
  const invalidFigure = await request(state.app)
    .post('/api/v1/cart/items').set(headers)
    .send({ seriesId: '30', blindboxMode: 'SELECT' });
  const badPath = await request(state.app)
    .delete('/api/v1/cart/items/0').set(headers);
  const invalidToken = await request(state.app)
    .get('/api/v1/cart').set({ Authorization: 'Bearer invalid' });

  assert.equal(noType.status, 400);
  assert.equal(mixedTypes.status, 400);
  assert.equal(invalidFigure.status, 400);
  assert.equal(badPath.status, 400);
  assert.equal(invalidToken.status, 401);
});
