import { Router } from 'express';
import {
  createMascotSize,
  deleteMascotSize,
  getAdminMascotSize,
  getPublicMascotSize,
  listAdminMascotSizes,
  listPublicMascotSizes,
  updateMascotSize
} from '../controllers/mascot-size.controller.js';
import {
  createMascotSizeSchema,
  updateMascotSizeSchema,
  validateAdminMascotSizeQuery,
  validateMascotSizeId,
  validatePublicMascotSizeQuery
} from '../mascot-sizes/mascot-size.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const mascotSizeRoutes = Router();

mascotSizeRoutes.get('/', validatePublicMascotSizeQuery, listPublicMascotSizes);
mascotSizeRoutes.get('/admin', authenticate, requireRole('ADMIN'), validateAdminMascotSizeQuery, listAdminMascotSizes);
mascotSizeRoutes.get('/admin/:id', authenticate, requireRole('ADMIN'), validateMascotSizeId, getAdminMascotSize);
mascotSizeRoutes.get('/:id', validateMascotSizeId, getPublicMascotSize);
mascotSizeRoutes.post('/', authenticate, requireRole('ADMIN'), validateBody(createMascotSizeSchema), createMascotSize);
mascotSizeRoutes.patch('/:id', authenticate, requireRole('ADMIN'), validateMascotSizeId, validateBody(updateMascotSizeSchema), updateMascotSize);
mascotSizeRoutes.delete('/:id', authenticate, requireRole('ADMIN'), validateMascotSizeId, deleteMascotSize);
