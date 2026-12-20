import { HttpError } from '../utils/http-error.js';

function mapNotification(notification, { adminView = false } = {}) {
  const result = {
    id: notification.notificationId.toString(),
    type: notification.notificationType,
    title: notification.title,
    message: notification.message,
    reference: notification.referenceType === null
      ? null
      : {
          type: notification.referenceType,
          id: notification.referenceId?.toString() ?? null
        },
    isRead: notification.isRead,
    createdAt: notification.createdAt.toISOString()
  };

  if (adminView) {
    result.recipient = {
      id: notification.user.userId.toString(),
      username: notification.user.username,
      fullName: notification.user.fullName
    };
  }

  return result;
}

function listOptions(query) {
  return {
    skip: (query.page - 1) * query.limit,
    take: query.limit,
    orderBy: [
      { createdAt: query.sortOrder },
      { notificationId: query.sortOrder }
    ]
  };
}

function paginatedResponse(notifications, total, query, options) {
  return {
    notifications: notifications.map(notification => (
      mapNotification(notification, options)
    )),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  };
}

export async function listCustomerNotifications(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.notificationQuery;
  const where = {
    userId: request.user.userId,
    ...(query.isRead === undefined ? {} : { isRead: query.isRead })
  };
  const [total, notifications] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      ...listOptions(query)
    })
  ]);
  response.status(200).json(paginatedResponse(notifications, total, query));
}

export async function getUnreadNotificationCount(request, response) {
  const count = await request.app.locals.prismaClient.notification.count({
    where: { userId: request.user.userId, isRead: false }
  });
  response.status(200).json({ unreadCount: count });
}

export async function markNotificationRead(request, response) {
  const result = await request.app.locals.prismaClient.notification.updateMany({
    where: {
      notificationId: request.notificationId,
      userId: request.user.userId
    },
    data: { isRead: true }
  });
  if (result.count === 0) throw new HttpError(404, 'Notification not found');
  response.status(200).json({ message: 'Notification marked as read' });
}

export async function markAllNotificationsRead(request, response) {
  const result = await request.app.locals.prismaClient.notification.updateMany({
    where: { userId: request.user.userId, isRead: false },
    data: { isRead: true }
  });
  response.status(200).json({ updatedCount: result.count });
}

export async function deleteCustomerNotification(request, response) {
  const result = await request.app.locals.prismaClient.notification.deleteMany({
    where: {
      notificationId: request.notificationId,
      userId: request.user.userId
    }
  });
  if (result.count === 0) throw new HttpError(404, 'Notification not found');
  response.status(200).json({ message: 'Notification deleted' });
}

export async function listAdminNotifications(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.adminNotificationQuery;
  const where = {
    ...(query.isRead === undefined ? {} : { isRead: query.isRead }),
    ...(query.notificationType ? { notificationType: query.notificationType } : {}),
    ...(query.userId ? { userId: query.userId } : {})
  };
  const [total, notifications] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      include: {
        user: { select: { userId: true, username: true, fullName: true } }
      },
      ...listOptions(query)
    })
  ]);
  response.status(200).json(paginatedResponse(
    notifications,
    total,
    query,
    { adminView: true }
  ));
}

export async function createAdminNotification(request, response) {
  const prisma = request.app.locals.prismaClient;
  const input = request.validatedBody;
  const result = await prisma.$transaction(async transaction => {
    let recipients;
    if (input.recipient.type === 'CUSTOMER') {
      const recipient = await transaction.user.findFirst({
        where: {
          userId: input.recipient.userId,
          role: 'CUSTOMER',
          status: 'ACTIVE'
        },
        select: { userId: true }
      });
      if (!recipient) throw new HttpError(404, 'Active customer not found');
      recipients = [recipient];
    } else {
      recipients = await transaction.user.findMany({
        where: { role: 'CUSTOMER', status: 'ACTIVE' },
        select: { userId: true }
      });
      if (recipients.length === 0) {
        throw new HttpError(409, 'No active customers are available');
      }
    }

    const created = await transaction.notification.createMany({
      data: recipients.map(recipient => ({
        userId: recipient.userId,
        notificationType: input.notificationType,
        title: input.title,
        message: input.message,
        referenceType: input.referenceType ?? null,
        referenceId: input.referenceId ?? null,
        isRead: false,
        createdAt: new Date()
      }))
    });
    return created.count;
  });

  response.status(201).json({ notificationsCreated: result });
}
