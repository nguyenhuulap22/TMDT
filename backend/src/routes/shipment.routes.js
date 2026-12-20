import { Router } from 'express';
import {
  createShipment,
  getAdminShipmentByOrder,
  getCustomerShipment,
  updateShipment
} from '../controllers/shipment.controller.js';
import {
  createShipmentSchema,
  updateShipmentSchema,
  validateShipmentId,
  validateShipmentOrderId
} from '../shipments/shipment.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const shipmentRoutes = Router();

shipmentRoutes.use(authenticate);
shipmentRoutes.get('/orders/:orderId', validateShipmentOrderId, getCustomerShipment);
shipmentRoutes.get(
  '/admin/orders/:orderId',
  requireRole('ADMIN'),
  validateShipmentOrderId,
  getAdminShipmentByOrder
);
shipmentRoutes.post(
  '/admin/orders/:orderId',
  requireRole('ADMIN'),
  validateShipmentOrderId,
  validateBody(createShipmentSchema),
  createShipment
);
shipmentRoutes.patch(
  '/admin/:shipmentId',
  requireRole('ADMIN'),
  validateShipmentId,
  validateBody(updateShipmentSchema),
  updateShipment
);
