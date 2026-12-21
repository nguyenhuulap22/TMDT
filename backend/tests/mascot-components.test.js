import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'mascot-component-test-secret-long-enough-for-hs256';

function makeComponent(id, overrides = {}) {
  const timestamp = new Date(`2026-02-${String(id).padStart(2, '0')}T00:00:00.000Z`);
  return {
    componentId: BigInt(id),
    componentCode: `COMP-${id}`,
    componentType: 'body',
    componentName: `Mascot body ${id}`,
    description: null,
    imageUrl: `/mascots/body-${id}.png`,
    thumbnailUrl: null,
    recolorMaskUrl: null,
    supportsRecolor: false,
    defaultColor: '#f6dce8',
    additionalPrice: '0.00',
    layerOrder: 1,
    displayOrder: id,
    status: 'ACTIVE',
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides
  };
}

function makeComponentApp({
  initialComponents = [],
  templateUses = [],
  designUses = [],
  mediaUploader
} = {}) {
  const components = initialComponents.map(component => ({ ...component }));
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'ADMIN' },
    { userId: 2n, status: 'ACTIVE', role: 'CUSTOMER' }
  ];
  let nextComponentId = components.reduce((maximum, component) =>
    Math.max(maximum, Number(component.componentId)), 0) + 1;
  const matchesWhere = (component, where = {}) => {
    if (where.componentId !== undefined && component.componentId !== where.componentId) return false;
    if (where.status !== undefined && component.status !== where.status) return false;
    if (where.componentType !== undefined
      && component.componentType.toLowerCase() !== where.componentType.toLowerCase()) return false;
    if (where.OR && !where.OR.some(condition => Object.entries(condition).some(([field, filter]) =>
      component[field].toLowerCase().includes(filter.contains.toLowerCase())
    ))) return false;
    return true;
  };
  const uniqueError = () => {
    const error = new Error('Unique constraint');
    error.code = 'P2002';
    throw error;
  };
  const componentModel = {
    async count({ where } = {}) {
      return components.filter(component => matchesWhere(component, where)).length;
    },
    async findMany({ where, orderBy, skip = 0, take = components.length } = {}) {
      const sorted = components.filter(component => matchesWhere(component, where));
      sorted.sort((left, right) => {
        for (const order of orderBy ?? []) {
          const [field, direction] = Object.entries(order)[0];
          if (left[field] === right[field]) continue;
          const comparison = left[field] < right[field] ? -1 : 1;
          return direction === 'desc' ? -comparison : comparison;
        }
        return 0;
      });
      return sorted.slice(skip, skip + take).map(component => ({ ...component }));
    },
    async findFirst({ where }) {
      const component = components.find(item => matchesWhere(item, where));
      return component ? { ...component } : null;
    },
    async create({ data }) {
      if (components.some(component => component.componentCode === data.componentCode)) uniqueError();
      const now = new Date();
      const component = {
        componentId: BigInt(nextComponentId++),
        description: null,
        thumbnailUrl: null,
        recolorMaskUrl: null,
        supportsRecolor: false,
        defaultColor: null,
        additionalPrice: '0.00',
        layerOrder: 0,
        displayOrder: 0,
        status: 'ACTIVE',
        ...data,
        createdAt: data.createdAt ?? now,
        updatedAt: data.updatedAt ?? now
      };
      components.push(component);
      return { ...component };
    },
    async update({ where, data }) {
      const component = components.find(item => item.componentId === where.componentId);
      if (!component) {
        const error = new Error('Record not found');
        error.code = 'P2025';
        throw error;
      }
      if (data.componentCode && components.some(item =>
        item !== component && item.componentCode === data.componentCode
      )) uniqueError();
      Object.assign(component, data);
      return { ...component };
    },
    async delete({ where }) {
      const index = components.findIndex(item => item.componentId === where.componentId);
      if (index < 0) {
        const error = new Error('Record not found');
        error.code = 'P2025';
        throw error;
      }
      components.splice(index, 1);
    }
  };
  const prismaClient = {
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      }
    },
    mascotComponent: componentModel,
    mascotTemplateComponent: {
      async count({ where }) {
        return templateUses.filter(componentId => componentId === where.componentId).length;
      }
    },
    mascotDesignComponent: {
      async count({ where }) {
        return designUses.filter(componentId => componentId === where.componentId).length;
      }
    },
    mediaAsset: (() => {
      const assets = new Map();
      return {
        async findUnique({ where }) {
          return assets.get(where.mediaAssetId) ?? null;
        },
        async create({ data }) {
          assets.set(data.mediaAssetId, { ...data });
          return data;
        },
        async update({ where, data }) {
          const asset = assets.get(where.mediaAssetId);
          Object.assign(asset, data);
          return asset;
        }
      };
    })()
  };
  const app = createApp({ prismaClient, jwtSecret });
  if (mediaUploader) app.locals.mediaUploader = mediaUploader;
  const tokenFor = userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' });

  return { app, tokenFor };
}

const componentPayload = overrides => ({
  componentCode: 'NEW-BODY',
  componentType: 'BODY',
  componentName: 'New mascot body',
  imageUrl: '/mascots/new-body.webp',
  additionalPrice: '1200.50',
  layerOrder: 2,
  displayOrder: 5,
  ...overrides
});

test('public listing filters to ACTIVE, supports search/type and paginates in the database', async () => {
  const { app } = makeComponentApp({
    initialComponents: [
      makeComponent(1),
      makeComponent(2, { componentType: 'eyes', componentName: 'Mascot eyes' }),
      makeComponent(3, { status: 'INACTIVE', componentName: 'Hidden body' })
    ]
  });

  const response = await request(app)
    .get('/api/v1/components?q=mascot&page=2&limit=1');
  const typeFiltered = await request(app).get('/api/v1/components?type=body');

  assert.equal(response.status, 200);
  assert.equal(response.body.total, 2);
  assert.equal(response.body.page, 2);
  assert.equal(response.body.pageSize, 1);
  assert.equal(response.body.components[0].id, '2');
  assert.equal(response.body.components[0].additionalPrice, '0.00');
  assert.equal(typeFiltered.body.total, 1);
});

test('public users cannot read inactive components while ADMIN can list and inspect them', async () => {
  const { app, tokenFor } = makeComponentApp({
    initialComponents: [makeComponent(1, { status: 'INACTIVE' })]
  });

  const publicDetail = await request(app).get('/api/v1/components/1');
  const adminList = await request(app)
    .get('/api/v1/components/admin?status=inactive')
    .set('Authorization', `Bearer ${tokenFor(1)}`);
  const adminDetail = await request(app)
    .get('/api/v1/components/admin/1')
    .set('Authorization', `Bearer ${tokenFor(1)}`);

  assert.equal(publicDetail.status, 404);
  assert.equal(adminList.status, 200);
  assert.equal(adminList.body.components[0].status, 'INACTIVE');
  assert.equal(adminDetail.status, 200);
});

test('requires ADMIN authentication for management and unrestricted listing', async () => {
  const { app, tokenFor } = makeComponentApp();
  const noToken = await request(app).post('/api/v1/components').send(componentPayload());
  const customerWrite = await request(app)
    .post('/api/v1/components')
    .set('Authorization', `Bearer ${tokenFor(2)}`)
    .send(componentPayload());
  const customerUpdate = await request(app)
    .patch('/api/v1/components/1')
    .set('Authorization', `Bearer ${tokenFor(2)}`)
    .send({ imageUrl: 'https://res.cloudinary.com/demo/image.png' });
  const customerAdminList = await request(app)
    .get('/api/v1/components/admin')
    .set('Authorization', `Bearer ${tokenFor(2)}`);

  assert.equal(noToken.status, 401);
  assert.equal(customerWrite.status, 403);
  assert.equal(customerUpdate.status, 403);
  assert.equal(customerAdminList.status, 403);
});

test('ADMIN can create and update component image, recolor, color, price and layer metadata', async () => {
  const { app, tokenFor } = makeComponentApp();
  const created = await request(app)
    .post('/api/v1/components')
    .set('Authorization', `Bearer ${tokenFor(1)}`)
    .send(componentPayload({
      supportsRecolor: true,
      recolorMaskUrl: '/mascots/masks/body.png',
      thumbnailUrl: 'https://cdn.example.test/body.jpg',
      defaultColor: '#aabbcc'
    }));

  assert.equal(created.status, 201);
  assert.equal(created.body.component.componentType, 'BODY');
  assert.equal(created.body.component.supportsRecolor, true);
  assert.equal(created.body.component.layerOrder, 2);
  assert.equal(created.body.component.additionalPrice, '1200.50');

  const updated = await request(app)
    .patch(`/api/v1/components/${created.body.component.id}`)
    .set('Authorization', `Bearer ${tokenFor(1)}`)
    .send({ componentName: 'Updated body', status: 'hidden', layerOrder: 3 });

  assert.equal(updated.status, 200);
  assert.equal(updated.body.component.componentName, 'Updated body');
  assert.equal(updated.body.component.status, 'HIDDEN');
  assert.equal(updated.body.component.layerOrder, 3);
});

test('uses Media API Cloudinary URLs for component image, thumbnail, and recolor mask on create and update', async () => {
  let uploadNumber = 0;
  const uploadedFolders = [];
  const { app, tokenFor } = makeComponentApp({
    mediaUploader: async (buffer, folder) => {
      uploadedFolders.push(folder);
      uploadNumber += 1;
      return {
        secure_url: `https://res.cloudinary.com/idolmate/image/upload/components/component-${uploadNumber}.png`,
        public_id: `idolmate/components/component-${uploadNumber}`,
        format: 'png',
        bytes: buffer.length
      };
    }
  });
  const headers = { Authorization: `Bearer ${tokenFor(1)}` };
  const transparentPng = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06
  ]);
  const uploadComponentImage = async () => {
    const response = await request(app)
      .post('/api/v1/media')
      .set(headers)
      .field('folder', 'components')
      .attach('file', transparentPng, {
        filename: 'component.png',
        contentType: 'image/png'
      });
    assert.equal(response.status, 201);
    return response.body.secure_url;
  };

  const imageUrl = await uploadComponentImage();
  const thumbnailUrl = await uploadComponentImage();
  const recolorMaskUrl = await uploadComponentImage();
  const created = await request(app)
    .post('/api/v1/components')
    .set(headers)
    .send(componentPayload({
      imageUrl,
      thumbnailUrl,
      recolorMaskUrl,
      supportsRecolor: true
    }));

  assert.equal(created.status, 201);
  assert.equal(created.body.component.imageUrl, imageUrl);
  assert.equal(created.body.component.thumbnailUrl, thumbnailUrl);
  assert.equal(created.body.component.recolorMaskUrl, recolorMaskUrl);

  const replacementImageUrl = await uploadComponentImage();
  const updated = await request(app)
    .patch(`/api/v1/components/${created.body.component.id}`)
    .set(headers)
    .send({ imageUrl: replacementImageUrl, recolorMaskUrl: null });

  assert.equal(updated.status, 400);
  const replacementThumbnailUrl = await uploadComponentImage();
  const replacementRecolorMaskUrl = await uploadComponentImage();
  const validUpdate = await request(app)
    .patch(`/api/v1/components/${created.body.component.id}`)
    .set(headers)
    .send({
      imageUrl: replacementImageUrl,
      thumbnailUrl: replacementThumbnailUrl,
      recolorMaskUrl: replacementRecolorMaskUrl
    });

  assert.equal(validUpdate.status, 200);
  assert.equal(validUpdate.body.component.imageUrl, replacementImageUrl);
  assert.equal(validUpdate.body.component.thumbnailUrl, replacementThumbnailUrl);
  assert.equal(validUpdate.body.component.recolorMaskUrl, replacementRecolorMaskUrl);
  assert.deepEqual(uploadedFolders, [
    'components',
    'components',
    'components',
    'components',
    'components',
    'components'
  ]);
});

test('rejects invalid component payloads and recolor without a mask', async () => {
  const { app, tokenFor } = makeComponentApp();
  const headers = { Authorization: `Bearer ${tokenFor(1)}` };
  const invalidImage = await request(app)
    .post('/api/v1/components')
    .set(headers)
    .send(componentPayload({ imageUrl: 'javascript:alert(1)' }));
  const invalidColor = await request(app)
    .post('/api/v1/components')
    .set(headers)
    .send(componentPayload({ defaultColor: 'red' }));
  const missingMask = await request(app)
    .post('/api/v1/components')
    .set(headers)
    .send(componentPayload({ supportsRecolor: true }));
  const invalidPatch = await request(app)
    .patch('/api/v1/components/1')
    .set(headers)
    .send({ status: 'DELETED' });

  assert.equal(invalidImage.status, 400);
  assert.equal(invalidColor.status, 400);
  assert.equal(missingMask.status, 400);
  assert.equal(invalidPatch.status, 400);
});

test('rejects duplicate component codes and returns 404 for missing component', async () => {
  const { app, tokenFor } = makeComponentApp({ initialComponents: [makeComponent(1)] });
  const duplicate = await request(app)
    .post('/api/v1/components')
    .set('Authorization', `Bearer ${tokenFor(1)}`)
    .send(componentPayload({ componentCode: 'COMP-1' }));
  const missing = await request(app)
    .get('/api/v1/components/999')
    .set('Authorization', `Bearer ${tokenFor(1)}`);

  assert.equal(duplicate.status, 409);
  assert.equal(missing.status, 404);
});

test('deletes unreferenced components but protects components used by templates or designs', async () => {
  const { app: deletableApp, tokenFor: deletableToken } = makeComponentApp({
    initialComponents: [makeComponent(1)]
  });
  const deleted = await request(deletableApp)
    .delete('/api/v1/components/1')
    .set('Authorization', `Bearer ${deletableToken(1)}`);

  const { app: referencedApp, tokenFor: referencedToken } = makeComponentApp({
    initialComponents: [makeComponent(1), makeComponent(2)],
    templateUses: [1n],
    designUses: [2n]
  });
  const protectedDelete = await request(referencedApp)
    .delete('/api/v1/components/1')
    .set('Authorization', `Bearer ${referencedToken(1)}`);
  const designProtectedDelete = await request(referencedApp)
    .delete('/api/v1/components/2')
    .set('Authorization', `Bearer ${referencedToken(1)}`);

  assert.equal(deleted.status, 200);
  assert.equal(protectedDelete.status, 409);
  assert.equal(designProtectedDelete.status, 409);
  assert.match(protectedDelete.body.error, /INACTIVE/);
});

test('validates component IDs and query filters', async () => {
  const { app, tokenFor } = makeComponentApp();
  const invalidId = await request(app).get('/api/v1/components/0');
  const nonNumericId = await request(app).get('/api/v1/components/abc');
  const invalidQuery = await request(app)
    .get('/api/v1/components/admin?limit=1000')
    .set('Authorization', `Bearer ${tokenFor(1)}`);

  assert.equal(invalidId.status, 400);
  assert.equal(nonNumericId.status, 400);
  assert.equal(invalidQuery.status, 400);
});
