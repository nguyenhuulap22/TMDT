import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { detectImageFormat } from '../src/media/media.schemas.js';
import { MAX_IMAGE_BYTES } from '../src/media/media-upload.middleware.js';

const jwtSecret = 'media-test-secret-long-enough-for-hs256';
const transparentPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jlpEAAAAASUVORK5CYII=',
  'base64'
);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const webp = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x04, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50
]);

function makeMediaApp({ mediaUploader = async (buffer, folder) => ({
  secure_url: `https://res.cloudinary.com/demo/${folder}/image.png`,
  public_id: `idolmate/${folder}/image`,
  format: detectImageFormat(buffer),
  bytes: buffer.length
}) } = {}) {
  const users = [
    { userId: 1n, role: 'CUSTOMER', status: 'ACTIVE' },
    { userId: 2n, role: 'ADMIN', status: 'ACTIVE' }
  ];
  const app = createApp({
    prismaClient: {
      user: {
        async findUnique({ where }) {
          return users.find(user => user.userId === where.userId) ?? null;
        }
      }
    },
    jwtSecret
  });
  app.locals.mediaUploader = mediaUploader;
  return {
    app,
    tokenFor: userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' })
  };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

function uploadRequest(app, token, {
  buffer = transparentPng,
  mimeType = 'image/png',
  filename = 'upload.png',
  folder = 'mascots'
} = {}) {
  let testRequest = request(app)
    .post('/api/v1/media')
    .set(auth(token));
  if (folder !== undefined) testRequest = testRequest.field('folder', folder);
  return testRequest.attach('file', buffer, {
    filename,
    contentType: mimeType
  });
}

test('only an authenticated ADMIN can upload images', async () => {
  const { app, tokenFor } = makeMediaApp({
    mediaUploader: async () => {
      throw new Error('Uploader must not be called');
    }
  });
  const anonymous = await request(app)
    .post('/api/v1/media')
    .attach('file', transparentPng, {
      filename: 'image.png',
      contentType: 'image/png'
    });
  const customer = await uploadRequest(app, tokenFor(1));

  assert.equal(anonymous.status, 401);
  assert.equal(customer.status, 403);
});

test('uploads JPEG, PNG, and WebP to the selected fixed folder and returns safe metadata', async () => {
  const uploads = [];
  const { app, tokenFor } = makeMediaApp({
    mediaUploader: async (buffer, folder) => {
      uploads.push({ buffer, folder });
      return {
        secure_url: `https://res.cloudinary.com/demo/idolmate/${folder}/asset`,
        public_id: `idolmate/${folder}/asset`,
        format: detectImageFormat(buffer),
        bytes: buffer.length
      };
    }
  });
  const files = [
    { buffer: jpeg, mimeType: 'image/jpeg', filename: 'photo.jpg', format: 'jpg' },
    { buffer: transparentPng, mimeType: 'image/png', filename: 'alpha.png', format: 'png' },
    { buffer: webp, mimeType: 'image/webp', filename: 'photo.webp', format: 'webp' }
  ];

  for (const file of files) {
    const response = await uploadRequest(app, tokenFor(2), {
      ...file,
      folder: 'mascots'
    });
    assert.equal(response.status, 201);
    assert.deepEqual(response.body, {
      secure_url: 'https://res.cloudinary.com/demo/idolmate/mascots/asset',
      public_id: 'idolmate/mascots/asset',
      format: file.format,
      bytes: file.buffer.length
    });
    assert.equal(Object.hasOwn(response.body, 'api_secret'), false);
  }

  assert.equal(uploads.length, 3);
  assert.ok(uploads.every(upload => upload.folder === 'mascots'));
  assert.equal(Buffer.compare(uploads[1].buffer, transparentPng), 0);
  assert.ok([4, 6].includes(transparentPng[25]));
});

test('rejects unsupported MIME types, MIME/content mismatches, and invalid image signatures', async () => {
  const { app, tokenFor } = makeMediaApp();
  const unsupportedMime = await uploadRequest(app, tokenFor(2), {
    buffer: transparentPng,
    mimeType: 'text/plain',
    filename: 'image.txt'
  });
  const mismatchedMime = await uploadRequest(app, tokenFor(2), {
    buffer: transparentPng,
    mimeType: 'image/jpeg',
    filename: 'image.jpg'
  });
  const invalidSignature = await uploadRequest(app, tokenFor(2), {
    buffer: Buffer.from('not an image'),
    mimeType: 'image/png'
  });

  assert.equal(unsupportedMime.status, 415);
  assert.equal(mismatchedMime.status, 415);
  assert.equal(invalidSignature.status, 415);
});

test('rejects files larger than 5 MiB and folders outside the allowlist', async () => {
  let uploadCount = 0;
  const { app, tokenFor } = makeMediaApp({
    mediaUploader: async buffer => {
      uploadCount += 1;
      return {
        secure_url: 'https://res.cloudinary.com/demo/asset.png',
        public_id: 'idolmate/asset',
        format: detectImageFormat(buffer),
        bytes: buffer.length
      };
    }
  });
  const oversized = Buffer.concat([
    transparentPng,
    Buffer.alloc(MAX_IMAGE_BYTES + 1 - transparentPng.length)
  ]);
  const tooLarge = await uploadRequest(app, tokenFor(2), {
    buffer: oversized
  });
  const invalidFolder = await uploadRequest(app, tokenFor(2), {
    folder: 'products/../../private'
  });

  assert.equal(tooLarge.status, 413);
  assert.equal(invalidFolder.status, 400);
  assert.equal(uploadCount, 0);
});

test('maps Cloudinary failures to a safe gateway error without exposing provider details', async () => {
  let receivedBuffer;
  const { app, tokenFor } = makeMediaApp({
    mediaUploader: async buffer => {
      receivedBuffer = buffer;
      throw new Error('provider response must not be exposed');
    }
  });
  const response = await uploadRequest(app, tokenFor(2));

  assert.equal(response.status, 502);
  assert.deepEqual(response.body, { error: 'Cloudinary upload failed' });
  assert.ok(Buffer.isBuffer(receivedBuffer));
});
