import { Router } from 'express';
import {
  changePassword,
  getAdminCustomer,
  getProfile,
  listAdminCustomers,
  updateAdminCustomerStatus,
  updateProfile
} from '../controllers/user.controller.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import {
  changePasswordSchema,
  updateCustomerStatusSchema,
  updateUserSchema,
  validateAdminCustomerQuery,
  validateUserId
} from '../auth/auth.schemas.js';

export const userRoutes = Router();

userRoutes.use(authenticate);
userRoutes.get('/admin/customers', requireRole('ADMIN'), validateAdminCustomerQuery, listAdminCustomers);
userRoutes.get('/admin/customers/:id', requireRole('ADMIN'), validateUserId, getAdminCustomer);
userRoutes.patch(
  '/admin/customers/:id/status',
  requireRole('ADMIN'),
  validateUserId,
  validateBody(updateCustomerStatusSchema),
  updateAdminCustomerStatus
);
userRoutes.get('/me', getProfile);
userRoutes.patch('/me', validateBody(updateUserSchema), updateProfile);
userRoutes.patch('/me/password', validateBody(changePasswordSchema), changePassword);
