import { z } from 'zod';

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
  }, 'Studio image URL must be an HTTP(S) URL or an absolute path');

export const saveProductMascotAccessorySchema = z.object({
  studioImageUrl: imageUrl,
  defaultPositionX: z.number().finite().min(-5000).max(5000).optional(),
  defaultPositionY: z.number().finite().min(-5000).max(5000).optional(),
  defaultScale: z.number().finite().gt(0).max(10).optional(),
  defaultRotation: z.number().finite().min(-3600).max(3600).optional(),
  defaultLayerOrder: z.number().int().min(0).max(2147483647).optional(),
  isActive: z.boolean().default(true)
}).strict();
