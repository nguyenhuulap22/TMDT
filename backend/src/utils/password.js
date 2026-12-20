import bcrypt from 'bcryptjs';
import { z } from 'zod';

const bcryptMaxBytes = 72;
const fitsBcryptLimit = password => Buffer.byteLength(password, 'utf8') <= bcryptMaxBytes;

export const passwordInputSchema = z.string()
  .min(1, 'Password is required')
  .refine(fitsBcryptLimit, {
    message: 'Password must not exceed 72 bytes'
  });

export const passwordSchema = z.string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[^A-Za-z0-9]/, 'Password must contain a special character')
  .refine(fitsBcryptLimit, {
    message: 'Password must not exceed 72 bytes'
  });

export function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

export function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}
