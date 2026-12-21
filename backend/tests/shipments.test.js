import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'shipments-test-secret-long-enough-for-hs256';
const fixedDate = new Date('2026-12-21T00:00:00.000Z');

function makeUser(userId, role = 'CUSTOMER') {
  return {
    userId: BigInt(userId),
    email: `user${userId}@example.test`,
    role,
    status: 'ACTIVE'
  };
}

function makeOrder(orderId, userId, overrides = {}) {
  return {
    orderId: BigInt(orderId),
    userId: BigInt(userId),
    orderCode: `ORDER-${orderId}`,
    orderStatus: 'PROCESSING',
    paymentMethod: 'COD',
    paymentStatus: 'UNPAID',
    shippingMethod: null,
    shippingFee: '0.00',
    updatedAt: fixedDate,
    ...overrides
  };
}

function makeShipment(shipmentId, order, overrides = {}) {
  return {
    shipmentId: BigInt(shipmentId),
    orderId: order.orderId,
    shippingProvider: null,
    trackingCode: null,
    shippingMethod: null,
    shippingFee: order.shippingFee,
    shipmentStatus: 'PENDING',
    shippedAt: null,
    deliveredAt: null,
    createdAt: fixedDate,
    updatedAt: fixedDate,
    ...overrides
  };
}

function matches(row, where = {}) {
  return Object.entries(where).every(([key, condition]) => {
    if (key === 'OR') return condition.some(item => matches(row, item));
    if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
      return Object.entries(condition).every(([operator, value]) => {
        if (operator === 'not') return row[key] !== value;
        if (operator === 'in') return value.includes(row[key]);
        return false;
      });
    }
    return row[key] === condition;
  });
}

function makeShipmentsApp({
  orders = [
    makeOrder(1, 1),
    makeOrder(2, 1, { paymentMethod: 'BANK_TRANSFER', paymentStatus: 'UNPAID' }),
    makeOrder(3, 1, { paymentMethod: 'ONLINE', paymentStatus: 'PAID' }),
    makeOrder(4, 2),
    makeOrder(5, 1, { orderStatus: 'CANCELLED' })
  ],
  shipments,
  users = [makeUser(1), makeUser(2), makeUser(3, 'ADMIN')]
} = {}) {
  const defaultShipments = orders
    .filter(order => order.orderStatus !== 'CANCELLED')
    .map((order, index) => makeShipment(index + 11, order));
  const state = {
    orders: orders.map(order => ({ ...order })),
    shipments: (shipments ?? defaultShipments).map(shipment => ({ ...shipment })),
    histories: [],
    shipmentHistories: [],
    users: users.map(user => ({ ...user })),
    notifications: [],
    nextNotificationId: 1n,
    nextShipmentId: Math.max(10, ...(shipments ?? defaultShipments).map(item => Number(item.shipmentId))) + 1,
    nextShipmentHistoryId: 1n,
    nextHistoryId: 1n
  };
  let transactionTail = Promise.resolve();

  function orderWithShipment(order, include) {
    const shipment = state.shipments.find(item => item.orderId === order.orderId) ?? null;
    return {
      ...order,
      shipment: shipment && typeof include?.shipment === 'object'
        ? shipmentWithOrder(shipment)
        : shipment
    };
  }

  function shipmentWithOrder(shipment) {
    return {
      ...shipment,
      order: state.orders.find(order => order.orderId === shipment.orderId) ?? null,
      statusHistory: state.shipmentHistories
        .filter(history => history.shipmentId === shipment.shipmentId)
        .sort((left, right) => left.createdAt - right.createdAt)
    };
  }

  const prismaClient = {
    user: {
      async findUnique({ where }) {
        return state.users.find(user => user.userId === where.userId) ?? null;
      }
    },
    notification: {
      async create({ data }) {
        const row = { notificationId: state.nextNotificationId++, ...data };
        state.notifications.push(row);
        return row;
      }
    },
    async $queryRaw() {
      return [];
    },
    async $transaction(callback) {
      const previous = transactionTail;
      let release;
      transactionTail = new Promise(resolve => { release = resolve; });
      await previous;
      const snapshot = structuredClone(state);
      try {
        return await callback(prismaClient);
      } catch (error) {
        Object.assign(state, snapshot);
        throw error;
      } finally {
        release();
      }
    },
    order: {
      async findUnique({ where, include }) {
        const order = state.orders.find(item => item.orderId === where.orderId);
        if (!order) return null;
        return include?.shipment ? orderWithShipment(order, include) : order;
      },
      async findFirst({ where, include }) {
        const order = state.orders.find(item => matches(item, where));
        if (!order) return null;
        return include?.shipment ? orderWithShipment(order, include) : order;
      },
      async update({ where, data }) {
        const order = state.orders.find(item => item.orderId === where.orderId);
        if (!order) throw new Error('Order missing');
        Object.assign(order, data);
        return order;
      }
    },
    shipment: {
      async findUnique({ where, include }) {
        const shipment = state.shipments.find(item => (
          where.shipmentId !== undefined
            ? item.shipmentId === where.shipmentId
            : item.orderId === where.orderId
        ));
        if (!shipment) return null;
        return include?.order ? shipmentWithOrder(shipment) : shipment;
      },
      async create({ data }) {
        if (state.shipments.some(item => item.orderId === data.orderId)) {
          const error = new Error('Duplicate shipment for order');
          error.code = 'P2002';
          throw error;
        }
        if (state.shipments.some(item => item.trackingCode === data.trackingCode)) {
          const error = new Error('Duplicate tracking code');
          error.code = 'P2002';
          throw error;
        }
        const shipment = { shipmentId: BigInt(state.nextShipmentId++), ...data };
        state.shipments.push(shipment);
        return shipment;
      },
      async update({ where, data }) {
        assert.equal(Object.hasOwn(data, 'status'), false);
        const shipment = state.shipments.find(item => item.shipmentId === where.shipmentId);
        if (!shipment) {
          const error = new Error('Shipment missing');
          error.code = 'P2025';
          throw error;
        }
        if (data.trackingCode && state.shipments.some(item => (
          item.shipmentId !== shipment.shipmentId
          && item.trackingCode === data.trackingCode
        ))) {
          const error = new Error('Duplicate tracking code');
          error.code = 'P2002';
          throw error;
        }
        Object.assign(shipment, data);
        return shipment;
      },
      async updateMany({ where, data }) {
        const shipment = state.shipments.find(item => item.orderId === where.orderId);
        if (!shipment) return { count: 0 };
        Object.assign(shipment, data);
        return { count: 1 };
      }
    },
    shipmentStatusHistory: {
      async create({ data }) {
        const row = {
          historyId: BigInt(state.nextShipmentHistoryId++),
          ...data
        };
        state.shipmentHistories.push(row);
        return row;
      }
    },
    orderStatusHistory: {
      async create({ data }) {
        const history = { historyId: BigInt(state.nextHistoryId++), ...data };
        state.histories.push(history);
        return history;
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

function shipmentPayload(overrides = {}) {
  return {
    shippingProvider: 'Demo Carrier',
    trackingCode: 'TRACK-001',
    shippingMethod: 'STANDARD',
    ...overrides
  };
}

async function prepareShipment(state, orderId = '1', payload = shipmentPayload()) {
  return request(state.app)
    .post(`/api/v1/shipments/admin/orders/${orderId}`)
    .set(auth(state.tokenFor(3)))
    .send(payload);
}

test('ADMIN prepares the existing PENDING placeholder once and syncs shipping method', async () => {
  const state = makeShipmentsApp();
  const prepared = await prepareShipment(state);
  const duplicate = await prepareShipment(state, '1', shipmentPayload({
    trackingCode: 'TRACK-SECOND'
  }));

  assert.equal(prepared.status, 201);
  assert.equal(prepared.body.shipment.status, 'PREPARING');
  assert.equal(prepared.body.shipment.provider, 'Demo Carrier');
  assert.equal(state.state.orders[0].shippingMethod, 'STANDARD');
  assert.equal(duplicate.status, 409);
  assert.equal(state.state.shipments.length, 4);
  assert.equal(state.state.notifications.length, 1);
  assert.equal(state.state.notifications[0].notificationType, 'SHIPMENT');
  assert.equal(state.state.shipmentHistories.length, 1);
  assert.equal(state.state.shipmentHistories[0].oldStatus, 'PENDING');
  assert.equal(state.state.shipmentHistories[0].newStatus, 'PREPARING');
});

test('requires a PROCESSING order and payment for non-COD before preparation', async () => {
  const state = makeShipmentsApp();
  const unpaidTransfer = await prepareShipment(state, '2', shipmentPayload({
    trackingCode: 'TRACK-002'
  }));
  const paidOnline = await prepareShipment(state, '3', shipmentPayload({
    trackingCode: 'TRACK-003'
  }));
  const unpaidTransferFailed = await request(state.app)
    .patch('/api/v1/shipments/admin/12')
    .set(auth(state.tokenFor(3)))
    .send({ status: 'FAILED' });
  const cancelled = await prepareShipment(state, '5', shipmentPayload({
    trackingCode: 'TRACK-005'
  }));
  const nonAdmin = await request(state.app)
    .post('/api/v1/shipments/admin/orders/1')
    .set(auth(state.tokenFor(1)))
    .send(shipmentPayload());

  assert.equal(unpaidTransfer.status, 409);
  assert.equal(paidOnline.status, 201);
  assert.equal(unpaidTransferFailed.status, 409);
  assert.equal(state.state.shipments[1].shipmentStatus, 'PENDING');
  assert.equal(cancelled.status, 409);
  assert.equal(nonAdmin.status, 403);
});

test('updates shipment through PREPARING, SHIPPING and DELIVERED with order history', async () => {
  const state = makeShipmentsApp();
  await prepareShipment(state);
  const admin = auth(state.tokenFor(3));
  const shipping = await request(state.app)
    .patch('/api/v1/shipments/admin/11')
    .set(admin).send({ status: 'SHIPPING' });
  const delivered = await request(state.app)
    .patch('/api/v1/shipments/admin/11')
    .set(admin).send({ status: 'DELIVERED' });

  assert.equal(shipping.status, 200);
  assert.equal(shipping.body.shipment.status, 'SHIPPING');
  assert.equal(shipping.body.shipment.orderStatus, 'SHIPPING');
  assert.ok(shipping.body.shipment.shippedAt);
  assert.equal(delivered.status, 200);
  assert.equal(delivered.body.shipment.status, 'DELIVERED');
  assert.equal(delivered.body.shipment.orderStatus, 'DELIVERED');
  assert.ok(delivered.body.shipment.deliveredAt);
  assert.deepEqual(state.state.histories.map(item => item.newStatus), ['SHIPPING', 'DELIVERED']);
  assert.deepEqual(
    state.state.shipmentHistories.map(item => item.newStatus),
    ['PREPARING', 'SHIPPING', 'DELIVERED']
  );
  assert.equal(delivered.body.shipment.statusHistory.length, 3);
  assert.equal(
    state.state.notifications.filter(item => item.notificationType === 'SHIPMENT').length,
    3
  );
  assert.equal(
    state.state.notifications.filter(item => item.notificationType === 'ORDER').length,
    2
  );
});

test('rejects invalid shipment transitions and makes duplicate status updates idempotent', async () => {
  const state = makeShipmentsApp();
  const invalid = await request(state.app)
    .patch('/api/v1/shipments/admin/11')
    .set(auth(state.tokenFor(3))).send({ status: 'DELIVERED' });
  await prepareShipment(state);
  const first = await request(state.app)
    .patch('/api/v1/shipments/admin/11')
    .set(auth(state.tokenFor(3))).send({ status: 'SHIPPING' });
  const duplicate = await request(state.app)
    .patch('/api/v1/shipments/admin/11')
    .set(auth(state.tokenFor(3))).send({ status: 'SHIPPING' });

  assert.equal(invalid.status, 409);
  assert.equal(first.status, 200);
  assert.equal(duplicate.status, 200);
  assert.equal(state.state.histories.length, 1);
  assert.equal(state.state.shipmentHistories.length, 2);
  assert.equal(
    state.state.notifications.filter(item => item.notificationType === 'SHIPMENT').length,
    2
  );
  assert.equal(
    state.state.notifications.filter(item => item.notificationType === 'ORDER').length,
    1
  );
});

test('updates manual carrier details before dispatch without adding a duplicate status event', async () => {
  const state = makeShipmentsApp();
  await prepareShipment(state);
  const updated = await request(state.app)
    .patch('/api/v1/shipments/admin/11')
    .set(auth(state.tokenFor(3)))
    .send({
      shippingProvider: 'Updated Carrier',
      trackingCode: 'TRACK-UPDATED',
      shippingMethod: 'EXPRESS'
    });

  assert.equal(updated.status, 200);
  assert.equal(updated.body.shipment.provider, 'Updated Carrier');
  assert.equal(updated.body.shipment.trackingCode, 'TRACK-UPDATED');
  assert.equal(updated.body.shipment.method, 'EXPRESS');
  assert.equal(updated.body.shipment.status, 'PREPARING');
  assert.equal(state.state.orders[0].shippingMethod, 'EXPRESS');
  assert.equal(state.state.shipmentHistories.length, 1);
});

test('records FAILED and allows a retry through PREPARING without skipping stages', async () => {
  const state = makeShipmentsApp();
  await prepareShipment(state);
  const admin = auth(state.tokenFor(3));
  const failed = await request(state.app)
    .patch('/api/v1/shipments/admin/11')
    .set(admin).send({ status: 'FAILED' });
  const retryPreparing = await request(state.app)
    .patch('/api/v1/shipments/admin/11')
    .set(admin).send({ status: 'PREPARING' });
  const skipToDelivered = await request(state.app)
    .patch('/api/v1/shipments/admin/11')
    .set(admin).send({ status: 'DELIVERED' });

  assert.equal(failed.status, 200);
  assert.equal(failed.body.shipment.orderStatus, 'PROCESSING');
  assert.equal(failed.body.shipment.status, 'FAILED');
  assert.equal(retryPreparing.status, 200);
  assert.equal(skipToDelivered.status, 409);
  assert.deepEqual(
    state.state.shipmentHistories.map(item => item.newStatus),
    ['PREPARING', 'FAILED', 'PREPARING']
  );
});

test('delivery failure never marks the order delivered and is visible in customer history', async () => {
  const state = makeShipmentsApp();
  await prepareShipment(state);
  const admin = auth(state.tokenFor(3));
  await request(state.app).patch('/api/v1/shipments/admin/11')
    .set(admin).send({ status: 'SHIPPING' });
  const failed = await request(state.app).patch('/api/v1/shipments/admin/11')
    .set(admin).send({ status: 'FAILED', note: 'Recipient unavailable' });
  const customerView = await request(state.app)
    .get('/api/v1/shipments/orders/1').set(auth(state.tokenFor(1)));
  const adminView = await request(state.app)
    .get('/api/v1/shipments/admin/orders/1').set(admin);

  assert.equal(failed.status, 200);
  assert.equal(failed.body.shipment.status, 'FAILED');
  assert.equal(failed.body.shipment.orderStatus, 'PROCESSING');
  assert.equal(failed.body.shipment.deliveredAt, null);
  assert.equal(state.state.orders[0].orderStatus, 'PROCESSING');
  assert.equal(state.state.orders[0].paymentStatus, 'UNPAID');
  assert.equal(state.state.shipmentHistories.at(-1).note, 'Recipient unavailable');
  assert.equal(customerView.body.shipment.status, 'FAILED');
  assert.equal(customerView.body.shipment.statusHistory.at(-1).newStatus, 'FAILED');
  assert.equal(adminView.body.shipment.statusHistory.length, 3);
});

test('supports RETURNED after shipping/delivery and prevents terminal edits', async () => {
  const state = makeShipmentsApp();
  await prepareShipment(state);
  const admin = auth(state.tokenFor(3));
  await request(state.app).patch('/api/v1/shipments/admin/11')
    .set(admin).send({ status: 'SHIPPING' });
  await request(state.app).patch('/api/v1/shipments/admin/11')
    .set(admin).send({ status: 'DELIVERED' });
  const returned = await request(state.app).patch('/api/v1/shipments/admin/11')
    .set(admin).send({ status: 'RETURNED' });
  const editReturned = await request(state.app).patch('/api/v1/shipments/admin/11')
    .set(admin).send({ trackingCode: 'TRACK-EDIT' });

  assert.equal(returned.status, 200);
  assert.equal(returned.body.shipment.status, 'RETURNED');
  assert.equal(returned.body.shipment.orderStatus, 'RETURNED');
  assert.equal(editReturned.status, 409);
});

test('customer sees only own shipment and CUSTOMER cannot administer shipment', async () => {
  const state = makeShipmentsApp();
  const hidden = await request(state.app)
    .get('/api/v1/shipments/orders/4').set(auth(state.tokenFor(1)));
  const owned = await request(state.app)
    .get('/api/v1/shipments/orders/1').set(auth(state.tokenFor(1)));
  const adminView = await request(state.app)
    .get('/api/v1/shipments/admin/orders/1').set(auth(state.tokenFor(1)));
  const noAuth = await request(state.app).get('/api/v1/shipments/orders/1');

  assert.equal(hidden.status, 404);
  assert.equal(owned.status, 200);
  assert.equal(owned.body.shipment.status, 'PENDING');
  assert.equal(adminView.status, 403);
  assert.equal(noAuth.status, 401);
});

test('rejects duplicate tracking codes and invalid shipment payloads', async () => {
  const existingOrder = makeOrder(4, 2);
  const existingShipment = makeShipment(14, existingOrder, {
    shippingProvider: 'Other Carrier',
    trackingCode: 'TRACK-TAKEN',
    shippingMethod: 'STANDARD',
    shipmentStatus: 'PREPARING'
  });
  const state = makeShipmentsApp({
    shipments: [
      makeShipment(11, makeOrder(1, 1)),
      makeShipment(12, makeOrder(2, 1, { paymentMethod: 'BANK_TRANSFER' })),
      makeShipment(13, makeOrder(3, 1, { paymentMethod: 'ONLINE', paymentStatus: 'PAID' })),
      existingShipment
    ]
  });
  const duplicateTracking = await prepareShipment(state, '1', shipmentPayload({
    trackingCode: 'TRACK-TAKEN'
  }));
  const invalidBody = await request(state.app)
    .post('/api/v1/shipments/admin/orders/1')
    .set(auth(state.tokenFor(3)))
    .send({ shippingProvider: '', trackingCode: 'TRACK-X', shippingMethod: 'STANDARD' });
  const noteWithoutChange = await request(state.app)
    .patch('/api/v1/shipments/admin/11')
    .set(auth(state.tokenFor(3)))
    .send({ note: 'Must not create a history event alone' });
  const invalidId = await request(state.app)
    .get('/api/v1/shipments/orders/0').set(auth(state.tokenFor(1)));

  assert.equal(duplicateTracking.status, 409);
  assert.equal(invalidBody.status, 400);
  assert.equal(noteWithoutChange.status, 400);
  assert.equal(invalidId.status, 400);
  assert.equal(state.state.shipments[0].shipmentStatus, 'PENDING');
});
