import { randomBytes } from 'node:crypto';
import { HttpError } from '../utils/http-error.js';
import { createStatusNotification } from '../notifications/notification.service.js';

const onlinePaymentLifetimeMs = 15 * 60 * 1000;

function cents(value) {
  const [whole, fraction = ''] = value.toString().split('.');
  if (!/^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction)) {
    throw new HttpError(500, 'Stored payment amount is invalid');
  }
  return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
}

function mapPayment(payment) {
  const updatedAt = payment.updatedAt ?? payment.createdAt;
  return {
    id: payment.paymentId.toString(),
    orderId: payment.orderId.toString(),
    orderCode: payment.order.orderCode,
    method: payment.paymentMethod,
    provider: payment.provider,
    transactionCode: payment.transactionCode,
    amount: payment.amount.toString(),
    status: payment.paymentStatus,
    paidAt: payment.paidAt?.toISOString() ?? null,
    createdAt: payment.createdAt.toISOString(),
    updatedAt: payment.updatedAt.toISOString(),
    expiresAt: payment.paymentMethod === 'ONLINE'
      ? new Date(updatedAt.getTime() + onlinePaymentLifetimeMs).toISOString()
      : null
  };
}

function bankTransferConfig(request) {
  const config = request.app.locals.bankTransferConfig;
  const configured = Boolean(config?.bankName && config?.accountName && config?.accountNumber);
  return {
    configured,
    bankName: configured ? config.bankName : null,
    accountName: configured ? config.accountName : null,
    accountNumber: configured ? config.accountNumber : null,
    branch: configured ? config.branch || null : null,
    memoTemplate: config?.memoTemplate || 'IDOLMATE {orderCode}'
  };
}

export async function getPaymentConfig(request, response) {
  response.status(200).json({
    bankTransfer: bankTransferConfig(request),
    onlinePaymentEnabled: Boolean(request.app.locals.onlineSimulationEnabled)
  });
}

function paymentWithOrderInclude() {
  return { order: { select: {
    orderId: true,
    userId: true,
    orderCode: true,
    paymentMethod: true,
    paymentStatus: true,
    orderStatus: true,
    finalAmount: true
  } } };
}

async function lockOrder(transaction, orderId) {
  await transaction.$queryRaw`
    SELECT order_id FROM orders WHERE order_id = ${orderId} FOR UPDATE
  `;
}

async function lockPayment(transaction, paymentId) {
  await transaction.$queryRaw`
    SELECT payment_id FROM payments WHERE payment_id = ${paymentId} FOR UPDATE
  `;
}

function assertOrderPaymentConsistency(payment) {
  if (payment.paymentMethod !== payment.order.paymentMethod) {
    throw new HttpError(409, 'Payment method does not match the order');
  }
  if (cents(payment.amount) !== cents(payment.order.finalAmount)) {
    throw new HttpError(409, 'Payment amount does not match the order total');
  }
  if (payment.order.paymentStatus === 'PAID'
    && payment.paymentStatus !== 'PAID') {
    throw new HttpError(409, 'Order is already paid by another payment');
  }
}

function assertUnpaidOrder(payment) {
  if (payment.order.paymentStatus === 'PAID') {
    throw new HttpError(409, 'Order has already been paid');
  }
  if (payment.order.orderStatus === 'CANCELLED') {
    throw new HttpError(409, 'Cancelled orders cannot be paid');
  }
}

function assertPayableOrderStatus(payment) {
  if (!['PENDING', 'CONFIRMED'].includes(payment.order.orderStatus)) {
    throw new HttpError(409, 'Payment is not allowed in the current order status');
  }
}

function assertBankTransferConfigured(request) {
  if (!bankTransferConfig(request).configured) {
    throw new HttpError(503, 'Bank transfer is not configured');
  }
}

async function loadLockedPayment(transaction, paymentId) {
  const current = await transaction.payment.findUnique({
    where: { paymentId },
    select: { paymentId: true, orderId: true }
  });
  if (!current) throw new HttpError(404, 'Payment not found');
  await lockOrder(transaction, current.orderId);
  await lockPayment(transaction, paymentId);
  const payment = await transaction.payment.findUnique({
    where: { paymentId },
    include: paymentWithOrderInclude()
  });
  if (!payment) throw new HttpError(404, 'Payment not found');
  assertOrderPaymentConsistency(payment);
  return payment;
}

async function loadCustomerOrderPayment(transaction, orderId, userId) {
  const order = await transaction.order.findFirst({
    where: { orderId, userId },
    select: { orderId: true }
  });
  if (!order) throw new HttpError(404, 'Order not found');
  const payment = await transaction.payment.findFirst({
    where: { orderId },
    orderBy: { paymentId: 'desc' },
    select: { paymentId: true }
  });
  if (!payment) throw new HttpError(404, 'Payment not found');
  return loadLockedPayment(transaction, payment.paymentId);
}

async function updatePaymentAndOrder(transaction, payment, result, paymentMetadata = {}) {
  if (result === 'PAID') {
    const anotherPaidPayment = await transaction.payment.findFirst({
      where: {
        orderId: payment.orderId,
        paymentStatus: 'PAID',
        paymentId: { not: payment.paymentId }
      },
      select: { paymentId: true }
    });
    if (anotherPaidPayment) throw new HttpError(409, 'Order has another confirmed payment');
  }

  const now = new Date();
  await transaction.payment.update({
    where: { paymentId: payment.paymentId },
    data: {
      paymentStatus: result,
      paidAt: result === 'PAID' ? now : null,
      updatedAt: now,
      ...paymentMetadata
    }
  });
  await transaction.order.update({
    where: { orderId: payment.orderId },
    data: {
      paymentStatus: result === 'PAID' ? 'PAID' : 'UNPAID',
      updatedAt: now
    }
  });
  if (payment.paymentStatus !== result) {
    await createStatusNotification(transaction, {
      userId: payment.order.userId,
      notificationType: 'PAYMENT',
      referenceType: 'PAYMENT',
      referenceId: payment.paymentId,
      title: 'Cập nhật trạng thái thanh toán',
      subject: `Thanh toán cho đơn hàng ${payment.order.orderCode}`,
      status: result,
      createdAt: now
    });
  }
  return transaction.payment.findUnique({
    where: { paymentId: payment.paymentId },
    include: paymentWithOrderInclude()
  });
}

function assertReceivedAmount(payment, receivedAmount) {
  if (receivedAmount === undefined || cents(receivedAmount) !== cents(payment.amount)) {
    throw new HttpError(409, 'Received amount does not match the order total');
  }
}

async function processAdminResult(transaction, payment, result, receivedAmount) {
  if (payment.paymentStatus === result) {
    if (result === 'PAID') {
      throw new HttpError(409, 'Payment has already been confirmed');
    }
    if (payment.order.paymentStatus !== 'PAID') {
      return payment;
    }
  }
  if (payment.paymentStatus !== 'PENDING') {
    throw new HttpError(409, 'Payment has already reached a different final status');
  }
  assertUnpaidOrder(payment);
  assertPayableOrderStatus(payment);
  if (result === 'PAID') assertReceivedAmount(payment, receivedAmount);
  return updatePaymentAndOrder(transaction, payment, result);
}

export async function listCustomerPayments(request, response) {
  const payments = await request.app.locals.prismaClient.payment.findMany({
    where: {
      order: { is: { orderId: request.paymentOrderId, userId: request.user.userId } }
    },
    include: paymentWithOrderInclude(),
    orderBy: { paymentId: 'asc' }
  });
  if (!payments.length) {
    const ownedOrder = await request.app.locals.prismaClient.order.findFirst({
      where: { orderId: request.paymentOrderId, userId: request.user.userId },
      select: { orderId: true }
    });
    if (!ownedOrder) throw new HttpError(404, 'Order not found');
    throw new HttpError(404, 'Payment not found');
  }
  response.status(200).json({ payments: payments.map(mapPayment) });
}

export async function submitBankTransfer(request, response) {
  assertBankTransferConfigured(request);
  const prisma = request.app.locals.prismaClient;
  try {
    const payment = await prisma.$transaction(async transaction => {
      const current = await loadCustomerOrderPayment(
        transaction,
        request.paymentOrderId,
        request.user.userId
      );
      if (current.paymentMethod !== 'BANK_TRANSFER') {
        throw new HttpError(409, 'Order does not use bank transfer');
      }
      assertUnpaidOrder(current);
      assertPayableOrderStatus(current);
      assertReceivedAmount(current, request.validatedBody.transferredAmount);
      if (current.paymentStatus === 'PAID') {
        throw new HttpError(409, 'Payment has already been confirmed');
      }
      const statusChanged = current.paymentStatus !== 'PENDING';
      const now = new Date();
      await transaction.payment.update({
        where: { paymentId: current.paymentId },
        data: {
          provider: 'BANK_TRANSFER',
          transactionCode: request.validatedBody.transactionCode,
          amount: current.order.finalAmount,
          paymentStatus: 'PENDING',
          paidAt: null,
          updatedAt: now
        }
      });
      if (statusChanged) {
        await createStatusNotification(transaction, {
          userId: current.order.userId,
          notificationType: 'PAYMENT',
          referenceType: 'PAYMENT',
          referenceId: current.paymentId,
          title: 'Cập nhật trạng thái thanh toán',
          subject: `Thanh toán cho đơn hàng ${current.order.orderCode}`,
          status: 'PENDING',
          createdAt: now
        });
      }
      return transaction.payment.findUnique({
        where: { paymentId: current.paymentId },
        include: paymentWithOrderInclude()
      });
    });
    response.status(200).json({
      payment: mapPayment(payment),
      message: 'Transfer details submitted for ADMIN review'
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new HttpError(409, 'Transaction code has already been submitted');
    }
    throw error;
  }
}

export async function initiateOnlinePayment(request, response) {
  if (!request.app.locals.onlineSimulationEnabled) {
    throw new HttpError(503, 'Online QR payment is unavailable');
  }
  const payment = await request.app.locals.prismaClient.$transaction(async transaction => {
    const current = await loadCustomerOrderPayment(
      transaction,
      request.paymentOrderId,
      request.user.userId
    );
    if (current.paymentMethod !== 'ONLINE' || current.provider !== 'IDOLMATE_QR_LOCAL') {
      throw new HttpError(409, 'Order does not use IDOLMATE Pay');
    }
    if (current.paymentStatus === 'PAID') return current;
    assertUnpaidOrder(current);
    assertPayableOrderStatus(current);
    return current;
  });
  response.status(200).json({ payment: mapPayment(payment) });
}

export async function retryOnlinePayment(request, response) {
  if (!request.app.locals.onlineSimulationEnabled) {
    throw new HttpError(503, 'Online QR payment is unavailable');
  }
  const payment = await request.app.locals.prismaClient.$transaction(async transaction => {
    const current = await loadCustomerOrderPayment(
      transaction,
      request.paymentOrderId,
      request.user.userId
    );
    if (current.paymentMethod !== 'ONLINE' || current.provider !== 'IDOLMATE_QR_LOCAL') {
      throw new HttpError(409, 'Order does not use IDOLMATE Pay');
    }
    if (current.paymentStatus === 'PAID') return current;
    assertUnpaidOrder(current);
    assertPayableOrderStatus(current);
    if (!['PENDING', 'FAILED'].includes(current.paymentStatus)) {
      throw new HttpError(409, 'Payment cannot be restarted');
    }
    const expiresAt = new Date(current.updatedAt || current.createdAt).getTime()
      + onlinePaymentLifetimeMs;
    if (current.paymentStatus === 'PENDING' && Date.now() < expiresAt) return current;

    const now = new Date();
    await transaction.payment.update({
      where: { paymentId: current.paymentId },
      data: {
        provider: 'IDOLMATE_QR_LOCAL',
        transactionCode: null,
        amount: current.order.finalAmount,
        paymentStatus: 'PENDING',
        paidAt: null,
        updatedAt: now
      }
    });
    if (current.paymentStatus !== 'PENDING') {
      await createStatusNotification(transaction, {
        userId: current.order.userId,
        notificationType: 'PAYMENT',
        referenceType: 'PAYMENT',
        referenceId: current.paymentId,
        title: 'Cập nhật trạng thái thanh toán',
        subject: `Thanh toán cho đơn hàng ${current.order.orderCode}`,
        status: 'PENDING',
        createdAt: now
      });
    }
    return transaction.payment.findUnique({
      where: { paymentId: current.paymentId },
      include: paymentWithOrderInclude()
    });
  });
  response.status(200).json({ payment: mapPayment(payment) });
}

export async function confirmOnlinePayment(request, response) {
  if (!request.app.locals.onlineSimulationEnabled) {
    throw new HttpError(503, 'Online QR payment is unavailable');
  }
  const result = await request.app.locals.prismaClient.$transaction(async transaction => {
    const current = await loadCustomerOrderPayment(
      transaction,
      request.paymentOrderId,
      request.user.userId
    );
    if (current.paymentMethod !== 'ONLINE' || current.provider !== 'IDOLMATE_QR_LOCAL') {
      throw new HttpError(409, 'Order does not use IDOLMATE Pay');
    }
    if (current.paymentStatus === 'PAID' && current.order.paymentStatus === 'PAID') {
      return { payment: current, expired: false };
    }
    assertUnpaidOrder(current);
    assertPayableOrderStatus(current);
    if (current.paymentStatus !== 'PENDING') {
      throw new HttpError(409, 'Payment is not pending');
    }
    const expiresAt = new Date(current.updatedAt || current.createdAt).getTime()
      + onlinePaymentLifetimeMs;
    if (Date.now() >= expiresAt) {
      return {
        payment: await updatePaymentAndOrder(transaction, current, 'FAILED'),
        expired: true
      };
    }
    const payment = await updatePaymentAndOrder(transaction, current, 'PAID', {
      provider: 'IDOLMATE_QR_LOCAL',
      transactionCode: `IMQR-${randomBytes(10).toString('hex').toUpperCase()}`
    });
    return { payment, expired: false };
  });
  if (result.expired) {
    response.status(410).json({
      error: 'Payment session expired',
      payment: mapPayment(result.payment)
    });
    return;
  }
  response.status(200).json({ payment: mapPayment(result.payment) });
}

export async function reviewBankTransfer(request, response) {
  const prisma = request.app.locals.prismaClient;
  const result = request.validatedBody;
  const payment = await prisma.$transaction(async transaction => {
    const current = await loadLockedPayment(transaction, request.paymentId);
    if (current.paymentMethod !== 'BANK_TRANSFER'
      || current.provider !== 'BANK_TRANSFER'
      || !current.transactionCode) {
      throw new HttpError(409, 'Payment has no pending bank transfer details');
    }
    return processAdminResult(
      transaction,
      current,
      result.result,
      result.receivedAmount
    );
  });
  response.status(200).json({ payment: mapPayment(payment) });
}

export async function setMockOnlineResult(request, response) {
  throw new HttpError(501, 'Online payment provider is not integrated');
}

export async function collectCodPayment(request, response) {
  const prisma = request.app.locals.prismaClient;
  const payment = await prisma.$transaction(async transaction => {
    const current = await loadLockedPayment(transaction, request.paymentId);
    if (current.paymentMethod !== 'COD') {
      throw new HttpError(409, 'Payment is not COD');
    }
    assertUnpaidOrder(current);
    if (current.order.orderStatus !== 'DELIVERED') {
      throw new HttpError(409, 'COD can only be collected after delivery');
    }
    if (current.paymentStatus !== 'PENDING') {
      throw new HttpError(409, 'COD payment is not pending');
    }
    assertReceivedAmount(current, request.validatedBody.receivedAmount);
    return updatePaymentAndOrder(
      transaction,
      current,
      'PAID'
    );
  });
  response.status(200).json({ payment: mapPayment(payment) });
}

function adminPaymentWhere(query) {
  return {
    ...(query.status ? { paymentStatus: query.status } : {}),
    ...(query.method ? { paymentMethod: query.method } : {}),
    ...(query.q ? {
      OR: [
        { transactionCode: { contains: query.q } },
        { order: { is: { orderCode: { contains: query.q } } } }
      ]
    } : {})
  };
}

export async function listAdminPayments(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.paymentQuery;
  const where = adminPaymentWhere(query);
  const [total, payments] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      include: paymentWithOrderInclude(),
      orderBy: { paymentId: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);
  response.status(200).json({
    payments: payments.map(mapPayment),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function getAdminPayment(request, response) {
  const payment = await request.app.locals.prismaClient.payment.findUnique({
    where: { paymentId: request.paymentId },
    include: paymentWithOrderInclude()
  });
  if (!payment) throw new HttpError(404, 'Payment not found');
  response.status(200).json({ payment: mapPayment(payment) });
}
