import { HttpError } from '../utils/http-error.js';

const reviewInclude = {
  product: {
    select: { productId: true, productName: true, slug: true }
  },
  series: {
    select: { seriesId: true, seriesName: true, slug: true }
  },
  orderItem: {
    select: { orderItemId: true, itemNameSnapshot: true }
  },
  user: {
    select: { userId: true, username: true, fullName: true }
  }
};

function mapReview(review, { publicView = false } = {}) {
  const mapped = {
    id: review.reviewId.toString(),
    product: review.product ? {
      id: review.product.productId.toString(),
      name: review.product.productName,
      slug: review.product.slug
    } : null,
    series: review.series ? {
      id: review.series.seriesId.toString(),
      name: review.series.seriesName,
      slug: review.series.slug
    } : null,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString()
  };

  if (!publicView) {
    mapped.orderItem = {
      id: review.orderItem.orderItemId.toString(),
      name: review.orderItem.itemNameSnapshot
    };
    mapped.status = review.status;
    mapped.customer = {
      id: review.user.userId.toString(),
      username: review.user.username,
      name: review.user.fullName
    };
    mapped.moderationReason = review.moderationReason ?? null;
  }

  return mapped;
}

function pagination(query) {
  return {
    skip: (query.page - 1) * query.limit,
    take: query.limit,
    orderBy: [
      { [query.sortBy]: query.sortOrder },
      { reviewId: query.sortOrder }
    ]
  };
}

function paginatedResponse(reviews, total, query) {
  return {
    reviews: reviews,
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  };
}

export async function createCustomerReview(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { orderItemId, rating, comment } = request.validatedBody;
  const { userId } = request.user;
  const orderItem = await prisma.orderItem.findFirst({
    where: {
      orderItemId,
      order: {
        is: {
          userId,
          orderStatus: 'DELIVERED',
          paymentStatus: { not: 'REFUNDED' }
        }
      }
    },
    select: {
      orderItemId: true,
      variantId: true,
      variant: {
        select: { product: { select: { productId: true } } }
      },
      series: { select: { seriesId: true } }
    }
  });

  const productId = orderItem?.variant?.product?.productId ?? null;
  const seriesId = orderItem?.series?.seriesId ?? null;
  if (!productId && !seriesId) {
    throw new HttpError(
      409,
      'A delivered product or blind box from an owned order is required to review'
    );
  }

  try {
    const now = new Date();
    const review = await prisma.review.create({
      data: {
        userId,
        ...(productId ? { productId } : { seriesId }),
        orderItemId: orderItem.orderItemId,
        rating,
        comment: comment ?? null,
        status: 'PENDING',
        createdAt: now,
        updatedAt: now
      },
      include: reviewInclude
    });
    response.status(201).json({ review: mapReview(review) });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new HttpError(409, 'This order item has already been reviewed');
    }
    if (error?.code === 'P2003') {
      throw new HttpError(409, 'Order item or product is no longer available');
    }
    throw error;
  }
}

export async function listEligibleOrderItems(request, response) {
  const items = await request.app.locals.prismaClient.orderItem.findMany({
    where: {
      order: {
        is: {
          userId: request.user.userId,
          orderStatus: 'DELIVERED',
          paymentStatus: { not: 'REFUNDED' }
        }
      },
      OR: [
        { variantId: { not: null } },
        { seriesId: { not: null } }
      ]
    },
    select: {
      orderItemId: true,
      itemNameSnapshot: true,
      imageUrlSnapshot: true,
      variant: { select: { product: { select: { productId: true } } } },
      series: { select: { seriesId: true, seriesName: true, slug: true } },
      order: {
        select: {
          orderCode: true,
          updatedAt: true,
          shipment: { select: { deliveredAt: true } },
          statusHistory: {
            where: { newStatus: 'DELIVERED' },
            select: { createdAt: true },
            orderBy: { createdAt: 'desc' },
            take: 1
          }
        }
      }
    },
    orderBy: { orderItemId: 'desc' }
  });
  response.status(200).json({
    items: items.flatMap(item => {
      const product = item.variant?.product;
      const series = item.series;
      if (!product && !series) return [];
      const deliveredAt = item.order.shipment?.deliveredAt
        || item.order.statusHistory[0]?.createdAt
        || item.order.updatedAt;
      return [{
        id: item.orderItemId.toString(),
        name: item.itemNameSnapshot,
        imageUrl: item.imageUrlSnapshot,
        orderCode: item.order.orderCode,
        deliveredAt: deliveredAt instanceof Date ? deliveredAt.toISOString() : deliveredAt,
        ...(product ? { productId: product.productId.toString() } : {}),
        ...(series ? {
          seriesId: series.seriesId.toString(),
          seriesName: series.seriesName,
          seriesSlug: series.slug
        } : {})
      }];
    })
  });
}

export async function listCustomerReviews(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.customerReviewQuery;
  const where = {
    userId: request.user.userId,
    ...(query.status ? { status: query.status } : {})
  };
  const [total, reviews] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      include: reviewInclude,
      ...pagination(query)
    })
  ]);
  response.status(200).json(paginatedResponse(
    reviews.map(review => mapReview(review)),
    total,
    query
  ));
}

export async function getCustomerReview(request, response) {
  const review = await request.app.locals.prismaClient.review.findFirst({
    where: { reviewId: request.reviewId, userId: request.user.userId },
    include: reviewInclude
  });
  if (!review) throw new HttpError(404, 'Review not found');
  response.status(200).json({ review: mapReview(review) });
}

export async function updateCustomerReview(request, response) {
  const prisma = request.app.locals.prismaClient;
  const existing = await prisma.review.findFirst({
    where: { reviewId: request.reviewId, userId: request.user.userId },
    select: { reviewId: true, status: true }
  });
  if (!existing) throw new HttpError(404, 'Review not found');
  if (!['PENDING', 'REJECTED'].includes(existing.status)) {
    throw new HttpError(409, 'Approved reviews cannot be edited');
  }

  const updated = await prisma.review.updateMany({
    where: {
      reviewId: request.reviewId,
      userId: request.user.userId,
      status: existing.status
    },
    data: {
      ...request.validatedBody,
      status: 'PENDING',
      moderationReason: null,
      updatedAt: new Date()
    }
  });
  if (updated.count !== 1) {
    throw new HttpError(409, 'Review changed while being edited; reload and try again');
  }
  const review = await prisma.review.findUnique({
    where: { reviewId: request.reviewId },
    include: reviewInclude
  });
  response.status(200).json({ review: mapReview(review) });
}

export async function listPublicProductReviews(request, response) {
  const prisma = request.app.locals.prismaClient;
  const product = await prisma.product.findUnique({
    where: { productId: request.reviewProductId },
    select: { productId: true }
  });
  if (!product) throw new HttpError(404, 'Product not found');

  await listPublicReviews(
    prisma,
    { productId: request.reviewProductId, status: 'APPROVED' },
    request.publicReviewQuery,
    response
  );
}

export async function listPublicBlindBoxReviews(request, response) {
  const prisma = request.app.locals.prismaClient;
  const series = await prisma.blindboxSeries.findUnique({
    where: { seriesId: request.reviewSeriesId },
    select: { seriesId: true }
  });
  if (!series) throw new HttpError(404, 'Blind box collection not found');
  await listPublicReviews(
    prisma,
    { seriesId: request.reviewSeriesId, status: 'APPROVED' },
    request.publicReviewQuery,
    response
  );
}

async function listPublicReviews(prisma, where, query, response) {
  const [total, reviews, aggregate, ratingGroups] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      include: reviewInclude,
      ...pagination(query)
    }),
    prisma.review.aggregate({ where, _avg: { rating: true } }),
    prisma.review.groupBy({
      by: ['rating'],
      where,
      _count: { reviewId: true }
    })
  ]);
  const ratingCounts = Object.fromEntries([1, 2, 3, 4, 5].map(rating => [
    rating,
    ratingGroups.find(group => group.rating === rating)?._count.reviewId ?? 0
  ]));
  response.status(200).json({
    ...paginatedResponse(
      reviews.map(review => mapReview(review, { publicView: true })),
      total,
      query
    ),
    summary: {
      count: total,
      averageRating: aggregate._avg.rating ?? 0,
      ratingCounts
    }
  });
}

export async function listAdminReviews(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.adminReviewQuery;
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.productId ? { productId: query.productId } : {}),
    ...(query.q
      ? {
          OR: [
            { product: { is: { productName: { contains: query.q } } } },
            { series: { is: { seriesName: { contains: query.q } } } },
            { comment: { contains: query.q } },
            { user: { is: { username: { contains: query.q } } } },
            { user: { is: { fullName: { contains: query.q } } } }
          ]
        }
      : {})
  };
  const [total, reviews] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      include: reviewInclude,
      ...pagination(query)
    })
  ]);
  response.status(200).json(paginatedResponse(
    reviews.map(review => mapReview(review)),
    total,
    query
  ));
}

export async function getAdminReview(request, response) {
  const review = await request.app.locals.prismaClient.review.findUnique({
    where: { reviewId: request.reviewId },
    include: reviewInclude
  });
  if (!review) throw new HttpError(404, 'Review not found');
  response.status(200).json({ review: mapReview(review) });
}

export async function deleteCustomerReview(request, response) {
  const prisma = request.app.locals.prismaClient;
  const existing = await prisma.review.findFirst({
    where: {
      reviewId: request.reviewId,
      userId: request.user.userId
    },
    select: { reviewId: true }
  });
  if (!existing) throw new HttpError(404, 'Review not found');

  try {
    await prisma.review.delete({
      where: { reviewId: request.reviewId }
    });
  } catch (error) {
    if (error?.code === 'P2025') throw new HttpError(404, 'Review not found');
    throw error;
  }
  response.status(200).json({ message: 'Review deleted successfully' });
}

export async function moderateReview(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { status, reason } = request.validatedBody;
  const updatedAt = new Date();
  const existing = await prisma.review.findUnique({
    where: { reviewId: request.reviewId },
    select: { reviewId: true, status: true }
  });
  if (!existing) throw new HttpError(404, 'Review not found');
  if (status === 'APPROVED' && existing.status !== 'PENDING' && existing.status !== 'REJECTED') {
    throw new HttpError(409, 'Review has already been moderated');
  }
  if (status === 'REJECTED' && existing.status !== 'PENDING' && existing.status !== 'APPROVED') {
    throw new HttpError(409, 'Review has already been moderated');
  }
  const updated = await prisma.review.updateMany({
    where: {
      reviewId: request.reviewId,
      status: existing.status
    },
    data: {
      status,
      moderationReason: status === 'REJECTED' ? reason : null,
      updatedAt
    }
  });
  if (updated.count !== 1) {
    const exists = await prisma.review.findUnique({
      where: { reviewId: request.reviewId },
      select: { reviewId: true }
    });
    if (!exists) throw new HttpError(404, 'Review not found');
    throw new HttpError(409, 'Review has already been moderated');
  }
  const review = await prisma.review.findUnique({
    where: { reviewId: request.reviewId },
    include: reviewInclude
  });
  response.status(200).json({ review: mapReview(review) });
}
