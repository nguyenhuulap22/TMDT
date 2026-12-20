import { Router } from 'express';
import {
  cancelCustomerOrder,
  createOrder,
  getAdminOrder,
  getCustomerOrder,
  listAdminOrders,
  listCustomerOrders,
  updateAdminOrderStatus
} from '../controllers/order.controller.js';
import {
  adminOrderStatusSchema,
  cancelOrderSchema,
  createOrderSchema,
  validateAdminOrderQuery,
  validateCustomerOrderQuery,
  validateOrderId
} from '../orders/order.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const orderRoutes = Router();

orderRoutes.use(authenticate);
orderRoutes.get('/', validateCustomerOrderQuery, listCustomerOrders);
orderRoutes.post('/', validateBody(createOrderSchema), createOrder);
orderRoutes.get('/admin', requireRole('ADMIN'), validateAdminOrderQuery, listAdminOrders);
orderRoutes.get('/admin/:id', requireRole('ADMIN'), validateOrderId, getAdminOrder);
orderRoutes.patch(
  '/admin/:id/status',
  requireRole('ADMIN'),
  validateOrderId,
  validateBody(adminOrderStatusSchema),
  updateAdminOrderStatus
);
orderRoutes.get('/:id', validateOrderId, getCustomerOrder);
orderRoutes.post(
  '/:id/cancel',
  validateOrderId,
  validateBody(cancelOrderSchema),
  cancelCustomerOrder
);
