import { z } from 'zod';

const bigintId = z.string()
  .regex(/^[1-9]\d*$/, 'Component ID must be a positive integer')
  .refine(value => {
    if (!/^[1-9]\d*$/.test(value)) return true;
    return BigInt(value) <= 9223372036854775807n;
  }, {
    message: 'Component ID is out of range'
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

const nullableImageUrl = imageUrl.nullable();
const statusSchema = z.string()
  .trim()
  .toUpperCase()
  .pipe(z.enum(['ACTIVE', 'INACTIVE', 'HIDDEN']));

const componentFields = {
  componentCode: z.string().trim().min(1).max(50),
  componentType: z.string().trim().min(1).max(20),
  componentName: z.string().trim().min(1).max(100),
  description: z.string()
    .refine(value => Buffer.byteLength(value, 'utf8') <= 65535, {
      message: 'Description exceeds the database text limit'
    })
    .nullable()
    .optional(),
  imageUrl,
  thumbnailUrl: nullableImageUrl.optional(),
  recolorMaskUrl: nullableImageUrl.optional(),
  supportsRecolor: z.boolean().optional(),
  defaultColor: z.string()
    .regex(/^#[\da-fA-F]{3}(?:[\da-fA-F]{3}|[\da-fA-F]{5})?$/, 'Default color must be a 3, 6, or 8 digit hex color')
    .max(10)
    .nullable()
    .optional(),
  additionalPrice: z.string()
    .regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Additional price must be non-negative with up to 2 decimal places')
    .optional(),
  layerOrder: z.number().int().min(-2147483648).max(2147483647).optional(),
  displayOrder: z.number().int().min(0).max(2147483647).optional(),
  status: statusSchema.optional()
};

const listFields = {
  q: z.string().trim().min(1).max(100).optional(),
  type: z.string().trim().min(1).max(20).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['name', 'displayOrder', 'layerOrder', 'createdAt']).default('displayOrder'),
  sortOrder: z.enum(['asc', 'desc']).default('asc')
};

export const publicComponentListSchema = z.object(listFields).strict();
export const adminComponentListSchema = z.object({
  ...listFields,
  status: statusSchema.optional()
}).strict();
export const createMascotComponentSchema = z.object(componentFields).strict();
export const updateMascotComponentSchema = z.object(componentFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one component field to update'
  });

export function validateComponentId(request, response, next) {
  const result = bigintId.safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid component ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.componentId = result.data;
  next();
}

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

export const validatePublicComponentQuery = validateListQuery(
  publicComponentListSchema,
  'componentQuery',
  'Invalid component query'
);

export const validateAdminComponentQuery = validateListQuery(
  adminComponentListSchema,
  'adminComponentQuery',
  'Invalid admin component query'
);
