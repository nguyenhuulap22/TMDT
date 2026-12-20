import { z } from 'zod';

const bigintId = z.string()
  .regex(/^[1-9]\d*$/, 'Size ID must be a positive integer')
  .refine(value => {
    if (!/^[1-9]\d*$/.test(value)) return true;
    return BigInt(value) <= 9223372036854775807n;
  }, {
    message: 'Size ID is out of range'
  })
  .transform(value => BigInt(value));

const statusSchema = z.string()
  .trim()
  .toUpperCase()
  .pipe(z.enum(['ACTIVE', 'INACTIVE', 'HIDDEN']));

const priceSchema = z.string()
  .regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Base price must be non-negative with up to 2 decimal places');

const sizeFields = {
  sizeName: z.string().trim().min(1).max(50),
  sizeCm: z.number().int().min(1).max(2147483647),
  basePrice: priceSchema,
  status: statusSchema.optional(),
  displayOrder: z.number().int().min(0).max(2147483647).optional()
};

const listFields = {
  q: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['name', 'sizeCm', 'basePrice', 'displayOrder', 'createdAt']).default('displayOrder'),
  sortOrder: z.enum(['asc', 'desc']).default('asc')
};

export const publicMascotSizeListSchema = z.object(listFields).strict();
export const adminMascotSizeListSchema = z.object({
  ...listFields,
  status: statusSchema.optional()
}).strict();
export const createMascotSizeSchema = z.object(sizeFields).strict();
export const updateMascotSizeSchema = z.object(sizeFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one size field to update'
  });

function validateListQuery(schema, property, errorMessage) {
  return (request, response, next) => {
    const result = schema.safeParse(request.query);
    if (!result.success) {
      response.status(400).json({
        error: errorMessage,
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

export const validatePublicMascotSizeQuery = validateListQuery(
  publicMascotSizeListSchema,
  'mascotSizeQuery',
  'Invalid mascot size query'
);

export const validateAdminMascotSizeQuery = validateListQuery(
  adminMascotSizeListSchema,
  'adminMascotSizeQuery',
  'Invalid admin mascot size query'
);

export function validateMascotSizeId(request, response, next) {
  const result = bigintId.safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid size ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.mascotSizeId = result.data;
  next();
}
