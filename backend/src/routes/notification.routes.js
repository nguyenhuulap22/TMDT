import { Router } from 'express';
import {
  createAdminNotification,
  deleteCustomerNotification,
  getUnreadNotificationCount,
  listAdminNotifications,
  listCustomerNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from '../controllers/notification.controller.js';
import {
  createAdminNotificationSchema,
  validateAdminNotificationListQuery,
  validateNotificationId,
  validateNotificationListQuery
} from '../notifications/notification.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const notificationRoutes = Router();

notificationRoutes.use(authenticate);
notificationRoutes.get(
  '/admin',
  requireRole('ADMIN'),
  validateAdminNotificationListQuery,
  listAdminNotifications
);
notificationRoutes.post(
  '/admin',
  requireRole('ADMIN'),
  validateBody(createAdminNotificationSchema),
  createAdminNotification
);
notificationRoutes.get('/unread-count', requireRole('CUSTOMER'), getUnreadNotificationCount);
notificationRoutes.patch('/read-all', requireRole('CUSTOMER'), markAllNotificationsRead);
notificationRoutes.get(
  '/',
  requireRole('CUSTOMER'),
  validateNotificationListQuery,
  listCustomerNotifications
);
notificationRoutes.patch(
  '/:id/read',
  requireRole('CUSTOMER'),
  validateNotificationId,
  markNotificationRead
);
notificationRoutes.delete(
  '/:id',
  requireRole('CUSTOMER'),
  validateNotificationId,
  deleteCustomerNotification
);
