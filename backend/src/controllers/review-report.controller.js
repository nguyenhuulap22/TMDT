import { HttpError } from '../utils/http-error.js';

const reviewReportInclude = {
  review: {
    select: {
      reviewId: true,
      status: true,
      rating: true,
      comment: true,
      product: {
        select: { productId: true, productName: true, slug: true }
      },
      series: {
        select: { seriesId: true, seriesName: true, slug: true }
      }
    }
  },
  user: {
    select: { userId: true, username: true }
  },
  processedByUser: {
    select: { userId: true, username: true }
  }
};

function mapReviewReport(report, { adminView = false } = {}) {
  const result = {
    id: report.reportId.toString(),
    review: {
      id: report.review.reviewId.toString(),
      status: report.review.status,
      rating: report.review.rating,
      comment: report.review.comment,
      product: report.review.product ? {
        id: report.review.product.productId.toString(),
        name: report.review.product.productName,
        slug: report.review.product.slug
      } : null,
      series: report.review.series ? {
        id: report.review.series.seriesId.toString(),
        name: report.review.series.seriesName,
        slug: report.review.series.slug
      } : null
    },
    reason: report.reason,
    status: report.status,
    createdAt: report.createdAt.toISOString(),
    processedAt: report.processedAt?.toISOString() ?? null
  };

  if (adminView) {
    result.reporter = {
      id: report.user.userId.toString(),
      username: report.user.username
    };
    result.processedBy = report.processedByUser
      ? {
          id: report.processedByUser.userId.toString(),
          username: report.processedByUser.username
        }
      : null;
  }

  return result;
}

function listOptions(query) {
  return {
    skip: (query.page - 1) * query.limit,
    take: query.limit,
    orderBy: [
      { createdAt: query.sortOrder },
      { reportId: query.sortOrder }
    ]
  };
}

function paginatedResponse(reports, total, query, options) {
  return {
    reports: reports.map(report => mapReviewReport(report, options)),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  };
}

export async function createCustomerReviewReport(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { reviewId, reason } = request.validatedBody;

  try {
    const report = await prisma.$transaction(async transaction => {
      const review = await transaction.review.findUnique({
        where: { reviewId },
        select: { reviewId: true, userId: true, status: true }
      });
      if (!review) throw new HttpError(404, 'Review not found');
      if (review.userId === request.user.userId) {
        throw new HttpError(409, 'You cannot report your own review');
      }
      if (review.status !== 'APPROVED') {
        throw new HttpError(409, 'Only approved reviews can be reported');
      }

      const now = new Date();
      return transaction.reviewReport.create({
        data: {
          reviewId,
          userId: request.user.userId,
          reason,
          status: 'PENDING',
          createdAt: now
        },
        include: reviewReportInclude
      });
    });
    response.status(201).json({ report: mapReviewReport(report) });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new HttpError(409, 'You have already reported this review');
    }
    if (error?.code === 'P2003') {
      throw new HttpError(404, 'Review not found');
    }
    throw error;
  }
}

export async function listCustomerReviewReports(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.customerReviewReportQuery;
  const where = { userId: request.user.userId };
  const [total, reports] = await Promise.all([
    prisma.reviewReport.count({ where }),
    prisma.reviewReport.findMany({
      where,
      include: reviewReportInclude,
      ...listOptions(query)
    })
  ]);
  response.status(200).json(paginatedResponse(reports, total, query));
}

export async function listAdminReviewReports(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.adminReviewReportQuery;
  const where = query.status ? { status: query.status } : {};
  const [total, reports] = await Promise.all([
    prisma.reviewReport.count({ where }),
    prisma.reviewReport.findMany({
      where,
      include: reviewReportInclude,
      ...listOptions(query)
    })
  ]);
  response.status(200).json(
    paginatedResponse(reports, total, query, { adminView: true })
  );
}

export async function getAdminReviewReport(request, response) {
  const report = await request.app.locals.prismaClient.reviewReport.findUnique({
    where: { reportId: request.reviewReportId },
    include: reviewReportInclude
  });
  if (!report) throw new HttpError(404, 'Review report not found');
  response.status(200).json({
    report: mapReviewReport(report, { adminView: true })
  });
}

export async function processAdminReviewReport(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { status } = request.validatedBody;
  const processedAt = new Date();

  const report = await prisma.$transaction(async transaction => {
    const existing = await transaction.reviewReport.findUnique({
      where: { reportId: request.reviewReportId },
      select: { reportId: true, reviewId: true, status: true }
    });
    if (!existing) throw new HttpError(404, 'Review report not found');
    if (existing.status !== 'PENDING') {
      throw new HttpError(409, 'Review report has already been processed');
    }

    const updated = await transaction.reviewReport.updateMany({
      where: {
        reportId: existing.reportId,
        status: 'PENDING'
      },
      data: {
        status,
        processedAt,
        processedBy: request.user.userId
      }
    });
    if (updated.count !== 1) {
      throw new HttpError(409, 'Review report has already been processed');
    }

    if (status === 'ACCEPTED') {
      await transaction.review.update({
        where: { reviewId: existing.reviewId },
        data: {
          status: 'REJECTED',
          moderationReason: 'Đánh giá bị ẩn sau khi báo cáo vi phạm được chấp nhận.',
          updatedAt: processedAt
        }
      });
    }

    return transaction.reviewReport.findUnique({
      where: { reportId: existing.reportId },
      include: reviewReportInclude
    });
  });

  response.status(200).json({
    report: mapReviewReport(report, { adminView: true })
  });
}
