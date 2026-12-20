import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'coupon-test-secret-long-enough-for-hs256';

function dateOffset(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function makeCoupon(id, overrides = {}) {
  return {
    couponId: BigInt(id),
    couponCode: `COUPON${id}`,
    couponName: `Coupon ${id}`,
    description: null,
    discountType: 'percent',
    discountValue: '10.00',
    minimumOrder: '0.00',
    maximumDiscount: null,
    scopeType: 'ALL',
    newCustomerOnly: false,
    isPublic: true,
    usageLimit: null,
    perCustomerLimit: null,
    usedCount: 0,
    startDate: dateOffset(-2),
    endDate: dateOffset(5),
    status: 'ACTIVE',
    createdAt: dateOffset(-10),
    updatedAt: dateOffset(-1),
    ...overrides
  };
}

function makeCouponApp({
  coupons = [],
  categories = [{ categoryId: 5n }, { categoryId: 6n }],
  products = [{ productId: 100n }, { productId: 200n }],
  cartItems = [],
  orders = [],
  usages = []
} = {}) {
  const state = {
    coupons: coupons.map(coupon => ({ ...coupon })),
    categories: categories.map(category => ({ ...category })),
    products: products.map(product => ({ ...product })),
    couponCategories: [],
    couponProducts: [],
    cartItems: cartItems.map(item => ({ ...item })),
    orders: orders.map(order => ({ ...order })),
    usages: usages.map(usage => ({ ...usage })),
    nextCouponId: coupons.reduce((maximum, coupon) =>
      Number(coupon.couponId) > maximum ? Number(coupon.couponId) : maximum, 0) + 1
  };
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'CUSTOMER' },
    { userId: 2n, status: 'ACTIVE', role: 'ADMIN' }
  ];

  function hydrate(coupon) {
    if (!coupon) return null;
    return {
      ...coupon,
      categories: state.couponCategories
        .filter(row => row.couponId === coupon.couponId)
        .map(row => ({ categoryId: row.categoryId })),
      products: state.couponProducts
        .filter(row => row.couponId === coupon.couponId)
        .map(row => ({ productId: row.productId }))
    };
  }

  function matchesWhere(coupon, where = {}) {
    if (where.couponId !== undefined && coupon.couponId !== where.couponId) return false;
    if (where.couponCode !== undefined && coupon.couponCode !== where.couponCode) return false;
    if (where.status !== undefined && coupon.status !== where.status) return false;
    if (where.isPublic !== undefined && coupon.isPublic !== where.isPublic) return false;
    if (where.startDate?.lte && coupon.startDate > where.startDate.lte) return false;
    if (where.endDate?.gte && coupon.endDate < where.endDate.gte) return false;
    if (where.OR?.length && !where.OR.some(condition => (
      condition.couponCode?.contains
        ? coupon.couponCode.toLowerCase().includes(condition.couponCode.contains.toLowerCase())
        : condition.couponName?.contains
          ? coupon.couponName.toLowerCase().includes(condition.couponName.contains.toLowerCase())
          : true
    ))) return false;
    return true;
  }

  const prismaClient = {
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
    coupon: {
      async findMany({ where = {}, skip = 0, take = state.coupons.length } = {}) {
        return state.coupons
          .filter(coupon => matchesWhere(coupon, where))
          .sort((left, right) => right.createdAt - left.createdAt)
          .slice(skip, skip + take)
          .map(hydrate);
      },
      async findUnique({ where }) {
        const coupon = state.coupons.find(item => (
          where.couponId !== undefined
            ? item.couponId === where.couponId
            : item.couponCode === where.couponCode
        ));
        return hydrate(coupon);
      },
      async findFirst({ where }) {
        return hydrate(state.coupons.find(coupon => matchesWhere(coupon, where)));
      },
      async count({ where }) {
        return state.coupons.filter(coupon => matchesWhere(coupon, where)).length;
      },
      async create({ data }) {
        if (state.coupons.some(coupon => coupon.couponCode === data.couponCode)) {
          const error = new Error('Unique coupon code');
          error.code = 'P2002';
          throw error;
        }
        const coupon = {
          couponId: BigInt(state.nextCouponId++),
          description: null,
          maximumDiscount: null,
          scopeType: 'ALL',
          newCustomerOnly: false,
          isPublic: true,
          usageLimit: null,
          perCustomerLimit: null,
          usedCount: 0,
          minimumOrder: '0.00',
          ...data
        };
        state.coupons.push(coupon);
        return { ...coupon };
      },
      async update({ where, data, include }) {
        const coupon = state.coupons.find(item => item.couponId === where.couponId);
        if (!coupon) throw new Error('Coupon not found');
        if (data.couponCode && state.coupons.some(item => (
          item.couponId !== coupon.couponId && item.couponCode === data.couponCode
        ))) {
          const error = new Error('Unique coupon code');
          error.code = 'P2002';
          throw error;
        }
        Object.assign(coupon, data);
        return include ? hydrate(coupon) : { ...coupon };
      },
      async delete({ where }) {
        const index = state.coupons.findIndex(item => item.couponId === where.couponId);
        if (index < 0) throw new Error('Coupon not found');
        return state.coupons.splice(index, 1)[0];
      }
    },
    couponCategory: {
      async deleteMany({ where }) {
        const before = state.couponCategories.length;
        state.couponCategories = state.couponCategories
          .filter(row => row.couponId !== where.couponId);
        return { count: before - state.couponCategories.length };
      },
      async createMany({ data }) {
        state.couponCategories.push(...data);
        return { count: data.length };
      }
    },
    couponProduct: {
      async deleteMany({ where }) {
        const before = state.couponProducts.length;
        state.couponProducts = state.couponProducts
          .filter(row => row.couponId !== where.couponId);
        return { count: before - state.couponProducts.length };
      },
      async createMany({ data }) {
        state.couponProducts.push(...data);
        return { count: data.length };
      }
    },
    category: {
      async findMany({ where }) {
        return state.categories.filter(category => (
          where.categoryId.in.includes(category.categoryId)
        ));
      }
    },
    product: {
      async findMany({ where }) {
        return state.products.filter(product => (
          where.productId.in.includes(product.productId)
        ));
      }
    },
    order: {
      async count({ where }) {
        return state.orders.filter(order => order.userId === where.userId
          && order.orderStatus !== where.orderStatus.not).length;
      }
    },
    orderCoupon: {
      async count({ where }) {
        return state.usages.filter(usage => usage.couponId === where.couponId
          && usage.userId === where.userId
          && usage.isRestored === where.isRestored).length;
      }
    },
    cart: {
      async findUnique({ where }) {
        return where.userId === 1n ? { cartId: 1n, items: state.cartItems } : null;
      }
    }
  };

  return {
    app: createApp({ prismaClient, jwtSecret }),
    tokenFor: userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' }),
    state
  };
}

function productCartItem({
  productId = 100,
  categoryId = 5,
  unitPrice = '10000.00',
  quantity = 2,
  productStatus = 'ACTIVE',
  categoryStatus = 'ACTIVE',
  isHidden = false
} = {}) {
  return {
    cartItemId: BigInt(productId),
    variantId: BigInt(productId + 1000),
    designId: null,
    seriesId: null,
    unitPrice,
    quantity,
    variant: {
      product: {
        productId: BigInt(productId),
        categoryId: BigInt(categoryId),
        status: productStatus,
        isHidden,
        category: { status: categoryStatus }
      }
    },
    design: null,
    series: null
  };
}

function designCartItem() {
  return {
    cartItemId: 900n,
    variantId: null,
    designId: 900n,
    seriesId: null,
    unitPrice: '8000.00',
    quantity: 1,
    variant: null,
    design: { designId: 900n },
    series: null
  };
}

function blindboxCartItem({ seriesId = 300, categoryId = 5 } = {}) {
  return {
    cartItemId: 901n,
    variantId: null,
    designId: null,
    seriesId: BigInt(seriesId),
    unitPrice: '12000.00',
    quantity: 1,
    variant: null,
    design: null,
    series: {
      seriesId: BigInt(seriesId),
      categoryId: BigInt(categoryId),
      status: 'ACTIVE',
      category: { categoryId: BigInt(categoryId), status: 'ACTIVE' }
    }
  };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

test('public coupon listing and detail hide private, inactive, expired and exhausted coupons', async () => {
  const state = makeCouponApp({
    coupons: [
      makeCoupon(1),
      makeCoupon(2, { isPublic: false }),
      makeCoupon(3, { status: 'INACTIVE' }),
      makeCoupon(4, { endDate: dateOffset(-1) }),
      makeCoupon(5, { usageLimit: 2, usedCount: 2 })
    ]
  });
  const list = await request(state.app).get('/api/v1/coupons');
  const visibleDetail = await request(state.app).get('/api/v1/coupons/1');
  const privateDetail = await request(state.app).get('/api/v1/coupons/2');

  assert.equal(list.status, 200);
  assert.deepEqual(list.body.coupons.map(coupon => coupon.id), ['1']);
  assert.equal(visibleDetail.status, 200);
  assert.equal(visibleDetail.body.coupon.code, 'COUPON1');
  assert.equal(privateDetail.status, 404);
});

test('validates percentage coupon against database cart amounts and category scope', async () => {
  const coupon = makeCoupon(1, {
    couponCode: 'CATEGORY10',
    discountValue: '10.00',
    maximumDiscount: '2500.00',
    minimumOrder: '30000.00',
    scopeType: 'CATEGORY'
  });
  const state = makeCouponApp({
    coupons: [coupon],
    cartItems: [
      productCartItem(),
      productCartItem({ productId: 200, categoryId: 6, unitPrice: '5000.00', quantity: 1 }),
      designCartItem(),
      blindboxCartItem()
    ]
  });
  state.state.couponCategories.push({ couponId: 1n, categoryId: 5n });
  const response = await request(state.app)
    .post('/api/v1/coupons/validate')
    .set(auth(state.tokenFor(1)))
    .send({ code: 'category10' });

  assert.equal(response.status, 200);
  assert.equal(response.body.valid, true);
  assert.equal(response.body.subtotal, '45000.00');
  assert.equal(response.body.eligibleSubtotal, '32000.00');
  assert.equal(response.body.discountAmount, '2500.00');
  assert.equal(response.body.totalAfterDiscount, '42500.00');
  assert.equal(state.state.coupons[0].usedCount, 0);
});

test('validates fixed product-scoped discounts and applies eligible subtotal caps', async () => {
  const coupon = makeCoupon(1, {
    couponCode: 'PRODUCTFIXED',
    discountType: 'fixed',
    discountValue: '5000.00',
    maximumDiscount: '3000.00',
    scopeType: 'PRODUCT'
  });
  const state = makeCouponApp({
    coupons: [coupon],
    cartItems: [
      productCartItem(),
      productCartItem({ productId: 200, categoryId: 6, unitPrice: '5000.00', quantity: 1 })
    ]
  });
  state.state.couponProducts.push({ couponId: 1n, productId: 100n });
  const response = await request(state.app)
    .post('/api/v1/coupons/validate')
    .set(auth(state.tokenFor(1)))
    .send({ code: 'PRODUCTFIXED' });

  assert.equal(response.body.valid, true);
  assert.equal(response.body.eligibleSubtotal, '20000.00');
  assert.equal(response.body.discountAmount, '3000.00');
  assert.equal(response.body.totalAfterDiscount, '22000.00');
});

test('rejects expired, future, exhausted, below-minimum, per-customer and non-new-customer coupons', async () => {
  const coupons = [
    makeCoupon(1, { couponCode: 'EXPIRED', endDate: dateOffset(-1) }),
    makeCoupon(2, { couponCode: 'FUTURE', startDate: dateOffset(1) }),
    makeCoupon(3, { couponCode: 'EXHAUSTED', usageLimit: 1, usedCount: 1 }),
    makeCoupon(4, { couponCode: 'MINIMUM', minimumOrder: '999999.00' }),
    makeCoupon(5, { couponCode: 'PERUSER', perCustomerLimit: 1 }),
    makeCoupon(6, { couponCode: 'NEWONLY', newCustomerOnly: true })
  ];
  const state = makeCouponApp({
    coupons,
    cartItems: [productCartItem()],
    orders: [{ userId: 1n, orderStatus: 'PAID' }],
    usages: [{ couponId: 5n, userId: 1n, isRestored: false }]
  });
  const codes = ['EXPIRED', 'FUTURE', 'EXHAUSTED', 'MINIMUM', 'PERUSER', 'NEWONLY'];
  const responses = [];
  for (const code of codes) {
    responses.push(await request(state.app)
      .post('/api/v1/coupons/validate')
      .set(auth(state.tokenFor(1)))
      .send({ code }));
  }

  assert.deepEqual(responses.map(response => response.body.code), [
    'expired',
    'not-started',
    'usage-limit',
    'min-subtotal',
    'customer-limit',
    'new-customer'
  ]);
  assert.ok(responses.every(response => response.body.valid === false));
});

test('validates coupon scope against active product and blind box categories, not designs', async () => {
  const categoryCoupon = makeCoupon(1, {
    couponCode: 'CATEGORY',
    scopeType: 'CATEGORY'
  });
  const state = makeCouponApp({
    coupons: [categoryCoupon],
    cartItems: [
      productCartItem({ categoryStatus: 'INACTIVE' }),
      designCartItem()
    ]
  });
  state.state.couponCategories.push({ couponId: 1n, categoryId: 5n });
  const response = await request(state.app)
    .post('/api/v1/coupons/validate')
    .set(auth(state.tokenFor(1)))
    .send({ code: 'CATEGORY' });

  assert.equal(response.body.valid, false);
  assert.equal(response.body.code, 'scope');
});

test('ADMIN can create, list, update, and delete coupons with validated scope references', async () => {
  const state = makeCouponApp();
  const admin = auth(state.tokenFor(2));
  const customer = auth(state.tokenFor(1));
  const payload = {
    code: ' welcome10 ',
    name: 'Welcome discount',
    type: 'percent',
    value: '10',
    maxDiscount: '5000',
    minSubtotal: '10000',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 86400000 * 10).toISOString().slice(0, 10),
    totalLimit: 100,
    perCustomerLimit: 1,
    scopeType: 'category',
    scopeIds: ['5'],
    newCustomerOnly: true,
    active: true,
    public: true
  };
  const forbidden = await request(state.app)
    .post('/api/v1/coupons').set(customer).send(payload);
  const created = await request(state.app)
    .post('/api/v1/coupons').set(admin).send(payload);
  const list = await request(state.app)
    .get('/api/v1/coupons/admin?q=welcome&page=1&limit=5').set(admin);
  const updated = await request(state.app)
    .patch(`/api/v1/coupons/${created.body.coupon.id}`)
    .set(admin)
    .send({ scopeType: 'product', scopeIds: ['100'], active: false });
  const deleted = await request(state.app)
    .delete(`/api/v1/coupons/${created.body.coupon.id}`).set(admin);

  assert.equal(forbidden.status, 403);
  assert.equal(created.status, 201);
  assert.equal(created.body.coupon.code, 'WELCOME10');
  assert.deepEqual(created.body.coupon.scopeIds, ['5']);
  assert.equal(list.status, 200);
  assert.equal(list.body.total, 1);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.coupon.scopeType, 'product');
  assert.deepEqual(updated.body.coupon.scopeIds, ['100']);
  assert.equal(updated.body.coupon.active, false);
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body.deleted, true);
  assert.equal(state.state.coupons.length, 0);
});

test('archives coupons with order usage and rejects invalid admin data or unknown scope IDs', async () => {
  const state = makeCouponApp({
    coupons: [makeCoupon(1, { usedCount: 1 })]
  });
  const admin = auth(state.tokenFor(2));
  const archive = await request(state.app)
    .delete('/api/v1/coupons/1').set(admin);
  const invalidPercent = await request(state.app)
    .post('/api/v1/coupons').set(admin)
    .send({
      code: 'BADPERCENT',
      name: 'Invalid percent',
      type: 'percent',
      value: '101',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10)
    });
  const unknownScope = await request(state.app)
    .post('/api/v1/coupons').set(admin)
    .send({
      code: 'BADPRODUCT',
      name: 'Unknown product',
      type: 'fixed',
      value: '10',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      scopeType: 'product',
      scopeIds: ['999']
    });

  assert.equal(archive.status, 200);
  assert.equal(archive.body.archived, true);
  assert.equal(state.state.coupons[0].status, 'INACTIVE');
  assert.equal(state.state.coupons[0].isPublic, false);
  assert.equal(invalidPercent.status, 400);
  assert.equal(unknownScope.status, 400);
});

test('requires authentication to validate a coupon and rejects malformed request bodies', async () => {
  const state = makeCouponApp({ coupons: [makeCoupon(1)], cartItems: [productCartItem()] });
  const noToken = await request(state.app)
    .post('/api/v1/coupons/validate').send({ code: 'COUPON1' });
  const extraField = await request(state.app)
    .post('/api/v1/coupons/validate')
    .set(auth(state.tokenFor(1)))
    .send({ code: 'COUPON1', subtotal: 1 });
  const invalidId = await request(state.app).get('/api/v1/coupons/0');

  assert.equal(noToken.status, 401);
  assert.equal(extraField.status, 400);
  assert.equal(invalidId.status, 400);
});
