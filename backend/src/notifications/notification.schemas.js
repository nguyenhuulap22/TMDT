import { z } from 'zod';

const bigintId = label => z.string()
  .regex(/^[1-9]\d*$/, `${label} must be a positive integer`)
  .refine(value => !/^[1-9]\d*$/.test(value)
    || BigInt(value) <= 9223372036854775807n, {
    message: `${label} is out of range`
  })
  .transform(value => BigInt(value));

const readFilter = z.enum(['true', 'false'])
  .transform(value => value === 'true');

const paginationFields = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
};

export const notificationListSchema = z.object({
  ...paginationFields,
  isRead: readFilter.optional()
}).strict();

export const adminNotificationListSchema = z.object({
  ...paginationFields,
  isRead: readFilter.optional(),
  notificationType: z.string().trim().min(1).max(20).optional(),
  userId: bigintId('User ID').optional()
}).strict();

const customerRecipient = z.object({
  type: z.literal('CUSTOMER'),
  userId: bigintId('User ID')
}).strict();
const allActiveCustomersRecipient = z.object({
  type: z.literal('ALL_ACTIVE_CUSTOMERS')
}).strict();

export const createAdminNotificationSchema = z.object({
  recipient: z.discriminatedUnion('type', [
    customerRecipient,
    allActiveCustomersRecipient
  ]),
  notificationType: z.enum([
    'SYSTEM',
    'PROMOTION',
    'ORDER',
    'PAYMENT',
    'SHIPMENT'
  ]),
  title: z.string().trim().min(1).max(150),
  message: z.string().trim().min(1).max(10000),
  referenceType: z.string().trim().min(1).max(30).optional(),
  referenceId: bigintId('Reference ID').optional()
}).strict().refine(value => (
  (value.referenceType === undefined) === (value.referenceId === undefined)
), {
  message: 'Reference type and ID must be provided together'
});

function validateId(request, response, next) {
  const result = bigintId('Notification ID').safeParse(request.params.id);
  if (!result.success) {
    response.status(400).json({
      error: 'Invalid notification ID',
      details: result.error.issues.map(issue => issue.message)
    });
    return;
  }
  request.notificationId = result.data;
  next();
}

function validateList(schema, property) {
  return (request, response, next) => {
    const result = schema.safeParse(request.query);
    if (!result.success) {
      response.status(400).json({
        error: 'Invalid notification query',
        details: result.error.issues.map(issue => ({
          field: issue.path.join('.'),
          message: issue.message
        }))
      });
      return;
    }
    request[property] = result.data;
    next();
  };
}

export const validateNotificationId = validateId;
export const validateNotificationListQuery = validateList(
  notificationListSchema,
  'notificationQuery'
);
export const validateAdminNotificationListQuery = validateList(
  adminNotificationListSchema,
  'adminNotificationQuery'
);
