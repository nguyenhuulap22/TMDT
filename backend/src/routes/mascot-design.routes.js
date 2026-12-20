import { Router } from 'express';
import {
  createMascotDesign,
  deleteMascotDesign,
  getMascotDesign,
  listAdminMascotDesigns,
  listUserMascotDesigns,
  updateMascotDesign
} from '../controllers/mascot-design.controller.js';
import {
  createMascotDesignSchema,
  updateMascotDesignSchema,
  validateMascotDesignId,
  validateMascotDesignQuery
} from '../mascot-designs/mascot-design.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const mascotDesignRoutes = Router();

mascotDesignRoutes.get('/', authenticate, validateMascotDesignQuery, listUserMascotDesigns);
mascotDesignRoutes.get('/admin', authenticate, requireRole('ADMIN'), validateMascotDesignQuery, listAdminMascotDesigns);
mascotDesignRoutes.get('/:id', authenticate, validateMascotDesignId, getMascotDesign);
mascotDesignRoutes.post('/', authenticate, validateBody(createMascotDesignSchema), createMascotDesign);
mascotDesignRoutes.patch('/:id', authenticate, validateMascotDesignId, validateBody(updateMascotDesignSchema), updateMascotDesign);
mascotDesignRoutes.delete('/:id', authenticate, validateMascotDesignId, deleteMascotDesign);
