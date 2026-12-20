import { Router } from 'express';
import {
  createCategory,
  deleteCategory,
  getCategory,
  listCategories,
  updateCategory
} from '../controllers/category.controller.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import {
  createCategorySchema,
  updateCategorySchema,
  validateCategoryIdentifier,
  validateCategoryId
} from '../categories/category.schemas.js';
import { HttpError } from '../utils/http-error.js';

export const categoryRoutes = Router();

categoryRoutes.get('/', listCategories);
categoryRoutes.get('/:id', validateCategoryIdentifier, getCategory);
categoryRoutes.post('/', authenticate, requireRole('ADMIN'), validateBody(createCategorySchema), createCategory);
categoryRoutes.patch('/:id', authenticate, requireRole('ADMIN'), validateCategoryId, validateBody(updateCategorySchema), updateCategory);
categoryRoutes.delete('/:id', authenticate, requireRole('ADMIN'), validateCategoryId, deleteCategory);

categoryRoutes.use((error, _request, response, next) => {
  if (error instanceof HttpError) {
    next(error);
    return;
  }

  console.error('Category API request failed:', error);
  response.status(500).json({ error: 'Unable to process category request' });
});
