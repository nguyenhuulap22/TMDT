import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'category-test-secret-with-more-than-thirty-two-characters';

function makeCategory(id, parentCategoryId = null, overrides = {}) {
  const now = new Date(`2026-01-${String(id).padStart(2, '0')}T00:00:00.000Z`);
  return {
    categoryId: BigInt(id),
    parentCategoryId: parentCategoryId === null ? null : BigInt(parentCategoryId),
    categoryName: `Category ${id}`,
    slug: `category-${id}`,
    description: null,
    imageUrl: null,
    displayOrder: id,
    isSystem: false,
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

function makeCategoryApp({
  initialCategories = [],
  products = []
} = {}) {
  const categories = initialCategories.map(category => ({ ...category }));
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'ADMIN' },
    { userId: 2n, status: 'ACTIVE', role: 'CUSTOMER' }
  ];
  let nextCategoryId = categories.reduce((maximum, category) =>
    Number(category.categoryId) > maximum ? Number(category.categoryId) : maximum, 0) + 1;
  let lockCount = 0;

  const relationsFor = category => ({
    ...category,
    parent: category.parentCategoryId === null
      ? null
      : categories.find(item => item.categoryId === category.parentCategoryId) ?? null,
    children: categories.filter(item => item.parentCategoryId === category.categoryId)
  });
  const throwUnique = () => {
    const error = new Error('Unique constraint');
    error.code = 'P2002';
    throw error;
  };

  const categoryModel = {
    async findMany({ where, orderBy, skip = 0, take } = {}) {
      const visible = categories.filter(category => {
        if (where?.status && category.status !== where.status) return false;
        if (where?.OR && !where.OR.some(condition =>
          Object.entries(condition).some(([field, filter]) => (
            String(category[field] || '').includes(filter.contains)
          ))
        )) return false;
        return true;
      });
      const sorted = [...visible].sort((left, right) => {
        for (const order of orderBy ?? []) {
          const [field, direction] = Object.entries(order)[0];
          if (left[field] === right[field]) continue;
          const comparison = left[field] < right[field] ? -1 : 1;
          return direction === 'desc' ? -comparison : comparison;
        }
        return 0;
      });
      const page = sorted.slice(skip, take === undefined ? undefined : skip + take);
      return page.map(relationsFor);
    },
    async findUnique({ where }) {
      const category = categories.find(item => (
        where.categoryId !== undefined
          ? item.categoryId === where.categoryId
          : item.slug === where.slug
      ));
      return category ? relationsFor(category) : null;
    },
    async create({ data }) {
      if (categories.some(category => category.slug === data.slug)) throwUnique();
      const now = new Date();
      const category = {
        categoryId: BigInt(nextCategoryId++),
        parentCategoryId: null,
        description: null,
        imageUrl: null,
        displayOrder: 0,
        isSystem: false,
        status: 'ACTIVE',
        ...data,
        createdAt: data.createdAt ?? now,
        updatedAt: data.updatedAt ?? now
      };
      categories.push(category);
      return relationsFor(category);
    },
    async update({ where, data }) {
      const category = categories.find(item => item.categoryId === where.categoryId);
      if (!category) {
        const error = new Error('Record not found');
        error.code = 'P2025';
        throw error;
      }
      if (data.slug && categories.some(item =>
        item !== category && item.slug === data.slug
      )) throwUnique();
      Object.assign(category, data);
      return relationsFor(category);
    },
    async delete({ where }) {
      const index = categories.findIndex(item => item.categoryId === where.categoryId);
      if (index < 0) {
        const error = new Error('Record not found');
        error.code = 'P2025';
        throw error;
      }
      return categories.splice(index, 1)[0];
    },
    async count({ where = {} }) {
      return categories.filter(category => {
        if (where.parentCategoryId !== undefined && category.parentCategoryId !== where.parentCategoryId) return false;
        if (where.status && category.status !== where.status) return false;
        if (where.OR && !where.OR.some(condition =>
          Object.entries(condition).some(([field, filter]) => (
            String(category[field] || '').includes(filter.contains)
          ))
        )) return false;
        return true;
      }).length;
    }
  };

  const transactionClient = {
    category: categoryModel,
    product: {
      async count({ where }) {
        return products.filter(product => product.categoryId === where.categoryId).length;
      }
    },
    async $queryRaw() {
      lockCount += 1;
      return [];
    }
  };
  const prismaClient = {
    category: categoryModel,
    product: transactionClient.product,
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

  return { app, categories, lockCount: () => lockCount, tokenFor };
}

function categoryBody(overrides = {}) {
  return {
    categoryName: 'Mascots',
    slug: 'mascots',
    description: 'Mascot products',
    ...overrides
  };
}

function authorized(app, token, method, path) {
  return request(app)[method](path).set('Authorization', `Bearer ${token}`);
}

test('lists categories publicly and returns category detail with parent and children', async () => {
  const { app, tokenFor } = makeCategoryApp({
    initialCategories: [
      makeCategory(1),
      makeCategory(2, 1)
    ]
  });
  const list = await request(app).get('/api/v1/categories');
  const detail = await authorized(app, tokenFor(2), 'get', '/api/v1/categories/1');
  const slugDetail = await request(app).get('/api/v1/categories/category-1');
  const missing = await request(app).get('/api/v1/categories/99');

  assert.equal(list.status, 200);
  assert.equal(list.body.categories.length, 2);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.category.children[0].id, '2');
  assert.equal(slugDetail.status, 200);
  assert.equal(slugDetail.body.category.slug, 'category-1');
  assert.equal(missing.status, 404);
});

test('ADMIN can create, update and delete parent and child categories', async () => {
  const { app, categories, lockCount, tokenFor } = makeCategoryApp();
  const adminToken = tokenFor(1);
  const parent = await authorized(app, adminToken, 'post', '/api/v1/categories')
    .send(categoryBody());
  const child = await authorized(app, adminToken, 'post', '/api/v1/categories')
    .send(categoryBody({
      categoryName: 'Mascot Accessories',
      slug: 'mascot-accessories',
      parentCategoryId: parent.body.category.id
    }));
  const updated = await authorized(app, adminToken, 'patch', `/api/v1/categories/${child.body.category.id}`)
    .send({ categoryName: 'Accessories', displayOrder: 3 });
  const deletedChild = await authorized(app, adminToken, 'delete', `/api/v1/categories/${child.body.category.id}`);
  const deletedParent = await authorized(app, adminToken, 'delete', `/api/v1/categories/${parent.body.category.id}`);

  assert.equal(parent.status, 201);
  assert.equal(child.status, 201);
  assert.equal(child.body.category.parent.id, parent.body.category.id);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.category.categoryName, 'Accessories');
  assert.equal(deletedChild.status, 200);
  assert.equal(deletedParent.status, 200);
  assert.equal(categories.length, 0);
  assert.equal(lockCount(), 5);
});

test('CUSTOMER can read but cannot create, update or delete categories', async () => {
  const { app, tokenFor } = makeCategoryApp({ initialCategories: [makeCategory(1)] });
  const customerToken = tokenFor(2);
  const list = await authorized(app, customerToken, 'get', '/api/v1/categories');
  const create = await authorized(app, customerToken, 'post', '/api/v1/categories')
    .send(categoryBody());
  const update = await authorized(app, customerToken, 'patch', '/api/v1/categories/1')
    .send({ categoryName: 'Changed' });
  const remove = await authorized(app, customerToken, 'delete', '/api/v1/categories/1');

  assert.equal(list.status, 200);
  assert.equal(create.status, 403);
  assert.equal(update.status, 403);
  assert.equal(remove.status, 403);
});

test('public category reads expose only active categories', async () => {
  const { app, tokenFor } = makeCategoryApp({
    initialCategories: [
      makeCategory(1),
      makeCategory(2, 1),
      makeCategory(3, 1, { status: 'INACTIVE' }),
      makeCategory(4, 3)
    ]
  });
  const list = await request(app).get('/api/v1/categories');
  const detail = await request(app).get('/api/v1/categories/1');
  const inactive = await request(app).get('/api/v1/categories/3');
  const adminList = await authorized(app, tokenFor(1), 'get', '/api/v1/categories/admin');
  const adminInactive = await authorized(app, tokenFor(1), 'get', '/api/v1/categories/admin/3');

  assert.equal(list.status, 200);
  assert.deepEqual(list.body.categories.map(category => category.id), ['1', '2', '4']);
  assert.deepEqual(detail.body.category.children.map(category => category.id), ['2']);
  assert.equal(list.body.categories.find(category => category.id === '4').parent, null);
  assert.equal(inactive.status, 404);
  assert.deepEqual(adminList.body.categories.map(category => category.id), ['1', '2', '3', '4']);
  assert.equal(adminInactive.body.category.id, '3');
});

test('ADMIN category listing searches, filters, and paginates results', async () => {
  const { app, tokenFor } = makeCategoryApp({
    initialCategories: [
      makeCategory(1, null, { categoryName: 'Mascot Bunny' }),
      makeCategory(2, null, { categoryName: 'Mascot Bear' }),
      makeCategory(3, null, { categoryName: 'Mascot Cat', status: 'INACTIVE' })
    ]
  });
  const response = await authorized(app, tokenFor(1), 'get', '/api/v1/categories/admin?q=Mascot&status=ACTIVE&page=2&limit=1');

  assert.equal(response.status, 200);
  assert.equal(response.body.total, 2);
  assert.equal(response.body.page, 2);
  assert.equal(response.body.pageSize, 1);
  assert.equal(response.body.totalPages, 2);
  assert.equal(response.body.categories.length, 1);
  assert.equal(response.body.categories[0].categoryName, 'Mascot Bear');
});

test('system categories cannot be deleted or demoted from system status', async () => {
  const { app, categories, tokenFor } = makeCategoryApp({
    initialCategories: [makeCategory(1, null, { isSystem: true })]
  });
  const admin = tokenFor(1);
  const remove = await authorized(app, admin, 'delete', '/api/v1/categories/1');
  const demote = await authorized(app, admin, 'patch', '/api/v1/categories/1')
    .send({ isSystem: false });

  assert.equal(remove.status, 409);
  assert.equal(demote.status, 409);
  assert.equal(categories.length, 1);
  assert.equal(categories[0].isSystem, true);
});

test('ADMIN can create and update category images using Cloudinary secure URLs', async () => {
  const { app, tokenFor } = makeCategoryApp();
  const token = tokenFor(1);
  const secureUrl = 'https://res.cloudinary.com/demo/image/upload/v1/categories/figures.webp';
  const created = await authorized(app, token, 'post', '/api/v1/categories')
    .send(categoryBody({ imageUrl: secureUrl }));
  const updatedUrl = 'https://res.cloudinary.com/demo/image/upload/v1/categories/plushies.png';
  const updated = await authorized(app, token, 'patch', `/api/v1/categories/${created.body.category.id}`)
    .send({ imageUrl: updatedUrl });

  assert.equal(created.status, 201);
  assert.equal(created.body.category.imageUrl, secureUrl);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.category.imageUrl, updatedUrl);
});

test('rejects invalid category image URLs and prevents CUSTOMER image changes', async () => {
  const { app, tokenFor } = makeCategoryApp({ initialCategories: [makeCategory(1)] });
  const adminToken = tokenFor(1);
  const customerToken = tokenFor(2);
  const invalid = await authorized(app, adminToken, 'post', '/api/v1/categories')
    .send(categoryBody({ imageUrl: 'javascript:alert(1)' }));
  const customerUpdate = await authorized(app, customerToken, 'patch', '/api/v1/categories/1')
    .send({ imageUrl: 'https://res.cloudinary.com/demo/categories/forbidden.png' });
  const anonymousUpdate = await request(app).patch('/api/v1/categories/1')
    .send({ imageUrl: 'https://res.cloudinary.com/demo/categories/forbidden.png' });

  assert.equal(invalid.status, 400);
  assert.equal(customerUpdate.status, 403);
  assert.equal(anonymousUpdate.status, 401);
});

test('rejects self-parenting and descendant relationships that would create a cycle', async () => {
  const { app, categories, tokenFor } = makeCategoryApp({
    initialCategories: [
      makeCategory(1),
      makeCategory(2, 1),
      makeCategory(3, 2)
    ]
  });
  const token = tokenFor(1);
  const selfParent = await authorized(app, token, 'patch', '/api/v1/categories/2')
    .send({ parentCategoryId: '2' });
  const cycle = await authorized(app, token, 'patch', '/api/v1/categories/1')
    .send({ parentCategoryId: '3' });

  assert.equal(selfParent.status, 400);
  assert.equal(cycle.status, 400);
  assert.equal(categories[0].parentCategoryId, null);
});

test('prevents deletion when categories have children or products', async () => {
  const { app, categories, tokenFor } = makeCategoryApp({
    initialCategories: [
      makeCategory(1),
      makeCategory(2, 1),
      makeCategory(3)
    ],
    products: [{ categoryId: 3n }]
  });
  const token = tokenFor(1);
  const hasChildren = await authorized(app, token, 'delete', '/api/v1/categories/1');
  const hasProducts = await authorized(app, token, 'delete', '/api/v1/categories/3');

  assert.equal(hasChildren.status, 409);
  assert.equal(hasProducts.status, 409);
  assert.equal(categories.length, 3);
});

test('validates category bodies, IDs and unique slugs', async () => {
  const { app, tokenFor } = makeCategoryApp({ initialCategories: [makeCategory(1)] });
  const token = tokenFor(1);
  const invalidBody = await authorized(app, token, 'post', '/api/v1/categories')
    .send(categoryBody({ categoryName: '' }));
  const massAssignment = await authorized(app, token, 'post', '/api/v1/categories')
    .send(categoryBody({ categoryId: '99' }));
  const duplicateSlug = await authorized(app, token, 'post', '/api/v1/categories')
    .send(categoryBody({ slug: 'category-1' }));
  const invalidId = await authorized(app, token, 'patch', '/api/v1/categories/not-an-id')
    .send({ categoryName: 'Changed' });

  assert.equal(invalidBody.status, 400);
  assert.equal(massAssignment.status, 400);
  assert.equal(duplicateSlug.status, 409);
  assert.equal(invalidId.status, 400);
});
