import { z } from 'zod';
import { passwordInputSchema, passwordSchema } from '../utils/password.js';

export const registerSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(150).transform(value => value.toLowerCase()),
  username: z.string().trim().min(1, 'Username is required').max(50),
  password: passwordSchema,
  fullName: z.string().trim().min(1).max(100).optional(),
  phone: z.string().trim().max(15).nullable().optional()
}).strict();

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(150).transform(value => value.toLowerCase()),
  password: passwordInputSchema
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
