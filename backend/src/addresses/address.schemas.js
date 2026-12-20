import { z } from 'zod';

const addressFields = {
  recipientName: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(1).max(15),
  province: z.string().trim().min(1).max(100),
  district: z.string().trim().max(100).nullable().optional(),
  ward: z.string().trim().min(1).max(100),
  streetAddress: z.string().trim().min(1).max(255)
};

export const createAddressSchema = z.object({
  ...addressFields,
  isDefault: z.boolean().optional()
}).strict();

export const updateAddressSchema = z.object(addressFields)
  .partial()
  .strict()
  .refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one address field to update'
  });

export const addressIdSchema = z.string()
  .regex(/^[1-9]\d*$/, 'Address ID must be a positive integer')
  .refine(value => {
    if (!/^[1-9]\d*$/.test(value)) return true;
    return BigInt(value) <= 9223372036854775807n;
  }, {
    message: 'Address ID is out of range'
  });

export function validateAddressId(request, response, next) {
  const result = addressIdSchema.safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid address ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.addressId = BigInt(result.data);
  next();
}
