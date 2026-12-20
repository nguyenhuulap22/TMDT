import { z } from 'zod';

const productIdSchema = z.string()
  .regex(/^[1-9]\d*$/, 'Product ID must be a positive integer')
  .refine(value => {
    if (!/^[1-9]\d*$/.test(value)) return true;
    return BigInt(value) <= 9223372036854775807n;
  }, {
    message: 'Product ID is out of range'
  })
  .transform(value => BigInt(value));

export const addFavoriteSchema = z.object({
  productId: productIdSchema
}).strict();

export const favoriteListSchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['createdAt', 'name', 'price']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
}).strict();

export function validateFavoriteListQuery(request, response, next) {
  const result = favoriteListSchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid favorites query',
      details: result.error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
    return;
  }

  request.favoriteQuery = result.data;
  next();
}

export function validateFavoriteProductId(request, response, next) {
  const result = productIdSchema.safeParse(request.params.productId);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid product ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.favoriteProductId = result.data;
  next();
}
