import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'mascot-size-test-secret-long-enough-for-hs256';

function makeSize(id, overrides = {}) {
  const timestamp = new Date(`2026-04-${String(id).padStart(2, '0')}T00:00:00.000Z`);
  return {
    sizeId: BigInt(id),
    sizeName: `${id * 10} cm`,
    sizeCm: id * 10,
    basePrice: '15000.00',
    status: 'ACTIVE',
    displayOrder: id,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides
  };
}

function makeMascotSizeApp({ initialSizes = [], designs = [] } = {}) {
  const sizes = initialSizes.map(size => ({ ...size }));
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'ADMIN' },
    { userId: 2n, status: 'ACTIVE', role: 'CUSTOMER' }
  ];
  const designRows = designs.map(design => ({ ...design }));
  let nextSizeId = sizes.reduce((maximum, size) =>
    Math.max(maximum, Number(size.sizeId)), 0) + 1;
  let transactionCalls = 0;

  function matchesWhere(size, where = {}) {
    if (where.sizeId !== undefined && size.sizeId !== where.sizeId) return false;
    if (where.status !== undefined && size.status !== where.status) return false;
    if (where.OR && !where.OR.some(condition => Object.entries(condition).some(([field, filter]) => (
      field === 'sizeCm'
        ? size.sizeCm === filter
        : size[field].toLowerCase().includes(filter.contains.toLowerCase())
    )))) return false;
    return true;
  }

  const prismaClient = {
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      }
    },
    mascotSize: {
      async count({ where } = {}) {
        return sizes.filter(size => matchesWhere(size, where)).length;
      },
      async findMany({ where, orderBy, skip = 0, take = sizes.length } = {}) {
        const found = sizes.filter(size => matchesWhere(size, where));
        found.sort((left, right) => {
          for (const order of orderBy ?? []) {
            const [field, direction] = Object.entries(order)[0];
            if (left[field] === right[field]) continue;
            const comparison = left[field] < right[field] ? -1 : 1;
            return direction === 'desc' ? -comparison : comparison;
          }
          return 0;
        });
        return found.slice(skip, skip + take).map(size => ({ ...size }));
      },
      async findFirst({ where }) {
        const size = sizes.find(item => matchesWhere(item, where));
        return size ? { ...size } : null;
      },
      async findUnique({ where }) {
        const size = sizes.find(item => item.sizeId === where.sizeId);
        return size ? { ...size } : null;
      },
      async create({ data }) {
        if (sizes.some(size => size.sizeCm === data.sizeCm)) {
          const error = new Error('Unique constraint');
          error.code = 'P2002';
          throw error;
        }
        const size = { sizeId: BigInt(nextSizeId++), ...data };
        sizes.push(size);
        return { ...size };
      },
      async update({ where, data }) {
        const size = sizes.find(item => item.sizeId === where.sizeId);
        if (!size) {
          const error = new Error('Record not found');
          error.code = 'P2025';
          throw error;
        }
        if (data.sizeCm !== undefined && sizes.some(item =>
          item !== size && item.sizeCm === data.sizeCm
        )) {
          const error = new Error('Unique constraint');
          error.code = 'P2002';
          throw error;
        }
        Object.assign(size, data);
        return { ...size };
      },
      async delete({ where }) {
        const index = sizes.findIndex(size => size.sizeId === where.sizeId);
        if (index < 0) {
          const error = new Error('Record not found');
          error.code = 'P2025';
          throw error;
        }
        sizes.splice(index, 1);
      }
    },
    mascotDesign: {
      async count({ where }) {
        return designRows.filter(design => design.sizeId === where.sizeId).length;
      }
    }
  };
  prismaClient.$transaction = async operation => {
    transactionCalls += 1;
    return operation(prismaClient);
  };

  const app = createApp({ prismaClient, jwtSecret });
  const tokenFor = userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' });
  return { app, tokenFor, sizes, get transactionCalls() { return transactionCalls; } };
}

const sizePayload = overrides => ({
  sizeName: 'Mini',
  sizeCm: 15,
  basePrice: '25000.00',
  displayOrder: 2,
  ...overrides
});

test('public list filters ACTIVE sizes, searches by name or size and paginates/sorts', async () => {
  const appState = makeMascotSizeApp({
    initialSizes: [
      makeSize(1, { sizeName: 'Mini size' }),
      makeSize(2, { sizeName: 'Large size', sizeCm: 20, displayOrder: 2 }),
      makeSize(3, { sizeName: 'Hidden', status: 'INACTIVE' })
    ]
  });
  const page = await request(appState.app)
    .get('/api/v1/mascot-sizes?q=size&page=2&limit=1&sortBy=sizeCm');
  const bySize = await request(appState.app).get('/api/v1/mascot-sizes?q=20');

  assert.equal(page.status, 200);
  assert.equal(page.body.total, 2);
  assert.equal(page.body.sizes[0].sizeCm, 20);
  assert.equal(bySize.status, 200);
  assert.equal(bySize.body.sizes[0].sizeName, 'Large size');
});

test('public detail hides inactive sizes while ADMIN can list and inspect all statuses', async () => {
  const appState = makeMascotSizeApp({
    initialSizes: [makeSize(1, { status: 'HIDDEN' })]
  });
  const publicDetail = await request(appState.app).get('/api/v1/mascot-sizes/1');
  const adminList = await request(appState.app)
    .get('/api/v1/mascot-sizes/admin?status=hidden')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`);
  const adminDetail = await request(appState.app)
    .get('/api/v1/mascot-sizes/admin/1')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`);

  assert.equal(publicDetail.status, 404);
  assert.equal(adminList.status, 200);
  assert.equal(adminDetail.status, 200);
  assert.equal(adminList.body.sizes[0].status, 'HIDDEN');
});

test('requires ADMIN JWT for size management and full listing', async () => {
  const appState = makeMascotSizeApp();
  const noToken = await request(appState.app)
    .post('/api/v1/mascot-sizes')
    .send(sizePayload());
  const customerWrite = await request(appState.app)
    .post('/api/v1/mascot-sizes')
    .set('Authorization', `Bearer ${appState.tokenFor(2)}`)
    .send(sizePayload());
  const customerAdminList = await request(appState.app)
    .get('/api/v1/mascot-sizes/admin')
    .set('Authorization', `Bearer ${appState.tokenFor(2)}`);

  assert.equal(noToken.status, 401);
  assert.equal(customerWrite.status, 403);
  assert.equal(customerAdminList.status, 403);
});

test('ADMIN can create and update size details and price', async () => {
  const appState = makeMascotSizeApp();
  const created = await request(appState.app)
    .post('/api/v1/mascot-sizes')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send(sizePayload());
  const updated = await request(appState.app)
    .patch(`/api/v1/mascot-sizes/${created.body.size.id}`)
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send({ sizeName: 'Small', basePrice: '27500.50', status: 'inactive' });

  assert.equal(created.status, 201);
  assert.equal(created.body.size.sizeCm, 15);
  assert.equal(created.body.size.basePrice, '25000.00');
  assert.equal(updated.status, 200);
  assert.equal(updated.body.size.sizeName, 'Small');
  assert.equal(updated.body.size.basePrice, '27500.50');
  assert.equal(updated.body.size.status, 'INACTIVE');
});

test('rejects duplicate sizeCm on create and update', async () => {
  const appState = makeMascotSizeApp({ initialSizes: [makeSize(1), makeSize(2)] });
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const duplicateCreate = await request(appState.app)
    .post('/api/v1/mascot-sizes')
    .set(headers)
    .send(sizePayload({ sizeCm: 10 }));
  const duplicateUpdate = await request(appState.app)
    .patch('/api/v1/mascot-sizes/2')
    .set(headers)
    .send({ sizeCm: 10 });

  assert.equal(duplicateCreate.status, 409);
  assert.equal(duplicateUpdate.status, 409);
});

test('prevents deleting a size used by a design and deletes an unused size', async () => {
  const used = makeMascotSizeApp({
    initialSizes: [makeSize(1)],
    designs: [{ sizeId: 1n }]
  });
  const blocked = await request(used.app)
    .delete('/api/v1/mascot-sizes/1')
    .set('Authorization', `Bearer ${used.tokenFor(1)}`);
  const deactivated = await request(used.app)
    .patch('/api/v1/mascot-sizes/1')
    .set('Authorization', `Bearer ${used.tokenFor(1)}`)
    .send({ status: 'INACTIVE' });

  const unused = makeMascotSizeApp({ initialSizes: [makeSize(1)] });
  const deleted = await request(unused.app)
    .delete('/api/v1/mascot-sizes/1')
    .set('Authorization', `Bearer ${unused.tokenFor(1)}`);

  assert.equal(blocked.status, 409);
  assert.equal(deactivated.status, 200);
  assert.equal(deleted.status, 200);
  assert.equal(used.transactionCalls, 1);
  assert.equal(unused.sizes.length, 0);
});

test('validates size IDs, dimensions, prices and query values', async () => {
  const appState = makeMascotSizeApp();
  const badId = await request(appState.app).get('/api/v1/mascot-sizes/not-an-id');
  const badQuery = await request(appState.app).get('/api/v1/mascot-sizes?limit=999');
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const badDimension = await request(appState.app)
    .post('/api/v1/mascot-sizes')
    .set(headers)
    .send(sizePayload({ sizeCm: 0 }));
  const negativePrice = await request(appState.app)
    .post('/api/v1/mascot-sizes')
    .set(headers)
    .send(sizePayload({ basePrice: '-1.00' }));
  const excessiveScale = await request(appState.app)
    .post('/api/v1/mascot-sizes')
    .set(headers)
    .send(sizePayload({ basePrice: '10.999' }));

  assert.equal(badId.status, 400);
  assert.equal(badQuery.status, 400);
  assert.equal(badDimension.status, 400);
  assert.equal(negativePrice.status, 400);
  assert.equal(excessiveScale.status, 400);
});
