import { z } from 'zod';

const bigintId = label => z.string()
  .regex(/^[1-9]\d*$/, `${label} must be a positive integer`)
  .refine(value => !/^[1-9]\d*$/.test(value)
    || BigInt(value) <= 9223372036854775807n, {
    message: `${label} is out of range`
  })
  .transform(value => BigInt(value));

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

const displayOrder = z.number().int().min(0).max(2147483647);

export const createProductImageSchema = z.object({
  imageUrl,
  isPrimary: z.boolean().optional(),
  displayOrder: displayOrder.optional()
}).strict();

export const updateProductImageSchema = z.object({
  imageUrl: imageUrl.optional(),
  isPrimary: z.boolean().optional(),
  displayOrder: displayOrder.optional()
}).strict().refine(value => Object.keys(value).length > 0, {
  message: 'Provide at least one product image field to update'
});

export const reorderProductImagesSchema = z.object({
  imageIds: z.array(bigintId('Image ID')).min(1).max(200)
}).strict().refine(value => (
  new Set(value.imageIds.map(imageId => imageId.toString())).size === value.imageIds.length
), {
  message: 'Image IDs must not contain duplicates',
  path: ['imageIds']
});

export const updateProductVariantImageSchema = z.object({
  imageUrl: imageUrl.nullable()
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

export function validateProductImageId(request, response, next) {
  validateId(request, response, next, 'imageId', 'productImageId', 'Product image ID');
}

export function validateProductVariantId(request, response, next) {
  validateId(request, response, next, 'variantId', 'productVariantId', 'Product variant ID');
}
