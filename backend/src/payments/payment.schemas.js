import { z } from 'zod';

function bigintId(label) {
  return z.string()
    .regex(/^[1-9]\d*$/, `${label} must be a positive integer`)
    .refine(value => !/^[1-9]\d*$/.test(value)
      || BigInt(value) <= 9223372036854775807n, {
      message: `${label} is out of range`
    })
    .transform(value => BigInt(value));
}

const moneyAmount = z.string()
  .trim()
  .regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Amount must fit DECIMAL(12,2)')
  .transform(value => {
    const [whole, fraction = ''] = value.split('.');
    return `${whole}.${(fraction + '00').slice(0, 2)}`;
  });

const paymentResult = z.enum(['PAID', 'FAILED']);

export const bankTransferSubmissionSchema = z.object({
  transactionCode: z.string().trim().min(1).max(100),
  transferredAmount: moneyAmount
}).strict();

export const paymentReviewSchema = z.object({
  result: paymentResult,
  receivedAmount: moneyAmount.optional()
}).strict().superRefine((value, context) => {
  if (value.result === 'PAID' && value.receivedAmount === undefined) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['receivedAmount'],
      message: 'Received amount is required when confirming payment'
    });
  }
});

export const codCollectionSchema = z.object({
  receivedAmount: moneyAmount
}).strict();

export const adminPaymentListSchema = z.object({
  status: z.enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'CANCELLED']).optional(),
  method: z.enum(['COD', 'BANK_TRANSFER', 'ONLINE']).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
}).strict();

function validateId(request, response, next, parameter, property, label) {
  const result = bigintId(label).safeParse(request.params[parameter]);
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

export function validatePaymentId(request, response, next) {
  validateId(request, response, next, 'paymentId', 'paymentId', 'Payment ID');
}

export function validatePaymentOrderId(request, response, next) {
  validateId(request, response, next, 'orderId', 'paymentOrderId', 'Order ID');
}

export function validateAdminPaymentQuery(request, response, next) {
  const result = adminPaymentListSchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid payment query',
      details: result.error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
    return;
  }
  request.paymentQuery = result.data;
  next();
}
