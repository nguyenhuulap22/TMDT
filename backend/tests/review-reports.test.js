import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'review-reports-test-secret-long-enough-for-hs256';

function makeReport(id, overrides = {}) {
  return {
    reportId: BigInt(id),
    reviewId: BigInt(overrides.reviewId ?? 101),
    userId: BigInt(overrides.userId ?? 1),
    reason: overrides.reason ?? 'This review is inappropriate',
    status: overrides.status ?? 'PENDING',
    createdAt: overrides.createdAt ?? new Date('2026-01-01T00:00:00.000Z'),
    processedAt: overrides.processedAt ?? null,
    processedBy: overrides.processedBy ?? null
  };
}

function makeReviewReportsApp({
  reviewRows = [],
  reportRows = [],
  failReviewUpdate = false
} = {}) {
  const users = [
    { userId: 1n, status: 'ACTIVE', role: 'CUSTOMER', username: 'customer-one' },
    { userId: 2n, status: 'ACTIVE', role: 'CUSTOMER', username: 'customer-two' },
    { userId: 3n, status: 'ACTIVE', role: 'ADMIN', username: 'admin-one' }
  ];
  const product = {
    productId: 10n,
    productName: 'Plush Mascot',
    slug: 'plush-mascot'
  };
  const series = {
    seriesId: 1n,
    seriesName: 'Dreamy Night',
    slug: 'dreamy-night'
  };
  const state = {
    reviews: reviewRows.map(row => ({ ...row })),
    reports: reportRows.map(row => ({ ...row }))
  };

  function hydrateReport(report, source = state) {
    if (!report) return null;
    const review = source.reviews.find(row => row.reviewId === report.reviewId);
    const user = users.find(row => row.userId === report.userId);
    const processedByUser = users.find(row => row.userId === report.processedBy) ?? null;
    return {
      ...report,
      review: {
        ...review,
        product: review.product === null ? null : product,
        series: review.series ?? null
      },
      user: { userId: user.userId, username: user.username },
      processedByUser: processedByUser
        ? { userId: processedByUser.userId, username: processedByUser.username }
        : null
    };
  }

  function matchesReport(report, where = {}) {
    return (where.reportId === undefined || report.reportId === where.reportId)
      && (where.reviewId === undefined || report.reviewId === where.reviewId)
      && (where.userId === undefined || report.userId === where.userId)
      && (where.status === undefined || report.status === where.status);
  }

  function makeClient(source) {
    return {
      user: {
        async findUnique({ where }) {
          return users.find(user => user.userId === where.userId) ?? null;
        }
      },
      review: {
        async findUnique({ where, select }) {
          const review = source.reviews.find(row => row.reviewId === where.reviewId);
          if (!review) return null;
          return select
            ? Object.fromEntries(Object.keys(select)
              .filter(key => select[key])
              .map(key => [key, review[key]]))
            : review;
        },
        async update({ where, data }) {
          if (failReviewUpdate) throw new Error('Review update failed');
          const review = source.reviews.find(row => row.reviewId === where.reviewId);
          if (!review) {
            const error = new Error('Review not found');
            error.code = 'P2025';
            throw error;
          }
          Object.assign(review, data);
          return review;
        }
      },
      reviewReport: {
        async create({ data }) {
          if (source.reports.some(report => (
            report.reviewId === data.reviewId && report.userId === data.userId
          ))) {
            const error = new Error('Unique constraint');
            error.code = 'P2002';
            throw error;
          }
          if (!source.reviews.some(review => review.reviewId === data.reviewId)) {
            const error = new Error('Foreign key constraint');
            error.code = 'P2003';
            throw error;
          }
          const report = {
            reportId: BigInt(source.reports.length + 1),
            processedAt: null,
            processedBy: null,
            ...data
          };
          source.reports.push(report);
          return hydrateReport(report, source);
        },
        async count({ where }) {
          return source.reports.filter(report => matchesReport(report, where)).length;
        },
        async findMany({ where, orderBy, skip = 0, take = source.reports.length }) {
          const rows = source.reports.filter(report => matchesReport(report, where));
          const [field, direction] = Object.entries(orderBy[0])[0];
          rows.sort((left, right) => {
            if (left[field] === right[field]) return 0;
            const comparison = left[field] < right[field] ? -1 : 1;
            return direction === 'desc' ? -comparison : comparison;
          });
          return rows.slice(skip, skip + take).map(report => hydrateReport(report, source));
        },
        async findUnique({ where, select }) {
          const report = source.reports.find(row => row.reportId === where.reportId);
          if (!report) return null;
          if (select) {
            return Object.fromEntries(Object.keys(select)
              .filter(key => select[key])
              .map(key => [key, report[key]]));
          }
          return hydrateReport(report, source);
        },
        async updateMany({ where, data }) {
          const report = source.reports.find(row => matchesReport(row, where));
          if (!report) return { count: 0 };
          Object.assign(report, data);
          return { count: 1 };
        }
      }
    };
  }

  const prismaClient = {
    ...makeClient(state),
    async $transaction(callback) {
      const workingState = structuredClone(state);
      const result = await callback(makeClient(workingState));
      state.reviews = workingState.reviews;
      state.reports = workingState.reports;
      return result;
    }
  };
  const app = createApp({ prismaClient, jwtSecret });
  const tokenFor = userId => jwt.sign(
    { sub: String(userId) },
    jwtSecret,
    { expiresIn: '1h' }
  );
  return { app, tokenFor, state };
}

test('creates a PENDING report for an APPROVED review using the JWT user', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [{
      reviewId: 101n,
      status: 'APPROVED',
      rating: 1,
      comment: 'Bad review',
      updatedAt: new Date('2026-01-01T00:00:00.000Z')
    }]
  });
  const response = await request(state.app)
    .post('/api/v1/review-reports')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`)
    .send({ reviewId: '101', reason: 'Contains abusive language' });

  assert.equal(response.status, 201);
  assert.equal(response.body.report.status, 'PENDING');
  assert.equal(response.body.report.review.id, '101');
  assert.equal(state.state.reports.length, 1);
  assert.equal(state.state.reports[0].userId, 1n);
  assert.equal(state.state.reports[0].processedBy, null);
});

test('reports for Blind Box reviews keep the collection subject without exposing order allocations', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [{
      reviewId: 101n,
      product: null,
      series: { seriesId: 1n, seriesName: 'Dreamy Night', slug: 'dreamy-night' },
      status: 'APPROVED',
      rating: 4,
      comment: 'Good collection'
    }]
  });
  const response = await request(state.app)
    .post('/api/v1/review-reports')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`)
    .send({ reviewId: '101', reason: 'Misleading' });

  assert.equal(response.status, 201);
  assert.equal(response.body.report.review.product, null);
  assert.equal(response.body.report.review.series.name, 'Dreamy Night');
  assert.equal('orderItem' in response.body.report.review, false);
});

test('rejects duplicate reports, missing reviews, and reviews not APPROVED', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [
      { reviewId: 101n, status: 'APPROVED', rating: 5, comment: 'Good' },
      { reviewId: 102n, status: 'PENDING', rating: 4, comment: 'Waiting' }
    ],
    reportRows: [makeReport(1, { reviewId: 101, userId: 1 })]
  });
  const headers = { Authorization: `Bearer ${state.tokenFor(1)}` };
  const duplicate = await request(state.app)
    .post('/api/v1/review-reports')
    .set(headers)
    .send({ reviewId: '101', reason: 'Duplicate report' });
  const missing = await request(state.app)
    .post('/api/v1/review-reports')
    .set(headers)
    .send({ reviewId: '999', reason: 'Review missing' });
  const notApproved = await request(state.app)
    .post('/api/v1/review-reports')
    .set(headers)
    .send({ reviewId: '102', reason: 'Not approved' });

  assert.equal(duplicate.status, 409);
  assert.equal(missing.status, 404);
  assert.equal(notApproved.status, 409);
  assert.equal(state.state.reports.length, 1);
});

test('customers cannot report their own review', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [{
      reviewId: 101n,
      userId: 1n,
      status: 'APPROVED',
      rating: 5,
      comment: 'My review'
    }]
  });
  const response = await request(state.app)
    .post('/api/v1/review-reports')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`)
    .send({ reviewId: '101', reason: 'I want to report my review' });

  assert.equal(response.status, 409);
  assert.equal(state.state.reports.length, 0);
});

test('customers list only their own reports with pagination', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [
      { reviewId: 101n, status: 'APPROVED', rating: 1, comment: 'First' },
      { reviewId: 102n, status: 'REJECTED', rating: 2, comment: 'Second' }
    ],
    reportRows: [
      makeReport(1, { reviewId: 101, userId: 1, createdAt: new Date('2026-01-01') }),
      makeReport(2, { reviewId: 102, userId: 1, status: 'REJECTED', createdAt: new Date('2026-01-02') }),
      makeReport(3, { reviewId: 101, userId: 2, createdAt: new Date('2026-01-03') })
    ]
  });
  const response = await request(state.app)
    .get('/api/v1/review-reports/mine?page=2&limit=1')
    .set('Authorization', `Bearer ${state.tokenFor(1)}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.total, 2);
  assert.equal(response.body.page, 2);
  assert.equal(response.body.reports[0].id, '1');
});

test('ADMIN filters, paginates, and reads report details', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [{ reviewId: 101n, status: 'APPROVED', rating: 5, comment: 'Review' }],
    reportRows: [
      makeReport(1, { reviewId: 101, status: 'PENDING' }),
      makeReport(2, { reviewId: 101, userId: 2, status: 'ACCEPTED' })
    ]
  });
  const headers = { Authorization: `Bearer ${state.tokenFor(3)}` };
  const list = await request(state.app)
    .get('/api/v1/review-reports/admin?status=PENDING&page=1&limit=1')
    .set(headers);
  const detail = await request(state.app)
    .get('/api/v1/review-reports/admin/1')
    .set(headers);

  assert.equal(list.status, 200);
  assert.equal(list.body.total, 1);
  assert.equal(list.body.reports[0].id, '1');
  assert.equal(list.body.reports[0].reporter.username, 'customer-one');
  assert.equal(detail.status, 200);
  assert.equal(detail.body.report.id, '1');
});

test('ADMIN accepts a report atomically, rejects its review, and records processor fields', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [{
      reviewId: 101n,
      status: 'APPROVED',
      rating: 1,
      comment: 'Abusive',
      updatedAt: new Date('2026-01-01T00:00:00.000Z')
    }],
    reportRows: [makeReport(1, { reviewId: 101, userId: 1 })]
  });
  const response = await request(state.app)
    .patch('/api/v1/review-reports/admin/1/status')
    .set('Authorization', `Bearer ${state.tokenFor(3)}`)
    .send({ status: 'ACCEPTED' });
  const report = state.state.reports[0];
  const review = state.state.reviews[0];

  assert.equal(response.status, 200);
  assert.equal(response.body.report.status, 'ACCEPTED');
  assert.equal(report.status, 'ACCEPTED');
  assert.equal(report.processedBy, 3n);
  assert.ok(report.processedAt instanceof Date);
  assert.equal(review.status, 'REJECTED');
  assert.equal(review.moderationReason, 'Đánh giá bị ẩn sau khi báo cáo vi phạm được chấp nhận.');
});

test('ADMIN rejection records the decision without changing the review', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [{ reviewId: 101n, status: 'APPROVED', rating: 5, comment: 'Valid' }],
    reportRows: [makeReport(1, { reviewId: 101, userId: 1 })]
  });
  const response = await request(state.app)
    .patch('/api/v1/review-reports/admin/1/status')
    .set('Authorization', `Bearer ${state.tokenFor(3)}`)
    .send({ status: 'REJECTED' });

  assert.equal(response.status, 200);
  assert.equal(response.body.report.status, 'REJECTED');
  assert.equal(state.state.reports[0].processedBy, 3n);
  assert.equal(state.state.reviews[0].status, 'APPROVED');
});

test('only PENDING reports can be processed and CUSTOMER cannot use ADMIN APIs', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [{ reviewId: 101n, status: 'APPROVED', rating: 5, comment: 'Good' }],
    reportRows: [
      makeReport(1, { reviewId: 101, status: 'ACCEPTED', processedBy: 3, processedAt: new Date() }),
      makeReport(2, { reviewId: 101, userId: 2, status: 'PENDING' })
    ]
  });
  const adminHeaders = { Authorization: `Bearer ${state.tokenFor(3)}` };
  const customerHeaders = { Authorization: `Bearer ${state.tokenFor(1)}` };
  const repeated = await request(state.app)
    .patch('/api/v1/review-reports/admin/1/status')
    .set(adminHeaders)
    .send({ status: 'REJECTED' });
  const customerAdminList = await request(state.app)
    .get('/api/v1/review-reports/admin')
    .set(customerHeaders);
  const adminCustomerList = await request(state.app)
    .get('/api/v1/review-reports/mine')
    .set(adminHeaders);

  assert.equal(repeated.status, 409);
  assert.equal(customerAdminList.status, 403);
  assert.equal(adminCustomerList.status, 403);
  assert.equal(state.state.reports[0].status, 'ACCEPTED');
});

test('rolls back report processing if updating the Review fails', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [{ reviewId: 101n, status: 'APPROVED', rating: 1, comment: 'Abusive' }],
    reportRows: [makeReport(1, { reviewId: 101, userId: 1 })],
    failReviewUpdate: true
  });
  const response = await request(state.app)
    .patch('/api/v1/review-reports/admin/1/status')
    .set('Authorization', `Bearer ${state.tokenFor(3)}`)
    .send({ status: 'ACCEPTED' });

  assert.equal(response.status, 500);
  assert.equal(state.state.reports[0].status, 'PENDING');
  assert.equal(state.state.reports[0].processedAt, null);
  assert.equal(state.state.reports[0].processedBy, null);
  assert.equal(state.state.reviews[0].status, 'APPROVED');
});

test('requires authentication and rejects invalid input or client-supplied processor IDs', async () => {
  const state = makeReviewReportsApp({
    reviewRows: [{ reviewId: 101n, status: 'APPROVED', rating: 5, comment: 'Review' }]
  });
  const noToken = await request(state.app).get('/api/v1/review-reports/mine');
  const invalidToken = await request(state.app)
    .get('/api/v1/review-reports/mine')
    .set('Authorization', 'Bearer invalid-token');
  const customerHeaders = { Authorization: `Bearer ${state.tokenFor(1)}` };
  const invalidReason = await request(state.app)
    .post('/api/v1/review-reports')
    .set(customerHeaders)
    .send({ reviewId: '101', reason: '   ' });
  const spoofedProcessor = await request(state.app)
    .post('/api/v1/review-reports')
    .set(customerHeaders)
    .send({ reviewId: '101', reason: 'Reason', processedBy: '3' });
  const invalidQuery = await request(state.app)
    .get('/api/v1/review-reports/admin?status=UNKNOWN')
    .set('Authorization', `Bearer ${state.tokenFor(3)}`);
  const invalidDecision = await request(state.app)
    .patch('/api/v1/review-reports/admin/1/status')
    .set('Authorization', `Bearer ${state.tokenFor(3)}`)
    .send({ status: 'PENDING' });

  assert.equal(noToken.status, 401);
  assert.equal(invalidToken.status, 401);
  assert.equal(invalidReason.status, 400);
  assert.equal(spoofedProcessor.status, 400);
  assert.equal(invalidQuery.status, 400);
  assert.equal(invalidDecision.status, 400);
});
