import { HttpError } from '../utils/http-error.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { toSafeUser } from '../utils/user-response.js';
import { createAccessToken } from '../utils/jwt-token.js';

const adminCustomerSelect = {
  userId: true,
  username: true,
  email: true,
  fullName: true,
  phone: true,
  avatarUrl: true,
  role: true,
  status: true,
  emailVerifiedAt: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true
};

function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

function customerOrderResponse(order) {
  return {
    id: order.orderId.toString(),
    orderCode: order.orderCode,
    status: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    total: order.finalAmount.toString(),
    itemCount: order._count?.items ?? 0,
    createdAt: order.createdAt.toISOString()
  };
}

export function getProfile(request, response) {
  response.status(200).json({ user: toSafeUser(request.user) });
}

export async function updateProfile(request, response) {
  const prisma = request.app.locals.prismaClient;

  try {
    const user = await prisma.user.update({
      where: { userId: request.user.userId },
      data: {
        ...request.validatedBody,
        updatedAt: new Date()
      }
    });

    response.status(200).json({ user: toSafeUser(user) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Username is already taken');
    }
    throw error;
  }
}

export async function changePassword(request, response) {
  const { currentPassword, newPassword } = request.validatedBody;

  if (!await verifyPassword(currentPassword, request.user.passwordHash)) {
    throw new HttpError(401, 'Current password is incorrect');
  }

  const prisma = request.app.locals.prismaClient;
  const updatedUser = await prisma.user.update({
    where: { userId: request.user.userId },
    data: {
      passwordHash: await hashPassword(newPassword),
      authVersion: { increment: 1 },
      updatedAt: new Date()
    }
  });

  response.status(200).json({
    message: 'Password changed successfully',
    token: createAccessToken(request, updatedUser),
    user: toSafeUser(updatedUser)
  });
}

export async function listAdminCustomers(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { q, status, page, limit } = request.customerQuery;
  const where = {
    role: 'CUSTOMER',
    ...(status ? { status } : {}),
    ...(q ? {
      OR: [
        { fullName: { contains: q } },
        { email: { contains: q } },
        { phone: { contains: q } }
      ]
    } : {})
  };
  const [total, customers] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: adminCustomerSelect,
      orderBy: [{ createdAt: 'desc' }, { userId: 'desc' }],
      skip: (page - 1) * limit,
      take: limit
    })
  ]);

  response.status(200).json({
    customers: customers.map(toSafeUser),
    total,
    page,
    pageSize: limit,
    totalPages: Math.ceil(total / limit)
  });
}

export async function getAdminCustomer(request, response) {
  const prisma = request.app.locals.prismaClient;
  const userId = request.targetUserId;
  const customer = await prisma.user.findFirst({
    where: { userId, role: 'CUSTOMER' },
    select: adminCustomerSelect
  });
  if (!customer) throw new HttpError(404, 'Customer not found');

  const orderWhere = { userId };
  const [summary, orders] = await Promise.all([
    prisma.order.aggregate({
      where: orderWhere,
      _count: { _all: true },
      _sum: { finalAmount: true }
    }),
    prisma.order.findMany({
      where: orderWhere,
      select: {
        orderId: true,
        orderCode: true,
        orderStatus: true,
        paymentStatus: true,
        paymentMethod: true,
        finalAmount: true,
        createdAt: true,
        _count: { select: { items: true } }
      },
      orderBy: [{ createdAt: 'desc' }, { orderId: 'desc' }],
      take: 20
    })
  ]);

  response.status(200).json({
    customer: toSafeUser(customer),
    summary: {
      orderCount: summary._count._all,
      totalSpent: (summary._sum.finalAmount ?? 0).toString()
    },
    orders: orders.map(customerOrderResponse)
  });
}

export async function updateAdminCustomerStatus(request, response) {
  const { targetUserId } = request;
  if (targetUserId === request.user.userId) {
    throw new HttpError(409, 'Admins cannot change their own status here');
  }

  const prisma = request.app.locals.prismaClient;
  const customer = await prisma.$transaction(async transaction => {
    const existing = await transaction.user.findFirst({
      where: { userId: targetUserId, role: 'CUSTOMER' },
      select: { userId: true, status: true }
    });
    if (!existing) throw new HttpError(404, 'Customer not found');

    const { status } = request.validatedBody;
    await transaction.user.update({
      where: { userId: targetUserId },
      data: {
        status,
        ...(status === 'BANNED' && existing.status !== 'BANNED'
          ? { authVersion: { increment: 1 } }
          : {}),
        updatedAt: new Date()
      }
    });
    return transaction.user.findUnique({ where: { userId: targetUserId } });
  });

  response.status(200).json({ customer: toSafeUser(customer) });
}
