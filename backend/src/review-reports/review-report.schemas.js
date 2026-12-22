import { z } from 'zod';

const bigintId = label => z.string()
  .regex(/^[1-9]\d*$/, `${label} must be a positive integer`)
  .refine(value => !/^[1-9]\d*$/.test(value)
    || BigInt(value) <= 9223372036854775807n, {
    message: `${label} is out of range`
  })
  .transform(value => BigInt(value));

export const createReviewReportSchema = z.object({
  reviewId: bigintId('Review ID'),
  reason: z.string().trim().min(1).max(100),
  details: z.string().trim().max(255).optional()
}).strict().transform(value => ({
  reviewId: value.reviewId,
  reason: value.details
    ? `${value.reason}: ${value.details}`
    : value.reason
}));

export const reviewReportDecisionSchema = z.object({
  status: z.enum(['ACCEPTED', 'REJECTED'])
}).strict();

const paginationFields = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
};

export const customerReviewReportListSchema = z.object(paginationFields).strict();
export const adminReviewReportListSchema = z.object({
  ...paginationFields,
  status: z.enum(['PENDING', 'ACCEPTED', 'REJECTED']).optional()
}).strict();

function validateId(request, response, next) {
  const result = bigintId('Review report ID').safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid review report ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }
  request.reviewReportId = result.data;
  next();
}

function validateList(schema, property) {
  return (request, response, next) => {
    const result = schema.safeParse(request.query);
    if (!result.success) {
      response.status(400).json({
        error: 'Invalid review report query',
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

export const validateReviewReportId = validateId;
export const validateCustomerReviewReportQuery = validateList(
  customerReviewReportListSchema,
  'customerReviewReportQuery'
);
export const validateAdminReviewReportQuery = validateList(
  adminReviewReportListSchema,
  'adminReviewReportQuery'
);
