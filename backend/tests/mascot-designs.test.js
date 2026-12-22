import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { detectImageFormat } from '../src/media/media.schemas.js';
import { MAX_IMAGE_BYTES } from '../src/media/media-upload.middleware.js';

const jwtSecret = 'mascot-design-test-secret-long-enough-for-hs256';
const transparentPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jlpEAAAAASUVORK5CYII=',
  'base64'
);

function makeComponent(id, type, additionalPrice = '0.00', status = 'ACTIVE') {
  return {
    componentId: BigInt(id),
    componentCode: `COMP-${id}`,
    componentType: type,
    componentName: `${type} ${id}`,
    imageUrl: `/mascots/${type}-${id}.png`,
    defaultColor: '#ffffff',
    supportsRecolor: true,
    additionalPrice,
    status
  };
}

function makeDesign(id, userId, status = 'DRAFT', overrides = {}) {
  const timestamp = new Date(`2026-05-${String(id).padStart(2, '0')}T00:00:00.000Z`);
  return {
    designId: BigInt(id),
    userId: BigInt(userId),
    templateId: 1n,
    sizeId: 1n,
    templateNameSnapshot: 'Mochi template',
    templateVersionSnapshot: 2,
    designName: `Design ${id}`,
    dominantColor: null,
    previewImageUrl: null,
    sizeCmSnapshot: 20,
    basePrice: '10000.00',
    componentsPrice: '1500.00',
    accessoriesPrice: '0.00',
    totalPrice: '11500.00',
    status,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides
  };
}

function makeTemplateComponent(templateComponentId, component, overrides = {}) {
  return {
    templateComponentId: BigInt(templateComponentId),
    templateId: 1n,
    componentId: component.componentId,
    isRequired: true,
    isDefault: true,
    positionX: '5.00',
    positionY: '6.00',
    scale: '1.00',
    rotation: '0.00',
    layerOrder: Number(templateComponentId),
    updatedAt: new Date(),
    component,
    ...overrides
  };
}

function makeExistingDesignComponent(designId, id, type, price = '500.00') {
  return {
    designComponentId: BigInt(id),
    designId: BigInt(designId),
    templateComponentId: BigInt(100 + id),
    componentId: BigInt(id),
    componentType: type,
    componentNameSnapshot: `${type} ${id}`,
    imageUrlSnapshot: `/mascots/${type}-${id}.png`,
    selectedColor: null,
    positionX: '0.00',
    positionY: '0.00',
    scale: '1.00',
    rotation: '0.00',
    layerOrder: id,
    priceSnapshot: price,
    createdAt: new Date()
  };
}

function makeDesignApp({
  designs = [],
  designComponents = [],
  designItems = [],
  orderDesignIds = [],
  failItemCreate = false,
  mediaUploader,
  sizes
} = {}) {
  const body = makeComponent(1, 'body', '1000.00');
  const eyes = makeComponent(2, 'eyes', '500.00');
  const inactive = makeComponent(3, 'mouth', '250.00', 'INACTIVE');
  const otherActive = makeComponent(4, 'hair', '300.00');
  const state = {
    designs: designs.map(item => ({ ...item })),
    designComponents: designComponents.map(item => ({ ...item })),
    designItems: designItems.map(item => ({ ...item })),
    orderDesignIds: [...orderDesignIds]
  };
  const template = {
    templateId: 1n,
    templateCode: 'MOCHI',
    templateName: 'Mochi template',
    version: 2,
    status: 'ACTIVE',
    components: [
      makeTemplateComponent(101, body),
      makeTemplateComponent(102, eyes)
    ]
  };
  const size = {
    sizeId: 1n,
    sizeName: '20 cm',
    sizeCm: 20,
    basePrice: '10000.00',
    status: 'ACTIVE'
  };
  const inactiveSize = {
    sizeId: 2n,
    sizeName: '30 cm',
    sizeCm: 30,
    basePrice: '20000.00',
    status: 'INACTIVE'
  };
  const availableSizes = sizes || [size, inactiveSize];
  const accessoryProduct = {
    productId: 50n,
    productName: 'Mochi hat',
    price: '8000.00',
    status: 'ACTIVE',
    isHidden: false,
    category: { status: 'ACTIVE' },
    mascotAccessory: {
      isActive: true,
      studioImageUrl: '/mascots/accessories/hat.png',
      defaultPositionX: '1.00',
      defaultPositionY: '2.00',
      defaultScale: '1.00',
      defaultRotation: '0.00',
      defaultLayerOrder: 100
    }
  };
  const variants = [
    {
      variantId: 501n,
      productId: accessoryProduct.productId,
      variantName: 'Hat - Pink',
      price: '7000.00',
      colorHex: '#ff00aa',
      imageUrl: '/products/hat-pink.png',
      status: 'ACTIVE',
      product: accessoryProduct
    },
    {
      variantId: 502n,
      productId: accessoryProduct.productId,
      variantName: 'Inactive hat',
      price: '7000.00',
      colorHex: null,
      imageUrl: null,
      status: 'INACTIVE',
      product: accessoryProduct
    }
  ];
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'CUSTOMER' },
    { userId: 2n, status: 'ACTIVE', role: 'CUSTOMER' },
    { userId: 3n, status: 'ACTIVE', role: 'ADMIN' }
  ];
  let nextDesignId = Math.max(0, ...state.designs.map(item => Number(item.designId))) + 1;
  let nextDesignComponentId = Math.max(0, ...state.designComponents.map(item =>
    Number(item.designComponentId)
  )) + 1;
  let nextDesignItemId = Math.max(0, ...state.designItems.map(item =>
    Number(item.designItemId)
  )) + 1;
  let shouldFailItemCreate = failItemCreate;
  let transactionCalls = 0;
  const mediaAssets = new Map();

  const hydrateDesign = (design, include = {}) => {
    if (!design) return null;
    return {
      ...design,
      ...(include.components ? {
        components: state.designComponents
          .filter(item => item.designId === design.designId)
          .map(item => ({ ...item }))
      } : {}),
      ...(include.items ? {
        items: state.designItems
          .filter(item => item.designId === design.designId)
          .map(item => ({ ...item }))
      } : {})
    };
  };

  const prismaClient = {};
  prismaClient.mediaAsset = {
    async findUnique({ where }) {
      return mediaAssets.get(where.mediaAssetId) ?? null;
    },
    async create({ data }) {
      if (mediaAssets.has(data.mediaAssetId)) {
        const duplicate = new Error('Duplicate upload ID');
        duplicate.code = 'P2002';
        throw duplicate;
      }
      const row = { ...data };
      mediaAssets.set(data.mediaAssetId, row);
      return row;
    },
    async update({ where, data }) {
      const row = mediaAssets.get(where.mediaAssetId);
      if (!row) throw new Error('Media asset missing');
      Object.assign(row, data);
      return row;
    }
  };
  prismaClient.user = {
    async findUnique({ where }) {
      return users.find(user => user.userId === where.userId) ?? null;
    }
  };
  prismaClient.mascotTemplate = {
    async findFirst({ where }) {
      return where.templateId === template.templateId && where.status === template.status
        ? { ...template, components: template.components.map(link => ({
            ...link,
            component: { ...link.component }
          })) }
        : null;
    }
  };
  prismaClient.mascotSize = {
    async findFirst({ where }) {
      return availableSizes.find(item =>
        item.sizeId === where.sizeId && item.status === where.status
      ) ?? null;
    }
  };
  prismaClient.productVariant = {
    async findMany({ where }) {
      return variants.filter(variant => (
        where.variantId.in.includes(variant.variantId)
        && variant.status === where.status
        && variant.product.status === where.product.status
        && variant.product.isHidden === where.product.isHidden
        && variant.product.category.status === where.product.category.status
        && variant.product.mascotAccessory.isActive
          === where.product.mascotAccessory.is.isActive
      )).map(variant => ({
        ...variant,
        product: { ...variant.product, mascotAccessory: { ...variant.product.mascotAccessory } }
      }));
    }
  };
  prismaClient.mascotDesign = {
    async count({ where }) {
      return state.designs.filter(design => (
        (where.userId === undefined || design.userId === where.userId)
        && (where.status === undefined
          || (typeof where.status === 'object'
            ? where.status.not !== undefined && design.status !== where.status.not
            : design.status === where.status))
        && (where.designName === undefined
          || design.designName.toLowerCase().includes(where.designName.contains.toLowerCase()))
      )).length;
    },
    async findMany({ where, include, orderBy, skip = 0, take = state.designs.length }) {
      const found = state.designs.filter(design => (
        (where.userId === undefined || design.userId === where.userId)
        && (where.status === undefined
          || (typeof where.status === 'object'
            ? where.status.not !== undefined && design.status !== where.status.not
            : design.status === where.status))
        && (where.designName === undefined
          || design.designName.toLowerCase().includes(where.designName.contains.toLowerCase()))
      ));
      found.sort((left, right) => {
        for (const order of orderBy ?? []) {
          const [field, direction] = Object.entries(order)[0];
          if (left[field] === right[field]) continue;
          const comparison = left[field] < right[field] ? -1 : 1;
          return direction === 'desc' ? -comparison : comparison;
        }
        return 0;
      });
      return found.slice(skip, skip + take).map(design => hydrateDesign(design, include));
    },
    async findUnique({ where, include }) {
      return hydrateDesign(
        state.designs.find(design => design.designId === where.designId),
        include
      );
    },
    async create({ data }) {
      const design = { designId: BigInt(nextDesignId++), ...data };
      state.designs.push(design);
      return { ...design };
    },
    async update({ where, data }) {
      const design = state.designs.find(item => item.designId === where.designId);
      Object.assign(design, data);
      return { ...design };
    },
    async delete({ where }) {
      const index = state.designs.findIndex(item => item.designId === where.designId);
      state.designs.splice(index, 1);
    }
  };
  prismaClient.mascotDesignComponent = {
    async create({ data }) {
      if (state.designComponents.some(item => (
        item.designId === data.designId && item.componentType === data.componentType
      ))) {
        const error = new Error('Unique component type');
        error.code = 'P2002';
        throw error;
      }
      const row = { designComponentId: BigInt(nextDesignComponentId++), ...data };
      state.designComponents.push(row);
      return { ...row };
    },
    async deleteMany({ where }) {
      const rows = state.designComponents.filter(item => item.designId === where.designId);
      for (const row of rows) state.designComponents.splice(state.designComponents.indexOf(row), 1);
      return { count: rows.length };
    }
  };
  prismaClient.mascotDesignItem = {
    async create({ data }) {
      if (shouldFailItemCreate) {
        shouldFailItemCreate = false;
        throw new Error('Injected item write failure');
      }
      const row = { designItemId: BigInt(nextDesignItemId++), ...data };
      state.designItems.push(row);
      return { ...row };
    },
    async deleteMany({ where }) {
      const rows = state.designItems.filter(item => item.designId === where.designId);
      for (const row of rows) state.designItems.splice(state.designItems.indexOf(row), 1);
      return { count: rows.length };
    }
  };
  prismaClient.orderItem = {
    async count({ where }) {
      return state.orderDesignIds.filter(id => id === where.designId).length;
    }
  };
  prismaClient.cartItem = {
    async count() {
      return 0;
    }
  };
  prismaClient.$queryRaw = async () => [];
  prismaClient.$transaction = async operation => {
    transactionCalls += 1;
    const snapshot = {
      designs: structuredClone(state.designs),
      designComponents: structuredClone(state.designComponents),
      designItems: structuredClone(state.designItems),
      nextDesignId,
      nextDesignComponentId,
      nextDesignItemId
    };
    try {
      return await operation(prismaClient);
    } catch (error) {
      state.designs.splice(0, state.designs.length, ...snapshot.designs);
      state.designComponents.splice(0, state.designComponents.length, ...snapshot.designComponents);
      state.designItems.splice(0, state.designItems.length, ...snapshot.designItems);
      nextDesignId = snapshot.nextDesignId;
      nextDesignComponentId = snapshot.nextDesignComponentId;
      nextDesignItemId = snapshot.nextDesignItemId;
      throw error;
    }
  };

  const app = createApp({ prismaClient, jwtSecret });
  if (mediaUploader) app.locals.mediaUploader = mediaUploader;
  const tokenFor = userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' });
  return {
    app,
    tokenFor,
    state,
    body,
    eyes,
    inactive,
    otherActive,
    mediaAssets,
    get transactionCalls() { return transactionCalls; }
  };
}

function designPayload(overrides = {}) {
  return {
    templateId: '1',
    sizeId: '1',
    designName: 'My mascot',
    dominantColor: '#f6dce8',
    previewImageUrl: '/design-previews/my-mascot.png',
    components: [
      { componentId: '1', selectedColor: '#ffccdd', positionX: 11.25, layerOrder: 3 },
      { componentId: '2', positionY: 7 }
    ],
    items: [{ variantId: '501', quantity: 2, positionX: 9, layerOrder: 20 }],
    ...overrides
  };
}

test('creates a design with database snapshots and calculated prices in one transaction', async () => {
  const appState = makeDesignApp();
  const response = await request(appState.app)
    .post('/api/v1/designs')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send(designPayload());

  assert.equal(response.status, 201);
  assert.equal(appState.transactionCalls, 1);
  assert.equal(response.body.design.status, 'DRAFT');
  assert.equal(response.body.design.basePrice, '10000.00');
  assert.equal(response.body.design.componentsPrice, '1500.00');
  assert.equal(response.body.design.accessoriesPrice, '14000.00');
  assert.equal(response.body.design.totalPrice, '25500.00');
  assert.equal(response.body.design.components[0].componentName, 'body 1');
  assert.equal(response.body.design.components[0].templateComponentId, '101');
  assert.equal(response.body.design.items[0].unitPrice, '7000.00');
  assert.equal(response.body.design.items[0].imageUrl, '/mascots/accessories/hat.png');
});

test('changing size recalculates price without changing saved canvas transforms', async () => {
  const appState = makeDesignApp({
    sizes: [
      {
        sizeId: 1n,
        sizeName: '20 cm',
        sizeCm: 20,
        basePrice: '10000.00',
        status: 'ACTIVE'
      },
      {
        sizeId: 2n,
        sizeName: '30 cm',
        sizeCm: 30,
        basePrice: '20000.00',
        status: 'ACTIVE'
      }
    ]
  });
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const created = await request(appState.app)
    .post('/api/v1/designs')
    .set(headers)
    .send(designPayload());
  const updated = await request(appState.app)
    .patch(`/api/v1/designs/${created.body.design.id}`)
    .set(headers)
    .send({ sizeId: '2' });

  assert.equal(created.status, 201);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.design.sizeCm, 30);
  assert.equal(updated.body.design.basePrice, '20000.00');
  assert.equal(updated.body.design.componentsPrice, '1500.00');
  assert.equal(updated.body.design.accessoriesPrice, '14000.00');
  assert.equal(updated.body.design.totalPrice, '35500.00');
  assert.deepEqual(
    updated.body.design.components.map(({ positionX, positionY, scale, rotation, layerOrder }) => (
      { positionX, positionY, scale, rotation, layerOrder }
    )),
    created.body.design.components.map(({ positionX, positionY, scale, rotation, layerOrder }) => (
      { positionX, positionY, scale, rotation, layerOrder }
    ))
  );
  assert.deepEqual(
    updated.body.design.items.map(({ positionX, positionY, scale, rotation, layerOrder }) => (
      { positionX, positionY, scale, rotation, layerOrder }
    )),
    created.body.design.items.map(({ positionX, positionY, scale, rotation, layerOrder }) => (
      { positionX, positionY, scale, rotation, layerOrder }
    ))
  );
});

test('customer list is scoped to JWT owner and other users cannot read or mutate a design', async () => {
  const appState = makeDesignApp({
    designs: [makeDesign(1, 1), makeDesign(2, 2)]
  });
  const customerList = await request(appState.app)
    .get('/api/v1/designs')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`);
  const foreignDetail = await request(appState.app)
    .get('/api/v1/designs/2')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`);
  const foreignUpdate = await request(appState.app)
    .patch('/api/v1/designs/2')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send({ designName: 'Changed' });
  const foreignDelete = await request(appState.app)
    .delete('/api/v1/designs/2')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`);

  assert.equal(customerList.status, 200);
  assert.deepEqual(customerList.body.designs.map(design => design.id), ['1']);
  assert.equal(foreignDetail.status, 404);
  assert.equal(foreignUpdate.status, 404);
  assert.equal(foreignDelete.status, 403);
});

test('ADMIN can list and manage designs across owners while CUSTOMER cannot access admin list', async () => {
  const appState = makeDesignApp({
    designs: [makeDesign(1, 1), makeDesign(2, 2, 'COMPLETED')]
  });
  const adminList = await request(appState.app)
    .get('/api/v1/designs/admin?status=completed')
    .set('Authorization', `Bearer ${appState.tokenFor(3)}`);
  const customerList = await request(appState.app)
    .get('/api/v1/designs/admin')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`);
  const adminDetail = await request(appState.app)
    .get('/api/v1/designs/2')
    .set('Authorization', `Bearer ${appState.tokenFor(3)}`);

  assert.equal(adminList.status, 200);
  assert.equal(adminList.body.total, 1);
  assert.equal(customerList.status, 403);
  assert.equal(adminDetail.status, 200);
});

test('rejects invalid/inactive template, size, component and accessory variant', async () => {
  const headers = appState => ({ Authorization: `Bearer ${appState.tokenFor(1)}` });
  const templateApp = makeDesignApp();
  const invalidTemplate = await request(templateApp.app)
    .post('/api/v1/designs')
    .set(headers(templateApp))
    .send(designPayload({ templateId: '999' }));
  const sizeApp = makeDesignApp();
  const inactiveSize = await request(sizeApp.app)
    .post('/api/v1/designs')
    .set(headers(sizeApp))
    .send(designPayload({ sizeId: '2' }));
  const componentApp = makeDesignApp();
  const invalidComponent = await request(componentApp.app)
    .post('/api/v1/designs')
    .set(headers(componentApp))
    .send(designPayload({
      components: [{ componentId: '4' }]
    }));
  const accessoryApp = makeDesignApp();
  const invalidAccessory = await request(accessoryApp.app)
    .post('/api/v1/designs')
    .set(headers(accessoryApp))
    .send(designPayload({ items: [{ variantId: '502' }] }));

  assert.equal(invalidTemplate.status, 400);
  assert.equal(inactiveSize.status, 400);
  assert.equal(invalidComponent.status, 400);
  assert.equal(invalidAccessory.status, 400);
});

test('does not accept frontend-supplied prices or duplicate component types', async () => {
  const appState = makeDesignApp();
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const suppliedPrice = await request(appState.app)
    .post('/api/v1/designs')
    .set(headers)
    .send(designPayload({ totalPrice: '1.00' }));
  const duplicateType = await request(appState.app)
    .post('/api/v1/designs')
    .set(headers)
    .send(designPayload({
      components: [
        { componentId: '1' },
        { componentId: '1' }
      ]
    }));

  assert.equal(suppliedPrice.status, 400);
  assert.equal(duplicateType.status, 400);
  assert.equal(appState.state.designs.length, 0);
});

test('updates draft design data transactionally and blocks completed/order-used designs', async () => {
  const existing = makeDesign(1, 1);
  const componentRows = [
    makeExistingDesignComponent(1, 1, 'body', '1000.00'),
    makeExistingDesignComponent(1, 2, 'eyes', '500.00')
  ];
  componentRows[0].imageUrlSnapshot = '/snapshots/body-v1.png';
  const appState = makeDesignApp({
    designs: [existing],
    designComponents: componentRows
  });
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const updated = await request(appState.app)
    .patch('/api/v1/designs/1')
    .set(headers)
    .send({
      designName: 'Retouched',
      components: [
        { componentId: '1', positionX: 20 },
        { componentId: '2' }
      ]
    });

  const completedApp = makeDesignApp({
    designs: [makeDesign(1, 1, 'COMPLETED')]
  });
  const completedUpdate = await request(completedApp.app)
    .patch('/api/v1/designs/1')
    .set({ Authorization: `Bearer ${completedApp.tokenFor(1)}` })
    .send({ designName: 'Cannot change' });
  const orderedApp = makeDesignApp({
    designs: [makeDesign(1, 1)],
    orderDesignIds: [1n]
  });
  const orderedUpdate = await request(orderedApp.app)
    .patch('/api/v1/designs/1')
    .set({ Authorization: `Bearer ${orderedApp.tokenFor(1)}` })
    .send({ designName: 'Cannot change' });

  assert.equal(updated.status, 200);
  assert.equal(appState.transactionCalls, 1);
  assert.equal(updated.body.design.designName, 'Retouched');
  assert.equal(updated.body.design.components[0].positionX, '20.00');
  assert.equal(updated.body.design.components[0].imageUrl, '/snapshots/body-v1.png');
  assert.equal(completedUpdate.status, 409);
  assert.equal(orderedUpdate.status, 409);
});

test('rolls back design and child rows when an item write fails', async () => {
  const appState = makeDesignApp({ failItemCreate: true });
  const response = await request(appState.app)
    .post('/api/v1/designs')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send(designPayload());

  assert.equal(response.status, 500);
  assert.equal(appState.transactionCalls, 1);
  assert.equal(appState.state.designs.length, 0);
  assert.equal(appState.state.designComponents.length, 0);
  assert.equal(appState.state.designItems.length, 0);
});

test('ADMIN deletes unreferenced designs and archives designs used by orders', async () => {
  const appState = makeDesignApp({
    designs: [makeDesign(1, 1), makeDesign(2, 1)],
    orderDesignIds: [2n]
  });
  const headers = { Authorization: `Bearer ${appState.tokenFor(3)}` };
  const deleted = await request(appState.app).delete('/api/v1/designs/1').set(headers);
  const orderProtected = await request(appState.app).delete('/api/v1/designs/2').set(headers);

  assert.equal(deleted.status, 200);
  assert.equal(orderProtected.status, 200);
  assert.equal(orderProtected.body.archived, true);
  assert.deepEqual(appState.state.designs.map(design => design.designId.toString()), ['2']);
  assert.equal(appState.state.designs[0].status, 'ARCHIVED');
});

test('uploads a design preview only for its owner and persists the Cloudinary URL', async () => {
  const uploads = [];
  const assetId = 'c0d26c9f-b34a-4be9-8e65-8e2205b8b2df';
  const appState = makeDesignApp({
    designs: [makeDesign(1, 1)],
    mediaUploader: async (buffer, folder) => {
      uploads.push({ format: detectImageFormat(buffer), folder });
      return {
        secure_url: 'https://res.cloudinary.com/demo/image/upload/preview.png',
        public_id: 'idolmate/design-previews/preview',
        format: 'png',
        bytes: buffer.length
      };
    }
  });
  const anonymous = await request(appState.app)
    .post('/api/v1/designs/1/preview')
    .attach('file', transparentPng, { filename: 'preview.png', contentType: 'image/png' });
  const foreign = await request(appState.app)
    .post('/api/v1/designs/1/preview')
    .set('Authorization', `Bearer ${appState.tokenFor(2)}`)
    .attach('file', transparentPng, { filename: 'preview.png', contentType: 'image/png' });
  const uploaded = await request(appState.app)
    .post('/api/v1/designs/1/preview')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .field('asset_id', assetId)
    .attach('file', transparentPng, { filename: 'preview.png', contentType: 'image/png' });
  const retry = await request(appState.app)
    .post('/api/v1/designs/1/preview')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .field('asset_id', assetId)
    .attach('file', transparentPng, { filename: 'preview.png', contentType: 'image/png' });

  assert.equal(anonymous.status, 401);
  assert.equal(foreign.status, 404);
  assert.equal(uploaded.status, 200, JSON.stringify(uploaded.body));
  assert.equal(retry.status, 200);
  assert.equal(uploaded.body.design.previewImageUrl, 'https://res.cloudinary.com/demo/image/upload/preview.png');
  assert.equal(appState.state.designs[0].previewImageUrl, uploaded.body.design.previewImageUrl);
  assert.equal(retry.body.design.previewImageUrl, uploaded.body.design.previewImageUrl);
  assert.deepEqual(uploads, [{ format: 'png', folder: 'design-previews' }]);
  assert.equal(appState.mediaAssets.get(assetId).status, 'UPLOADED');
});

test('ADMIN can upload a preview for another owner while invalid and oversized images are rejected', async () => {
  let uploadCount = 0;
  const appState = makeDesignApp({
    designs: [makeDesign(1, 1)],
    mediaUploader: async buffer => {
      uploadCount += 1;
      return {
        secure_url: 'https://res.cloudinary.com/demo/image/upload/preview.png',
        public_id: 'idolmate/design-previews/preview',
        format: 'png',
        bytes: buffer.length
      };
    }
  });
  const adminUpload = await request(appState.app)
    .post('/api/v1/designs/1/preview')
    .set('Authorization', `Bearer ${appState.tokenFor(3)}`)
    .attach('file', transparentPng, { filename: 'preview.png', contentType: 'image/png' });
  const invalidImage = await request(appState.app)
    .post('/api/v1/designs/1/preview')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .attach('file', Buffer.from([1, 2, 3]), { filename: 'invalid.png', contentType: 'image/png' });
  const oversizedImage = await request(appState.app)
    .post('/api/v1/designs/1/preview')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .attach('file', Buffer.alloc(MAX_IMAGE_BYTES + 1), {
      filename: 'large.png',
      contentType: 'image/png'
    });

  assert.equal(adminUpload.status, 200);
  assert.equal(invalidImage.status, 415);
  assert.equal(oversizedImage.status, 413);
  assert.equal(uploadCount, 1);
});

test('validates design IDs and payload geometry, colors, quantities and query filters', async () => {
  const appState = makeDesignApp();
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const invalidId = await request(appState.app)
    .get('/api/v1/designs/not-a-number')
    .set(headers);
  const invalidQuery = await request(appState.app)
    .get('/api/v1/designs?limit=999')
    .set(headers);
  const invalidGeometry = await request(appState.app)
    .post('/api/v1/designs')
    .set(headers)
    .send(designPayload({
      components: [{ componentId: '1', scale: '0' }]
    }));
  const invalidColor = await request(appState.app)
    .post('/api/v1/designs')
    .set(headers)
    .send(designPayload({ dominantColor: 'pink' }));
  const invalidQuantity = await request(appState.app)
    .post('/api/v1/designs')
    .set(headers)
    .send(designPayload({ items: [{ variantId: '501', quantity: 0 }] }));

  assert.equal(invalidId.status, 400);
  assert.equal(invalidQuery.status, 400);
  assert.equal(invalidGeometry.status, 400);
  assert.equal(invalidColor.status, 400);
  assert.equal(invalidQuantity.status, 400);
});
