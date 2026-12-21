import { z } from 'zod';

function bigintId(label) {
  return z.string()
    .regex(/^[1-9]\d*$/, `${label} must be a positive integer`)
    .refine(value => !/^[1-9]\d*$/.test(value)
      || BigInt(value) <= 9223372036854775807n, {
      message: `${label} is out of range`
    })
    .transform(value => BigInt(value));
}

export const shipmentStatus = z.enum([
  'PENDING',
  'PREPARING',
  'SHIPPING',
  'DELIVERED',
  'FAILED',
  'RETURNED',
  'CANCELLED'
]);

export const createShipmentSchema = z.object({
  shippingProvider: z.string().trim().min(1).max(100),
  trackingCode: z.string().trim().min(1).max(100),
  shippingMethod: z.string().trim().min(1).max(30)
}).strict();

export const updateShipmentSchema = z.object({
  shippingProvider: z.string().trim().min(1).max(100).optional(),
  trackingCode: z.string().trim().min(1).max(100).optional(),
  shippingMethod: z.string().trim().min(1).max(30).optional(),
  status: shipmentStatus.optional(),
  note: z.string().trim().min(1).max(1000).optional()
}).strict().refine(value => Object.keys(value).length > 0, {
  message: 'Provide at least one shipment field to update'
}).refine(value => Object.keys(value).some(key => key !== 'note'), {
  message: 'A status or shipment detail change is required'
});

function validateId(request, response, next, parameter, property, label) {
  const result = bigintId(label).safeParse(request.params[parameter]);
  if (!result.success) {
    response.status(400).json({
      error: `Invalid ${label.toLowerCase()}`,
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }
  request[property] = result.data;
  next();
}

export function validateShipmentId(request, response, next) {
  validateId(request, response, next, 'shipmentId', 'shipmentId', 'Shipment ID');
}

export function validateShipmentOrderId(request, response, next) {
  validateId(request, response, next, 'orderId', 'shipmentOrderId', 'Order ID');
}
