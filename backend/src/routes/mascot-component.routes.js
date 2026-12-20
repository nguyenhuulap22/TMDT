import { Router } from 'express';
import {
  createMascotComponent,
  deleteMascotComponent,
  getAdminMascotComponent,
  getPublicMascotComponent,
  listAdminMascotComponents,
  listPublicMascotComponents,
  updateMascotComponent
} from '../controllers/mascot-component.controller.js';
import {
  createMascotComponentSchema,
  updateMascotComponentSchema,
  validateAdminComponentQuery,
  validateComponentId,
  validatePublicComponentQuery
} from '../mascot-components/mascot-component.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const mascotComponentRoutes = Router();

mascotComponentRoutes.get('/', validatePublicComponentQuery, listPublicMascotComponents);
mascotComponentRoutes.get('/admin', authenticate, requireRole('ADMIN'), validateAdminComponentQuery, listAdminMascotComponents);
mascotComponentRoutes.get('/admin/:id', authenticate, requireRole('ADMIN'), validateComponentId, getAdminMascotComponent);
mascotComponentRoutes.get('/:id', validateComponentId, getPublicMascotComponent);
mascotComponentRoutes.post('/', authenticate, requireRole('ADMIN'), validateBody(createMascotComponentSchema), createMascotComponent);
mascotComponentRoutes.patch('/:id', authenticate, requireRole('ADMIN'), validateComponentId, validateBody(updateMascotComponentSchema), updateMascotComponent);
mascotComponentRoutes.delete('/:id', authenticate, requireRole('ADMIN'), validateComponentId, deleteMascotComponent);
