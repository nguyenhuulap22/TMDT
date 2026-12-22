import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'reviews-test-secret-long-enough-for-hs256';

function makeReview(id, overrides = {}) {
  return {
    reviewId: BigInt(id),
    userId: BigInt(overrides.userId ?? 1),
    productId: overrides.productId === null ? null : BigInt(overrides.productId ?? 10),
    seriesId: overrides.seriesId === null || overrides.seriesId === undefined
      ? null
      : BigInt(overrides.seriesId),
    orderItemId: BigInt(overrides.orderItemId ?? 100),
    rating: overrides.rating ?? 5,
    comment: overrides.comment ?? 'Great product',
    status: overrides.status ?? 'PENDING',
    moderationReason: overrides.moderationReason ?? null,
    createdAt: overrides.createdAt ?? new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: overrides.updatedAt ?? new Date('2026-01-01T00:00:00.000Z')
  };
}

function makeReviewsApp({ reviewRows = [] } = {}) {
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'CUSTOMER', username: 'customer-one', fullName: 'Customer One' },
    { userId: 2n, status: 'ACTIVE', role: 'CUSTOMER', username: 'customer-two', fullName: 'Customer Two' },
    { userId: 3n, status: 'ACTIVE', role: 'ADMIN', username: 'admin-one', fullName: 'Admin One' }
  ];
  const products = [
    { productId: 10n, productName: 'Plush Mascot', slug: 'plush-mascot' },
    { productId: 20n, productName: 'Keychain Mascot', slug: 'keychain-mascot' }
  ];
  const seriesRows = [
    { seriesId: 1n, seriesName: 'Dreamy Night', slug: 'dreamy-night' }
  ];
  const orderItems = [
    {
      orderItemId: 100n,
      variantId: 1000n,
      itemNameSnapshot: 'Plush Mascot - Blue',
      imageUrlSnapshot: 'https://example.test/plush.png',
      order: {
        userId: 1n, orderStatus: 'DELIVERED', paymentStatus: 'PAID',
        orderCode: 'IDM-100', updatedAt: new Date('2026-01-03T00:00:00.000Z'),
        shipment: { deliveredAt: new Date('2026-01-02T00:00:00.000Z') },
        statusHistory: [{ createdAt: new Date('2026-01-02T00:00:00.000Z') }]
      },
      variant: { productId: 10n }
    },
    {
      orderItemId: 101n,
      variantId: 1001n,
      itemNameSnapshot: 'Keychain Mascot',
      order: { userId: 1n, orderStatus: 'PENDING', paymentStatus: 'UNPAID' },
      variant: { productId: 20n }
    },
    {
      orderItemId: 102n,
      variantId: 1002n,
      itemNameSnapshot: 'Keychain Mascot',
      order: { userId: 2n, orderStatus: 'DELIVERED', paymentStatus: 'PAID' },
      variant: { productId: 20n }
    },
    {
      orderItemId: 103n,
      variantId: null,
      itemNameSnapshot: 'Custom Mascot Design',
      order: { userId: 1n, orderStatus: 'DELIVERED', paymentStatus: 'PAID' },
      variant: null,
      designId: 1n
    },
    {
      orderItemId: 104n,
      variantId: null,
      seriesId: 1n,
      itemNameSnapshot: 'Dreamy Night',
      imageUrlSnapshot: 'https://example.test/box.png',
      order: {
        userId: 1n, orderStatus: 'DELIVERED', paymentStatus: 'PAID',
        orderCode: 'IDM-104', updatedAt: new Date('2026-01-03T00:00:00.000Z'),
        shipment: { deliveredAt: new Date('2026-01-02T00:00:00.000Z') },
        statusHistory: [{ createdAt: new Date('2026-01-02T00:00:00.000Z') }]
      },
      series: { seriesId: 1n }
    },
    {
      orderItemId: 106n,
      variantId: 1006n,
      itemNameSnapshot: 'Refunded Product',
      order: { userId: 1n, orderStatus: 'DELIVERED', paymentStatus: 'REFUNDED' },
      variant: { productId: 10n }
    },
    {
      orderItemId: 105n,
      variantId: 1005n,
      itemNameSnapshot: 'Removed Product',
      order: { userId: 1n, orderStatus: 'DELIVERED' },
      variant: { productId: 999n }
    },
    {
      orderItemId: 107n,
      variantId: 1007n,
      itemNameSnapshot: 'Returned Product',
      order: { userId: 1n, orderStatus: 'RETURNED', paymentStatus: 'PAID' },
      variant: { productId: 10n }
    }
  ];
  const storedReviews = reviewRows.map(row => ({ ...row }));

  function hydrateReview(review) {
    if (!review) return null;
    const user = users.find(row => row.userId === review.userId);
    const product = products.find(row => row.productId === review.productId);
    const orderItem = orderItems.find(row => row.orderItemId === review.orderItemId);
    return {
      ...review,
      user: { userId: user.userId, username: user.username, fullName: user.fullName },
      product: product ?? null,
      series: seriesRows.find(row => row.seriesId === review.seriesId) ?? null,
      orderItem: {
        orderItemId: orderItem.orderItemId,
        itemNameSnapshot: orderItem.itemNameSnapshot
      }
    };
  }

  function matchesWhere(review, where = {}) {
    if (where.OR && !where.OR.some(condition => matchesWhere(review, condition))) return false;
    if (where.reviewId !== undefined && review.reviewId !== where.reviewId) return false;
    if (where.userId !== undefined && review.userId !== where.userId) return false;
    if (where.productId !== undefined && review.productId !== where.productId) return false;
    if (where.seriesId !== undefined && review.seriesId !== where.seriesId) return false;
    if (where.status !== undefined && review.status !== where.status) return false;
    if (where.product?.is?.productName?.contains) {
      const product = products.find(row => row.productId === review.productId);
      if (!product?.productName.includes(where.product.is.productName.contains)) return false;
    }
    if (where.series?.is?.seriesName?.contains) {
      const series = seriesRows.find(row => row.seriesId === review.seriesId);
      if (!series?.seriesName.includes(where.series.is.seriesName.contains)) return false;
    }
    if (where.comment?.contains && !review.comment?.includes(where.comment.contains)) return false;
    if (where.user?.is?.username?.contains
      && !users.find(row => row.userId === review.userId)?.username
        .includes(where.user.is.username.contains)) return false;
    if (where.user?.is?.fullName?.contains
      && !users.find(row => row.userId === review.userId)?.fullName
        .includes(where.user.is.fullName.contains)) return false;
    return true;
  }

  const prismaClient = {
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      }
    },
    product: {
      async findUnique({ where }) {
        return products.find(product => product.productId === where.productId) ?? null;
      }
    },
    blindboxSeries: {
      async findUnique({ where }) {
        return seriesRows.find(series => series.seriesId === where.seriesId) ?? null;
      }
    },
    orderItem: {
      async findFirst({ where }) {
        const orderFilter = where.order.is;
        const item = orderItems.find(row => (
          row.orderItemId === where.orderItemId
          && row.order.userId === orderFilter.userId
          && row.order.orderStatus === orderFilter.orderStatus
          && row.order.paymentStatus !== orderFilter.paymentStatus.not
        ));
        if (!item) return null;
        const product = products.find(row => row.productId === item.variant?.productId) ?? null;
        return {
          orderItemId: item.orderItemId,
          variantId: item.variantId,
          variant: item.variant && {
            product: product && { productId: product.productId }
          },
          series: item.series && { seriesId: item.series.seriesId }
        };
      },
      async findMany({ where }) {
        const orderFilter = where.order.is;
        return orderItems
          .filter(item => item.order.userId === orderFilter.userId
            && item.order.orderStatus === orderFilter.orderStatus
            && item.order.paymentStatus !== orderFilter.paymentStatus.not
            && (item.variantId !== null || item.seriesId !== undefined))
          .map(item => ({
            orderItemId: item.orderItemId,
            itemNameSnapshot: item.itemNameSnapshot,
            imageUrlSnapshot: item.imageUrlSnapshot || null,
            variant: item.variant
              ? { product: products.find(product => product.productId === item.variant.productId) || null }
              : null,
            series: item.series
              ? seriesRows.find(series => series.seriesId === item.series.seriesId)
              : null,
            order: {
              orderCode: item.order.orderCode,
              updatedAt: item.order.updatedAt,
              shipment: item.order.shipment || null,
              statusHistory: item.order.statusHistory || []
            }
          }));
      }
    },
    review: {
      async count({ where }) {
        return storedReviews.filter(review => matchesWhere(review, where)).length;
      },
      async findMany({ where, orderBy, skip = 0, take = storedReviews.length }) {
        const rows = storedReviews.filter(review => matchesWhere(review, where));
        const firstOrder = orderBy[0];
        const [field, direction] = Object.entries(firstOrder)[0];
        rows.sort((left, right) => {
          if (left[field] === right[field]) return 0;
          const comparison = left[field] < right[field] ? -1 : 1;
          return direction === 'desc' ? -comparison : comparison;
        });
        return rows.slice(skip, skip + take).map(hydrateReview);
      },
      async findFirst({ where, select }) {
        const review = storedReviews.find(row => matchesWhere(row, where));
        if (!review) return null;
        return select
          ? Object.fromEntries(Object.keys(select)
            .filter(key => select[key])
            .map(key => [key, review[key]]))
          : hydrateReview(review);
      },
      async findUnique({ where, select }) {
        const review = storedReviews.find(row => row.reviewId === where.reviewId);
        if (!review) return null;
        return select
          ? Object.fromEntries(Object.keys(select)
            .filter(key => select[key])
            .map(key => [key, review[key]]))
          : hydrateReview(review);
      },
      async aggregate({ where }) {
        const rows = storedReviews.filter(review => matchesWhere(review, where));
        const average = rows.length
          ? rows.reduce((total, review) => total + review.rating, 0) / rows.length
          : null;
        return { _avg: { rating: average } };
      },
      async groupBy({ where }) {
        const counts = new Map();
        storedReviews.filter(review => matchesWhere(review, where)).forEach(review => {
          counts.set(review.rating, (counts.get(review.rating) || 0) + 1);
        });
        return [...counts].map(([rating, count]) => ({
          rating,
          _count: { reviewId: count }
        }));
      },
      async create({ data }) {
        if (storedReviews.some(review => (
          review.userId === data.userId && review.orderItemId === data.orderItemId
        ))) {
          const error = new Error('Unique constraint');
          error.code = 'P2002';
          throw error;
        }
        if (data.productId !== undefined && data.productId !== null
          && !products.some(product => product.productId === data.productId)) {
          const error = new Error('Foreign key constraint');
          error.code = 'P2003';
          throw error;
        }
        if (data.seriesId !== undefined && data.seriesId !== null
          && !seriesRows.some(series => series.seriesId === data.seriesId)) {
          const error = new Error('Foreign key constraint');
          error.code = 'P2003';
          throw error;
        }
        const review = {
          reviewId: BigInt(storedReviews.length + 1),
          productId: null,
          seriesId: null,
          ...data
        };
        storedReviews.push(review);
        return hydrateReview(review);
      },
      async update({ where, data }) {
        const review = storedReviews.find(row => row.reviewId === where.reviewId);
        if (!review) {
          const error = new Error('Record not found');
          error.code = 'P2025';
          throw error;
        }
        Object.assign(review, data);
        return hydrateReview(review);
      },
      async updateMany({ where, data }) {
        const review = storedReviews.find(row => matchesWhere(row, where));
        if (!review) return { count: 0 };
        Object.assign(review, data);
        return { count: 1 };
      },
      async delete({ where }) {
        const index = storedReviews.findIndex(row => row.reviewId === where.reviewId);
        if (index < 0) {
          const error = new Error('Record not found');
          error.code = 'P2025';
          throw error;
        }
        return storedReviews.splice(index, 1)[0];
      }
    }
  };

  const app = createApp({ prismaClient, jwtSecret });
  const tokenFor = userId => jwt.sign(
    { sub: String(userId) },
    jwtSecret,
    { expiresIn: '1h' }
  );
  return { app, tokenFor, storedReviews };
}

test('creates a PENDING review for a delivered owned product variant', async () => {
  const state = makeReviewsApp();
  const response = await request(state.app)
    .post('/api/v1/reviews')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`)
    .send({ orderItemId: '100', rating: 5, comment: 'Lovely plush' });

  assert.equal(response.status, 201);
  assert.equal(response.body.review.product.id, '10');
  assert.equal(response.body.review.orderItem.id, '100');
  assert.equal(response.body.review.status, 'PENDING');
  assert.equal(state.storedReviews[0].productId, 10n);
});

test('creates a generic blind-box review without exposing random allocations', async () => {
  const state = makeReviewsApp();
  const response = await request(state.app)
    .post('/api/v1/reviews')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`)
    .send({ orderItemId: '104', rating: 4, comment: 'Nice sealed collection' });

  assert.equal(response.status, 201);
  assert.equal(response.body.review.product, null);
  assert.equal(response.body.review.series.name, 'Dreamy Night');
  assert.equal(response.body.review.orderItem.name, 'Dreamy Night');
  assert.equal('randomAllocations' in response.body.review, false);
  assert.equal(state.storedReviews[0].productId, null);
  assert.equal(state.storedReviews[0].seriesId, 1n);
});

test('lists all owned delivered product and blind-box items, excluding refunded and unreceived orders', async () => {
  const state = makeReviewsApp();
  const response = await request(state.app)
    .get('/api/v1/reviews/eligible-order-items')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.items.map(item => item.id), ['100', '104']);
  assert.equal(response.body.items[1].name, 'Dreamy Night');
  assert.equal(response.body.items[1].seriesId, '1');
  assert.equal(response.body.items[1].deliveredAt, '2026-01-02T00:00:00.000Z');
  assert.equal('randomAllocations' in response.body.items[1], false);
});

test('rejects reviews for unowned, undelivered, refunded, or unsupported order items', async () => {
  const state = makeReviewsApp();
  const headers = { Authorization: `Bearer ${state.tokenFor(1)}` };
  const responses = [];
  for (const orderItemId of ['101', '102', '103', '105', '106', '107', '999']) {
    responses.push(await request(state.app)
      .post('/api/v1/reviews')
      .set(headers)
      .send({ orderItemId, rating: 4 }));
  }

  assert.deepEqual(responses.map(response => response.status), [409, 409, 409, 409, 409, 409, 409]);
  assert.equal(state.storedReviews.length, 0);
});

test('preserves the unique user/order item rule and returns conflict for duplicate reviews', async () => {
  const state = makeReviewsApp({
    reviewRows: [makeReview(1, { orderItemId: 100 })]
  });
  const response = await request(state.app)
    .post('/api/v1/reviews')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`)
    .send({ orderItemId: '100', rating: 3 });

  assert.equal(response.status, 409);
  assert.equal(state.storedReviews.length, 1);
});

test('customers list and update their pending or rejected reviews; approved reviews are immutable', async () => {
  const state = makeReviewsApp({
    reviewRows: [
      makeReview(1, { userId: 1, orderItemId: 100, status: 'REJECTED', moderationReason: 'Add more detail' }),
      makeReview(2, { userId: 2, orderItemId: 102, status: 'PENDING' }),
      makeReview(3, { userId: 1, orderItemId: 105, status: 'APPROVED' })
    ]
  });
  const headers = { Authorization: `Bearer ${state.tokenFor(1)}` };
  const list = await request(state.app).get('/api/v1/reviews/mine').set(headers);
  const foreign = await request(state.app)
    .get('/api/v1/reviews/mine/2').set(headers);
  const foreignUpdate = await request(state.app)
    .patch('/api/v1/reviews/mine/2')
    .set(headers)
    .send({ rating: 1 });
  const approvedUpdate = await request(state.app)
    .patch('/api/v1/reviews/mine/3')
    .set(headers)
    .send({ rating: 1 });
  const update = await request(state.app)
    .patch('/api/v1/reviews/mine/1')
    .set(headers)
    .send({ rating: 4 });

  assert.equal(list.status, 200);
  assert.equal(list.body.total, 2);
  assert.ok(list.body.reviews.some(review => review.id === '1'));
  assert.equal(foreign.status, 404);
  assert.equal(foreignUpdate.status, 404);
  assert.equal(state.storedReviews[1].rating, 5);
  assert.equal(approvedUpdate.status, 409);
  assert.equal(update.status, 200);
  assert.equal(update.body.review.rating, 4);
  assert.equal(update.body.review.status, 'PENDING');
  assert.equal(update.body.review.moderationReason, null);
});

test('public product review list exposes only APPROVED reviews', async () => {
  const state = makeReviewsApp({
    reviewRows: [
      makeReview(1, { orderItemId: 100, status: 'APPROVED' }),
      makeReview(2, { orderItemId: 101, status: 'PENDING' }),
      makeReview(3, { orderItemId: 102, status: 'REJECTED' }),
      makeReview(4, {
        userId: 2,
        orderItemId: 102,
        productId: 10,
        rating: 3,
        status: 'APPROVED'
      })
    ]
  });
  const visible = await request(state.app)
    .get('/api/v1/reviews/products/10');
  const missingProduct = await request(state.app)
    .get('/api/v1/reviews/products/999');

  assert.equal(visible.status, 200);
  assert.equal(visible.body.total, 2);
  assert.deepEqual(
    new Set(visible.body.reviews.map(review => review.id)),
    new Set(['1', '4'])
  );
  assert.deepEqual(visible.body.summary, {
    count: 2,
    averageRating: 4,
    ratingCounts: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 1 }
  });
  assert.equal('status' in visible.body.reviews[0], false);
  assert.equal('customer' in visible.body.reviews[0], false);
  assert.equal(missingProduct.status, 404);
});

test('public blind-box review list exposes approved reviews without order allocation details', async () => {
  const state = makeReviewsApp({
    reviewRows: [
      makeReview(1, { orderItemId: 104, productId: null, seriesId: 1, status: 'APPROVED' }),
      makeReview(2, { orderItemId: 104, productId: null, seriesId: 1, status: 'PENDING' })
    ]
  });
  const visible = await request(state.app).get('/api/v1/reviews/blind-boxes/1');
  const missingSeries = await request(state.app).get('/api/v1/reviews/blind-boxes/999');

  assert.equal(visible.status, 200);
  assert.equal(visible.body.total, 1);
  assert.equal(visible.body.reviews[0].series.name, 'Dreamy Night');
  assert.equal('orderItem' in visible.body.reviews[0], false);
  assert.equal('customer' in visible.body.reviews[0], false);
  assert.deepEqual(visible.body.summary, {
    count: 1,
    averageRating: 5,
    ratingCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 }
  });
  assert.equal(missingSeries.status, 404);
});

test('ADMIN can view, approve and reject reviews while CUSTOMER cannot moderate', async () => {
  const state = makeReviewsApp({
    reviewRows: [
      makeReview(1, { orderItemId: 100 }),
      makeReview(2, { userId: 2, orderItemId: 102 })
    ]
  });
  const adminHeaders = { Authorization: `Bearer ${state.tokenFor(3)}` };
  const customerHeaders = { Authorization: `Bearer ${state.tokenFor(1)}` };
  const adminList = await request(state.app)
    .get('/api/v1/reviews/admin?status=PENDING&page=1&limit=1')
    .set(adminHeaders);
  const approved = await request(state.app)
    .patch('/api/v1/reviews/admin/1/status')
    .set(adminHeaders)
    .send({ status: 'APPROVED' });
  const rejected = await request(state.app)
    .patch('/api/v1/reviews/admin/2/status')
    .set(adminHeaders)
    .send({ status: 'REJECTED', reason: 'Inappropriate language' });
  const forbidden = await request(state.app)
    .get('/api/v1/reviews/admin')
    .set(customerHeaders);

  assert.equal(adminList.status, 200);
  assert.equal(adminList.body.total, 2);
  assert.equal(adminList.body.reviews.length, 1);
  assert.equal(approved.status, 200);
  assert.equal(approved.body.review.status, 'APPROVED');
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.review.status, 'REJECTED');
  assert.equal(rejected.body.review.moderationReason, 'Inappropriate language');
  assert.equal(forbidden.status, 403);
});

test('requires a valid JWT and validates rating, IDs, moderation state, and pagination', async () => {
  const state = makeReviewsApp();
  const noToken = await request(state.app).get('/api/v1/reviews/mine');
  const invalidToken = await request(state.app)
    .get('/api/v1/reviews/mine')
    .set('Authorization', 'Bearer not-a-token');
  const headers = { Authorization: `Bearer ${state.tokenFor(1)}` };
  const invalidRating = await request(state.app)
    .post('/api/v1/reviews')
    .set(headers)
    .send({ orderItemId: '100', rating: 6 });
  const spoofedProduct = await request(state.app)
    .post('/api/v1/reviews')
    .set(headers)
    .send({ orderItemId: '100', productId: '20', rating: 5 });
  const invalidId = await request(state.app)
    .get('/api/v1/reviews/mine/0')
    .set(headers);
  const invalidModeration = await request(state.app)
    .patch('/api/v1/reviews/admin/1/status')
    .set('Authorization', `Bearer ${state.tokenFor(3)}`)
    .send({ status: 'PENDING' });
  const invalidQuery = await request(state.app)
    .get('/api/v1/reviews/mine?limit=999')
    .set(headers);
  const customerModeration = await request(state.app)
    .patch('/api/v1/reviews/mine/1')
    .set(headers)
    .send({ status: 'APPROVED' });
  const rejectedWithoutReason = await request(state.app)
    .patch('/api/v1/reviews/admin/1/status')
    .set('Authorization', `Bearer ${state.tokenFor(3)}`)
    .send({ status: 'REJECTED' });

  assert.equal(noToken.status, 401);
  assert.equal(invalidToken.status, 401);
  assert.equal(invalidRating.status, 400);
  assert.equal(spoofedProduct.status, 400);
  assert.equal(invalidId.status, 400);
  assert.equal(invalidModeration.status, 400);
  assert.equal(invalidQuery.status, 400);
  assert.equal(customerModeration.status, 400);
  assert.equal(rejectedWithoutReason.status, 400);
});

test('customer can delete their own review and cannot delete a foreign review', async () => {
  const state = makeReviewsApp({
    reviewRows: [
      makeReview(1, { userId: 1, orderItemId: 100, status: 'APPROVED' }),
      makeReview(2, { userId: 2, orderItemId: 102, status: 'APPROVED' })
    ]
  });
  const own = await request(state.app)
    .delete('/api/v1/reviews/mine/1')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`);
  const foreign = await request(state.app)
    .delete('/api/v1/reviews/mine/2')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`);

  assert.equal(own.status, 200);
  assert.equal(foreign.status, 404);
  assert.equal(state.storedReviews.length, 1);
});

test('ADMIN can restore a rejected or hidden review', async () => {
  const state = makeReviewsApp({
    reviewRows: [makeReview(1, {
      orderItemId: 100,
      status: 'REJECTED',
      moderationReason: 'Hidden after report'
    })]
  });
  const response = await request(state.app)
    .patch('/api/v1/reviews/admin/1/status')
    .set('Authorization', `Bearer ${state.tokenFor(3)}`)
    .send({ status: 'APPROVED' });

  assert.equal(response.status, 200);
  assert.equal(response.body.review.status, 'APPROVED');
  assert.equal(response.body.review.moderationReason, null);
});

test('ADMIN can search reviews and hide an approved review or restore it', async () => {
  const state = makeReviewsApp({
    reviewRows: [
      makeReview(1, { orderItemId: 100, comment: 'Soft plush toy' }),
      makeReview(2, { userId: 2, orderItemId: 102, comment: 'Nice gift' })
    ]
  });
  const adminHeaders = { Authorization: `Bearer ${state.tokenFor(3)}` };
  const searchContent = await request(state.app)
    .get('/api/v1/reviews/admin?q=Soft')
    .set(adminHeaders);
  const searchReviewer = await request(state.app)
    .get('/api/v1/reviews/admin?q=Customer%20Two')
    .set(adminHeaders);
  const approved = await request(state.app)
    .patch('/api/v1/reviews/admin/1/status')
    .set(adminHeaders)
    .send({ status: 'APPROVED' });
  const duplicate = await request(state.app)
    .patch('/api/v1/reviews/admin/1/status')
    .set(adminHeaders)
    .send({ status: 'REJECTED', reason: 'Too late' });

  assert.equal(searchContent.status, 200);
  assert.equal(searchContent.body.total, 1);
  assert.equal(searchReviewer.status, 200);
  assert.equal(searchReviewer.body.total, 1);
  assert.equal(approved.status, 200);
  assert.equal(duplicate.status, 200);
});
