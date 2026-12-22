import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'payments-test-secret-long-enough-for-hs256';
const fixedDate = new Date('2026-12-21T00:00:00.000Z');

function makeUser(userId, role = 'CUSTOMER') {
  return {
    userId: BigInt(userId),
    email: `user${userId}@example.test`,
    role,
    status: 'ACTIVE'
  };
}

function makeOrder(orderId, userId, paymentMethod, overrides = {}) {
  return {
    orderId: BigInt(orderId),
    userId: BigInt(userId),
    orderCode: `ORDER-${orderId}`,
    paymentMethod,
    paymentStatus: 'UNPAID',
    orderStatus: 'PENDING',
    finalAmount: '125.00',
    updatedAt: fixedDate,
    ...overrides
  };
}

function makePayment(paymentId, order, overrides = {}) {
  return {
    paymentId: BigInt(paymentId),
    orderId: order.orderId,
    paymentMethod: order.paymentMethod,
    provider: null,
    transactionCode: null,
    amount: order.finalAmount,
    paymentStatus: 'PENDING',
    paidAt: null,
    createdAt: fixedDate,
    updatedAt: fixedDate,
    ...overrides
  };
}

function matches(row, where = {}) {
  return Object.entries(where).every(([key, condition]) => {
    if (key === 'OR') return condition.some(item => matches(row, item));
    if (key === 'order') {
      const relatedOrder = row.order;
      const relationFilter = condition.is ?? condition;
      return relatedOrder && matches(relatedOrder, relationFilter);
    }
    if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
      return Object.entries(condition).every(([operator, value]) => {
        if (operator === 'not') return row[key] !== value;
        if (operator === 'contains') return String(row[key] ?? '').includes(value);
        if (operator === 'gte') return row[key] >= value;
        if (operator === 'gt') return row[key] > value;
        if (operator === 'lte') return row[key] <= value;
        if (operator === 'lt') return row[key] < value;
        return false;
      });
    }
    return row[key] === condition;
  });
}

function makePaymentsApp({
  orders = [
    makeOrder(1, 1, 'COD'),
    makeOrder(2, 1, 'BANK_TRANSFER'),
    makeOrder(3, 1, 'ONLINE'),
    makeOrder(4, 2, 'BANK_TRANSFER')
  ],
  payments = orders.map((order, index) => makePayment(index + 11, order)),
  users = [makeUser(1), makeUser(2), makeUser(3, 'ADMIN')],
  bankTransferConfig = {
    bankName: 'Test Bank',
    accountName: 'IDOLMATE TEST',
    accountNumber: '0000000000',
    branch: 'Test Branch',
    memoTemplate: 'IDOLMATE {orderCode}'
  },
  onlineSimulationEnabled = true,
  failOrderUpdate = false
} = {}) {
  const state = {
    orders: orders.map(order => ({ ...order })),
    payments: payments.map(payment => ({ ...payment })),
    users: users.map(user => ({ ...user })),
    notifications: [],
    nextNotificationId: 1n
  };
  let transactionTail = Promise.resolve();

  function paymentWithOrder(row) {
    const order = state.orders.find(item => item.orderId === row.orderId);
    return { ...row, order: order ? { ...order } : null };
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
      async findFirst({ where }) {
        return state.orders.find(order => matches(order, where)) ?? null;
      },
      async update({ where, data }) {
        if (failOrderUpdate) throw new Error('Simulated order update failure');
        const order = state.orders.find(item => item.orderId === where.orderId);
        if (!order) throw new Error('Order missing');
        Object.assign(order, data);
        return order;
      }
    },
    payment: {
      async findUnique({ where }) {
        const row = state.payments.find(item => item.paymentId === where.paymentId);
        return row ? paymentWithOrder(row) : null;
      },
      async findFirst({ where, orderBy }) {
        const found = state.payments
          .map(paymentWithOrder)
          .filter(payment => matches(payment, where))
          .sort((a, b) => {
            if (!orderBy) return 0;
            const field = Object.keys(orderBy)[0];
            return orderBy[field] === 'desc'
              ? Number(b[field] - a[field])
              : Number(a[field] - b[field]);
          })[0];
        return found ?? null;
      },
      async findMany({ where, skip = 0, take = 100, orderBy }) {
        const rows = state.payments
          .map(paymentWithOrder)
          .filter(payment => matches(payment, where))
          .sort((a, b) => {
            const field = Object.keys(orderBy)[0];
            return orderBy[field] === 'desc'
              ? Number(b[field] - a[field])
              : Number(a[field] - b[field]);
          })
          .slice(skip, skip + take);
        return rows;
      },
      async count({ where }) {
        return state.payments.map(paymentWithOrder)
          .filter(payment => matches(payment, where)).length;
      },
      async update({ where, data }) {
        const payment = state.payments.find(item => item.paymentId === where.paymentId);
        if (!payment) throw new Error('Payment missing');
        if (data.transactionCode && state.payments.some(item => (
          item.paymentId !== payment.paymentId
          && item.transactionCode === data.transactionCode
        ))) {
          const error = new Error('Duplicate transaction code');
          error.code = 'P2002';
          throw error;
        }
        Object.assign(payment, data);
        return paymentWithOrder(payment);
      }
    }
  };
  return {
    app: createApp({ prismaClient, jwtSecret, bankTransferConfig, onlineSimulationEnabled }),
    tokenFor: userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' }),
    state
  };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

test('submits bank transfer details and ADMIN confirms amount and synchronizes the order', async () => {
  const state = makePaymentsApp();
  const customer = auth(state.tokenFor(1));
  const submission = await request(state.app)
    .post('/api/v1/payments/orders/2/bank-transfer')
    .set(customer)
    .send({ transactionCode: 'BANK-REF-100', transferredAmount: '125.00' });
  const customerReview = await request(state.app)
    .post('/api/v1/payments/admin/12/bank-transfer/review')
    .set(customer)
    .send({ result: 'PAID', receivedAmount: '125.00' });
  const confirmed = await request(state.app)
    .post('/api/v1/payments/admin/12/bank-transfer/review')
    .set(auth(state.tokenFor(3)))
    .send({ result: 'PAID', receivedAmount: '125.00' });
  const duplicateConfirmation = await request(state.app)
    .post('/api/v1/payments/admin/12/bank-transfer/review')
    .set(auth(state.tokenFor(3)))
    .send({ result: 'PAID', receivedAmount: '125.00' });

  assert.equal(submission.status, 200);
  assert.equal(submission.body.payment.status, 'PENDING');
  assert.equal(submission.body.payment.transactionCode, 'BANK-REF-100');
  assert.equal(customerReview.status, 403);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.payment.status, 'PAID');
  assert.ok(confirmed.body.payment.paidAt);
  assert.equal(state.state.orders[1].paymentStatus, 'PAID');
  assert.equal(duplicateConfirmation.status, 409);
  assert.equal(state.state.notifications.length, 1);
  assert.equal(state.state.notifications[0].notificationType, 'PAYMENT');
  assert.equal(state.state.notifications[0].referenceId, 12n);
});

test('rejects bank transfer amount mismatch without changing payment or order', async () => {
  const state = makePaymentsApp();
  const customerResult = await request(state.app)
    .post('/api/v1/payments/orders/2/bank-transfer')
    .set(auth(state.tokenFor(1)))
    .send({ transactionCode: 'BANK-REF-BAD', transferredAmount: '124.99' });
  const adminResult = await request(state.app)
    .post('/api/v1/payments/admin/12/bank-transfer/review')
    .set(auth(state.tokenFor(3)))
    .send({ result: 'PAID', receivedAmount: '124.99' });

  assert.equal(customerResult.status, 409);
  assert.equal(adminResult.status, 409);
  assert.equal(state.state.payments[1].transactionCode, null);
  assert.equal(state.state.payments[1].paymentStatus, 'PENDING');
  assert.equal(state.state.orders[1].paymentStatus, 'UNPAID');
});

test('ADMIN can reject a transfer once and repeated rejection is idempotent', async () => {
  const state = makePaymentsApp({
    payments: [
      makePayment(11, makeOrder(1, 1, 'COD')),
      makePayment(12, makeOrder(2, 1, 'BANK_TRANSFER'), {
        provider: 'BANK_TRANSFER',
        transactionCode: 'BANK-REF-REJECT'
      }),
      makePayment(13, makeOrder(3, 1, 'ONLINE')),
      makePayment(14, makeOrder(4, 2, 'BANK_TRANSFER'))
    ]
  });
  const admin = auth(state.tokenFor(3));
  const first = await request(state.app)
    .post('/api/v1/payments/admin/12/bank-transfer/review')
    .set(admin).send({ result: 'FAILED' });
  const retry = await request(state.app)
    .post('/api/v1/payments/admin/12/bank-transfer/review')
    .set(admin).send({ result: 'FAILED' });

  assert.equal(first.status, 200);
  assert.equal(retry.status, 200);
  assert.equal(state.state.payments[1].paymentStatus, 'FAILED');
  assert.equal(state.state.orders[1].paymentStatus, 'UNPAID');
});

test('allows customer to restart a failed bank transfer with a new reference', async () => {
  const state = makePaymentsApp({
    payments: [
      makePayment(11, makeOrder(1, 1, 'COD')),
      makePayment(12, makeOrder(2, 1, 'BANK_TRANSFER'), {
        provider: 'BANK_TRANSFER',
        transactionCode: 'OLD-REF',
        paymentStatus: 'FAILED'
      }),
      makePayment(13, makeOrder(3, 1, 'ONLINE')),
      makePayment(14, makeOrder(4, 2, 'BANK_TRANSFER'))
    ]
  });
  const result = await request(state.app)
    .post('/api/v1/payments/orders/2/bank-transfer')
    .set(auth(state.tokenFor(1)))
    .send({ transactionCode: 'NEW-REF', transferredAmount: '125.00' });

  assert.equal(result.status, 200);
  assert.equal(result.body.payment.status, 'PENDING');
  assert.equal(result.body.payment.transactionCode, 'NEW-REF');
  assert.equal(state.state.orders[1].paymentStatus, 'UNPAID');
  assert.equal(state.state.notifications.length, 1);
  assert.equal(state.state.notifications[0].notificationType, 'PAYMENT');
  assert.equal(
    state.state.notifications[0].message,
    'Thanh toán cho đơn hàng ORDER-2 đang chờ xử lý.'
  );
});

test('customer confirms IDOLMATE Pay once and repeated confirmation does not duplicate payment', async () => {
  const onlineOrder = makeOrder(3, 1, 'ONLINE');
  const onlinePayment = makePayment(13, onlineOrder, {
    provider: 'IDOLMATE_QR_LOCAL',
    createdAt: new Date(),
    updatedAt: new Date()
  });
  const state = makePaymentsApp({
    orders: [onlineOrder],
    payments: [onlinePayment]
  });
  const customer = auth(state.tokenFor(1));
  const initialized = await request(state.app)
    .post('/api/v1/payments/orders/3/online').set(customer);
  const confirmed = await request(state.app)
    .post('/api/v1/payments/orders/3/online/confirm').set(customer);
  const duplicate = await request(state.app)
    .post('/api/v1/payments/orders/3/online/confirm').set(customer);
  const adminPayments = await request(state.app)
    .get('/api/v1/payments/admin?method=ONLINE').set(auth(state.tokenFor(3)));

  assert.equal(initialized.status, 200);
  assert.equal(initialized.body.payment.status, 'PENDING');
  assert.ok(initialized.body.payment.expiresAt);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.payment.status, 'PAID');
  assert.match(confirmed.body.payment.transactionCode, /^IMQR-/);
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.body.payment.transactionCode, confirmed.body.payment.transactionCode);
  assert.equal(state.state.payments.length, 1);
  assert.equal(state.state.orders[0].paymentStatus, 'PAID');
  assert.equal(state.state.notifications.length, 1);
  assert.equal(adminPayments.status, 200);
  assert.equal(adminPayments.body.payments[0].status, 'PAID');
  assert.equal(adminPayments.body.payments[0].provider, 'IDOLMATE_QR_LOCAL');
});

test('expired IDOLMATE Pay sessions fail and can be restarted without adding another payment', async () => {
  const onlineOrder = makeOrder(3, 1, 'ONLINE');
  const onlinePayment = makePayment(13, onlineOrder, {
    provider: 'IDOLMATE_QR_LOCAL',
    updatedAt: fixedDate
  });
  const state = makePaymentsApp({
    orders: [onlineOrder],
    payments: [onlinePayment]
  });
  const customer = auth(state.tokenFor(1));
  const expired = await request(state.app)
    .post('/api/v1/payments/orders/3/online/confirm').set(customer);
  const restarted = await request(state.app)
    .post('/api/v1/payments/orders/3/online/retry').set(customer);
  const confirmed = await request(state.app)
    .post('/api/v1/payments/orders/3/online/confirm').set(customer);

  assert.equal(expired.status, 410);
  assert.equal(expired.body.payment.status, 'FAILED');
  assert.equal(restarted.status, 200);
  assert.equal(restarted.body.payment.status, 'PENDING');
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.payment.status, 'PAID');
  assert.equal(state.state.payments.length, 1);
  assert.equal(state.state.orders[0].paymentStatus, 'PAID');
});

test('online QR payments are unavailable when disabled', async () => {
  const onlineOrder = makeOrder(3, 1, 'ONLINE');
  const state = makePaymentsApp({
    onlineSimulationEnabled: false,
    orders: [onlineOrder],
    payments: [makePayment(13, onlineOrder, { provider: 'IDOLMATE_QR_LOCAL' })]
  });
  const customer = auth(state.tokenFor(1));
  const config = await request(state.app).get('/api/v1/payments/config').set(customer);
  const initialized = await request(state.app)
    .post('/api/v1/payments/orders/3/online').set(customer);
  const confirmed = await request(state.app)
    .post('/api/v1/payments/orders/3/online/confirm').set(customer);
  const restarted = await request(state.app)
    .post('/api/v1/payments/orders/3/online/retry').set(customer);

  assert.equal(config.body.onlinePaymentEnabled, false);
  assert.equal(initialized.status, 503);
  assert.equal(confirmed.status, 503);
  assert.equal(restarted.status, 503);
  assert.equal(state.state.payments[0].paymentStatus, 'PENDING');
  assert.equal(state.state.orders[0].paymentStatus, 'UNPAID');
});

test('does not allow ADMIN to mark legacy ONLINE payments as successful', async () => {
  const state = makePaymentsApp({
    payments: [
      makePayment(11, makeOrder(1, 1, 'COD')),
      makePayment(12, makeOrder(2, 1, 'BANK_TRANSFER')),
      makePayment(13, makeOrder(3, 1, 'ONLINE'), {
        provider: 'MOCK_GATEWAY',
        transactionCode: 'MOCK-13-CHECK'
      }),
      makePayment(14, makeOrder(4, 2, 'BANK_TRANSFER'))
    ]
  });
  const admin = auth(state.tokenFor(3));
  const result = await request(state.app)
    .post('/api/v1/payments/admin/13/online/mock-result')
    .set(admin).send({ result: 'PAID', receivedAmount: '125.00' });

  assert.equal(result.status, 501);
  assert.equal(state.state.payments[2].paymentStatus, 'PENDING');
  assert.equal(state.state.orders[2].paymentStatus, 'UNPAID');
});

test('records COD only after successful delivery and rejects duplicate collection', async () => {
  const deliveredOrder = makeOrder(1, 1, 'COD', { orderStatus: 'DELIVERED' });
  const state = makePaymentsApp({
    orders: [
      deliveredOrder,
      makeOrder(2, 1, 'BANK_TRANSFER'),
      makeOrder(3, 1, 'ONLINE'),
      makeOrder(4, 2, 'BANK_TRANSFER')
    ]
  });
  const admin = auth(state.tokenFor(3));
  const wrongAmount = await request(state.app)
    .post('/api/v1/payments/admin/11/cod/collect')
    .set(admin).send({ receivedAmount: '100.00' });
  const collected = await request(state.app)
    .post('/api/v1/payments/admin/11/cod/collect')
    .set(admin).send({ receivedAmount: '125.00' });
  const retry = await request(state.app)
    .post('/api/v1/payments/admin/11/cod/collect')
    .set(admin).send({ receivedAmount: '125.00' });

  assert.equal(wrongAmount.status, 409);
  assert.equal(collected.status, 200);
  assert.equal(retry.status, 409);
  assert.equal(state.state.payments[0].paymentStatus, 'PAID');
  assert.equal(state.state.orders[0].paymentStatus, 'PAID');
});

test('rejects COD collection before delivery and mismatched methods or stale amounts', async () => {
  const state = makePaymentsApp({
    payments: [
      makePayment(11, makeOrder(1, 1, 'COD')),
      makePayment(12, makeOrder(2, 1, 'BANK_TRANSFER'), { amount: '124.00' }),
      makePayment(13, makeOrder(3, 1, 'ONLINE')),
      makePayment(14, makeOrder(4, 2, 'BANK_TRANSFER'))
    ]
  });
  const admin = auth(state.tokenFor(3));
  const codTooEarly = await request(state.app)
    .post('/api/v1/payments/admin/11/cod/collect')
    .set(admin).send({ receivedAmount: '125.00' });
  const bankOnWrongMethod = await request(state.app)
    .post('/api/v1/payments/admin/11/bank-transfer/review')
    .set(admin).send({ result: 'PAID', receivedAmount: '125.00' });
  const staleAmount = await request(state.app)
    .post('/api/v1/payments/admin/12/bank-transfer/review')
    .set(admin).send({ result: 'FAILED' });

  assert.equal(codTooEarly.status, 409);
  assert.equal(bankOnWrongMethod.status, 409);
  assert.equal(staleAmount.status, 409);
  assert.equal(state.state.orders[0].paymentStatus, 'UNPAID');
});

test('checks customer ownership and protects ADMIN payment endpoints', async () => {
  const state = makePaymentsApp();
  const customer = auth(state.tokenFor(2));
  const payments = await request(state.app)
    .get('/api/v1/payments/orders/2').set(customer);
  const transfer = await request(state.app)
    .post('/api/v1/payments/orders/2/bank-transfer').set(customer)
    .send({ transactionCode: 'OTHER-USER', transferredAmount: '125.00' });
  const adminList = await request(state.app)
    .get('/api/v1/payments/admin').set(customer);
  const missingAuth = await request(state.app)
    .get('/api/v1/payments/orders/1');

  assert.equal(payments.status, 404);
  assert.equal(transfer.status, 404);
  assert.equal(adminList.status, 403);
  assert.equal(missingAuth.status, 401);
});

test('returns only configured bank transfer instructions and blocks unconfigured transfers', async () => {
  const configured = makePaymentsApp();
  const config = await request(configured.app)
    .get('/api/v1/payments/config').set(auth(configured.tokenFor(1)));
  assert.equal(config.status, 200);
  assert.deepEqual(config.body.bankTransfer, {
    configured: true,
    bankName: 'Test Bank',
    accountName: 'IDOLMATE TEST',
    accountNumber: '0000000000',
    branch: 'Test Branch',
    memoTemplate: 'IDOLMATE {orderCode}'
  });

  const unconfigured = makePaymentsApp({ bankTransferConfig: {} });
  const hiddenConfig = await request(unconfigured.app)
    .get('/api/v1/payments/config').set(auth(unconfigured.tokenFor(1)));
  const submission = await request(unconfigured.app)
    .post('/api/v1/payments/orders/2/bank-transfer')
    .set(auth(unconfigured.tokenFor(1)))
    .send({ transactionCode: 'UNCONFIGURED', transferredAmount: '125.00' });
  assert.equal(hiddenConfig.status, 200);
  assert.equal(hiddenConfig.body.bankTransfer.configured, false);
  assert.equal(hiddenConfig.body.bankTransfer.accountNumber, null);
  assert.equal(submission.status, 503);
  assert.equal(unconfigured.state.payments[1].transactionCode, null);
});

test('keeps order and payment unchanged if synchronizing the order fails', async () => {
  const state = makePaymentsApp({
    failOrderUpdate: true,
    payments: [
      makePayment(11, makeOrder(1, 1, 'COD')),
      makePayment(12, makeOrder(2, 1, 'BANK_TRANSFER'), {
        provider: 'BANK_TRANSFER',
        transactionCode: 'BANK-REF-ROLLBACK'
      }),
      makePayment(13, makeOrder(3, 1, 'ONLINE')),
      makePayment(14, makeOrder(4, 2, 'BANK_TRANSFER'))
    ]
  });
  const response = await request(state.app)
    .post('/api/v1/payments/admin/12/bank-transfer/review')
    .set(auth(state.tokenFor(3)))
    .send({ result: 'PAID', receivedAmount: '125.00' });

  assert.equal(response.status, 500);
  assert.equal(state.state.payments[1].paymentStatus, 'PENDING');
  assert.equal(state.state.orders[1].paymentStatus, 'UNPAID');
  assert.equal(state.state.notifications.length, 0);
});

test('rejects payment confirmation for a cancelled order', async () => {
  const cancelled = makeOrder(2, 1, 'BANK_TRANSFER', { orderStatus: 'CANCELLED' });
  const state = makePaymentsApp({
    orders: [
      makeOrder(1, 1, 'COD'),
      cancelled,
      makeOrder(3, 1, 'ONLINE'),
      makeOrder(4, 2, 'BANK_TRANSFER')
    ],
    payments: [
      makePayment(11, makeOrder(1, 1, 'COD')),
      makePayment(12, cancelled, { provider: 'BANK_TRANSFER', transactionCode: 'CANCELLED-REF' }),
      makePayment(13, makeOrder(3, 1, 'ONLINE')),
      makePayment(14, makeOrder(4, 2, 'BANK_TRANSFER'))
    ]
  });
  const result = await request(state.app)
    .post('/api/v1/payments/admin/12/bank-transfer/review')
    .set(auth(state.tokenFor(3)))
    .send({ result: 'PAID', receivedAmount: '125.00' });

  assert.equal(result.status, 409);
  assert.equal(state.state.payments[1].paymentStatus, 'PENDING');
  assert.equal(state.state.orders[1].paymentStatus, 'UNPAID');
});

test('lists customer payments and allows ADMIN filtering and lookup', async () => {
  const state = makePaymentsApp({
    payments: [
      makePayment(11, makeOrder(1, 1, 'COD')),
      makePayment(12, makeOrder(2, 1, 'BANK_TRANSFER'), {
        transactionCode: 'TRANSFER-2',
        paymentStatus: 'CANCELLED'
      }),
      makePayment(13, makeOrder(3, 1, 'ONLINE')),
      makePayment(14, makeOrder(4, 2, 'BANK_TRANSFER'))
    ]
  });
  const customerList = await request(state.app)
    .get('/api/v1/payments/orders/2').set(auth(state.tokenFor(1)));
  const adminList = await request(state.app)
    .get('/api/v1/payments/admin?method=BANK_TRANSFER&page=1&limit=1')
    .set(auth(state.tokenFor(3)));
  const cancelledList = await request(state.app)
    .get('/api/v1/payments/admin?status=CANCELLED')
    .set(auth(state.tokenFor(3)));
  const adminDetail = await request(state.app)
    .get('/api/v1/payments/admin/12').set(auth(state.tokenFor(3)));

  assert.equal(customerList.status, 200);
  assert.equal(customerList.body.payments.length, 1);
  assert.equal(adminList.status, 200);
  assert.equal(adminList.body.total, 2);
  assert.equal(adminList.body.payments.length, 1);
  assert.equal(cancelledList.status, 200);
  assert.equal(cancelledList.body.total, 1);
  assert.equal(cancelledList.body.payments[0].status, 'CANCELLED');
  assert.equal(adminDetail.status, 200);
});

test('validates payment IDs, payment amounts, transaction codes and methods', async () => {
  const state = makePaymentsApp();
  const headers = auth(state.tokenFor(1));
  const invalidId = await request(state.app)
    .post('/api/v1/payments/orders/0/online').set(headers);
  const invalidAmount = await request(state.app)
    .post('/api/v1/payments/orders/2/bank-transfer').set(headers)
    .send({ transactionCode: 'BANK-1', transferredAmount: '125.001' });
  const missingReference = await request(state.app)
    .post('/api/v1/payments/orders/2/bank-transfer').set(headers)
    .send({ transactionCode: '', transferredAmount: '125.00' });

  assert.equal(invalidId.status, 400);
  assert.equal(invalidAmount.status, 400);
  assert.equal(missingReference.status, 400);
});
