import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'admin-customer-test-secret-with-more-than-thirty-two-characters';

function makeUser(userId, role = 'CUSTOMER', status = 'ACTIVE', overrides = {}) {
  const createdAt = new Date(`2026-01-${String(userId).padStart(2, '0')}T00:00:00.000Z`);
  return {
    userId: BigInt(userId),
    username: `user${userId}`,
    email: `user${userId}@example.com`,
    fullName: `User ${userId}`,
    passwordHash: 'never-return-this-hash',
    phone: `09000000${String(userId).padStart(2, '0')}`,
    avatarUrl: null,
    role,
    status,
    authVersion: 0,
    emailVerifiedAt: null,
    lastLoginAt: null,
    createdAt,
    updatedAt: createdAt,
    ...overrides
  };
}

function makeOrder(orderId, userId) {
  return {
    orderId: BigInt(orderId),
    userId: BigInt(userId),
    orderCode: `IDM-${orderId}`,
    orderStatus: 'DELIVERED',
    paymentStatus: 'PAID',
    paymentMethod: 'COD',
    finalAmount: '120000.00',
    createdAt: new Date(`2026-02-${String(orderId).padStart(2, '0')}T00:00:00.000Z`),
    _count: { items: 2 }
  };
}

function makeApp() {
  const users = [
    makeUser(1, 'ADMIN'),
    makeUser(2),
    makeUser(3, 'CUSTOMER', 'BANNED', { fullName: 'Banned Customer' }),
    makeUser(4, 'ADMIN'),
    makeUser(5)
  ];
  const orders = [makeOrder(11, 2), makeOrder(12, 2)];
  const matches = (user, where = {}) => {
    if (where.role && user.role !== where.role) return false;
    if (where.status && user.status !== where.status) return false;
    if (where.userId && user.userId !== where.userId) return false;
    if (where.OR && !where.OR.some(condition => {
      const [[field, filter]] = Object.entries(condition);
      return String(user[field] || '').toLowerCase().includes(filter.contains.toLowerCase());
    })) return false;
    return true;
  };
  const userModel = {
    async findUnique({ where }) {
      return users.find(user => user.userId === where.userId) ?? null;
    },
    async findFirst({ where }) {
      return users.find(user => matches(user, where)) ?? null;
    },
    async findMany({ where, skip = 0, take = 20 }) {
      return users.filter(user => matches(user, where))
        .sort((left, right) => right.createdAt - left.createdAt || Number(right.userId - left.userId))
        .slice(skip, skip + take);
    },
    async count({ where }) {
      return users.filter(user => matches(user, where)).length;
    },
    async update({ where, data }) {
      const user = users.find(candidate => candidate.userId === where.userId);
      if (!user) throw new Error('User not found');
      const { authVersion, ...fields } = data;
      Object.assign(user, fields);
      if (authVersion?.increment !== undefined) user.authVersion += authVersion.increment;
      return user;
    }
  };
  const orderModel = {
    async aggregate({ where }) {
      const customerOrders = orders.filter(order => order.userId === where.userId);
      return {
        _count: { _all: customerOrders.length },
        _sum: { finalAmount: customerOrders.reduce((sum, order) => sum + Number(order.finalAmount), 0).toFixed(2) }
      };
    },
    async findMany({ where, take }) {
      return orders.filter(order => order.userId === where.userId).slice(0, take);
    }
  };
  const prismaClient = {
    user: userModel,
    order: orderModel,
    async $transaction(operation) {
      return operation({ user: userModel });
    }
  };
  const app = createApp({ prismaClient, jwtSecret, jwtExpiresIn: '1h' });
  const tokenFor = user => jwt.sign(
    { sub: String(user.userId), ver: user.authVersion },
    jwtSecret,
    { algorithm: 'HS256', expiresIn: '1h' }
  );
  return { app, users, tokenFor };
}

function authorized(app, token, method, path) {
  return request(app)[method](path).set('Authorization', `Bearer ${token}`);
}

test('CUSTOMER cannot use Admin customer-management APIs', async () => {
  const { app, tokenFor } = makeApp();
  const customerToken = tokenFor(makeUser(2));
  const list = await authorized(app, customerToken, 'get', '/api/v1/users/admin/customers');
  const detail = await authorized(app, customerToken, 'get', '/api/v1/users/admin/customers/2');
  const change = await authorized(app, customerToken, 'patch', '/api/v1/users/admin/customers/3/status')
    .send({ status: 'ACTIVE' });

  assert.equal(list.status, 403);
  assert.equal(detail.status, 403);
  assert.equal(change.status, 403);
});

test('Admin customer search, status filter and pagination exclude Admin accounts', async () => {
  const { app, tokenFor } = makeApp();
  const adminToken = tokenFor(makeUser(1, 'ADMIN'));
  const response = await authorized(
    app,
    adminToken,
    'get',
    '/api/v1/users/admin/customers?q=banned&status=BANNED&page=1&limit=1'
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.total, 1);
  assert.equal(response.body.totalPages, 1);
  assert.equal(response.body.customers[0].fullName, 'Banned Customer');
  assert.equal(response.body.customers[0].role, 'CUSTOMER');
  assert.equal(Object.hasOwn(response.body.customers[0], 'passwordHash'), false);

  const secondPage = await authorized(
    app,
    adminToken,
    'get',
    '/api/v1/users/admin/customers?status=ACTIVE&page=2&limit=1'
  );
  assert.equal(secondPage.body.total, 2);
  assert.equal(secondPage.body.totalPages, 2);
  assert.equal(secondPage.body.customers.length, 1);
});

test('Admin customer detail returns safe profile and order summary', async () => {
  const { app, tokenFor } = makeApp();
  const response = await authorized(
    app,
    tokenFor(makeUser(1, 'ADMIN')),
    'get',
    '/api/v1/users/admin/customers/2'
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.customer.id, '2');
  assert.equal(response.body.summary.orderCount, 2);
  assert.equal(response.body.summary.totalSpent, '240000.00');
  assert.equal(response.body.orders[0].orderCode, 'IDM-11');
  assert.equal(Object.hasOwn(response.body.customer, 'passwordHash'), false);
});

test('Admin can ban and reactivate a customer while invalidating old sessions', async () => {
  const { app, users, tokenFor } = makeApp();
  const adminToken = tokenFor(makeUser(1, 'ADMIN'));
  const customerToken = tokenFor(users.find(user => user.userId === 2n));
  const banned = await authorized(app, adminToken, 'patch', '/api/v1/users/admin/customers/2/status')
    .send({ status: 'BANNED' });
  const bannedApi = await authorized(app, customerToken, 'get', '/api/v1/users/me');
  const reactivated = await authorized(app, adminToken, 'patch', '/api/v1/users/admin/customers/2/status')
    .send({ status: 'ACTIVE' });
  const staleApi = await authorized(app, customerToken, 'get', '/api/v1/users/me');

  assert.equal(banned.status, 200);
  assert.equal(banned.body.customer.status, 'BANNED');
  assert.equal(bannedApi.status, 403);
  assert.equal(reactivated.body.customer.status, 'ACTIVE');
  assert.equal(staleApi.status, 401);
});

test('Admin cannot change their own status or manage another Admin as a customer', async () => {
  const { app, tokenFor } = makeApp();
  const adminToken = tokenFor(makeUser(1, 'ADMIN'));
  const self = await authorized(app, adminToken, 'patch', '/api/v1/users/admin/customers/1/status')
    .send({ status: 'BANNED' });
  const otherAdmin = await authorized(app, adminToken, 'patch', '/api/v1/users/admin/customers/4/status')
    .send({ status: 'BANNED' });
  const massAssignment = await authorized(app, adminToken, 'patch', '/api/v1/users/admin/customers/2/status')
    .send({ status: 'ACTIVE', role: 'ADMIN' });

  assert.equal(self.status, 409);
  assert.equal(otherAdmin.status, 404);
  assert.equal(massAssignment.status, 400);
});
