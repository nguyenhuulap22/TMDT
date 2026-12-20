import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { app } from '../src/app.js';
import { startServer } from '../src/server.js';

test('GET /api/v1/health returns the service health payload', async () => {
  const response = await request(app).get('/api/v1/health');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    status: 'ok',
    service: 'idolmate-backend'
  });
});

test('server starts and serves the health endpoint over HTTP', async t => {
  const server = startServer(0);
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));

  await new Promise(resolve => {
    if (server.listening) resolve();
    else server.once('listening', resolve);
  });

  const address = server.address();
  assert.ok(address && typeof address === 'object');

  const response = await request(`http://127.0.0.1:${address.port}`)
    .get('/api/v1/health');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    status: 'ok',
    service: 'idolmate-backend'
  });
});
