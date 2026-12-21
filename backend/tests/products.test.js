import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { getFuzzyPatterns } from '../src/products/product-search.js';

const jwtSecret = 'product-test-secret-with-more-than-thirty-two-characters';

function makeCategory(id = 10, overrides = {}) {
  return {
    categoryId: BigInt(id),
    categoryName: 'Mascots',
    slug: 'mascots',
    status: 'ACTIVE',
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides
  };
}

function makeProduct(id, category = makeCategory(), overrides = {}) {
  return {
    productId: BigInt(id),
    categoryId: category.categoryId,
    category,
    productCode: `P-${id}`,
    productName: `Mascot ${id}`,
    slug: `mascot-${id}`,
    description: 'Vinyl mascot figure',
    price: '120000.00',
    isCustomizable: false,
    isHidden: false,
    status: 'ACTIVE',
    createdAt: new Date(`2026-01-${String(id).padStart(2, '0')}T00:00:00.000Z`),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    images: [{
      imageId: BigInt(id * 100),
      imageUrl: `https://img.example/${id}.png`,
      isPrimary: true,
      displayOrder: 0
    }],
    variants: [{
      variantId: BigInt(id * 10),
      sku: `SKU-${id}`,
      variantName: 'Standard',
      colorName: 'Pink',
      colorHex: '#ff00aa',
      price: '125000.00',
      stockQuantity: 4,
      imageUrl: null,
      status: 'ACTIVE'
    }],
    ...overrides
  };
}

function makeProductApp({
  products = [],
  categories = [makeCategory()],
  rawResults = { directTotal: 1, total: 1, rows: [{ productId: 1n, matchRank: 0 }] }
} = {}) {
  const storedProducts = products.map(product => ({ ...product }));
  const storedCategories = categories.map(category => ({ ...category }));
  const users = [
    { userId: 1n, role: 'ADMIN', status: 'ACTIVE' },
    { userId: 2n, role: 'CUSTOMER', status: 'ACTIVE' }
  ];
  const rawQueries = [];
  const productCalls = { findMany: [], count: [] };
  let rawQueryIndex = 0;
  let nextProductId = storedProducts.reduce((maximum, product) =>
    Number(product.productId) > maximum ? Number(product.productId) : maximum, 0) + 1;

  const matchesWhere = (product, where = {}) => {
    if (where.productId?.in && !where.productId.in.some(id => id === product.productId)) return false;
    if (where.productId && typeof where.productId === 'bigint' && where.productId !== product.productId) return false;
    if (where.slug && where.slug !== product.slug) return false;
    if (where.isHidden !== undefined && where.isHidden !== product.isHidden) return false;
    if (where.status && where.status !== product.status) return false;
    if (where.categoryId !== undefined && where.categoryId !== product.categoryId) return false;
    if (where.category?.status && where.category.status !== product.category.status) return false;
    if (where.category?.slug && where.category.slug !== product.category.slug) return false;
    if (where.price?.gte !== undefined && Number(product.price) < Number(where.price.gte)) return false;
    if (where.price?.lte !== undefined && Number(product.price) > Number(where.price.lte)) return false;
    if (where.isCustomizable !== undefined && where.isCustomizable !== product.isCustomizable) return false;
    if (where.variants?.some && !product.variants.some(variant =>
      variant.status === where.variants.some.status
      && variant.stockQuantity > where.variants.some.stockQuantity.gt
    )) return false;
    if (where.variants?.none && product.variants.some(variant =>
      variant.status === where.variants.none.status
      && variant.stockQuantity > where.variants.none.stockQuantity.gt
    )) return false;
    return true;
  };

  const productModel = {
    async count(args = {}) {
      productCalls.count.push(args);
      return storedProducts.filter(product => matchesWhere(product, args.where)).length;
    },
    async findMany(args = {}) {
      productCalls.findMany.push(args);
      let found = storedProducts.filter(product => matchesWhere(product, args.where));
      for (const order of [...(Array.isArray(args.orderBy) ? args.orderBy : args.orderBy ? [args.orderBy] : [])].reverse()) {
        const [field, direction] = Object.entries(order)[0];
        found = [...found].sort((left, right) => {
          if (left[field] === right[field]) return 0;
          const comparison = left[field] < right[field] ? -1 : 1;
          return direction === 'desc' ? -comparison : comparison;
        });
      }
      if (args.skip !== undefined) found = found.slice(args.skip);
      if (args.take !== undefined) found = found.slice(0, args.take);
      return found;
    },
    async findFirst({ where }) {
      return storedProducts.find(product => matchesWhere(product, where)) ?? null;
    },
    async findUnique({ where }) {
      return storedProducts.find(product => product.productId === where.productId) ?? null;
    },
    async create({ data }) {
      if (storedProducts.some(product =>
        product.productCode === data.productCode || product.slug === data.slug
      )) {
        const error = new Error('Unique constraint');
        error.code = 'P2002';
        throw error;
      }
      const category = storedCategories.find(item => item.categoryId === data.categoryId);
      const now = new Date();
      const product = makeProduct(nextProductId++, category, {
        ...data,
        createdAt: data.createdAt ?? now,
        updatedAt: data.updatedAt ?? now,
        variants: [],
        images: []
      });
      storedProducts.push(product);
      return product;
    },
    async update({ where, data }) {
      const product = storedProducts.find(item => item.productId === where.productId);
      if (!product) {
        const error = new Error('Record not found');
        error.code = 'P2025';
        throw error;
      }
      Object.assign(product, data);
      if (data.categoryId !== undefined) {
        product.category = storedCategories.find(item => item.categoryId === data.categoryId);
      }
      return product;
    }
  };

  const prismaClient = {
    product: productModel,
    category: {
      async findUnique({ where }) {
        return storedCategories.find(category => category.categoryId === where.categoryId) ?? null;
      },
      async count({ where }) {
        return storedCategories.filter(category =>
          !where?.status || category.status === where.status
        ).length;
      },
      async findMany({ where, skip = 0, take = 50 }) {
        return storedCategories
          .filter(category => !where?.status || category.status === where.status)
          .slice(skip, skip + take);
      }
    },
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      }
    },
    async $queryRaw(query) {
      rawQueries.push(query);
      const resultIndex = rawQueryIndex++;
      if (resultIndex === 0) return [{ total: BigInt(rawResults.directTotal) }];
      if (resultIndex === 1) return [{ total: BigInt(rawResults.total) }];
      return rawResults.rows;
    }
  };

  const app = createApp({ prismaClient, jwtSecret, jwtExpiresIn: '1h' });
  const tokenFor = userId => jwt.sign({ sub: String(userId) }, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '1h'
  });

  return { app, productCalls, rawQueries, storedProducts, tokenFor };
}

function productBody(overrides = {}) {
  return {
    categoryId: '10',
    productCode: 'NEW-001',
    productName: 'Mascot Keychain',
    slug: 'mascot-keychain',
    price: '99000.00',
    ...overrides
  };
}

function authorized(app, token, method, path) {
  return request(app)[method](path).set('Authorization', `Bearer ${token}`);
}

test('filters hidden and inactive products and paginates/sorts in the database', async () => {
  const activeCategory = makeCategory();
  const products = [
    makeProduct(1, activeCategory, { price: '100.00' }),
    makeProduct(2, activeCategory, { price: '200.00' }),
    makeProduct(3, activeCategory, { isHidden: true }),
    makeProduct(4, activeCategory, { status: 'INACTIVE' }),
    makeProduct(5, makeCategory(11, { status: 'INACTIVE' }))
  ];
  const { app, productCalls } = makeProductApp({ products });
  const response = await request(app)
    .get('/api/v1/products?categoryId=10&minPrice=100&maxPrice=200&sort=price_asc&page=2&limit=1');

  assert.equal(response.status, 200);
  assert.equal(response.body.products.length, 1);
  assert.equal(response.body.products[0].id, '2');
  assert.equal(productCalls.findMany[0].skip, 1);
  assert.equal(productCalls.findMany[0].take, 1);
  assert.deepEqual(productCalls.findMany[0].orderBy, [{ price: 'asc' }, { productId: 'asc' }]);
  assert.equal(productCalls.findMany[0].where.isHidden, false);
  assert.equal(productCalls.findMany[0].where.status, 'ACTIVE');
  assert.equal(productCalls.findMany[0].where.category.status, 'ACTIVE');
});

test('includes purchasable Studio accessories in the public product catalog', async () => {
  const studioProduct = makeProduct(1, makeCategory(), {
    isCustomizable: true,
    mascotAccessory: {
      studioImageUrl: 'https://img.example/studio-1.png',
      defaultPositionX: '125.00',
      defaultPositionY: '150.00',
      defaultScale: '0.50',
      defaultRotation: '0.00',
      defaultLayerOrder: 100,
      isActive: true
    }
  });
  const { app, productCalls } = makeProductApp({ products: [studioProduct] });
  const response = await request(app).get('/api/v1/products?categoryId=10');

  assert.equal(response.status, 200);
  assert.equal(response.body.products.length, 1);
  assert.equal(response.body.products[0].isCustomizable, true);
  assert.equal(response.body.products[0].variants[0].id, '10');
  assert.equal(response.body.products[0].variants[0].stockQuantity, 4);
  assert.equal(productCalls.findMany[0].where.isCustomizable, undefined);
});

test('ranks exact, partial and fuzzy matches in order using accent-insensitive SQL', async () => {
  const product = makeProduct(1);
  const { app, rawQueries } = makeProductApp({
    products: [product, makeProduct(2), makeProduct(3)],
    rawResults: {
      directTotal: 1,
      total: 3,
      rows: [
        { productId: 1n, matchRank: 0 },
        { productId: 2n, matchRank: 1 },
        { productId: 3n, matchRank: 2 }
      ]
    }
  });
  const response = await request(app).get('/api/v1/products?q=búp+bê&limit=3');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.products.map(item => item.matchType), ['EXACT', 'PARTIAL', 'FUZZY']);
  assert.ok(rawQueries.some(query => query.sql.includes('COLLATE utf8mb4_unicode_ci')));
  assert.ok(rawQueries.some(query => query.sql.includes('CASE')));
  assert.ok(rawQueries.some(query => query.sql.includes('product_code')));
  assert.ok(rawQueries.some(query => query.sql.includes('pv.sku')));
  assert.ok(rawQueries.some(query => query.sql.includes('c.category_name')));
  assert.ok(rawQueries.some(query => query.sql.includes('LIMIT ?') && query.sql.includes('OFFSET ?')));
  assert.ok(rawQueries.some(query => query.values.includes('búp bê')));
  assert.ok(getFuzzyPatterns('mascpt').includes('masc_t'));
});

test('returns only purchasable fuzzy suggestions when no direct match exists', async () => {
  const { app, rawQueries } = makeProductApp({
    products: [
      makeProduct(1, makeCategory(), {
        variants: [makeProduct(1).variants[0]]
      })
    ],
    rawResults: {
      directTotal: 0,
      total: 1,
      rows: [{ productId: 1n, matchRank: 2 }]
    }
  });
  const response = await request(app).get('/api/v1/products?q=mascpt');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.products, []);
  assert.equal(response.body.suggestions[0].availability, 'IN_STOCK');
  assert.match(response.body.message, /No exact product matches/i);
  assert.ok(rawQueries.some(query => query.sql.includes('stock_quantity > 0')));
});

test('supports public product detail by slug and returns SEO/structured data with out-of-stock status', async () => {
  const { app } = makeProductApp({
    products: [
      makeProduct(1, makeCategory(), {
        variants: [{
          ...makeProduct(1).variants[0],
          stockQuantity: 0
        }]
      }),
      makeProduct(2, makeCategory(), { isHidden: true })
    ]
  });
  const visible = await request(app).get('/api/v1/products/mascot-1');
  const hidden = await request(app).get('/api/v1/products/mascot-2');

  assert.equal(visible.status, 200);
  assert.equal(visible.body.product.availability, 'OUT_OF_STOCK');
  assert.equal(visible.body.product.seo.metaTitle, 'Mascot 1');
  assert.equal(visible.body.product.seo.canonicalPath, '/product/mascot-1');
  assert.equal(visible.body.product.structuredData['@type'], 'Product');
  assert.equal(visible.body.product.structuredData.offers.priceCurrency, 'VND');
  assert.equal(hidden.status, 404);
});

test('sitemap returns SEO paths for public products and active categories', async () => {
  const { app } = makeProductApp({
    products: [makeProduct(1)],
    categories: [makeCategory(10), makeCategory(11, { slug: 'inactive', status: 'INACTIVE' })]
  });
  const response = await request(app).get('/api/v1/products/sitemap');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.products.map(item => item.path), ['/product/mascot-1']);
  assert.deepEqual(response.body.categories.map(item => item.path), ['/category/mascots']);
});

test('CUSTOMER cannot manage products while ADMIN can create, update and archive', async () => {
  const { app, storedProducts, tokenFor } = makeProductApp({
    products: [makeProduct(9, makeCategory(), { isHidden: true, status: 'INACTIVE' })]
  });
  const adminToken = tokenFor(1);
  const customerToken = tokenFor(2);
  const customerList = await authorized(app, customerToken, 'get', '/api/v1/products/admin');
  const customerHiddenSearch = await authorized(app, customerToken, 'get', '/api/v1/products?includeHidden=true');
  const adminHiddenSearch = await authorized(app, adminToken, 'get', '/api/v1/products?includeHidden=true');
  const customerCreate = await authorized(app, customerToken, 'post', '/api/v1/products')
    .send(productBody());
  const created = await authorized(app, adminToken, 'post', '/api/v1/products')
    .send(productBody());
  const updated = await authorized(app, adminToken, 'patch', `/api/v1/products/${created.body.product.id}`)
    .send({ productName: 'Updated Mascot' });
  const archived = await authorized(app, adminToken, 'delete', `/api/v1/products/${created.body.product.id}`);

  assert.equal(customerList.status, 403);
  assert.equal(customerHiddenSearch.status, 403);
  assert.equal(adminHiddenSearch.status, 200);
  assert.equal(adminHiddenSearch.body.products.length, 1);
  assert.equal(adminHiddenSearch.body.products[0].isHidden, true);
  assert.equal(customerCreate.status, 403);
  assert.equal(created.status, 201);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.product.productName, 'Updated Mascot');
  assert.equal(archived.status, 200);
  assert.equal(archived.body.product.status, 'INACTIVE');
  assert.equal(archived.body.product.isHidden, true);
  assert.equal(storedProducts.length, 2);
});

test('validates product filters and admin product payloads', async () => {
  const { app, tokenFor } = makeProductApp();
  const token = tokenFor(1);
  const invalidQuery = await request(app).get('/api/v1/products?minPrice=300&maxPrice=100');
  const invalidId = await authorized(app, token, 'patch', '/api/v1/products/not-an-id')
    .send({ productName: 'Changed' });
  const invalidBody = await authorized(app, token, 'post', '/api/v1/products')
    .send(productBody({ isHidden: 'yes' }));

  assert.equal(invalidQuery.status, 400);
  assert.equal(invalidId.status, 400);
  assert.equal(invalidBody.status, 400);
});
