import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'blindbox-test-secret-long-enough-for-hs256';

function makeSeries(id, overrides = {}) {
  const categoryId = overrides.categoryId === undefined ? 10n : overrides.categoryId;
  return {
    seriesId: BigInt(id),
    categoryId,
    seriesName: `Series ${id}`,
    slug: `series-${id}`,
    subtitle: null,
    description: `Description ${id}`,
    boxImageUrl: `/boxes/${id}.png`,
    randomPrice: '10000.00',
    fullSetPrice: '50000.00',
    randomStock: 10,
    fullSetStock: 2,
    secretRate: '5.00',
    randomSecretRemainder: 0,
    physicalStock: 100,
    fullSetEnabled: false,
    fullSetRequiresSecret: false,
    status: 'ACTIVE',
    createdAt: new Date(`2026-01-${String(id).padStart(2, '0')}T00:00:00.000Z`),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides
  };
}

function makeFigure(id, seriesId, overrides = {}) {
  return {
    figureId: BigInt(id),
    seriesId: BigInt(seriesId),
    figureName: `Figure ${id}`,
    description: null,
    imageUrl: `/figures/${id}.png`,
    isSecret: false,
    selectPrice: '12000.00',
    selectStock: 5,
    physicalStock: 9,
    randomStock: 2,
    fullSetStock: 2,
    status: 'ACTIVE',
    displayOrder: id,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides
  };
}

function makeBlindboxApp({
  series = [makeSeries(1), makeSeries(2, { status: 'INACTIVE' })],
  figures = [
    makeFigure(11, 1),
    makeFigure(12, 1, { isSecret: true }),
    makeFigure(13, 1, { status: 'INACTIVE' }),
    makeFigure(14, 1, { selectStock: 0 }),
    makeFigure(21, 2)
  ],
  categories = [{ categoryId: 10n, categoryName: 'Blind Box', slug: 'blind-box', status: 'ACTIVE' }],
  cartSeriesIds = [],
  orderSeriesIds = [],
  cartFigureIds = [],
  orderFigureIds = [],
  fullSetAllocationFigureIds = []
} = {}) {
  const state = {
    series: series.map(item => ({ ...item })),
    figures: figures.map(item => ({ ...item })),
    categories: categories.map(item => ({ ...item })),
    cartSeriesIds: [...cartSeriesIds],
    orderSeriesIds: [...orderSeriesIds],
    cartFigureIds: [...cartFigureIds],
    orderFigureIds: [...orderFigureIds],
    fullSetAllocationFigureIds: [...fullSetAllocationFigureIds],
    fullSetConfigurations: [],
    nextSeriesId: series.reduce((max, item) => Math.max(max, Number(item.seriesId)), 0) + 1,
    nextFigureId: figures.reduce((max, item) => Math.max(max, Number(item.figureId)), 0) + 1
  };
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'CUSTOMER' },
    { userId: 2n, status: 'ACTIVE', role: 'ADMIN' }
  ];

  function categoryFor(seriesRow) {
    return seriesRow.categoryId === null
      ? null
      : state.categories.find(category => category.categoryId === seriesRow.categoryId) ?? null;
  }

  function hydrateSeries(seriesRow, include = {}) {
    if (!seriesRow) return null;
    return {
      ...seriesRow,
      category: categoryFor(seriesRow),
      ...(include.figures ? {
        figures: state.figures
          .filter(figure => figure.seriesId === seriesRow.seriesId)
          .sort((left, right) => left.displayOrder - right.displayOrder)
      } : {}),
      ...(include.fullSetFigures ? {
        fullSetFigures: state.fullSetConfigurations
          .filter(configuration => configuration.seriesId === seriesRow.seriesId)
          .map(configuration => ({
            ...configuration,
            figure: state.figures.find(figure => figure.figureId === configuration.figureId) ?? null
          }))
      } : {})
    };
  }

  function matchesNameOrSlug(seriesRow, conditions) {
    return conditions.some(condition => (
      condition.seriesName?.contains
        ? seriesRow.seriesName.toLowerCase().includes(condition.seriesName.contains.toLowerCase())
        : condition.slug?.contains
          ? seriesRow.slug.toLowerCase().includes(condition.slug.contains.toLowerCase())
          : false
    ));
  }

  function matchesSeries(seriesRow, where = {}) {
    if (where.seriesId !== undefined && seriesRow.seriesId !== where.seriesId) return false;
    if (where.status !== undefined && seriesRow.status !== where.status) return false;
    if (where.categoryId !== undefined && seriesRow.categoryId !== where.categoryId) return false;
    if (where.OR?.length) {
      const matched = where.OR.some(condition => {
        if (condition.categoryId !== undefined && seriesRow.categoryId !== condition.categoryId) return false;
        if (condition.category?.is?.status
          && categoryFor(seriesRow)?.status !== condition.category.is.status) return false;
        if (condition.OR) return matchesNameOrSlug(seriesRow, condition.OR);
        if (condition.seriesName?.contains || condition.slug?.contains) {
          return matchesNameOrSlug(seriesRow, [condition]);
        }
        return true;
      });
      if (!matched) return false;
    }
    if (where.AND?.some(condition => !matchesSeries(seriesRow, condition))) return false;
    return true;
  }

  function matchesFigure(figure, where = {}) {
    return Object.entries(where).every(([key, condition]) => {
      if (condition && typeof condition === 'object') {
        if ('gt' in condition) return figure[key] > condition.gt;
        if ('in' in condition) return condition.in.includes(figure[key]);
        return false;
      }
      return figure[key] === condition;
    });
  }

  function throwUnique(message) {
    const error = new Error(message);
    error.code = 'P2002';
    throw error;
  }

  const prismaClient = {
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      }
    },
    async $queryRaw() {
      return [];
    },
    async $transaction(callback) {
      const snapshot = structuredClone(state);
      try {
        return await callback(prismaClient);
      } catch (error) {
        Object.assign(state, snapshot);
        throw error;
      }
    },
    category: {
      async findUnique({ where }) {
        return state.categories.find(category => category.categoryId === where.categoryId) ?? null;
      },
      async findMany({ where }) {
        return state.categories.filter(category => (
          where.status === undefined || category.status === where.status
        ));
      }
    },
    blindboxSeries: {
      async count({ where }) {
        return state.series.filter(seriesRow => matchesSeries(seriesRow, where)).length;
      },
      async findMany({ where, skip = 0, take = state.series.length, include = {} }) {
        return state.series
          .filter(seriesRow => matchesSeries(seriesRow, where))
          .sort((left, right) => right.createdAt - left.createdAt)
          .slice(skip, skip + take)
          .map(seriesRow => hydrateSeries(seriesRow, include));
      },
      async findFirst({ where, include = {} }) {
        return hydrateSeries(state.series.find(seriesRow => (
          matchesSeries(seriesRow, where)
        )), include);
      },
      async findUnique({ where, include = {} }) {
        return hydrateSeries(state.series.find(seriesRow => (
          seriesRow.seriesId === where.seriesId
        )), include);
      },
      async create({ data, include = {} }) {
        if (state.series.some(seriesRow => seriesRow.slug === data.slug)) {
          throwUnique('Duplicate series slug');
        }
        const seriesRow = {
          seriesId: BigInt(state.nextSeriesId++),
          categoryId: null,
          subtitle: null,
          description: null,
          boxImageUrl: null,
          ...data
        };
        state.series.push(seriesRow);
        return hydrateSeries(seriesRow, include);
      },
      async update({ where, data, include = {} }) {
        const seriesRow = state.series.find(row => row.seriesId === where.seriesId);
        if (!seriesRow) {
          const error = new Error('Series not found');
          error.code = 'P2025';
          throw error;
        }
        if (data.slug && state.series.some(row => (
          row.seriesId !== seriesRow.seriesId && row.slug === data.slug
        ))) throwUnique('Duplicate series slug');
        Object.assign(seriesRow, data);
        return hydrateSeries(seriesRow, include);
      },
      async delete({ where }) {
        const index = state.series.findIndex(row => row.seriesId === where.seriesId);
        if (index < 0) throw new Error('Series not found');
        return state.series.splice(index, 1)[0];
      }
    },
    blindboxFigure: {
      async findMany({ where }) {
        return state.figures
          .filter(figure => matchesFigure(figure, where))
          .sort((left, right) => (
            left.displayOrder - right.displayOrder
            || (left.figureId < right.figureId ? -1 : 1)
          ));
      },
      async findFirst({ where }) {
        return state.figures.find(figure => matchesFigure(figure, where)) ?? null;
      },
      async create({ data }) {
        if (state.figures.some(figure => (
          figure.seriesId === data.seriesId && figure.figureName === data.figureName
        ))) throwUnique('Duplicate figure name');
        const figure = { figureId: BigInt(state.nextFigureId++), ...data };
        state.figures.push(figure);
        return { ...figure };
      },
      async update({ where, data }) {
        const figure = state.figures.find(item => item.figureId === where.figureId);
        if (!figure) {
          const error = new Error('Figure not found');
          error.code = 'P2025';
          throw error;
        }
        if (data.figureName && state.figures.some(item => (
          item.figureId !== figure.figureId
          && item.seriesId === figure.seriesId
          && item.figureName === data.figureName
        ))) throwUnique('Duplicate figure name');
        Object.assign(figure, data);
        return { ...figure };
      },
      async delete({ where }) {
        const index = state.figures.findIndex(item => item.figureId === where.figureId);
        if (index < 0) throw new Error('Figure not found');
        return state.figures.splice(index, 1)[0];
      },
      async deleteMany({ where }) {
        const before = state.figures.length;
        state.figures = state.figures.filter(figure => figure.seriesId !== where.seriesId);
        return { count: before - state.figures.length };
      }
    },
    blindboxSeriesFullSetFigure: {
      async findMany({ where, include = {} }) {
        return state.fullSetConfigurations
          .filter(configuration => (
            configuration.seriesId === where.seriesId
            && (where.figureId === undefined || configuration.figureId === where.figureId)
          ))
          .map(configuration => ({
            ...configuration,
            ...(include.figure ? {
              figure: state.figures.find(figure => figure.figureId === configuration.figureId) ?? null
            } : {})
          }));
      },
      async count({ where }) {
        return state.fullSetConfigurations.filter(configuration => (
          (where.seriesId === undefined || configuration.seriesId === where.seriesId)
          && (where.figureId === undefined || configuration.figureId === where.figureId)
        )).length;
      },
      async deleteMany({ where }) {
        const before = state.fullSetConfigurations.length;
        state.fullSetConfigurations = state.fullSetConfigurations.filter(configuration => (
          configuration.seriesId !== where.seriesId
          && (where.figureId === undefined || configuration.figureId !== where.figureId)
        ));
        return { count: before - state.fullSetConfigurations.length };
      },
      async createMany({ data }) {
        for (const configuration of data) {
          state.fullSetConfigurations.push({ ...configuration });
        }
        return { count: data.length };
      }
    },
    cartItem: {
      async count({ where }) {
        if (where.seriesId !== undefined) {
          return state.cartSeriesIds.filter(id => id === where.seriesId).length;
        }
        if (where.figureId !== undefined) {
          const figureIds = where.figureId.in ?? [where.figureId];
          return state.cartFigureIds.filter(id => figureIds.includes(id)).length;
        }
        return 0;
      }
    },
    orderItem: {
      async count({ where }) {
        if (where.seriesId !== undefined) {
          return state.orderSeriesIds.filter(id => id === where.seriesId).length;
        }
        if (where.figureId !== undefined) {
          const figureIds = where.figureId.in ?? [where.figureId];
          return state.orderFigureIds.filter(id => figureIds.includes(id)).length;
        }
        return 0;
      }
    },
    orderItemFullSetFigure: {
      async count({ where }) {
        const figureIds = where.figureId.in ?? [where.figureId];
        return state.fullSetAllocationFigureIds
          .filter(id => figureIds.includes(id)).length;
      }
    },
    orderItemRandomFigure: {
      async count() {
        return 0;
      }
    }
  };

  return {
    app: createApp({ prismaClient, jwtSecret }),
    tokenFor: userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' }),
    state
  };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

test('customers see active figures, including sold-out mascots and a masked Secret', async () => {
  const state = makeBlindboxApp();
  const headers = auth(state.tokenFor(1));
  const list = await request(state.app).get('/api/v1/blind-boxes').set(headers);
  const detail = await request(state.app).get('/api/v1/blind-boxes/1').set(headers);
  const figures = await request(state.app).get('/api/v1/blind-boxes/1/figures').set(headers);
  const inactiveSeries = await request(state.app).get('/api/v1/blind-boxes/2').set(headers);

  assert.equal(list.status, 200);
  assert.deepEqual(list.body.series.map(series => series.id), ['1']);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.figures.length, 3);
  assert.equal(detail.body.figures[0].id, '11');
  assert.equal(detail.body.figures[0].isSecret, false);
  assert.equal(detail.body.figures[0].selectStock, 5);
  assert.equal(detail.body.figures[1].id, '12');
  assert.equal(detail.body.figures[1].figureName, 'Secret Edition');
  assert.match(detail.body.figures[1].imageUrl, /blind-box\/ae048fc4-/);
  assert.equal(detail.body.figures[1].selectPrice, null);
  assert.equal(detail.body.figures[1].selectStock, null);
  assert.equal(detail.body.figures[1].inStock, true);
  assert.equal(detail.body.figures[2].id, '14');
  assert.equal(detail.body.figures[2].selectStock, 0);
  assert.equal(figures.status, 200);
  assert.deepEqual(figures.body.figures.map(figure => figure.id), ['11', '12', '14']);
  assert.equal(inactiveSeries.status, 404);
});

test('public listing supports search, category filtering and pagination', async () => {
  const state = makeBlindboxApp({
    series: [
      makeSeries(1),
      makeSeries(2, { seriesName: 'Mochi friends', slug: 'mochi-friends' }),
      makeSeries(3, { categoryId: null }),
      makeSeries(4, { categoryId: 11n })
    ],
    categories: [
      { categoryId: 10n, categoryName: 'Blind Box', slug: 'demo-blind-box', status: 'ACTIVE' },
      { categoryId: 11n, categoryName: 'Outfits', slug: 'outfits', status: 'ACTIVE' }
    ],
    figures: []
  });
  const search = await request(state.app)
    .get('/api/v1/blind-boxes?q=mochi&page=1&limit=1');
  const page = await request(state.app)
    .get('/api/v1/blind-boxes?page=2&limit=1&sortBy=name&sortOrder=asc');
  const blindBoxCategory = await request(state.app)
    .get('/api/v1/blind-boxes?categoryId=10');
  const otherCategory = await request(state.app)
    .get('/api/v1/blind-boxes?categoryId=11');

  assert.equal(search.status, 200);
  assert.equal(search.body.total, 1);
  assert.equal(search.body.series[0].slug, 'mochi-friends');
  assert.equal(page.status, 200);
  assert.equal(page.body.pageSize, 1);
  assert.deepEqual(
    blindBoxCategory.body.series.map(series => series.id).sort(),
    ['1', '2', '3']
  );
  assert.deepEqual(otherCategory.body.series.map(series => series.id), ['4']);
});

test('CUSTOMER cannot access admin series or figure management', async () => {
  const state = makeBlindboxApp();
  const customer = auth(state.tokenFor(1));
  const list = await request(state.app).get('/api/v1/blind-boxes/admin').set(customer);
  const create = await request(state.app)
    .post('/api/v1/blind-boxes').set(customer).send({
      seriesName: 'New series',
      slug: 'new-series',
      randomPrice: '100',
      fullSetPrice: '500'
    });
  const figureCreate = await request(state.app)
    .post('/api/v1/blind-boxes/1/figures').set(customer).send({ figureName: 'New figure' });
  const seriesUpdate = await request(state.app)
    .patch('/api/v1/blind-boxes/1').set(customer)
    .send({ boxImageUrl: 'https://res.cloudinary.com/demo/boxes/forbidden.png' });
  const figureUpdate = await request(state.app)
    .patch('/api/v1/blind-boxes/1/figures/11').set(customer)
    .send({ imageUrl: 'https://res.cloudinary.com/demo/figures/forbidden.png' });
  const seriesDelete = await request(state.app)
    .delete('/api/v1/blind-boxes/1').set(customer);
  const figureDelete = await request(state.app)
    .delete('/api/v1/blind-boxes/1/figures/11').set(customer);

  assert.equal(list.status, 403);
  assert.equal(create.status, 403);
  assert.equal(figureCreate.status, 403);
  assert.equal(seriesUpdate.status, 403);
  assert.equal(figureUpdate.status, 403);
  assert.equal(seriesDelete.status, 403);
  assert.equal(figureDelete.status, 403);
  assert.equal(state.state.series[0].boxImageUrl, '/boxes/1.png');
  assert.equal(state.state.figures[0].imageUrl, '/figures/11.png');
});

test('ADMIN can create, filter and update series including hidden status', async () => {
  const state = makeBlindboxApp({
    categories: [
      { categoryId: 10n, categoryName: 'Blind Box', slug: 'demo-blind-box', status: 'ACTIVE' }
    ]
  });
  const admin = auth(state.tokenFor(2));
  const payload = {
    seriesName: 'Summer Mascots',
    slug: 'summer-mascots',
    subtitle: 'Summer edition',
    description: 'Limited series',
    boxImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/blind-box/summer.png',
    randomPrice: '12000.00',
    fullSetPrice: '50000.00',
    randomStock: 30,
    fullSetStock: 5,
    secretRate: '10.00'
  };
  const created = await request(state.app)
    .post('/api/v1/blind-boxes').set(admin).send(payload);
  const list = await request(state.app)
    .get('/api/v1/blind-boxes/admin?q=summer&status=ACTIVE').set(admin);
  const updated = await request(state.app)
    .patch(`/api/v1/blind-boxes/${created.body.series.id}`)
    .set(admin)
    .send({
      boxImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/blind-box/summer-updated.webp',
      status: 'hidden',
      secretRate: '12.50'
    });

  assert.equal(created.status, 201);
  assert.equal(created.body.series.seriesName, 'Summer Mascots');
  assert.equal(created.body.series.categoryId, '10');
  assert.equal(
    created.body.series.boxImageUrl,
    'https://res.cloudinary.com/demo/image/upload/v1/blind-box/summer.png'
  );
  assert.equal(created.body.series.secretRate, '10.00');
  assert.equal(list.status, 200);
  assert.equal(list.body.total, 1);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.series.status, 'HIDDEN');
  assert.equal(
    updated.body.series.boxImageUrl,
    'https://res.cloudinary.com/demo/image/upload/v1/blind-box/summer-updated.webp'
  );
  assert.equal(updated.body.series.secretRate, '12.50');
  const noLongerPublic = await request(state.app)
    .get(`/api/v1/blind-boxes/${created.body.series.id}`);
  assert.equal(noLongerPublic.status, 404);
});

test('ADMIN manages figures within their series and figure status/secret visibility', async () => {
  const state = makeBlindboxApp();
  const admin = auth(state.tokenFor(2));
  const create = await request(state.app)
    .post('/api/v1/blind-boxes/1/figures')
    .set(admin)
    .send({
      figureName: 'Summer Bunny',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/blind-box/bunny.png',
      selectPrice: '15000.00',
      selectStock: 12,
      isSecret: true,
      displayOrder: 1
    });
  const updated = await request(state.app)
    .patch(`/api/v1/blind-boxes/1/figures/${create.body.figure.id}`)
    .set(admin)
    .send({
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/blind-box/bunny-updated.webp',
      isSecret: true,
      selectPrice: '20000.00'
    });
  const publicFigures = await request(state.app).get('/api/v1/blind-boxes/1/figures');
  const adminFigures = await request(state.app)
    .get('/api/v1/blind-boxes/admin/1/figures').set(admin);
  const wrongParent = await request(state.app)
    .patch(`/api/v1/blind-boxes/2/figures/${create.body.figure.id}`)
    .set(admin)
    .send({ status: 'INACTIVE' });

  assert.equal(create.status, 201);
  assert.equal(
    create.body.figure.imageUrl,
    'https://res.cloudinary.com/demo/image/upload/v1/blind-box/bunny.png'
  );
  assert.equal(updated.status, 200);
  assert.equal(
    updated.body.figure.imageUrl,
    'https://res.cloudinary.com/demo/image/upload/v1/blind-box/bunny-updated.webp'
  );
  assert.equal(updated.body.figure.isSecret, true);
  assert.equal(create.body.figure.selectPrice, '0.00');
  assert.equal(updated.body.figure.selectPrice, '0.00');
  const publicSecret = publicFigures.body.figures.find(figure => figure.id === create.body.figure.id);
  assert.equal(publicSecret.figureName, 'Secret Edition');
  assert.equal(publicSecret.selectPrice, null);
  assert.match(publicSecret.imageUrl, /blind-box\/ae048fc4-/);
  assert.equal(adminFigures.status, 200);
  assert.equal(adminFigures.body.figures.some(figure => figure.id === create.body.figure.id), true);
  assert.equal(wrongParent.status, 404);
});

test('ADMIN reads the Backend series detail and manages figures under that series', async () => {
  const state = makeBlindboxApp();
  const admin = auth(state.tokenFor(2));
  const detail = await request(state.app)
    .get('/api/v1/blind-boxes/admin/1')
    .set(admin);
  const created = await request(state.app)
    .post('/api/v1/blind-boxes/1/figures')
    .set(admin)
    .send({
      figureName: 'Admin Detail Figure',
      selectPrice: '15000.00',
      selectStock: 4
    });
  const updated = await request(state.app)
    .patch(`/api/v1/blind-boxes/1/figures/${created.body.figure.id}`)
    .set(admin)
    .send({ status: 'HIDDEN' });
  const deleted = await request(state.app)
    .delete(`/api/v1/blind-boxes/1/figures/${created.body.figure.id}`)
    .set(admin);

  assert.equal(detail.status, 200);
  assert.equal(detail.body.series.id, '1');
  assert.equal(detail.body.figures.length, 4);
  assert.ok(detail.body.figures.every(figure => figure.seriesId === '1'));
  assert.equal(created.status, 201);
  assert.equal(created.body.figure.seriesId, '1');
  assert.equal(updated.status, 200);
  assert.equal(updated.body.figure.status, 'HIDDEN');
  assert.equal(deleted.status, 200);
});

test('rejects invalid secret rates, prices, stocks, IDs and unknown categories', async () => {
  const state = makeBlindboxApp();
  const admin = auth(state.tokenFor(2));
  const badRate = await request(state.app)
    .post('/api/v1/blind-boxes').set(admin)
    .send({
      seriesName: 'Bad rate',
      slug: 'bad-rate',
      randomPrice: '100',
      fullSetPrice: '500',
      secretRate: '100.01'
    });
  const badStock = await request(state.app)
    .post('/api/v1/blind-boxes').set(admin)
    .send({
      seriesName: 'Bad stock',
      slug: 'bad-stock',
      randomPrice: '-1',
      fullSetPrice: '500',
      randomStock: -1
    });
  const badCategory = await request(state.app)
    .post('/api/v1/blind-boxes').set(admin)
    .send({
      categoryId: '999',
      seriesName: 'Bad category',
      slug: 'bad-category',
      randomPrice: '100',
      fullSetPrice: '500'
    });
  const badPath = await request(state.app)
    .get('/api/v1/blind-boxes/0');
  const badSeriesImage = await request(state.app)
    .post('/api/v1/blind-boxes').set(admin)
    .send({
      seriesName: 'Bad image',
      slug: 'bad-image',
      boxImageUrl: 'javascript:alert(1)',
      randomPrice: '100',
      fullSetPrice: '500'
    });
  const badFigureImage = await request(state.app)
    .post('/api/v1/blind-boxes/1/figures').set(admin)
    .send({
      figureName: 'Bad image',
      imageUrl: 'ftp://example.com/figure.png'
    });

  assert.equal(badRate.status, 400);
  assert.equal(badStock.status, 400);
  assert.equal(badCategory.status, 400);
  assert.equal(badPath.status, 400);
  assert.equal(badSeriesImage.status, 400);
  assert.equal(badFigureImage.status, 400);
});

test('prevents deleting series or figures referenced by carts or orders', async () => {
  const state = makeBlindboxApp({
    cartFigureIds: [11n],
    orderSeriesIds: [1n]
  });
  const admin = auth(state.tokenFor(2));
  const deleteFigure = await request(state.app)
    .delete('/api/v1/blind-boxes/1/figures/11').set(admin);
  const deleteSeries = await request(state.app)
    .delete('/api/v1/blind-boxes/1').set(admin);

  assert.equal(deleteFigure.status, 409);
  assert.equal(deleteSeries.status, 409);
  assert.equal(state.state.series.length, 2);
  assert.equal(state.state.figures.length, 5);

  const allocated = makeBlindboxApp({ fullSetAllocationFigureIds: [11n] });
  const deleteAllocatedFigure = await request(allocated.app)
    .delete('/api/v1/blind-boxes/1/figures/11').set(admin);
  const deleteAllocatedSeries = await request(allocated.app)
    .delete('/api/v1/blind-boxes/1').set(admin);
  assert.equal(deleteAllocatedFigure.status, 409);
  assert.equal(deleteAllocatedSeries.status, 409);
});

test('deletes unused figures and series atomically', async () => {
  const state = makeBlindboxApp({
    series: [makeSeries(1)],
    figures: [makeFigure(11, 1), makeFigure(12, 1)]
  });
  const admin = auth(state.tokenFor(2));
  const deleteFigure = await request(state.app)
    .delete('/api/v1/blind-boxes/1/figures/11').set(admin);
  const deleteSeries = await request(state.app)
    .delete('/api/v1/blind-boxes/1').set(admin);

  assert.equal(deleteFigure.status, 200);
  assert.equal(deleteSeries.status, 200);
  assert.equal(state.state.series.length, 0);
  assert.equal(state.state.figures.length, 0);
});
