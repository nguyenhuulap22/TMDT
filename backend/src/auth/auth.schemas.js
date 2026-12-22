import { z } from 'zod';
import { passwordInputSchema, passwordSchema } from '../utils/password.js';

export const registerSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(150).transform(value => value.toLowerCase()),
  username: z.string().trim().min(1, 'Username is required').max(50),
  password: passwordSchema,
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  phone: z.string().trim().max(15).nullable().optional()
}).strict();

export const resendRegistrationOtpSchema = z.object({
  challengeId: z.string().uuid(),
  challengeToken: z.string().min(40).max(100)
}).strict();

export const verifyRegistrationOtpSchema = resendRegistrationOtpSchema.extend({
  otp: z.string().regex(/^\d{6}$/, 'Verification code must contain six digits'),
  registration: registerSchema
}).strict();

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(150).transform(value => value.toLowerCase()),
  password: passwordInputSchema
}).strict();

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(150).transform(value => value.toLowerCase())
}).strict();

export const passwordResetResendSchema = resendRegistrationOtpSchema;

export const passwordResetVerifySchema = resendRegistrationOtpSchema.extend({
  otp: z.string().regex(/^\d{6}$/, 'Verification code must contain six digits')
}).strict();

export const passwordResetSchema = resendRegistrationOtpSchema.extend({
  resetToken: z.string().min(40).max(100),
  password: passwordSchema
}).strict();

export const updateUserSchema = z.object({
  username: z.string().trim().min(1).max(50).optional(),
  fullName: z.string().trim().min(1).max(100).optional(),
  phone: z.string().max(15).nullable().optional(),
  avatarUrl: z.string().max(500).nullable().optional()
}).strict().refine(value => Object.keys(value).length > 0, {
  message: 'Provide at least one profile field to update'
});

export const changePasswordSchema = z.object({
  currentPassword: passwordInputSchema,
  newPassword: passwordSchema
}).strict();

export const adminCustomerQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'BANNED']).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
}).strict();

export const updateCustomerStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'BANNED'])
}).strict();

export const validateUserId = (request, response, next) => {
  const result = z.string()
    .regex(/^[1-9]\d*$/, 'User ID must be a positive integer')
    .refine(value => !/^[1-9]\d*$/.test(value)
      || BigInt(value) <= 9223372036854775807n, {
      message: 'User ID is out of range'
    })
    .safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid user ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }

  request.targetUserId = BigInt(result.data);
  next();
};

export function validateAdminCustomerQuery(request, response, next) {
  const result = adminCustomerQuerySchema.safeParse(request.query);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid customer query',
      details: result.error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
    return;
  }

  request.customerQuery = result.data;
  next();
}
