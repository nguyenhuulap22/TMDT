import { z } from 'zod';

const bigintId = z.string()
  .regex(/^[1-9]\d*$/, 'Template ID must be a positive integer')
  .refine(value => {
    if (!/^[1-9]\d*$/.test(value)) return true;
    return BigInt(value) <= 9223372036854775807n;
  }, {
    message: 'Template ID is out of range'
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

const statusSchema = z.string()
  .trim()
  .toUpperCase()
  .pipe(z.enum(['ACTIVE', 'INACTIVE', 'HIDDEN']));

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

const templateComponentFields = {
  componentId: bigintId,
  isRequired: z.boolean().default(false),
  isDefault: z.boolean().default(false),
  positionX: decimalSchema(8).default('0.00'),
  positionY: decimalSchema(8).default('0.00'),
  scale: decimalSchema(6, { positive: true }).default('1.00'),
  rotation: decimalSchema(6).default('0.00'),
  layerOrder: z.number().int().min(-2147483648).max(2147483647).default(0),
  displayOrder: z.number().int().min(0).max(2147483647).default(0)
};

const templateComponentSchema = z.object(templateComponentFields).strict();
const templateFields = {
  templateCode: z.string().trim().min(1).max(50),
  templateName: z.string().trim().min(1).max(100),
  description: z.string()
    .refine(value => Buffer.byteLength(value, 'utf8') <= 65535, {
      message: 'Description exceeds the database text limit'
    })
    .nullable()
    .optional(),
  previewImageUrl: imageUrl.nullable().optional(),
  rendererType: z.string().trim().min(1).max(20).optional(),
  canvasWidth: z.number().int().min(1).max(2147483647).optional(),
  canvasHeight: z.number().int().min(1).max(2147483647).optional(),
  version: z.number().int().min(1).max(2147483647).optional(),
  status: statusSchema.optional(),
  displayOrder: z.number().int().min(0).max(2147483647).optional(),
  components: z.array(templateComponentSchema).min(1).max(100)
};

export const publicTemplateListSchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(['name', 'displayOrder', 'createdAt']).default('displayOrder'),
  sortOrder: z.enum(['asc', 'desc']).default('asc')
}).strict();

export const adminTemplateListSchema = publicTemplateListSchema.extend({
  status: statusSchema.optional()
}).strict();

export const createMascotTemplateSchema = z.object({
  ...templateFields,
}).strict().superRefine((value, context) => {
  const ids = value.components.map(component => component.componentId.toString());
  if (new Set(ids).size !== ids.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['components'],
      message: 'A component may only be linked once to a template'
    });
  }
});

export const updateMascotTemplateSchema = z.object(templateFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one template field to update'
  })
  .superRefine((value, context) => {
    const ids = value.components?.map(component => component.componentId.toString()) ?? [];
    if (new Set(ids).size !== ids.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['components'],
        message: 'A component may only be linked once to a template'
      });
    }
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

export const validatePublicTemplateQuery = validateListQuery(
  publicTemplateListSchema,
  'templateQuery',
  'Invalid template query'
);

export const validateAdminTemplateQuery = validateListQuery(
  adminTemplateListSchema,
  'adminTemplateQuery',
  'Invalid admin template query'
);

export function validateTemplateId(request, response, next) {
  const result = bigintId.safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid template ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.templateId = result.data;
  next();
}
