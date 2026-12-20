import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import {
  getVietnamDayStart,
  getVietnamMonthStart,
  getVietnamTrendWindow
} from '../src/controllers/dashboard.controller.js';
import { createApp } from '../src/app.js';

const jwtSecret = 'dashboard-test-secret-long-enough-for-hs256';

function makeDashboardApp({
  orderGroups = [],
  productCount = 0,
  inStockCount = 0,
  customerCount = 0,
  newCustomerCounts = [0, 0],
  pendingReviews = 0,
  pendingReviewReports = 0,
  recentOrders = [],
  revenue = {
    revenue_today: '0.00',
    revenue_this_month: '0.00',
    revenue_total: '0.00'
  },
  trendRevenueRows = [],
  trendOrderRows = []
} = {}) {
  const users = [
    { userId: 1n, role: 'CUSTOMER', status: 'ACTIVE' },
    { userId: 2n, role: 'ADMIN', status: 'ACTIVE' }
  ];
  const state = {
    rawQueries: [],
    orderGroupQuery: null,
    userCountQueries: []
  };
  let userCountIndex = 0;
  const prismaClient = {
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      },
      async count({ where }) {
        if (where.createdAt) {
          state.userCountQueries.push(where);
          const value = newCustomerCounts[userCountIndex] ?? 0;
          userCountIndex += 1;
          return value;
        }
        return customerCount;
      }
    },
    order: {
      async groupBy(query) {
        state.orderGroupQuery = query;
        return orderGroups;
      },
      async findMany() {
        return recentOrders;
      }
    },
    product: {
      async count({ where } = {}) {
        return where ? inStockCount : productCount;
      }
    },
    review: {
      async count() {
        return pendingReviews;
      }
    },
    reviewReport: {
      async count() {
        return pendingReviewReports;
      }
    },
    async $queryRaw(query) {
      state.rawQueries.push(query);
      if (query.sql.includes('revenue_today')) return [revenue];
      if (query.sql.includes('order_count')) return trendOrderRows;
      return trendRevenueRows;
    }
  };
  return {
    app: createApp({ prismaClient, jwtSecret }),
    state,
    tokenFor: userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' })
  };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

test('requires ADMIN access for all dashboard endpoints', async () => {
  const { app, tokenFor, state } = makeDashboardApp();
  const anonymous = await request(app).get('/api/v1/dashboard/overview');
  const customer = await request(app)
    .get('/api/v1/dashboard/trends')
    .set(auth(tokenFor(1)));

  assert.equal(anonymous.status, 401);
  assert.equal(customer.status, 403);
  assert.equal(state.rawQueries.length, 0);
});

test('returns database-calculated overview totals, status counts, stock and latest orders', async () => {
  const { app, tokenFor, state } = makeDashboardApp({
    orderGroups: [
      { orderStatus: 'PENDING', _count: { _all: 2 } },
      { orderStatus: 'DELIVERED', _count: { _all: 1 } },
      { orderStatus: 'CANCELLED', _count: { _all: 1 } }
    ],
    productCount: 8,
    inStockCount: 5,
    customerCount: 20,
    newCustomerCounts: [2, 7],
    pendingReviews: 4,
    pendingReviewReports: 3,
    recentOrders: [{
      orderId: 12n,
      orderCode: 'IDM-ORDER-12',
      finalAmount: '125.00',
      orderStatus: 'PENDING',
      paymentStatus: 'UNPAID',
      paymentMethod: 'COD',
      createdAt: new Date('2026-12-20T10:00:00.000Z'),
      user: { userId: 1n, fullName: 'Customer One', username: 'customer-one' },
      _count: { items: 3 }
    }],
    revenue: {
      revenue_today: '120.50',
      revenue_this_month: '950.00',
      revenue_total: '3000.25'
    }
  });
  const response = await request(app)
    .get('/api/v1/dashboard/overview')
    .set(auth(tokenFor(2)));

  assert.equal(response.status, 200);
  assert.equal(response.body.timezone, 'Asia/Ho_Chi_Minh');
  assert.deepEqual(response.body.revenue, {
    today: '120.50',
    thisMonth: '950.00',
    total: '3000.25'
  });
  assert.deepEqual(response.body.orders, {
    total: 4,
    byStatus: {
      PENDING: 2,
      CONFIRMED: 0,
      PROCESSING: 0,
      SHIPPING: 0,
      DELIVERED: 1,
      CANCELLED: 1
    }
  });
  assert.deepEqual(response.body.products, {
    total: 8,
    inStock: 5,
    outOfStock: 3
  });
  assert.deepEqual(response.body.customers, {
    total: 20,
    newToday: 2,
    newThisMonth: 7
  });
  assert.deepEqual(response.body.reviews, { pending: 4 });
  assert.deepEqual(response.body.reviewReports, { pending: 3 });
  assert.equal(response.body.recentOrders[0].itemCount, 3);
  assert.equal(response.body.recentOrders[0].customer.id, '1');
  assert.deepEqual(state.orderGroupQuery.by, ['orderStatus']);

  const revenueSql = state.rawQueries[0].sql;
  assert.match(revenueSql, /p\.payment_status = 'PAID'/);
  assert.match(revenueSql, /o\.order_status <> 'CANCELLED'/);
  assert.doesNotMatch(revenueSql, /AND p\.paid_at IS NOT NULL/);
  assert.doesNotMatch(revenueSql, /order_items/);
});

test('returns zeroed dashboard data when the database has no records', async () => {
  const { app, tokenFor } = makeDashboardApp();
  const response = await request(app)
    .get('/api/v1/dashboard/overview')
    .set(auth(tokenFor(2)));

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.revenue, {
    today: '0.00',
    thisMonth: '0.00',
    total: '0.00'
  });
  assert.equal(response.body.orders.total, 0);
  assert.equal(response.body.products.outOfStock, 0);
  assert.equal(response.body.customers.newThisMonth, 0);
  assert.deepEqual(response.body.recentOrders, []);
});

test('groups revenue and orders by requested period without joining order items', async () => {
  const { app, tokenFor, state } = makeDashboardApp({
    trendRevenueRows: [{ period: '2026-12-14', revenue: '25.50' }],
    trendOrderRows: [{ period: '2026-12-14', order_count: 2 }]
  });
  const response = await request(app)
    .get('/api/v1/dashboard/trends?groupBy=week&periods=2')
    .set(auth(tokenFor(2)));

  assert.equal(response.status, 200);
  assert.equal(response.body.groupBy, 'week');
  assert.equal(response.body.periods, 2);
  assert.equal(response.body.data.length, 2);
  assert.deepEqual(response.body.data[0], {
    period: '2026-12-14',
    revenue: '25.50',
    orders: 2
  });
  assert.equal(response.body.data[1].revenue, '0.00');
  assert.equal(response.body.data[1].orders, 0);
  assert.doesNotMatch(state.rawQueries[1].sql, /order_items/);
  assert.match(state.rawQueries[1].sql, /COUNT\(\*\)/);
});

test('uses Vietnam-local day, week and month boundaries for dashboard filters', () => {
  const now = new Date('2026-12-20T17:00:00.000Z');
  assert.equal(
    getVietnamDayStart(now).toISOString(),
    '2026-12-20T17:00:00.000Z'
  );
  assert.equal(
    getVietnamMonthStart(now).toISOString(),
    '2026-11-30T17:00:00.000Z'
  );
  assert.deepEqual(
    getVietnamTrendWindow('day', 3, now),
    {
      start: new Date('2026-12-18T17:00:00.000Z'),
      end: new Date('2026-12-20T17:00:00.001Z'),
      buckets: ['2026-12-19', '2026-12-20', '2026-12-21']
    }
  );
  assert.deepEqual(
    getVietnamTrendWindow('week', 2, now).buckets,
    ['2026-12-14', '2026-12-21']
  );
  assert.deepEqual(
    getVietnamTrendWindow('month', 3, now).buckets,
    ['2026-10-01', '2026-11-01', '2026-12-01']
  );
});

test('rejects invalid grouping periods instead of running unbounded queries', async () => {
  const { app, tokenFor, state } = makeDashboardApp();
  const response = await request(app)
    .get('/api/v1/dashboard/trends?groupBy=month&periods=61')
    .set(auth(tokenFor(2)));

  assert.equal(response.status, 400);
  assert.equal(state.rawQueries.length, 0);
});
