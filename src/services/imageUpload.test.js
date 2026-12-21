import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAsyncLock,
  createObjectUrlLease,
  getImageUploadError,
  uploadImageIfNeeded
} from './imageUpload.js';

const validAsset = {
  asset_id: 'asset-1',
  public_id: 'idolmate/products/asset-1',
  secure_url: 'https://res.cloudinary.com/demo/products/asset-1.png'
};

test('validates supported image MIME types and the 5 MiB limit', () => {
  for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
    assert.equal(getImageUploadError({ type, size: 5 * 1024 * 1024 }), '');
  }
  assert.match(getImageUploadError({ type: 'image/gif', size: 10 }), /Chỉ hỗ trợ/);
  assert.match(getImageUploadError({ type: 'image/png', size: 0 }), /trống/);
  assert.match(getImageUploadError({ type: 'image/png', size: 5 * 1024 * 1024 + 1 }), /5 MiB/);
});

test('reuses a saved upload after a database-link retry and retries failed uploads', async () => {
  let uploadCount = 0;
  const assetIds = [];
  const assetId = 'c0d26c9f-b34a-4be9-8e65-8e2205b8b2df';
  const uploader = async (_file, _folder, requestedAssetId) => {
    uploadCount += 1;
    assetIds.push(requestedAssetId);
    if (uploadCount === 1) throw new Error('network unavailable');
    return { ...validAsset, asset_id: requestedAssetId };
  };
  const input = {
    file: { type: 'image/png', size: 20 },
    folder: 'products',
    assetId,
    uploader
  };

  await assert.rejects(uploadImageIfNeeded(input), /network unavailable/);
  const uploaded = await uploadImageIfNeeded(input);
  assert.deepEqual(uploaded, { ...validAsset, asset_id: assetId });
  assert.equal(await uploadImageIfNeeded({
    ...input,
    asset: uploaded,
    currentUrl: uploaded.secure_url
  }), uploaded);
  assert.equal(uploadCount, 2);
  assert.deepEqual(assetIds, [assetId, assetId]);
});

test('single-flight lock suppresses concurrent submits and unlocks after errors', async () => {
  const lock = createAsyncLock();
  let calls = 0;
  let release;
  const first = lock.run(() => {
    calls += 1;
    return new Promise(resolve => { release = resolve; });
  });
  const second = lock.run(async () => {
    calls += 1;
  });

  assert.equal(await second, undefined);
  assert.equal(calls, 1);
  release('done');
  assert.equal(await first, 'done');
  await assert.rejects(lock.run(async () => {
    throw new Error('failed');
  }), /failed/);
  assert.equal(await lock.run(async () => 'retried'), 'retried');
});

test('object URL lease revokes replaced previews and releases the final preview', () => {
  const created = [];
  const revoked = [];
  const lease = createObjectUrlLease({
    createObjectURL(file) {
      const url = `blob:${file.name}`;
      created.push(url);
      return url;
    },
    revokeObjectURL(url) {
      revoked.push(url);
    }
  });

  assert.equal(lease.replace({ name: 'first.png' }), 'blob:first.png');
  assert.equal(lease.replace({ name: 'second.png' }), 'blob:second.png');
  lease.dispose();
  assert.deepEqual(created, ['blob:first.png', 'blob:second.png']);
  assert.deepEqual(revoked, ['blob:first.png', 'blob:second.png']);
});
