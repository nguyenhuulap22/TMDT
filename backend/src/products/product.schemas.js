import { z } from 'zod';

const bigintId = label => z.string()
  .regex(/^[1-9]\d*$/, `${label} must be a positive integer`)
  .refine(value => {
    if (!/^[1-9]\d*$/.test(value)) return true;
    return BigInt(value) <= 9223372036854775807n;
  }, {
    message: `${label} is out of range`
  })
  .transform(value => BigInt(value));

const decimalPrice = z.string()
  .regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Price must be a non-negative decimal with up to 2 places');

const productFields = {
  categoryId: bigintId('categoryId'),
  productCode: z.string().trim().min(1).max(50),
  productName: z.string().trim().min(1).max(150),
  slug: z.string().trim().min(1).max(180),
  description: z.string()
    .refine(value => Buffer.byteLength(value, 'utf8') <= 65535, {
      message: 'Description exceeds the database text limit'
    })
    .nullable()
    .optional(),
  price: decimalPrice,
  isCustomizable: z.boolean().optional(),
  isHidden: z.boolean().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional()
};

export const productSearchSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  categoryId: bigintId('categoryId').optional(),
  categorySlug: z.string().trim().min(1).max(150).optional(),
  category_id: bigintId('category_id').optional(),
  category: z.string().trim().min(1).max(150).optional(),
  minPrice: decimalPrice.optional(),
  maxPrice: decimalPrice.optional(),
  inStock: z.enum(['true', 'false']).transform(value => value === 'true').optional(),
  customizable: z.enum(['true', 'false']).transform(value => value === 'true').optional(),
  includeHidden: z.enum(['true', 'false']).optional(),
  sort: z.enum(['relevance', 'price_asc', 'price_desc', 'newest', 'name_asc'])
    .default('relevance'),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
}).strict().refine(value => (
  value.minPrice === undefined
  || value.maxPrice === undefined
  || Number(value.minPrice) <= Number(value.maxPrice)
), {
  message: 'minPrice must not exceed maxPrice',
  path: ['minPrice']
}).transform(value => {
  const { category, category_id, includeHidden, ...filters } = value;
  const categoryId = filters.categoryId
    ?? category_id
    ?? (category && /^\d+$/.test(category) ? BigInt(category) : undefined);

  return {
    ...filters,
    categoryId,
    categorySlug: filters.categorySlug
      ?? (category && !/^\d+$/.test(category) ? category : undefined),
    includeHidden: includeHidden === 'true'
  };
});

const adminProductListSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  categoryId: bigintId('categoryId').optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
}).strict();

export const createProductSchema = z.object(productFields).strict();

export const updateProductSchema = z.object(productFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one product field to update'
  });

export function validateProductSearch(request, response, next) {
  const result = productSearchSchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid product query',
      details: result.error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
    return;
  }

  request.productQuery = result.data;
  next();
}

export function validateProductAdminQuery(request, response, next) {
  const result = adminProductListSchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({ error: 'Invalid product query' });
    return;
  }

  request.adminProductQuery = result.data;
  next();
}

export function validateProductId(request, response, next) {
  const result = bigintId('Product ID').safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid product ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.productId = result.data;
  next();
}

export function validateProductIdentifier(request, response, next) {
  const identifier = request.params.slug;
  const idResult = bigintId('Product ID').safeParse(identifier);
  if (idResult.success) {
    request.productId = idResult.data;
    next();
    return;
  }

  const slugResult = z.string().trim().min(1).max(180).safeParse(identifier);
  if (!slugResult.success) {
    response.status(400).json({ error: 'Invalid product identifier' });
    return;
  }

  request.productSlug = slugResult.data;
  next();
}
