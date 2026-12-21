import { HttpError } from '../utils/http-error.js';
import { createStatusNotification } from '../notifications/notification.service.js';

const shipmentInclude = {
  statusHistory: {
    orderBy: [{ createdAt: 'asc' }, { historyId: 'asc' }]
  },
  order: {
    select: {
      orderId: true,
      orderCode: true,
      userId: true,
      orderStatus: true,
      paymentMethod: true,
      paymentStatus: true,
      shippingMethod: true,
      shippingFee: true
    }
  }
};

const shipmentTransitions = {
  PENDING: ['PREPARING', 'FAILED', 'CANCELLED'],
  PREPARING: ['SHIPPING', 'FAILED', 'CANCELLED'],
  SHIPPING: ['DELIVERED', 'FAILED', 'RETURNED'],
  FAILED: ['PREPARING', 'CANCELLED'],
  DELIVERED: ['RETURNED'],
  RETURNED: [],
  CANCELLED: []
};

function mapShipment(shipment) {
  return {
    id: shipment.shipmentId.toString(),
    orderId: shipment.orderId.toString(),
    orderCode: shipment.order.orderCode,
    provider: shipment.shippingProvider,
    trackingCode: shipment.trackingCode,
    method: shipment.shippingMethod,
    fee: shipment.shippingFee.toString(),
    status: shipment.shipmentStatus,
    orderStatus: shipment.order.orderStatus,
    shippedAt: shipment.shippedAt?.toISOString() ?? null,
    deliveredAt: shipment.deliveredAt?.toISOString() ?? null,
    createdAt: shipment.createdAt.toISOString(),
    updatedAt: shipment.updatedAt.toISOString(),
    statusHistory: (shipment.statusHistory ?? []).map(history => ({
      id: history.historyId.toString(),
      oldStatus: history.oldStatus,
      newStatus: history.newStatus,
      note: history.note,
      changedBy: history.changedBy?.toString() ?? null,
      createdAt: history.createdAt.toISOString()
    }))
  };
}

async function lockOrder(transaction, orderId) {
  await transaction.$queryRaw`
    SELECT order_id FROM orders WHERE order_id = ${orderId} FOR UPDATE
  `;
}

async function lockShipment(transaction, shipmentId) {
  await transaction.$queryRaw`
    SELECT shipment_id FROM shipments WHERE shipment_id = ${shipmentId} FOR UPDATE
  `;
}

function assertOrderEligible(order) {
  if (order.orderStatus !== 'PROCESSING') {
    throw new HttpError(409, 'Order must be PROCESSING before shipment preparation');
  }
  if (order.paymentMethod === 'COD') return;
  if (!['BANK_TRANSFER', 'ONLINE'].includes(order.paymentMethod)
    || order.paymentStatus !== 'PAID') {
    throw new HttpError(409, 'Order must be paid before shipment preparation');
  }
}

export async function createShipment(request, response) {
  const prisma = request.app.locals.prismaClient;
  try {
    const shipment = await prisma.$transaction(async transaction => {
      await lockOrder(transaction, request.shipmentOrderId);
      const order = await transaction.order.findUnique({
        where: { orderId: request.shipmentOrderId },
        include: { shipment: true }
      });
      if (!order) throw new HttpError(404, 'Order not found');
      assertOrderEligible(order);

      const existing = order.shipment
        ?? await transaction.shipment.findUnique({
          where: { orderId: order.orderId }
        });
      const oldShipmentStatus = existing?.shipmentStatus ?? null;
      if (existing && (
        existing.shipmentStatus !== 'PENDING'
        || existing.shippingProvider !== null
        || existing.trackingCode !== null
        || existing.shippingMethod !== null
      )) {
        throw new HttpError(409, 'Shipment already exists for this order');
      }

      const now = new Date();
      const shipmentData = {
        shippingProvider: request.validatedBody.shippingProvider,
        trackingCode: request.validatedBody.trackingCode,
        shippingMethod: request.validatedBody.shippingMethod,
        shippingFee: order.shippingFee,
        shipmentStatus: 'PREPARING',
        shippedAt: null,
        deliveredAt: null,
        updatedAt: now
      };
      const saved = existing
        ? await transaction.shipment.update({
          where: { shipmentId: existing.shipmentId },
          data: shipmentData
        })
        : await transaction.shipment.create({
          data: {
            orderId: order.orderId,
            ...shipmentData,
            createdAt: now
          }
        });
      await transaction.order.update({
        where: { orderId: order.orderId },
        data: { shippingMethod: request.validatedBody.shippingMethod, updatedAt: now }
      });
      await transaction.shipmentStatusHistory.create({
        data: {
          shipmentId: saved.shipmentId,
          oldStatus: oldShipmentStatus,
          newStatus: 'PREPARING',
          note: 'Đã chuẩn bị thông tin vận đơn thủ công',
          changedBy: request.user.userId,
          createdAt: now
        }
      });
      await createStatusNotification(transaction, {
        userId: order.userId,
        notificationType: 'SHIPMENT',
        referenceType: 'SHIPMENT',
        referenceId: saved.shipmentId,
        title: 'Cập nhật vận chuyển',
        subject: `Vận chuyển đơn hàng ${order.orderCode}`,
        status: 'PREPARING',
        createdAt: now
      });
      return transaction.shipment.findUnique({
        where: { shipmentId: saved.shipmentId },
        include: shipmentInclude
      });
    });
    response.status(201).json({ shipment: mapShipment(shipment) });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new HttpError(409, 'Tracking code is already assigned to another shipment');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Order or shipment not found');
    }
    throw error;
  }
}

async function loadLockedShipment(transaction, shipmentId) {
  const current = await transaction.shipment.findUnique({
    where: { shipmentId },
    select: { shipmentId: true, orderId: true }
  });
  if (!current) throw new HttpError(404, 'Shipment not found');
  await lockOrder(transaction, current.orderId);
  await lockShipment(transaction, shipmentId);
  const shipment = await transaction.shipment.findUnique({
    where: { shipmentId },
    include: shipmentInclude
  });
  if (!shipment) throw new HttpError(404, 'Shipment not found');
  return shipment;
}

function nextOrderStatus(shipment, nextShipmentStatus) {
  const orderStatus = shipment.order.orderStatus;
  if (nextShipmentStatus === 'PREPARING') {
    if (!['PROCESSING', 'SHIPPING'].includes(orderStatus)) {
      throw new HttpError(409, 'Order cannot return to shipment preparation');
    }
    return orderStatus === 'SHIPPING' ? 'PROCESSING' : orderStatus;
  }
  if (nextShipmentStatus === 'SHIPPING') {
    if (!['PROCESSING', 'SHIPPING'].includes(orderStatus)) {
      throw new HttpError(409, 'Order must be PROCESSING before shipping');
    }
    return 'SHIPPING';
  }
  if (nextShipmentStatus === 'DELIVERED') {
    if (!['SHIPPING', 'DELIVERED'].includes(orderStatus)) {
      throw new HttpError(409, 'Order must be SHIPPING before delivery completion');
    }
    return 'DELIVERED';
  }
  if (nextShipmentStatus === 'RETURNED') {
    if (!['SHIPPING', 'DELIVERED', 'RETURNED'].includes(orderStatus)) {
      throw new HttpError(409, 'Order cannot be returned before shipping');
    }
    return 'RETURNED';
  }
  if (nextShipmentStatus === 'FAILED') {
    if (!['PROCESSING', 'SHIPPING'].includes(orderStatus)) {
      throw new HttpError(409, 'Shipment cannot fail in the current order status');
    }
    return orderStatus === 'SHIPPING' ? 'PROCESSING' : orderStatus;
  }
  if (nextShipmentStatus === 'CANCELLED') {
    if (orderStatus !== 'CANCELLED') {
      throw new HttpError(409, 'Cancel the order before cancelling its shipment');
    }
    return orderStatus;
  }
  throw new HttpError(409, 'Shipment status is not supported');
}

function shipmentTimestamps(shipment, nextStatus, now) {
  if (nextStatus === 'PREPARING' && shipment.shipmentStatus === 'FAILED') {
    return { shippedAt: null, deliveredAt: null };
  }
  if (nextStatus === 'SHIPPING') {
    return { shippedAt: now, deliveredAt: null };
  }
  if (nextStatus === 'DELIVERED') return { deliveredAt: now };
  return {};
}

export async function updateShipment(request, response) {
  const prisma = request.app.locals.prismaClient;
  try {
    const shipment = await prisma.$transaction(async transaction => {
      const current = await loadLockedShipment(transaction, request.shipmentId);
      const { status: requestedStatus, note, ...shipmentFields } = request.validatedBody;
      const nextStatus = requestedStatus ?? current.shipmentStatus;
      const metadataChanged = Object.keys(shipmentFields).length > 0;
      const statusChanged = nextStatus !== current.shipmentStatus;

      if (current.order.orderStatus === 'CANCELLED' && nextStatus !== 'CANCELLED') {
        throw new HttpError(409, 'Cancelled orders cannot be updated for shipment');
      }
      if (statusChanged
        && !shipmentTransitions[current.shipmentStatus]?.includes(nextStatus)) {
        throw new HttpError(
          409,
          `Shipment cannot transition from ${current.shipmentStatus} to ${nextStatus}`
        );
      }
      const returnAfterDelivery = current.shipmentStatus === 'DELIVERED'
        && statusChanged
        && nextStatus === 'RETURNED';
      if (['DELIVERED', 'RETURNED', 'CANCELLED'].includes(current.shipmentStatus)
        && (metadataChanged || (statusChanged && !returnAfterDelivery))) {
        throw new HttpError(409, 'Completed shipment details cannot be changed');
      }
      if (!statusChanged && !metadataChanged) {
        return current;
      }

      const mergedProvider = shipmentFields.shippingProvider ?? current.shippingProvider;
      const mergedTrackingCode = shipmentFields.trackingCode ?? current.trackingCode;
      const mergedMethod = shipmentFields.shippingMethod ?? current.shippingMethod;
      if (nextStatus === 'SHIPPING' && (!mergedProvider || !mergedTrackingCode || !mergedMethod)) {
        throw new HttpError(409, 'Carrier, tracking code and shipping method are required before shipping');
      }
      const orderStatus = statusChanged
        ? nextOrderStatus(current, nextStatus)
        : current.order.orderStatus;
      const oldOrderStatus = current.order.orderStatus;
      if (['PREPARING', 'SHIPPING', 'DELIVERED', 'FAILED'].includes(nextStatus)
        && current.order.paymentMethod !== 'COD'
        && current.order.paymentStatus !== 'PAID') {
        throw new HttpError(409, 'Order must be paid before shipment proceeds');
      }
      const now = new Date();
      const saved = await transaction.shipment.update({
        where: { shipmentId: current.shipmentId },
        data: {
          ...shipmentFields,
          shipmentStatus: nextStatus,
          ...(statusChanged ? shipmentTimestamps(current, nextStatus, now) : {}),
          updatedAt: now
        }
      });

      if (shipmentFields.shippingMethod !== undefined || orderStatus !== current.order.orderStatus) {
        await transaction.order.update({
          where: { orderId: current.orderId },
          data: {
            ...(shipmentFields.shippingMethod === undefined
              ? {}
              : { shippingMethod: shipmentFields.shippingMethod }),
            ...(orderStatus === current.order.orderStatus
              ? {}
              : { orderStatus, updatedAt: now })
          }
        });
      }
      if (orderStatus !== oldOrderStatus) {
        await transaction.orderStatusHistory.create({
          data: {
            orderId: current.orderId,
            oldStatus: oldOrderStatus,
            newStatus: orderStatus,
            note: `Shipment status changed to ${nextStatus}`,
            changedBy: request.user.userId,
            createdAt: now
          }
        });
        await createStatusNotification(transaction, {
          userId: current.order.userId,
          notificationType: 'ORDER',
          referenceType: 'ORDER',
          referenceId: current.orderId,
          title: 'Cập nhật trạng thái đơn hàng',
          subject: `Đơn hàng ${current.order.orderCode}`,
          status: orderStatus,
          createdAt: now
        });
      }
      if (statusChanged) {
        await transaction.shipmentStatusHistory.create({
          data: {
            shipmentId: current.shipmentId,
            oldStatus: current.shipmentStatus,
            newStatus: nextStatus,
            note: note ?? null,
            changedBy: request.user.userId,
            createdAt: now
          }
        });
        await createStatusNotification(transaction, {
          userId: current.order.userId,
          notificationType: 'SHIPMENT',
          referenceType: 'SHIPMENT',
          referenceId: current.shipmentId,
          title: 'Cập nhật vận chuyển',
          subject: `Vận chuyển đơn hàng ${current.order.orderCode}`,
          status: nextStatus,
          createdAt: now
        });
      }
      return transaction.shipment.findUnique({
        where: { shipmentId: saved.shipmentId },
        include: shipmentInclude
      });
    });
    response.status(200).json({ shipment: mapShipment(shipment) });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new HttpError(409, 'Tracking code is already assigned to another shipment');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Shipment or order not found');
    }
    throw error;
  }
}

export async function getCustomerShipment(request, response) {
  const order = await request.app.locals.prismaClient.order.findFirst({
    where: { orderId: request.shipmentOrderId, userId: request.user.userId },
    include: { shipment: { include: shipmentInclude } }
  });
  if (!order) throw new HttpError(404, 'Order not found');
  response.status(200).json({
    orderId: order.orderId.toString(),
    orderCode: order.orderCode,
    orderStatus: order.orderStatus,
    shipment: order.shipment ? mapShipment(order.shipment) : null
  });
}

export async function getAdminShipmentByOrder(request, response) {
  const order = await request.app.locals.prismaClient.order.findUnique({
    where: { orderId: request.shipmentOrderId },
    select: { orderId: true }
  });
  if (!order) throw new HttpError(404, 'Order not found');
  const shipment = await request.app.locals.prismaClient.shipment.findUnique({
    where: { orderId: order.orderId },
    include: shipmentInclude
  });
  if (!shipment) throw new HttpError(404, 'Shipment not found');
  response.status(200).json({ shipment: mapShipment(shipment) });
}
