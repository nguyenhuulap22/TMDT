import { HttpError } from '../utils/http-error.js';

const couponRelations = {
  categories: { select: { categoryId: true } },
  products: { select: { productId: true } }
};

function toDateOnly(value) {
  return value.toISOString().slice(0, 10);
}

function toCouponResponse(coupon) {
  const scopeType = coupon.scopeType.toLowerCase();
  const scopeIds = scopeType === 'category'
    ? coupon.categories.map(item => item.categoryId.toString())
    : scopeType === 'product'
      ? coupon.products.map(item => item.productId.toString())
      : [];

  return {
    id: coupon.couponId.toString(),
    code: coupon.couponCode,
    name: coupon.couponName,
    description: coupon.description,
    type: coupon.discountType.toLowerCase(),
    value: coupon.discountValue.toString(),
    maxDiscount: coupon.maximumDiscount?.toString() ?? null,
    minSubtotal: coupon.minimumOrder.toString(),
    totalLimit: coupon.usageLimit ?? 0,
    usedCount: coupon.usedCount,
    perCustomerLimit: coupon.perCustomerLimit,
    startDate: toDateOnly(coupon.startDate),
    endDate: toDateOnly(coupon.endDate),
    scopeType,
    scopeIds,
    newCustomerOnly: coupon.newCustomerOnly,
    active: coupon.status === 'ACTIVE',
    public: coupon.isPublic
  };
}

function toCouponDate(value, isEndDate = false) {
  return new Date(`${value}T${isEndDate ? '23:59:59' : '00:00:00'}.000Z`);
}

function couponData(input, { create = false } = {}) {
  const data = {};
  const mappings = {
    code: 'couponCode',
    name: 'couponName',
    description: 'description',
    type: 'discountType',
    value: 'discountValue',
    minSubtotal: 'minimumOrder',
    maxDiscount: 'maximumDiscount',
    perCustomerLimit: 'perCustomerLimit',
    newCustomerOnly: 'newCustomerOnly',
    public: 'isPublic'
  };

  for (const [source, target] of Object.entries(mappings)) {
    if (input[source] !== undefined) data[target] = input[source];
  }
  if (input.startDate !== undefined) data.startDate = toCouponDate(input.startDate);
  if (input.endDate !== undefined) data.endDate = toCouponDate(input.endDate, true);
  if (input.totalLimit !== undefined) {
    data.usageLimit = input.totalLimit === 0 ? null : input.totalLimit;
  }
  if (input.active !== undefined) data.status = input.active ? 'ACTIVE' : 'INACTIVE';
  if (input.scopeType !== undefined) data.scopeType = input.scopeType.toUpperCase();
  if (create) {
    data.usedCount = 0;
    data.createdAt = new Date();
    data.updatedAt = data.createdAt;
  } else {
    data.updatedAt = new Date();
  }
  return data;
}

function scopeInput(coupon, input) {
  const currentType = coupon?.scopeType.toLowerCase();
  const nextType = input.scopeType ?? currentType ?? 'all';
  const typeChanged = currentType !== undefined && currentType !== nextType;
  const existingIds = currentType === 'category'
    ? coupon.categories.map(item => item.categoryId)
    : currentType === 'product'
      ? coupon.products.map(item => item.productId)
      : [];
  const ids = input.scopeIds
    ?? (typeChanged ? [] : existingIds);

  if (nextType === 'all' && ids.length > 0) {
    throw new HttpError(400, 'ALL scope cannot include scope IDs');
  }
  if (nextType !== 'all' && ids.length === 0) {
    throw new HttpError(400, 'Category and product scopes require at least one scope ID');
  }
  return { type: nextType, ids };
}

async function assertScopeReferences(transaction, scope) {
  if (scope.type === 'category') {
    const categories = await transaction.category.findMany({
      where: { categoryId: { in: scope.ids } },
      select: { categoryId: true }
    });
    if (categories.length !== scope.ids.length) {
      throw new HttpError(400, 'One or more scope categories do not exist');
    }
  }
  if (scope.type === 'product') {
    const products = await transaction.product.findMany({
      where: { productId: { in: scope.ids } },
      select: { productId: true }
    });
    if (products.length !== scope.ids.length) {
      throw new HttpError(400, 'One or more scope products do not exist');
    }
  }
}

async function replaceScope(transaction, couponId, scope) {
  await transaction.couponCategory.deleteMany({ where: { couponId } });
  await transaction.couponProduct.deleteMany({ where: { couponId } });
  if (scope.type === 'category') {
    await transaction.couponCategory.createMany({
      data: scope.ids.map(categoryId => ({ couponId, categoryId }))
    });
  } else if (scope.type === 'product') {
    await transaction.couponProduct.createMany({
      data: scope.ids.map(productId => ({ couponId, productId }))
    });
  }
}

function dateOrderIsValid(startDate, endDate) {
  return toDateOnly(startDate) <= toDateOnly(endDate);
}

function cents(value) {
  const [whole, fraction = ''] = value.toString().split('.');
  return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
}

function money(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}

function invalidCoupon(code, message, subtotal = 0n) {
  return {
    valid: false,
    code,
    message,
    subtotal: money(subtotal),
    eligibleSubtotal: '0.00',
    discountAmount: '0.00',
    totalAfterDiscount: money(subtotal)
  };
}

function lineSubtotal(item) {
  return cents(item.unitPrice) * BigInt(item.quantity);
}

function eligibleSubtotal(items, coupon) {
  const categoryIds = new Set(coupon.categories.map(item => item.categoryId.toString()));
  const productIds = new Set(coupon.products.map(item => item.productId.toString()));

  return items.reduce((total, item) => {
    if (coupon.scopeType === 'ALL') return total + lineSubtotal(item);

    if (coupon.scopeType === 'PRODUCT') {
      const product = item.variant?.product;
      return product
        && product.status === 'ACTIVE'
        && !product.isHidden
        && product.category?.status === 'ACTIVE'
        && productIds.has(product.productId.toString())
        ? total + lineSubtotal(item)
        : total;
    }

    const product = item.variant?.product;
    const productCategoryId = product?.status === 'ACTIVE'
      && !product.isHidden
      && product.category?.status === 'ACTIVE'
      ? product.categoryId
      : null;
    const blindboxCategoryId = item.series?.status === 'ACTIVE'
      ? item.series.categoryId
      : null;
    const categoryId = productCategoryId ?? blindboxCategoryId;
    const categoryStatus = item.variant?.product?.category?.status
      ?? item.series?.category?.status;
    return categoryId
      && categoryStatus === 'ACTIVE'
      && categoryIds.has(categoryId.toString())
      ? total + lineSubtotal(item)
      : total;
  }, 0n);
}

function scopeRelations(coupon) {
  return {
    categories: coupon.categories,
    products: coupon.products
  };
}

function calculateDiscount(coupon, eligibleCents) {
  let discountCents;
  if (coupon.discountType === 'percent') {
    const percentageCents = cents(coupon.discountValue);
    discountCents = (eligibleCents * percentageCents + 5000n) / 10000n;
  } else if (coupon.discountType === 'fixed') {
    discountCents = cents(coupon.discountValue);
  } else {
    throw new HttpError(409, 'Coupon discount type is not supported');
  }

  if (coupon.maximumDiscount !== null) {
    discountCents = discountCents < cents(coupon.maximumDiscount)
      ? discountCents
      : cents(coupon.maximumDiscount);
  }
  return discountCents < eligibleCents ? discountCents : eligibleCents;
}

async function validateCouponForUser(prisma, userId, coupon) {
  const now = new Date();
  if (coupon.status !== 'ACTIVE') return { result: invalidCoupon('inactive', 'Coupon is inactive') };
  if (now < coupon.startDate) {
    return { result: invalidCoupon('not-started', 'Coupon is not available yet') };
  }
  if (now > coupon.endDate) {
    return { result: invalidCoupon('expired', 'Coupon has expired') };
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return { result: invalidCoupon('usage-limit', 'Coupon usage limit has been reached') };
  }

  if (coupon.newCustomerOnly) {
    const orderCount = await prisma.order.count({
      where: { userId, orderStatus: { not: 'CANCELLED' } }
    });
    if (orderCount > 0) {
      return { result: invalidCoupon('new-customer', 'Coupon is for new customers only') };
    }
  }

  if (coupon.perCustomerLimit !== null) {
    const customerUsage = await prisma.orderCoupon.count({
      where: { couponId: coupon.couponId, userId, isRestored: false }
    });
    if (customerUsage >= coupon.perCustomerLimit) {
      return { result: invalidCoupon('customer-limit', 'Your coupon usage limit has been reached') };
    }
  }

  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        include: {
          variant: {
            include: {
              product: {
                select: {
                  productId: true,
                  categoryId: true,
                  status: true,
                  isHidden: true,
                  category: { select: { status: true } }
                }
              }
            }
          },
          design: { select: { designId: true } },
          series: {
            select: {
              seriesId: true,
              categoryId: true,
              status: true,
              category: { select: { categoryId: true, status: true } }
            }
          }
        }
      }
    }
  });
  if (!cart?.items.length) {
    return { result: invalidCoupon('empty-cart', 'Cart is empty') };
  }

  const subtotalCents = cart.items.reduce((total, item) => total + lineSubtotal(item), 0n);
  if (subtotalCents < cents(coupon.minimumOrder)) {
    return {
      result: invalidCoupon('min-subtotal', 'Cart total does not meet the minimum order amount', subtotalCents)
    };
  }

  const eligibleCents = eligibleSubtotal(cart.items, coupon);
  if (eligibleCents <= 0n) {
    return {
      result: invalidCoupon('scope', 'Cart items are outside the coupon scope', subtotalCents)
    };
  }

  const discountCents = calculateDiscount(coupon, eligibleCents);
  return {
    result: {
      valid: true,
      coupon: toCouponResponse({ ...coupon, ...scopeRelations(coupon) }),
      subtotal: money(subtotalCents),
      eligibleSubtotal: money(eligibleCents),
      discountAmount: money(discountCents),
      totalAfterDiscount: money(subtotalCents - discountCents),
      currency: 'VND'
    }
  };
}

export async function listPublicCoupons(request, response) {
  const now = new Date();
  const coupons = await request.app.locals.prismaClient.coupon.findMany({
    where: {
      isPublic: true,
      status: 'ACTIVE',
      startDate: { lte: now },
      endDate: { gte: now }
    },
    include: couponRelations,
    orderBy: [{ startDate: 'asc' }, { couponId: 'desc' }]
  });

  response.status(200).json({
    coupons: coupons
      .filter(coupon => coupon.usageLimit === null || coupon.usedCount < coupon.usageLimit)
      .map(toCouponResponse)
  });
}

export async function getPublicCoupon(request, response) {
  const coupon = await request.app.locals.prismaClient.coupon.findFirst({
    where: {
      couponId: request.couponId,
      isPublic: true,
      status: 'ACTIVE',
      startDate: { lte: new Date() },
      endDate: { gte: new Date() }
    },
    include: couponRelations
  });
  if (!coupon || (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)) {
    throw new HttpError(404, 'Coupon not found');
  }

  response.status(200).json({ coupon: toCouponResponse(coupon) });
}

export async function validateCoupon(request, response) {
  const prisma = request.app.locals.prismaClient;
  const coupon = await prisma.coupon.findUnique({
    where: { couponCode: request.validatedBody.code },
    include: couponRelations
  });
  if (!coupon) {
    response.status(200).json(invalidCoupon('not-found', 'Coupon does not exist'));
    return;
  }

  const { result } = await validateCouponForUser(prisma, request.user.userId, coupon);
  response.status(200).json(result);
}

export async function listAdminCoupons(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.couponQuery;
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.q ? {
      OR: [
        { couponCode: { contains: query.q } },
        { couponName: { contains: query.q } }
      ]
    } : {})
  };
  const [total, coupons] = await Promise.all([
    prisma.coupon.count({ where }),
    prisma.coupon.findMany({
      where,
      include: couponRelations,
      orderBy: [{ createdAt: 'desc' }, { couponId: 'desc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);

  response.status(200).json({
    coupons: coupons.map(toCouponResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function createCoupon(request, response) {
  const prisma = request.app.locals.prismaClient;
  const input = request.validatedBody;
  const scope = scopeInput(null, input);
  const data = couponData(input, { create: true });
  data.scopeType = scope.type.toUpperCase();
  if (!dateOrderIsValid(data.startDate, data.endDate)) {
    throw new HttpError(400, 'End date must be on or after start date');
  }

  try {
    const coupon = await prisma.$transaction(async transaction => {
      await assertScopeReferences(transaction, scope);
      const created = await transaction.coupon.create({ data });
      await replaceScope(transaction, created.couponId, scope);
      return transaction.coupon.findUnique({
        where: { couponId: created.couponId },
        include: couponRelations
      });
    });
    response.status(201).json({ coupon: toCouponResponse(coupon) });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new HttpError(409, 'Coupon code already exists');
    }
    throw error;
  }
}

export async function updateCoupon(request, response) {
  const prisma = request.app.locals.prismaClient;
  const input = request.validatedBody;

  try {
    const coupon = await prisma.$transaction(async transaction => {
      const existing = await transaction.coupon.findUnique({
        where: { couponId: request.couponId },
        include: couponRelations
      });
      if (!existing) throw new HttpError(404, 'Coupon not found');

      const scope = scopeInput(existing, input);
      await assertScopeReferences(transaction, scope);
      const data = couponData(input);
      const finalStart = data.startDate ?? existing.startDate;
      const finalEnd = data.endDate ?? existing.endDate;
      if (!dateOrderIsValid(finalStart, finalEnd)) {
        throw new HttpError(400, 'End date must be on or after start date');
      }

      const scopeChanged = input.scopeType !== undefined || input.scopeIds !== undefined;
      await transaction.coupon.update({
        where: { couponId: request.couponId },
        data: {
          ...data,
          ...(scopeChanged ? { scopeType: scope.type.toUpperCase() } : {})
        }
      });
      if (scopeChanged) await replaceScope(transaction, request.couponId, scope);
      return transaction.coupon.findUnique({
        where: { couponId: request.couponId },
        include: couponRelations
      });
    });
    response.status(200).json({ coupon: toCouponResponse(coupon) });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new HttpError(409, 'Coupon code already exists');
    }
    throw error;
  }
}

export async function deleteCoupon(request, response) {
  const prisma = request.app.locals.prismaClient;

  const result = await prisma.$transaction(async transaction => {
    const coupon = await transaction.coupon.findUnique({
      where: { couponId: request.couponId }
    });
    if (!coupon) throw new HttpError(404, 'Coupon not found');

    const orderCouponCount = await transaction.orderCoupon.count({
      where: { couponId: coupon.couponId }
    });
    if (coupon.usedCount > 0 || orderCouponCount > 0) {
      const archived = await transaction.coupon.update({
        where: { couponId: coupon.couponId },
        data: { status: 'INACTIVE', isPublic: false, updatedAt: new Date() },
        include: couponRelations
      });
      return { coupon: toCouponResponse(archived), archived: true };
    }

    await transaction.couponCategory.deleteMany({ where: { couponId: coupon.couponId } });
    await transaction.couponProduct.deleteMany({ where: { couponId: coupon.couponId } });
    await transaction.coupon.delete({ where: { couponId: coupon.couponId } });
    return { deleted: true, archived: false };
  });

  response.status(200).json(result);
}
