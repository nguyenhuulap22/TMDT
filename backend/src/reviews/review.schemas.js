import { z } from 'zod';

const bigintId = label => z.string()
  .regex(/^[1-9]\d*$/, `${label} must be a positive integer`)
  .refine(value => !/^[1-9]\d*$/.test(value)
    || BigInt(value) <= 9223372036854775807n, {
    message: `${label} is out of range`
  })
  .transform(value => BigInt(value));

const reviewStatus = z.enum(['PENDING', 'APPROVED', 'REJECTED']);

export const createReviewSchema = z.object({
  orderItemId: bigintId('Order item ID'),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(10000).nullable().optional()
}).strict();

export const updateReviewSchema = z.object({
  rating: z.number().int().min(1).max(5).optional(),
  comment: z.string().trim().max(10000).nullable().optional()
}).strict().refine(value => Object.keys(value).length > 0, {
  message: 'Provide a rating or comment to update'
});

export const moderateReviewSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  reason: z.string().trim().min(1).max(500).optional()
}).strict().refine(value => value.status !== 'REJECTED' || Boolean(value.reason), {
  message: 'A rejection reason is required',
  path: ['reason']
});

const listFields = {
  status: reviewStatus.optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['createdAt', 'rating']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
};

export const customerReviewListSchema = z.object(listFields).strict();
export const adminReviewListSchema = z.object({
  ...listFields,
  q: z.string().trim().min(1).max(150).optional(),
  productId: bigintId('Product ID').optional()
}).strict();
export const publicReviewListSchema = z.object({
  page: listFields.page,
  limit: listFields.limit,
  sortBy: listFields.sortBy,
  sortOrder: listFields.sortOrder
}).strict();

function validateId(request, response, next, param, label, property) {
  const result = bigintId(label).safeParse(request.params[param]);
  if (!result.success) {
    response.status(400).json({
      error: `Invalid ${label.toLowerCase()}`,
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }
  request[property] = result.data;
  next();
}

export function validateReviewId(request, response, next) {
  validateId(request, response, next, 'id', 'Review ID', 'reviewId');
}

export function validateReviewProductId(request, response, next) {
  validateId(request, response, next, 'productId', 'Product ID', 'reviewProductId');
}

export function validateReviewSeriesId(request, response, next) {
  validateId(request, response, next, 'seriesId', 'Blind box series ID', 'reviewSeriesId');
}

function validateList(schema, property) {
  return (request, response, next) => {
    const result = schema.safeParse(request.query);
    if (!result.success) {
      response.status(400).json({
        error: 'Invalid review query',
        details: result.error.issues.map(issue => ({
          field: issue.path.join('.'),
          message: issue.message
        }))
      });
      return;
    }
    request[property] = result.data;
    next();
  };
}

export const validateCustomerReviewQuery = validateList(
  customerReviewListSchema,
  'customerReviewQuery'
);
export const validateAdminReviewQuery = validateList(
  adminReviewListSchema,
  'adminReviewQuery'
);
export const validatePublicReviewQuery = validateList(
  publicReviewListSchema,
  'publicReviewQuery'
);
