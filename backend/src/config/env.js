import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CORS_ORIGINS: z.string()
    .default('http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174')
    .refine(value => value.split(',').some(origin => origin.trim()), {
      message: 'CORS_ORIGINS must contain at least one origin'
    }),
  DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().min(32).optional(),
  JWT_EXPIRES_IN: z.string().default('1h'),
  GMAIL_USER: z.string().trim().email().or(z.literal('')).optional(),
  GMAIL_APP_PASSWORD: z.string().trim().optional(),
  BANK_TRANSFER_BANK_NAME: z.string().trim().optional(),
  BANK_TRANSFER_ACCOUNT_NAME: z.string().trim().optional(),
  BANK_TRANSFER_ACCOUNT_NUMBER: z.string().trim().optional(),
  BANK_TRANSFER_BRANCH: z.string().trim().optional(),
  BANK_TRANSFER_MEMO_TEMPLATE: z.string().trim().min(1).optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional()
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const issues = result.error.issues
    .map(issue => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${issues}`);
}

export const env = result.data;
export const corsOrigins = [
  ...env.CORS_ORIGINS
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean),
  ...(env.NODE_ENV === 'development'
    ? [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:5174',
        'http://127.0.0.1:5174'
      ]
    : [])
];
