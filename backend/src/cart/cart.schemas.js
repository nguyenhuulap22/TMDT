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

const quantity = z.number().int().min(1).max(10000);
const blindboxMode = z.enum(['RANDOM', 'SELECT', 'FULL_SET']);

export const addCartItemSchema = z.object({
  variantId: bigintId('Variant ID').optional(),
  designId: bigintId('Design ID').optional(),
  seriesId: bigintId('Series ID').optional(),
  figureId: bigintId('Figure ID').nullable().optional(),
  blindboxMode: blindboxMode.nullable().optional(),
  quantity: quantity.default(1)
}).strict().superRefine((item, context) => {
  const selectedTypes = [
    item.variantId !== undefined,
    item.designId !== undefined,
    item.seriesId !== undefined
  ].filter(Boolean).length;

  if (selectedTypes !== 1) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Select exactly one of variantId, designId, or seriesId'
    });
    return;
  }

  if (item.seriesId !== undefined) {
    if (!item.blindboxMode) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['blindboxMode'],
        message: 'blindboxMode is required for blind box items'
      });
    } else if (item.blindboxMode === 'SELECT' && item.figureId == null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['figureId'],
        message: 'figureId is required when blindboxMode is SELECT'
      });
    } else if (item.blindboxMode !== 'SELECT' && item.figureId != null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['figureId'],
        message: 'figureId is only allowed when blindboxMode is SELECT'
      });
    }
    return;
  }

  if (item.figureId != null || item.blindboxMode != null) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Blind box selections require seriesId'
    });
  }
});

export const updateCartItemSchema = z.object({
  quantity: quantity.optional(),
  figureId: bigintId('Figure ID').nullable().optional(),
  blindboxMode: blindboxMode.optional()
}).strict().refine(value => Object.keys(value).length > 0, {
  message: 'Provide quantity or blind box selection to update'
});

export function validateCartItemId(request, response, next) {
  const result = bigintId('Cart item ID').safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid cart item ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.cartItemId = result.data;
  next();
}
