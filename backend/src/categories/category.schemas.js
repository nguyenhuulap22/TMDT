import { z } from 'zod';

const categoryIdSchema = z.string()
  .regex(/^[1-9]\d*$/, 'Category ID must be a positive integer')
  .refine(value => {
    if (!/^[1-9]\d*$/.test(value)) return true;
    return BigInt(value) <= 9223372036854775807n;
  }, {
    message: 'Category ID is out of range'
  });

const parentCategoryIdSchema = z.string()
  .regex(/^[1-9]\d*$/, 'Parent category ID must be a positive integer')
  .refine(value => {
    if (!/^[1-9]\d*$/.test(value)) return true;
    return BigInt(value) <= 9223372036854775807n;
  }, {
    message: 'Parent category ID is out of range'
  })
  .transform(value => BigInt(value));

const categoryImageUrlSchema = z.string()
  .trim()
  .min(1)
  .max(500)
  .refine(value => {
    if (value.startsWith('/') && !value.startsWith('//')) return true;
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }, 'Image URL must be an HTTP(S) URL or an absolute path');

const categoryFields = {
  categoryName: z.string().trim().min(1).max(100),
  slug: z.string().trim().min(1).max(150),
  description: z.string()
    .refine(value => Buffer.byteLength(value, 'utf8') <= 65535, {
      message: 'Description exceeds the database text limit'
    })
    .nullable()
    .optional(),
  imageUrl: categoryImageUrlSchema.nullable().optional(),
  displayOrder: z.number().int().min(0).max(2147483647).optional(),
  isSystem: z.boolean().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  parentCategoryId: parentCategoryIdSchema.nullable().optional()
};

export const createCategorySchema = z.object(categoryFields).strict();

export const updateCategorySchema = z.object(categoryFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one category field to update'
  });

const adminCategoryListSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  status: z.enum(['all', 'ACTIVE', 'INACTIVE']).default('all'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
}).strict();

export function validateAdminCategoryQuery(request, response, next) {
  const result = adminCategoryListSchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid category query',
      details: result.error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
    return;
  }

  request.adminCategoryQuery = result.data;
  next();
}

export function validateCategoryId(request, response, next) {
  const result = categoryIdSchema.safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid category ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.categoryId = BigInt(result.data);
  next();
}

export function validateCategoryIdentifier(request, response, next) {
  const { id } = request.params;
  const idResult = categoryIdSchema.safeParse(id);
  if (idResult.success) {
    request.categoryId = BigInt(idResult.data);
    next();
    return;
  }

  const slugResult = z.string().trim().min(1).max(150).safeParse(id);
  if (!slugResult.success) {
    response.status(400).json({ error: 'Invalid category identifier' });
    return;
  }

  request.categorySlug = slugResult.data;
  next();
}
