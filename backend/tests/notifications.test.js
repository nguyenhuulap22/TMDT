import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'notifications-test-secret-long-enough-for-hs256';

function makeNotification(id, userId, overrides = {}) {
  return {
    notificationId: BigInt(id),
    userId: BigInt(userId),
    notificationType: overrides.notificationType ?? 'SYSTEM',
    title: overrides.title ?? `Notice ${id}`,
    message: overrides.message ?? `Message ${id}`,
    referenceType: overrides.referenceType ?? null,
    referenceId: overrides.referenceId ?? null,
    isRead: overrides.isRead ?? false,
    createdAt: overrides.createdAt ?? new Date(`2026-01-0${id}T00:00:00.000Z`)
  };
}

function makeNotificationsApp({ notificationRows = [] } = {}) {
  const users = [
    { userId: 1n, role: 'CUSTOMER', status: 'ACTIVE', username: 'customer-one', fullName: 'Customer One' },
    { userId: 2n, role: 'CUSTOMER', status: 'ACTIVE', username: 'customer-two', fullName: 'Customer Two' },
    { userId: 3n, role: 'ADMIN', status: 'ACTIVE', username: 'admin-one', fullName: 'Admin One' },
    { userId: 4n, role: 'CUSTOMER', status: 'INACTIVE', username: 'inactive', fullName: 'Inactive' }
  ];
  const state = {
    notifications: notificationRows.map(row => ({ ...row })),
    nextNotificationId: Math.max(0, ...notificationRows.map(row => Number(row.notificationId))) + 1
  };

  function matches(notification, where = {}) {
    return (where.userId === undefined || notification.userId === where.userId)
      && (where.notificationId === undefined || notification.notificationId === where.notificationId)
      && (where.isRead === undefined || notification.isRead === where.isRead)
      && (where.notificationType === undefined
        || notification.notificationType === where.notificationType);
  }

  function hydrate(notification) {
    if (!notification) return null;
    const user = users.find(row => row.userId === notification.userId);
    return {
      ...notification,
      user: {
        userId: user.userId,
        username: user.username,
        fullName: user.fullName
      }
    };
  }

  function makeClient(source) {
    return {
      user: {
        async findUnique({ where }) {
          return users.find(user => user.userId === where.userId) ?? null;
        },
        async findFirst({ where }) {
          return users.find(user => (
            Object.entries(where).every(([key, value]) => user[key] === value)
          )) ?? null;
        },
        async findMany({ where }) {
          return users.filter(user => (
            Object.entries(where).every(([key, value]) => user[key] === value)
          )).map(user => ({ userId: user.userId }));
        }
      },
      notification: {
        async count({ where }) {
          return source.notifications.filter(notification => matches(notification, where)).length;
        },
        async findMany({ where, orderBy, skip = 0, take = source.notifications.length, include }) {
          const rows = source.notifications.filter(notification => matches(notification, where));
          const [field, direction] = Object.entries(orderBy[0])[0];
          rows.sort((left, right) => {
            if (left[field] === right[field]) return 0;
            const comparison = left[field] < right[field] ? -1 : 1;
            return direction === 'desc' ? -comparison : comparison;
          });
          return rows.slice(skip, skip + take).map(notification => (
            include?.user ? hydrate(notification) : notification
          ));
        },
        async create({ data }) {
          const notification = {
            notificationId: BigInt(source.nextNotificationId++),
            ...data
          };
          source.notifications.push(notification);
          return notification;
        },
        async createMany({ data }) {
          for (const item of data) {
            source.notifications.push({
              notificationId: BigInt(source.nextNotificationId++),
              ...item
            });
          }
          return { count: data.length };
        },
        async updateMany({ where, data }) {
          const rows = source.notifications.filter(notification => matches(notification, where));
          for (const notification of rows) Object.assign(notification, data);
          return { count: rows.length };
        },
        async deleteMany({ where }) {
          const before = source.notifications.length;
          source.notifications = source.notifications.filter(notification => (
            !matches(notification, where)
          ));
          return { count: before - source.notifications.length };
        }
      }
    };
  }

  const prismaClient = {
    ...makeClient(state),
    async $transaction(callback) {
      const workingState = structuredClone(state);
      const result = await callback(makeClient(workingState));
      state.notifications = workingState.notifications;
      state.nextNotificationId = workingState.nextNotificationId;
      return result;
    }
  };
  const app = createApp({ prismaClient, jwtSecret });
  const tokenFor = userId => jwt.sign(
    { sub: String(userId) },
    jwtSecret,
    { expiresIn: '1h' }
  );
  return { app, tokenFor, state };
}

function notificationPayload(overrides = {}) {
  return {
    recipient: { type: 'CUSTOMER', userId: '2' },
    notificationType: 'SYSTEM',
    title: 'Thông báo',
    message: 'Nội dung gửi đến khách hàng',
    ...overrides
  };
}

test('customers list only their notifications, filter read status, and get unread count', async () => {
  const state = makeNotificationsApp({
    notificationRows: [
      makeNotification(1, 1, { isRead: false, createdAt: new Date('2026-01-01') }),
      makeNotification(2, 1, { isRead: true, createdAt: new Date('2026-01-02') }),
      makeNotification(3, 1, { isRead: false, createdAt: new Date('2026-01-03') }),
      makeNotification(4, 2, { isRead: false, createdAt: new Date('2026-01-04') })
    ]
  });
  const headers = { Authorization: `Bearer ${state.tokenFor(1)}` };
  const list = await request(state.app)
    .get('/api/v1/notifications?isRead=false&page=2&limit=1')
    .set(headers);
  const count = await request(state.app)
    .get('/api/v1/notifications/unread-count')
    .set(headers);

  assert.equal(list.status, 200);
  assert.equal(list.body.total, 2);
  assert.equal(list.body.notifications.length, 1);
  assert.equal(list.body.notifications[0].id, '1');
  assert.equal(count.status, 200);
  assert.equal(count.body.unreadCount, 2);
});

test('customers mark one or all own notifications as read and delete only their own', async () => {
  const state = makeNotificationsApp({
    notificationRows: [
      makeNotification(1, 1),
      makeNotification(2, 1, { isRead: true }),
      makeNotification(3, 2),
      makeNotification(4, 1)
    ]
  });
  const headers = { Authorization: `Bearer ${state.tokenFor(1)}` };
  const marked = await request(state.app)
    .patch('/api/v1/notifications/1/read')
    .set(headers);
  const foreignMark = await request(state.app)
    .patch('/api/v1/notifications/3/read')
    .set(headers);
  const allRead = await request(state.app)
    .patch('/api/v1/notifications/read-all')
    .set(headers);
  const deleted = await request(state.app)
    .delete('/api/v1/notifications/1')
    .set(headers);
  const foreignDelete = await request(state.app)
    .delete('/api/v1/notifications/3')
    .set(headers);

  assert.equal(marked.status, 200);
  assert.equal(foreignMark.status, 404);
  assert.equal(allRead.status, 200);
  assert.equal(allRead.body.updatedCount, 1);
  assert.equal(deleted.status, 200);
  assert.equal(foreignDelete.status, 404);
  assert.equal(state.state.notifications.find(row => row.notificationId === 3n).isRead, false);
});

test('ADMIN lists notifications with filters and sends to one active customer', async () => {
  const state = makeNotificationsApp({
    notificationRows: [
      makeNotification(1, 1, { notificationType: 'SYSTEM' }),
      makeNotification(2, 2, { notificationType: 'PROMOTION', isRead: true })
    ]
  });
  const headers = { Authorization: `Bearer ${state.tokenFor(3)}` };
  const list = await request(state.app)
    .get('/api/v1/notifications/admin?notificationType=SYSTEM&isRead=false')
    .set(headers);
  const sent = await request(state.app)
    .post('/api/v1/notifications/admin')
    .set(headers)
    .send(notificationPayload({
      referenceType: 'ORDER',
      referenceId: '45'
    }));

  assert.equal(list.status, 200);
  assert.equal(list.body.total, 1);
  assert.equal(list.body.notifications[0].recipient.username, 'customer-one');
  assert.equal(sent.status, 201);
  assert.equal(sent.body.notificationsCreated, 1);
  const created = state.state.notifications.at(-1);
  assert.equal(created.userId, 2n);
  assert.equal(created.referenceType, 'ORDER');
  assert.equal(created.referenceId, 45n);
});

test('ADMIN broadcasts only to active CUSTOMER accounts', async () => {
  const state = makeNotificationsApp();
  const response = await request(state.app)
    .post('/api/v1/notifications/admin')
    .set('Authorization', `Bearer ${state.tokenFor(3)}`)
    .send(notificationPayload({
      recipient: { type: 'ALL_ACTIVE_CUSTOMERS' },
      notificationType: 'PROMOTION'
    }));

  assert.equal(response.status, 201);
  assert.equal(response.body.notificationsCreated, 2);
  assert.deepEqual(
    state.state.notifications.map(notification => notification.userId),
    [1n, 2n]
  );
});

test('requires authentication and prevents CUSTOMER access to ADMIN functions', async () => {
  const state = makeNotificationsApp();
  const noToken = await request(state.app).get('/api/v1/notifications');
  const invalidToken = await request(state.app)
    .get('/api/v1/notifications')
    .set('Authorization', 'Bearer invalid-token');
  const customerAdminList = await request(state.app)
    .get('/api/v1/notifications/admin')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`);
  const adminCustomerList = await request(state.app)
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${state.tokenFor(3)}`);

  assert.equal(noToken.status, 401);
  assert.equal(invalidToken.status, 401);
  assert.equal(customerAdminList.status, 403);
  assert.equal(adminCustomerList.status, 403);
});

test('validates notification IDs, filters, recipients, references, and content', async () => {
  const state = makeNotificationsApp();
  const customer = { Authorization: `Bearer ${state.tokenFor(1)}` };
  const admin = { Authorization: `Bearer ${state.tokenFor(3)}` };
  const invalidId = await request(state.app)
    .patch('/api/v1/notifications/0/read')
    .set(customer);
  const invalidReadFilter = await request(state.app)
    .get('/api/v1/notifications?isRead=maybe')
    .set(customer);
  const invalidTarget = await request(state.app)
    .post('/api/v1/notifications/admin')
    .set(admin)
    .send(notificationPayload({
      recipient: { type: 'CUSTOMER', userId: '3' }
    }));
  const inactiveTarget = await request(state.app)
    .post('/api/v1/notifications/admin')
    .set(admin)
    .send(notificationPayload({
      recipient: { type: 'CUSTOMER', userId: '4' }
    }));
  const mismatchedReference = await request(state.app)
    .post('/api/v1/notifications/admin')
    .set(admin)
    .send(notificationPayload({ referenceType: 'ORDER' }));
  const emptyMessage = await request(state.app)
    .post('/api/v1/notifications/admin')
    .set(admin)
    .send(notificationPayload({ message: ' ' }));

  assert.equal(invalidId.status, 400);
  assert.equal(invalidReadFilter.status, 400);
  assert.equal(invalidTarget.status, 404);
  assert.equal(inactiveTarget.status, 404);
  assert.equal(mismatchedReference.status, 400);
  assert.equal(emptyMessage.status, 400);
});
