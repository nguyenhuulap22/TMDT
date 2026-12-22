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

const nonNegativeDecimal = z.string()
  .regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Value must be non-negative with up to 2 decimal places');
const statusSchema = z.string()
  .trim()
  .toUpperCase()
  .pipe(z.enum(['ACTIVE', 'INACTIVE', 'HIDDEN']));

const imageUrl = z.string()
  .trim()
  .max(500)
  .refine(value => {
    if (value === '') return true;
    if (value.startsWith('/') && !value.startsWith('//')) return true;
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }, 'Image URL must be an HTTP(S) URL or an absolute path')
  .transform(value => value || null)
  .nullable();

const seriesFields = {
  categoryId: bigintId('Category ID').nullable().optional(),
  seriesName: z.string().trim().min(1).max(150),
  slug: z.string().trim().min(1).max(180),
  subtitle: z.string().max(255).nullable().optional(),
  description: z.string()
    .refine(value => Buffer.byteLength(value, 'utf8') <= 65535, {
      message: 'Description exceeds the database text limit'
    })
    .nullable()
    .optional(),
  boxImageUrl: imageUrl.optional(),
  randomPrice: nonNegativeDecimal,
  fullSetPrice: nonNegativeDecimal,
  randomStock: z.number().int().min(0).max(2147483647),
  fullSetStock: z.number().int().min(0).max(2147483647),
  secretRate: z.string()
    .regex(/^(?:\d{1,2}(?:\.\d{1,2})?|100(?:\.0{1,2})?)$/, 'Secret rate must be between 0 and 100')
    .refine(value => Number(value) <= 100, 'Secret rate must not exceed 100'),
  status: statusSchema
};
const stockQuantity = z.number().int().min(0).max(2147483647);

export const createBlindboxSeriesSchema = z.object({
  ...seriesFields,
  seriesName: seriesFields.seriesName,
  slug: seriesFields.slug,
  randomPrice: seriesFields.randomPrice,
  fullSetPrice: seriesFields.fullSetPrice,
  randomStock: seriesFields.randomStock.default(0),
  fullSetStock: seriesFields.fullSetStock.default(0),
  secretRate: seriesFields.secretRate.default('0.00'),
  status: statusSchema.default('ACTIVE')
}).strict();

export const updateBlindboxSeriesSchema = z.object(seriesFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one series field to update'
  });

const figureFields = {
  figureName: z.string().trim().min(1).max(150),
  description: z.string()
    .refine(value => Buffer.byteLength(value, 'utf8') <= 65535, {
      message: 'Description exceeds the database text limit'
    })
    .nullable()
    .optional(),
  imageUrl: imageUrl.optional(),
  isSecret: z.boolean(),
  selectPrice: nonNegativeDecimal,
  selectStock: stockQuantity,
  physicalStock: stockQuantity,
  randomStock: stockQuantity,
  fullSetStock: stockQuantity,
  status: statusSchema,
  displayOrder: z.number().int().min(0).max(2147483647)
};

export const createBlindboxFigureSchema = z.object({
  ...figureFields,
  figureName: figureFields.figureName,
  isSecret: z.boolean().default(false),
  selectPrice: nonNegativeDecimal.default('0.00'),
  selectStock: stockQuantity.default(0),
  physicalStock: stockQuantity.optional(),
  randomStock: stockQuantity.default(0),
  fullSetStock: stockQuantity.default(0),
  status: statusSchema.default('ACTIVE'),
  displayOrder: z.number().int().min(0).max(2147483647).default(0)
}).strict();

export const updateBlindboxFigureSchema = z.object(figureFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one figure field to update'
  });

const fullSetFigureRequirement = z.object({
  figureId: bigintId('Figure ID'),
  requiredQuantity: z.number().int().min(1).max(2147483647)
}).strict();

export const fullSetConfigurationSchema = z.object({
  enabled: z.boolean(),
  requiresSecret: z.boolean(),
  figures: z.array(fullSetFigureRequirement).max(100)
}).strict().superRefine((value, context) => {
  const ids = value.figures.map(figure => figure.figureId.toString());
  if (new Set(ids).size !== ids.length) {
    context.addIssue({
      code: 'custom',
      path: ['figures'],
      message: 'A Figure can only appear once in the Full Set configuration'
    });
  }
  if (value.enabled && value.figures.length === 0) {
    context.addIssue({
      code: 'custom',
      path: ['figures'],
      message: 'An enabled Full Set requires at least one Figure'
    });
  }
  if (value.requiresSecret && value.figures.length === 0) {
    context.addIssue({
      code: 'custom',
      path: ['figures'],
      message: 'A Secret Figure is required when the Full Set requires Secret'
    });
  }
});

const publicListSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  categoryId: bigintId('Category ID').optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['name', 'createdAt', 'randomPrice']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
}).strict();

export const adminBlindboxListSchema = z.object({
  ...publicListSchema.shape,
  status: statusSchema.optional()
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

export function validateBlindboxSeriesId(request, response, next) {
  validateId(request, response, next, 'id', 'seriesId', 'Series ID');
}

export function validateBlindboxFigureId(request, response, next) {
  validateId(request, response, next, 'figureId', 'figureId', 'Figure ID');
}

function validateListQuery(schema, property) {
  return (request, response, next) => {
    const result = schema.safeParse(request.query);
    if (!result.success) {
      response.status(400).json({
        error: 'Invalid blind box query',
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

export const validatePublicBlindboxQuery = validateListQuery(
  publicListSchema,
  'blindboxQuery'
);

export const validateAdminBlindboxQuery = validateListQuery(
  adminBlindboxListSchema,
  'adminBlindboxQuery'
);
