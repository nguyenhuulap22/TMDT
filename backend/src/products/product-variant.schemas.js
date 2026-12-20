import { z } from 'zod';

const bigintId = label => z.string()
  .regex(/^[1-9]\d*$/, `${label} must be a positive integer`)
  .refine(value => !/^[1-9]\d*$/.test(value)
    || BigInt(value) <= 9223372036854775807n, {
    message: `${label} is out of range`
  })
  .transform(value => BigInt(value));

const decimalPrice = z.string()
  .regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Price must be a non-negative decimal with up to 2 places');

const imageUrl = z.string()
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

const variantFields = {
  sku: z.string().trim().min(1).max(80),
  variantName: z.string().trim().min(1).max(100),
  colorName: z.string().trim().max(50).nullable().optional(),
  colorHex: z.string().trim().regex(/^#[\da-fA-F]{6}$/, 'Color must be a six-digit hex value').nullable().optional(),
  price: decimalPrice.nullable().optional(),
  stockQuantity: z.number().int().min(0).max(2147483647),
  imageUrl: imageUrl.nullable().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional()
};

export const createProductVariantSchema = z.object(variantFields).strict();

export const updateProductVariantSchema = z.object(variantFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one product variant field to update'
  });

export function validateProductVariantId(request, response, next) {
  const result = bigintId('Product variant ID').safeParse(request.params.variantId);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid product variant ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.productVariantId = result.data;
  next();
}
