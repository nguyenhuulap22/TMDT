import { HttpError } from '../utils/http-error.js';

const reviewInclude = {
  product: {
    select: { productId: true, productName: true, slug: true }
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
    product: {
      id: review.product.productId.toString(),
      name: review.product.productName,
      slug: review.product.slug
    },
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
      variantId: { not: null },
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
        select: {
          productId: true,
          product: { select: { productId: true } }
        }
      }
    }
  });

  if (!orderItem?.variant?.product) {
    throw new HttpError(
      409,
      'A delivered order item for an owned product variant is required to review'
    );
  }

  try {
    const now = new Date();
    const review = await prisma.review.create({
      data: {
        userId,
        productId: orderItem.variant.product.productId,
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

  const query = request.publicReviewQuery;
  const where = {
    productId: request.reviewProductId,
    status: 'APPROVED'
  };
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

export async function moderateReview(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { status, reason } = request.validatedBody;
  const updatedAt = new Date();
  const updated = await prisma.review.updateMany({
    where: { reviewId: request.reviewId, status: 'PENDING' },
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
