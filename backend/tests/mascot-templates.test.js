import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'mascot-template-test-secret-long-enough-for-hs256';

function makeComponent(id, componentType = 'body', status = 'ACTIVE') {
  return {
    componentId: BigInt(id),
    componentCode: `COMP-${id}`,
    componentType,
    componentName: `${componentType} ${id}`,
    imageUrl: `/mascots/${componentType}-${id}.png`,
    thumbnailUrl: null,
    recolorMaskUrl: null,
    supportsRecolor: false,
    defaultColor: null,
    additionalPrice: '0.00',
    status
  };
}

function makeTemplate(id, overrides = {}) {
  const timestamp = new Date(`2026-03-${String(id).padStart(2, '0')}T00:00:00.000Z`);
  return {
    templateId: BigInt(id),
    templateCode: `TEMPLATE-${id}`,
    templateName: `Mascot template ${id}`,
    description: null,
    previewImageUrl: null,
    rendererType: 'SVG',
    canvasWidth: 500,
    canvasHeight: 500,
    version: 1,
    status: 'ACTIVE',
    displayOrder: id,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides
  };
}

function makeTemplateApp({
  initialComponents = [
    makeComponent(1),
    makeComponent(2, 'eyes'),
    makeComponent(3, 'body', 'INACTIVE'),
    makeComponent(4, 'body')
  ],
  initialTemplates = [],
  initialLinks = [],
  designs = [],
  designComponentLinks = [],
  failLinkCreate = false
} = {}) {
  const state = {
    components: initialComponents.map(item => ({ ...item })),
    templates: initialTemplates.map(item => ({ ...item })),
    links: initialLinks.map(item => ({ ...item })),
    designs: designs.map(item => ({ ...item })),
    designComponentLinks: designComponentLinks.map(item => ({ ...item }))
  };
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'ADMIN' },
    { userId: 2n, status: 'ACTIVE', role: 'CUSTOMER' }
  ];
  let nextTemplateId = Math.max(0, ...state.templates.map(item => Number(item.templateId))) + 1;
  let nextLinkId = Math.max(0, ...state.links.map(item => Number(item.templateComponentId))) + 1;
  let transactionCalls = 0;
  let shouldFailLinkCreate = failLinkCreate;

  function matchesTemplate(template, where = {}) {
    if (where.templateId !== undefined && template.templateId !== where.templateId) return false;
    if (where.status !== undefined && template.status !== where.status) return false;
    if (where.OR && !where.OR.some(condition => Object.entries(condition).some(([field, filter]) =>
      template[field].toLowerCase().includes(filter.contains.toLowerCase())
    ))) return false;
    if (where.components?.some) {
      const links = state.links.filter(link => link.templateId === template.templateId);
      if (!links.some(link => {
        const component = state.components.find(item => item.componentId === link.componentId);
        return component?.status === where.components.some.component.status;
      })) return false;
    }
    if (where.components?.every) {
      const links = state.links.filter(link => link.templateId === template.templateId);
      if (!links.every(link => {
        const component = state.components.find(item => item.componentId === link.componentId);
        return component?.status === where.components.every.component.status;
      })) return false;
    }
    return true;
  }

  function hydrateTemplate(template, include = {}) {
    if (!template) return null;
    const componentInclude = include.components ?? {};
    let links = state.links.filter(link => link.templateId === template.templateId);
    if (componentInclude.where?.component?.status) {
      links = links.filter(link => state.components.find(item =>
        item.componentId === link.componentId
      )?.status === componentInclude.where.component.status);
    }
    const orders = componentInclude.orderBy ?? [];
    links = [...links].sort((left, right) => {
      for (const order of orders) {
        const [field, direction] = Object.entries(order)[0];
        if (left[field] === right[field]) continue;
        const comparison = left[field] < right[field] ? -1 : 1;
        return direction === 'desc' ? -comparison : comparison;
      }
      return 0;
    });
    return {
      ...template,
      components: links.map(link => ({
        ...link,
        component: { ...state.components.find(item => item.componentId === link.componentId) }
      }))
    };
  }

  const prismaClient = {};
  prismaClient.user = {
    async findUnique({ where }) {
      return users.find(user => user.userId === where.userId) ?? null;
    }
  };
  prismaClient.mascotComponent = {
    async findMany({ where }) {
      return state.components
        .filter(component => where.componentId.in.includes(component.componentId)
          && component.status === where.status)
        .map(({ componentId, componentType }) => ({ componentId, componentType }));
    }
  };
  prismaClient.mascotTemplate = {
    async count({ where }) {
      return state.templates.filter(template => matchesTemplate(template, where)).length;
    },
    async findMany({ where, include, orderBy, skip = 0, take = state.templates.length }) {
      const templates = state.templates.filter(template => matchesTemplate(template, where));
      templates.sort((left, right) => {
        for (const order of orderBy ?? []) {
          const [field, direction] = Object.entries(order)[0];
          if (left[field] === right[field]) continue;
          const comparison = left[field] < right[field] ? -1 : 1;
          return direction === 'desc' ? -comparison : comparison;
        }
        return 0;
      });
      return templates.slice(skip, skip + take).map(template => hydrateTemplate(template, include));
    },
    async findFirst({ where, include }) {
      const template = state.templates.find(item => matchesTemplate(item, where));
      return hydrateTemplate(template, include);
    },
    async findUnique({ where, include }) {
      return hydrateTemplate(
        state.templates.find(template => template.templateId === where.templateId),
        include
      );
    },
    async create({ data }) {
      if (state.templates.some(template => template.templateCode === data.templateCode)) {
        const error = new Error('Unique constraint');
        error.code = 'P2002';
        throw error;
      }
      const template = { templateId: BigInt(nextTemplateId++), ...data };
      state.templates.push(template);
      return { ...template };
    },
    async update({ where, data }) {
      const template = state.templates.find(item => item.templateId === where.templateId);
      if (!template) {
        const error = new Error('Record not found');
        error.code = 'P2025';
        throw error;
      }
      Object.assign(template, data);
      return { ...template };
    },
    async delete({ where }) {
      const index = state.templates.findIndex(item => item.templateId === where.templateId);
      if (index < 0) {
        const error = new Error('Record not found');
        error.code = 'P2025';
        throw error;
      }
      state.templates.splice(index, 1);
    }
  };
  prismaClient.mascotTemplateComponent = {
    async findMany({ where, select } = {}) {
      const links = state.links.filter(link => (
        (where?.templateId === undefined || link.templateId === where.templateId)
        && (where?.templateComponentId?.in === undefined
          || where.templateComponentId.in.includes(link.templateComponentId))
      ));
      return links.map(link => select
        ? Object.fromEntries(Object.keys(select).map(key => [key, link[key]]))
        : { ...link });
    },
    async create({ data }) {
      if (shouldFailLinkCreate) {
        shouldFailLinkCreate = false;
        throw new Error('Injected relation write failure');
      }
      if (state.links.some(link =>
        link.templateId === data.templateId && link.componentId === data.componentId
      )) {
        const error = new Error('Unique constraint');
        error.code = 'P2002';
        throw error;
      }
      const link = { templateComponentId: BigInt(nextLinkId++), ...data };
      state.links.push(link);
      return { ...link };
    },
    async update({ where, data }) {
      const link = state.links.find(item =>
        item.templateComponentId === where.templateComponentId
      );
      Object.assign(link, data);
      return { ...link };
    },
    async deleteMany({ where }) {
      const toDelete = state.links.filter(link => (
        (where.templateId === undefined || link.templateId === where.templateId)
        && (where.templateComponentId?.in === undefined
          || where.templateComponentId.in.includes(link.templateComponentId))
      ));
      for (const link of toDelete) {
        state.links.splice(state.links.indexOf(link), 1);
      }
      return { count: toDelete.length };
    }
  };
  prismaClient.mascotDesign = {
    async count({ where }) {
      return state.designs.filter(design => design.templateId === where.templateId).length;
    }
  };
  prismaClient.mascotDesignComponent = {
    async count({ where }) {
      return state.designComponentLinks.filter(link =>
        where.templateComponentId.in.includes(link.templateComponentId)
      ).length;
    }
  };
  prismaClient.$transaction = async operation => {
    transactionCalls += 1;
    const snapshot = {
      templates: structuredClone(state.templates),
      links: structuredClone(state.links),
      nextTemplateId,
      nextLinkId
    };
    try {
      return await operation(prismaClient);
    } catch (error) {
      state.templates.splice(0, state.templates.length, ...snapshot.templates);
      state.links.splice(0, state.links.length, ...snapshot.links);
      nextTemplateId = snapshot.nextTemplateId;
      nextLinkId = snapshot.nextLinkId;
      throw error;
    }
  };

  const app = createApp({ prismaClient, jwtSecret });
  const tokenFor = userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' });
  return { app, tokenFor, state, get transactionCalls() { return transactionCalls; } };
}

function templatePayload(overrides = {}) {
  return {
    templateCode: 'NEW-TEMPLATE',
    templateName: 'New mascot template',
    previewImageUrl: '/mascots/template.png',
    components: [
      {
        componentId: '1',
        isRequired: true,
        isDefault: true,
        positionX: 12.5,
        positionY: -3,
        scale: 1.25,
        rotation: 0,
        layerOrder: 1,
        displayOrder: 1
      },
      {
        componentId: '2',
        isDefault: true,
        layerOrder: 2,
        displayOrder: 2
      }
    ],
    ...overrides
  };
}

test('public template list filters ACTIVE templates, searches and paginates', async () => {
  const appState = makeTemplateApp({
    initialTemplates: [
      makeTemplate(1),
      makeTemplate(2, { templateName: 'Mochi template', displayOrder: 2 }),
      makeTemplate(3, { status: 'INACTIVE' })
    ],
    initialLinks: [
      {
        templateComponentId: 1n, templateId: 1n, componentId: 1n,
        positionX: '0.00', positionY: '0.00', scale: '1.00', rotation: '0.00',
        layerOrder: 1, displayOrder: 1
      },
      {
        templateComponentId: 2n, templateId: 2n, componentId: 2n,
        positionX: '0.00', positionY: '0.00', scale: '1.00', rotation: '0.00',
        layerOrder: 1, displayOrder: 1
      },
      {
        templateComponentId: 3n, templateId: 3n, componentId: 1n,
        positionX: '0.00', positionY: '0.00', scale: '1.00', rotation: '0.00',
        layerOrder: 1, displayOrder: 1
      }
    ]
  });
  const response = await request(appState.app)
    .get('/api/v1/mascot-templates?q=template&page=2&limit=1');

  assert.equal(response.status, 200);
  assert.equal(response.body.total, 2);
  assert.equal(response.body.page, 2);
  assert.equal(response.body.templates[0].id, '2');
});

test('public template detail hides inactive templates and ADMIN can inspect all statuses', async () => {
  const appState = makeTemplateApp({
    initialTemplates: [makeTemplate(1, { status: 'HIDDEN' })]
  });
  const publicDetail = await request(appState.app).get('/api/v1/mascot-templates/1');
  const adminList = await request(appState.app)
    .get('/api/v1/mascot-templates/admin?status=hidden')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`);

  assert.equal(publicDetail.status, 404);
  assert.equal(adminList.status, 200);
  assert.equal(adminList.body.templates[0].status, 'HIDDEN');
});

test('requires ADMIN JWT for template management and full listing', async () => {
  const appState = makeTemplateApp({ initialTemplates: [makeTemplate(1)] });
  const noToken = await request(appState.app)
    .post('/api/v1/mascot-templates')
    .send(templatePayload());
  const customerWrite = await request(appState.app)
    .post('/api/v1/mascot-templates')
    .set('Authorization', `Bearer ${appState.tokenFor(2)}`)
    .send(templatePayload());
  const customerList = await request(appState.app)
    .get('/api/v1/mascot-templates/admin')
    .set('Authorization', `Bearer ${appState.tokenFor(2)}`);
  const customerUpdate = await request(appState.app)
    .patch('/api/v1/mascot-templates/1')
    .set('Authorization', `Bearer ${appState.tokenFor(2)}`)
    .send({ previewImageUrl: 'https://res.cloudinary.com/demo/templates/forbidden.png' });
  const customerDelete = await request(appState.app)
    .delete('/api/v1/mascot-templates/1')
    .set('Authorization', `Bearer ${appState.tokenFor(2)}`);

  assert.equal(noToken.status, 401);
  assert.equal(customerWrite.status, 403);
  assert.equal(customerList.status, 403);
  assert.equal(customerUpdate.status, 403);
  assert.equal(customerDelete.status, 403);
  assert.equal(appState.state.templates[0].previewImageUrl, null);
});

test('ADMIN creates templates and ordered component links atomically', async () => {
  const appState = makeTemplateApp();
  const secureUrl = 'https://res.cloudinary.com/demo/image/upload/v1/templates/mascot.webp';
  const response = await request(appState.app)
    .post('/api/v1/mascot-templates')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send(templatePayload({ previewImageUrl: secureUrl }));

  assert.equal(response.status, 201);
  assert.equal(appState.transactionCalls, 1);
  assert.equal(response.body.template.previewImageUrl, secureUrl);
  assert.equal(response.body.template.components.length, 2);
  assert.equal(response.body.template.components[0].component.componentType, 'body');
  assert.equal(response.body.template.components[0].isDefault, true);
  assert.equal(response.body.template.components[0].positionX, '12.50');
  assert.equal(response.body.template.components[1].scale, '1.00');
});

test('rejects missing or inactive components and duplicate defaults within one type', async () => {
  const appState = makeTemplateApp();
  const headers = { Authorization: `Bearer ${appState.tokenFor(1)}` };
  const inactive = await request(appState.app)
    .post('/api/v1/mascot-templates')
    .set(headers)
    .send(templatePayload({
      components: [{ componentId: '3', isDefault: true }]
    }));
  const missing = await request(appState.app)
    .post('/api/v1/mascot-templates')
    .set(headers)
    .send(templatePayload({
      components: [{ componentId: '999', isDefault: true }]
    }));
  const duplicateDefaults = await request(appState.app)
    .post('/api/v1/mascot-templates')
    .set(headers)
    .send(templatePayload({
      components: [
        { componentId: '1', isDefault: true },
        { componentId: '4', isDefault: true }
      ]
    }));

  assert.equal(inactive.status, 400);
  assert.equal(missing.status, 400);
  assert.equal(duplicateDefaults.status, 400);
  assert.equal(appState.state.templates.length, 0);
});

test('ADMIN updates template metadata and component links in one transaction', async () => {
  const appState = makeTemplateApp({
    initialTemplates: [makeTemplate(1)],
    initialLinks: [{
      templateComponentId: 1n,
      templateId: 1n,
      componentId: 1n,
      isRequired: false,
      isDefault: true,
      positionX: '0.00',
      positionY: '0.00',
      scale: '1.00',
      rotation: '0.00',
      layerOrder: 0,
      displayOrder: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    }]
  });
  const response = await request(appState.app)
    .patch('/api/v1/mascot-templates/1')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send({
      templateName: 'Updated template',
      previewImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/templates/updated.webp',
      components: [
        { componentId: '1', isDefault: true, layerOrder: 3 },
        { componentId: '2', isDefault: true, layerOrder: 4 }
      ]
    });

  assert.equal(response.status, 200);
  assert.equal(appState.transactionCalls, 1);
  assert.equal(response.body.template.templateName, 'Updated template');
  assert.equal(
    response.body.template.previewImageUrl,
    'https://res.cloudinary.com/demo/image/upload/v1/templates/updated.webp'
  );
  assert.equal(response.body.template.components.length, 2);
  assert.deepEqual(response.body.template.components.map(link => link.layerOrder), [3, 4]);
});

test('rolls back template creation when a component-link write fails', async () => {
  const appState = makeTemplateApp({ failLinkCreate: true });
  const response = await request(appState.app)
    .post('/api/v1/mascot-templates')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send(templatePayload());

  assert.equal(response.status, 500);
  assert.equal(appState.transactionCalls, 1);
  assert.equal(appState.state.templates.length, 0);
  assert.equal(appState.state.links.length, 0);
});

test('prevents removing a template component used by a saved design', async () => {
  const appState = makeTemplateApp({
    initialTemplates: [makeTemplate(1)],
    initialLinks: [{
      templateComponentId: 10n,
      templateId: 1n,
      componentId: 1n,
      isRequired: true,
      isDefault: true,
      positionX: '0.00',
      positionY: '0.00',
      scale: '1.00',
      rotation: '0.00',
      layerOrder: 0,
      displayOrder: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    }],
    designComponentLinks: [{ templateComponentId: 10n }]
  });
  const response = await request(appState.app)
    .patch('/api/v1/mascot-templates/1')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send({ components: [{ componentId: '2' }] });

  assert.equal(response.status, 409);
  assert.equal(appState.state.links.length, 1);
  assert.equal(appState.state.templates[0].templateName, 'Mascot template 1');
});

test('blocks deletion while designs reference template and deletes unused template atomically', async () => {
  const usedTemplate = makeTemplateApp({
    initialTemplates: [makeTemplate(1)],
    designs: [{ templateId: 1n }]
  });
  const blocked = await request(usedTemplate.app)
    .delete('/api/v1/mascot-templates/1')
    .set('Authorization', `Bearer ${usedTemplate.tokenFor(1)}`);

  const unusedTemplate = makeTemplateApp({
    initialTemplates: [makeTemplate(1)],
    initialLinks: [{
      templateComponentId: 1n,
      templateId: 1n,
      componentId: 1n
    }]
  });
  const deleted = await request(unusedTemplate.app)
    .delete('/api/v1/mascot-templates/1')
    .set('Authorization', `Bearer ${unusedTemplate.tokenFor(1)}`);

  assert.equal(blocked.status, 409);
  assert.equal(usedTemplate.state.templates.length, 1);
  assert.equal(deleted.status, 200);
  assert.equal(unusedTemplate.transactionCalls, 1);
  assert.equal(unusedTemplate.state.templates.length, 0);
  assert.equal(unusedTemplate.state.links.length, 0);
});

test('validates template IDs, pagination and invalid relationship payloads', async () => {
  const appState = makeTemplateApp();
  const badId = await request(appState.app).get('/api/v1/mascot-templates/nope');
  const badQuery = await request(appState.app).get('/api/v1/mascot-templates?limit=999');
  const badPayload = await request(appState.app)
    .post('/api/v1/mascot-templates')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send(templatePayload({
      components: [{ componentId: '1', scale: '0' }]
    }));
  const badImageUrl = await request(appState.app)
    .post('/api/v1/mascot-templates')
    .set('Authorization', `Bearer ${appState.tokenFor(1)}`)
    .send(templatePayload({ previewImageUrl: 'javascript:alert(1)' }));

  assert.equal(badId.status, 400);
  assert.equal(badQuery.status, 400);
  assert.equal(badPayload.status, 400);
  assert.equal(badImageUrl.status, 400);
});
