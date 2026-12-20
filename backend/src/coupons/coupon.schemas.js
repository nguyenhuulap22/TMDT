import { z } from 'zod';

function bigintId(label) {
  return z.string()
    .regex(/^[1-9]\d*$/, `${label} must be a positive integer`)
    .refine(value => {
      if (!/^[1-9]\d*$/.test(value)) return true;
      return BigInt(value) <= 9223372036854775807n;
    }, {
      message: `${label} is out of range`
    })
    .transform(value => BigInt(value));
}

function decimalSchema({ positive = false, maxCents } = {}) {
  const stringValue = z.string()
    .trim()
    .regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Amount must fit DECIMAL(12,2)');
  const numberValue = z.number()
    .finite()
    .refine(value => value >= 0
      && value <= 9999999999.99
      && Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
    'Amount must fit DECIMAL(12,2)')
    .transform(value => value.toFixed(2));

  return z.union([stringValue, numberValue])
    .transform(value => {
      const [whole, fraction = ''] = value.split('.');
      return `${whole}.${(fraction + '00').slice(0, 2)}`;
    })
    .refine(value => {
      const [whole, fraction] = value.split('.');
      const cents = BigInt(whole) * 100n + BigInt(fraction);
      if (positive && cents === 0n) return false;
      return maxCents === undefined || cents <= maxCents;
    }, {
      message: positive ? 'Amount must be greater than zero' : 'Amount is out of range'
    });
}

const dateOnly = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')
  .refine(value => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'Date is invalid');

const scopeType = z.enum(['all', 'category', 'product']);
const couponType = z.enum(['percent', 'fixed']);

const adminFields = {
  id: z.string().optional(),
  usedCount: z.coerce.number().int().min(0).optional(),
  code: z.string().trim().min(1).max(50).transform(value => value.toUpperCase()),
  name: z.string().trim().min(1).max(150),
  description: z.string()
    .refine(value => Buffer.byteLength(value, 'utf8') <= 65535, {
      message: 'Description exceeds the database text limit'
    })
    .nullable()
    .optional(),
  type: couponType,
  value: decimalSchema({ positive: true }),
  maxDiscount: z.preprocess(
    value => value === '' ? null : value,
    decimalSchema().nullable()
  ).optional(),
  minSubtotal: decimalSchema().optional(),
  startDate: dateOnly,
  endDate: dateOnly,
  totalLimit: z.coerce.number().int().min(0).max(2147483647).optional(),
  perCustomerLimit: z.preprocess(
    value => value === '' ? null : value,
    z.coerce.number().int().min(1).max(2147483647).nullable()
  ).optional(),
  scopeType,
  scopeIds: z.array(bigintId('Scope ID')).max(500),
  newCustomerOnly: z.boolean(),
  active: z.boolean(),
  public: z.boolean()
};

function validateCouponFields(coupon, context) {
  if (coupon.type === 'percent' && Number(coupon.value) > 100) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['value'],
      message: 'Percentage discount cannot exceed 100'
    });
  }
  if (coupon.startDate && coupon.endDate && coupon.endDate < coupon.startDate) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endDate'],
      message: 'End date must be on or after start date'
    });
  }
  if (coupon.scopeType === 'all' && coupon.scopeIds?.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['scopeIds'],
      message: 'ALL scope cannot include scope IDs'
    });
  }
  if (coupon.scopeType && coupon.scopeType !== 'all'
    && coupon.scopeIds !== undefined && coupon.scopeIds.length === 0) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['scopeIds'],
      message: 'Category and product scopes require at least one scope ID'
    });
  }
  if (coupon.scopeIds) {
    const ids = coupon.scopeIds.map(id => id.toString());
    if (new Set(ids).size !== ids.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scopeIds'],
        message: 'Scope IDs must be unique'
      });
    }
  }
}

export const createCouponSchema = z.object({
  ...adminFields,
  code: adminFields.code,
  name: adminFields.name,
  type: adminFields.type,
  value: adminFields.value,
  startDate: adminFields.startDate,
  endDate: adminFields.endDate,
  scopeType: scopeType.default('all'),
  scopeIds: adminFields.scopeIds.default([]),
  newCustomerOnly: z.boolean().default(false),
  active: z.boolean().default(true),
  public: z.boolean().default(true)
}).strict().superRefine(validateCouponFields);

export const updateCouponSchema = z.object(adminFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).some(key => !['id', 'usedCount'].includes(key)), {
    message: 'Provide at least one editable coupon field'
  })
  .superRefine(validateCouponFields);

export const validateCouponSchema = z.object({
  code: z.string().trim().min(1).max(50).transform(value => value.toUpperCase())
}).strict();

export const adminCouponListSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
}).strict();

export function validateCouponId(request, response, next) {
  const result = bigintId('Coupon ID').safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid coupon ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.couponId = result.data;
  next();
}

export function validateAdminCouponListQuery(request, response, next) {
  const result = adminCouponListSchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid coupon query',
      details: result.error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
    return;
  }

  request.couponQuery = result.data;
  next();
}
