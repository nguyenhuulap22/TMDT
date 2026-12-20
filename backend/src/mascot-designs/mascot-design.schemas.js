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

const color = z.string()
  .regex(/^#[\da-fA-F]{3}(?:[\da-fA-F]{3}|[\da-fA-F]{5})?$/, 'Color must be a 3, 6, or 8 digit hex value')
  .max(10);

function decimalSchema(integerDigits, { positive = false } = {}) {
  const pattern = new RegExp(`^-?\\d{1,${integerDigits}}(?:\\.\\d{1,2})?$`);
  const stringValue = z.string().regex(pattern, 'Value must fit the database decimal precision');
  const numberValue = z.number()
    .finite()
    .refine(value => {
      const integerPart = Math.trunc(Math.abs(value));
      return String(integerPart).length <= integerDigits
        && Math.abs(value * 100 - Math.round(value * 100)) < 1e-8;
    }, 'Value must fit the database decimal precision')
    .transform(value => value.toFixed(2));
  const schema = z.union([stringValue, numberValue]);

  return positive
    ? schema.refine(value => Number(value) > 0, 'Value must be greater than zero')
    : schema;
}

const componentId = bigintId('Component ID');
const variantId = bigintId('Variant ID');

const designComponentSchema = z.object({
  componentId,
  selectedColor: color.nullable().optional(),
  positionX: decimalSchema(8).optional(),
  positionY: decimalSchema(8).optional(),
  scale: decimalSchema(6, { positive: true }).optional(),
  rotation: decimalSchema(8).optional(),
  layerOrder: z.number().int().min(-2147483648).max(2147483647).optional()
}).strict();

const designItemSchema = z.object({
  variantId,
  quantity: z.number().int().min(1).max(10000).default(1),
  selectedColor: color.nullable().optional(),
  positionX: decimalSchema(8).optional(),
  positionY: decimalSchema(8).optional(),
  scale: decimalSchema(6, { positive: true }).optional(),
  rotation: decimalSchema(6).optional(),
  layerOrder: z.number().int().min(-2147483648).max(2147483647).optional()
}).strict();

const designFields = {
  templateId: bigintId('Template ID'),
  sizeId: bigintId('Size ID'),
  designName: z.string().trim().min(1).max(100),
  dominantColor: color.nullable().optional(),
  previewImageUrl: imageUrl.nullable().optional(),
  components: z.array(designComponentSchema).min(1).max(100),
  items: z.array(designItemSchema).max(100).default([])
};

function validateDistinctComponents(value, context) {
  const ids = value.components.map(component => component.componentId.toString());
  if (new Set(ids).size !== ids.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['components'],
      message: 'A component may only be selected once'
    });
  }
}

export const createMascotDesignSchema = z.object(designFields)
  .strict()
  .superRefine(validateDistinctComponents);

export const updateMascotDesignSchema = z.object(designFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one design field to update'
  })
  .superRefine((value, context) => {
    if (value.components) validateDistinctComponents(value, context);
  });

const listFields = {
  q: z.string().trim().min(1).max(100).optional(),
  status: z.string().trim().min(1).max(20).transform(value => value.toUpperCase()).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['name', 'createdAt', 'updatedAt', 'totalPrice']).default('updatedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
};

export const mascotDesignListSchema = z.object(listFields).strict();

function validateListQuery(request, response, next) {
  const result = mascotDesignListSchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid mascot design query',
      details: result.error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
    return;
  }

  request.designQuery = result.data;
  next();
}

export const validateMascotDesignQuery = validateListQuery;

export function validateMascotDesignId(request, response, next) {
  const result = bigintId('Design ID').safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid design ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.designId = result.data;
  next();
}
