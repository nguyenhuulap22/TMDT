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

const orderStatus = z.enum([
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPING',
  'DELIVERED',
  'CANCELLED'
]);

export const createOrderSchema = z.object({
  addressId: bigintId('Address ID'),
  paymentMethod: z.enum(['COD', 'BANK_TRANSFER', 'ONLINE']),
  idempotencyKey: z.string().trim().min(8).max(100),
  buyNowBlindBox: z.object({
    seriesId: bigintId('Blind box series ID'),
    blindboxMode: z.enum(['RANDOM', 'SELECT', 'FULL_SET']),
    figureId: bigintId('Blind box figure ID').optional(),
    quantity: z.number().int().min(1).max(10000)
  }).strict().superRefine((value, context) => {
    if (value.blindboxMode === 'SELECT' && value.figureId === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['figureId'],
        message: 'figureId is required for Select Box'
      });
    }
    if (value.blindboxMode !== 'SELECT' && value.figureId !== undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['figureId'],
        message: 'figureId is only allowed for Select Box'
      });
    }
  }).optional(),
  couponCode: z.string().trim().min(1).max(50)
    .transform(value => value.toUpperCase())
    .optional(),
  customerNote: z.string().trim().max(5000).nullable().optional()
}).strict();

export const cancelOrderSchema = z.preprocess(
  value => value ?? {},
  z.object({
    reason: z.string().trim().min(1).max(2000).optional()
  }).strict()
);

export const adminOrderStatusSchema = z.object({
  status: orderStatus,
  note: z.string().trim().min(1).max(2000).optional()
}).strict();

const listFields = {
  q: z.string().trim().min(1).max(100).optional(),
  status: orderStatus.optional(),
  paymentMethod: z.enum(['COD', 'BANK_TRANSFER', 'ONLINE']).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['createdAt', 'finalAmount', 'orderCode']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
};

export const customerOrderListSchema = z.object({
  status: listFields.status,
  page: listFields.page,
  limit: listFields.limit,
  sortBy: listFields.sortBy,
  sortOrder: listFields.sortOrder
}).strict();

export const adminOrderListSchema = z.object(listFields).strict();

function validateId(request, response, next) {
  const result = bigintId('Order ID').safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid order ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.orderId = result.data;
  next();
}

function validateListQuery(schema, property) {
  return (request, response, next) => {
    const result = schema.safeParse(request.query);
    if (!result.success) {
      response.status(400).json({
        error: 'Invalid order query',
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

export const validateOrderId = validateId;
export const validateCustomerOrderQuery = validateListQuery(
  customerOrderListSchema,
  'orderQuery'
);
export const validateAdminOrderQuery = validateListQuery(
  adminOrderListSchema,
  'adminOrderQuery'
);
