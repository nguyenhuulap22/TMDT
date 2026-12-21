import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'address-test-secret-with-more-than-thirty-two-characters';

function makeAddress(id, userId, overrides = {}) {
  const createdAt = new Date(`2026-01-${String(id).padStart(2, '0')}T00:00:00.000Z`);
  return {
    addressId: BigInt(id),
    userId: BigInt(userId),
    recipientName: `Recipient ${id}`,
    phone: '0123456789',
    province: 'Province',
    district: null,
    ward: 'Ward',
    streetAddress: `Street ${id}`,
    isDefault: false,
    createdAt,
    updatedAt: createdAt,
    ...overrides
  };
}

function makeAddressApp(initialAddresses = []) {
  const addresses = initialAddresses.map(address => ({ ...address }));
  const users = [
    { userId: 1n, status: 'ACTIVE' },
    { userId: 2n, status: 'ACTIVE' }
  ];
  let nextAddressId = addresses.reduce((maximum, address) =>
    Number(address.addressId) > maximum ? Number(address.addressId) : maximum, 0) + 1;
  let lockCount = 0;

  const matchesWhere = (address, where = {}) => {
    if (where.userId !== undefined && address.userId !== where.userId) return false;
    if (typeof where.isDefault === 'boolean' && address.isDefault !== where.isDefault) return false;
    if (typeof where.addressId === 'bigint' && address.addressId !== where.addressId) return false;
    if (where.addressId?.not !== undefined && address.addressId === where.addressId.not) return false;
    return true;
  };

  const sortBy = (items, orderBy) => {
    const orders = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
    return items.sort((left, right) => {
      for (const order of orders) {
        const [field, direction] = Object.entries(order)[0];
        if (left[field] === right[field]) continue;
        const comparison = left[field] < right[field] ? -1 : 1;
        return direction === 'desc' ? -comparison : comparison;
      }
      return 0;
    });
  };

  const addressModel = {
    async findMany({ where, orderBy }) {
      return sortBy(addresses.filter(address => matchesWhere(address, where)), orderBy);
    },
    async findFirst({ where, orderBy }) {
      return sortBy(addresses.filter(address => matchesWhere(address, where)), orderBy)[0] ?? null;
    },
    async count({ where }) {
      return addresses.filter(address => matchesWhere(address, where)).length;
    },
    async create({ data }) {
      const now = new Date();
      const address = {
        addressId: BigInt(nextAddressId++),
        district: null,
        ...data,
        createdAt: data.createdAt ?? now,
        updatedAt: data.updatedAt ?? now
      };
      addresses.push(address);
      return address;
    },
    async updateMany({ where, data }) {
      let count = 0;
      for (const address of addresses.filter(item => matchesWhere(item, where))) {
        Object.assign(address, data);
        count += 1;
      }
      return { count };
    },
    async update({ where, data }) {
      const address = addresses.find(item => item.addressId === where.addressId);
      if (!address) {
        const error = new Error('Record not found');
        error.code = 'P2025';
        throw error;
      }
      Object.assign(address, data);
      return address;
    },
    async delete({ where }) {
      const index = addresses.findIndex(item => item.addressId === where.addressId);
      if (index < 0) {
        const error = new Error('Record not found');
        error.code = 'P2025';
        throw error;
      }
      return addresses.splice(index, 1)[0];
    }
  };

  const transactionClient = {
    address: addressModel,
    async $queryRaw() {
      lockCount += 1;
      return [];
    }
  };
  const prismaClient = {
    address: addressModel,
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      }
    },
    async $transaction(operation) {
      return operation(transactionClient);
    }
  };

  const app = createApp({ prismaClient, jwtSecret, jwtExpiresIn: '1h' });
  const tokenFor = userId => jwt.sign({ sub: String(userId) }, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '1h'
  });

  return { app, addresses, lockCount: () => lockCount, tokenFor };
}

function validAddress(overrides = {}) {
  return {
    recipientName: 'Nguyen Van A',
    phone: '0912345678',
    province: 'Ho Chi Minh',
    district: 'District 1',
    ward: 'Ben Nghe',
    streetAddress: '1 Example Street',
    ...overrides
  };
}

function authorized(app, token, method, path) {
  return request(app)[method](path).set('Authorization', `Bearer ${token}`);
}

test('requires JWT and returns an empty list for a user without addresses', async () => {
  const { app, tokenFor } = makeAddressApp();
  const unauthorized = await request(app).get('/api/v1/addresses');
  const emptyList = await authorized(app, tokenFor(2), 'get', '/api/v1/addresses');

  assert.equal(unauthorized.status, 401);
  assert.equal(emptyList.status, 200);
  assert.deepEqual(emptyList.body, { addresses: [] });
});

test('creates, lists, updates and deletes an owned address', async () => {
  const { app, tokenFor } = makeAddressApp();
  const token = tokenFor(1);
  const created = await authorized(app, token, 'post', '/api/v1/addresses')
    .send(validAddress());
  const replacement = await authorized(app, token, 'post', '/api/v1/addresses')
    .send(validAddress({ recipientName: 'Replacement Recipient' }));
  const listed = await authorized(app, token, 'get', '/api/v1/addresses');
  const updated = await authorized(app, token, 'patch', `/api/v1/addresses/${created.body.address.id}`)
    .send({ streetAddress: '2 Updated Street' });
  const deleted = await authorized(app, token, 'delete', `/api/v1/addresses/${created.body.address.id}`);

  assert.equal(created.status, 201);
  assert.equal(created.body.address.isDefault, true);
  assert.equal(Object.hasOwn(created.body.address, 'userId'), false);
  assert.equal(listed.status, 200);
  assert.equal(listed.body.addresses.length, 2);
  assert.equal(replacement.status, 201);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.address.streetAddress, '2 Updated Street');
  assert.equal(deleted.status, 200);
});

test('does not expose or allow mutation of another user’s address', async () => {
  const { app, tokenFor } = makeAddressApp([makeAddress(1, 1)]);
  const token = tokenFor(2);
  const listed = await authorized(app, token, 'get', '/api/v1/addresses');
  const updated = await authorized(app, token, 'patch', '/api/v1/addresses/1')
    .send({ streetAddress: 'Changed by another user' });
  const deleted = await authorized(app, token, 'delete', '/api/v1/addresses/1');
  const defaultAddress = await authorized(app, token, 'patch', '/api/v1/addresses/1/default');

  assert.equal(listed.body.addresses.length, 0);
  assert.equal(updated.status, 404);
  assert.equal(deleted.status, 404);
  assert.equal(defaultAddress.status, 404);
});

test('switches the default address atomically', async () => {
  const { app, addresses, lockCount, tokenFor } = makeAddressApp([
    makeAddress(1, 1, { isDefault: true }),
    makeAddress(2, 1)
  ]);
  const response = await authorized(app, tokenFor(1), 'patch', '/api/v1/addresses/2/default');

  assert.equal(response.status, 200);
  assert.equal(response.body.address.isDefault, true);
  assert.equal(addresses.filter(address => address.isDefault).length, 1);
  assert.equal(addresses.find(address => address.addressId === 1n).isDefault, false);
  assert.equal(lockCount(), 1);
});

test('promotes the most recent remaining address when deleting the default', async () => {
  const { app, addresses, tokenFor } = makeAddressApp([
    makeAddress(1, 1, { isDefault: true }),
    makeAddress(2, 1),
    makeAddress(3, 1)
  ]);
  const response = await authorized(app, tokenFor(1), 'delete', '/api/v1/addresses/1');

  assert.equal(response.status, 200);
  assert.equal(addresses.some(address => address.addressId === 1n), false);
  assert.equal(addresses.find(address => address.addressId === 3n).isDefault, true);
  assert.equal(addresses.filter(address => address.isDefault).length, 1);
});

test('refuses to delete the only default address without a replacement', async () => {
  const { app, addresses, tokenFor } = makeAddressApp([
    makeAddress(1, 1, { isDefault: true })
  ]);
  const response = await authorized(app, tokenFor(1), 'delete', '/api/v1/addresses/1');

  assert.equal(response.status, 409);
  assert.equal(addresses.length, 1);
  assert.equal(addresses[0].isDefault, true);
});

test('rejects invalid address payloads and IDs', async () => {
  const { app, tokenFor } = makeAddressApp();
  const token = tokenFor(1);
  const invalidBody = await authorized(app, token, 'post', '/api/v1/addresses')
    .send(validAddress({ phone: 'x'.repeat(16) }));
  const massAssignment = await authorized(app, token, 'post', '/api/v1/addresses')
    .send(validAddress({ userId: 2 }));
  const invalidId = await authorized(app, token, 'patch', '/api/v1/addresses/not-an-id')
    .send({ streetAddress: 'Updated Street' });
  const emptyUpdate = await authorized(app, token, 'patch', '/api/v1/addresses/1')
    .send({});

  assert.equal(invalidBody.status, 400);
  assert.equal(massAssignment.status, 400);
  assert.equal(invalidId.status, 400);
  assert.equal(emptyUpdate.status, 400);
});
