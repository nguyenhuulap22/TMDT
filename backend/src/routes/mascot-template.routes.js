import { Router } from 'express';
import {
  createMascotTemplate,
  deleteMascotTemplate,
  getAdminMascotTemplate,
  getPublicMascotTemplate,
  listAdminMascotTemplates,
  listPublicMascotTemplates,
  updateMascotTemplate
} from '../controllers/mascot-template.controller.js';
import {
  createMascotTemplateSchema,
  updateMascotTemplateSchema,
  validateAdminTemplateQuery,
  validatePublicTemplateQuery,
  validateTemplateId
} from '../mascot-templates/mascot-template.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const mascotTemplateRoutes = Router();

mascotTemplateRoutes.get('/', validatePublicTemplateQuery, listPublicMascotTemplates);
mascotTemplateRoutes.get('/admin', authenticate, requireRole('ADMIN'), validateAdminTemplateQuery, listAdminMascotTemplates);
mascotTemplateRoutes.get('/admin/:id', authenticate, requireRole('ADMIN'), validateTemplateId, getAdminMascotTemplate);
mascotTemplateRoutes.get('/:id', validateTemplateId, getPublicMascotTemplate);
mascotTemplateRoutes.post('/', authenticate, requireRole('ADMIN'), validateBody(createMascotTemplateSchema), createMascotTemplate);
mascotTemplateRoutes.patch('/:id', authenticate, requireRole('ADMIN'), validateTemplateId, validateBody(updateMascotTemplateSchema), updateMascotTemplate);
mascotTemplateRoutes.delete('/:id', authenticate, requireRole('ADMIN'), validateTemplateId, deleteMascotTemplate);
