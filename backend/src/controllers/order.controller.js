import { randomBytes } from 'node:crypto';
import { HttpError } from '../utils/http-error.js';
import { createStatusNotification } from '../notifications/notification.service.js';
import {
  allocateRandomFigures,
  calculateFullSetAvailability,
  calculateRandomAvailability,
  calculateRandomBatch
} from '../blind-boxes/inventory-allocation.js';

const orderInclude = {
  items: {
    orderBy: { orderItemId: 'asc' },
    include: {
      fullSets: {
        orderBy: { setNumber: 'asc' },
        include: { figures: { orderBy: { position: 'asc' } } }
      },
      randomAllocations: { orderBy: { position: 'asc' } }
    }
  },
  coupon: true,
  statusHistory: { orderBy: [{ createdAt: 'asc' }, { historyId: 'asc' }] },
  payments: { orderBy: [{ createdAt: 'asc' }, { paymentId: 'asc' }] },
  shipment: {
    include: {
      statusHistory: {
        orderBy: [{ createdAt: 'asc' }, { historyId: 'asc' }]
      }
    }
  }
};

const maxAmountCents = 999999999999n;
const shippingFeeCents = 0n;

function amountToCents(value) {
  const [whole, fraction = ''] = value.toString().split('.');
  if (!/^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction)) {
    throw new HttpError(500, 'Stored order price is invalid');
  }
  const cents = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  if (cents > maxAmountCents) throw new HttpError(400, 'Order amount exceeds the supported range');
  return cents;
}

function money(cents) {
  if (cents < 0n || cents > maxAmountCents) {
    throw new HttpError(400, 'Order amount exceeds the supported range');
  }
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

function dateValue(value) {
  return value instanceof Date ? value.toISOString() : value;
}

function mapOrderItem(item) {
  return {
    id: item.orderItemId.toString(),
    variantId: item.variantId?.toString() ?? null,
    designId: item.designId?.toString() ?? null,
    seriesId: item.seriesId?.toString() ?? null,
    figureId: item.figureId?.toString() ?? null,
    blindboxMode: item.blindboxMode,
    name: item.itemNameSnapshot,
    description: item.itemDescriptionSnapshot,
    imageUrl: item.imageUrlSnapshot,
    variantName: item.variantNameSnapshot,
    designSnapshot: item.designSnapshot,
    unitPrice: item.unitPrice.toString(),
    quantity: item.quantity,
    subtotal: item.subtotal.toString(),
    ...(item.blindboxMode === 'FULL_SET' ? {
      fullSets: (item.fullSets ?? []).map(fullSet => ({
        id: fullSet.orderItemFullSetId.toString(),
        setNumber: fullSet.setNumber,
        secretRate: fullSet.secretRateSnapshot.toString(),
        containsSecret: fullSet.containsSecret,
        requiresSecret: Boolean(
          fullSet.fullSetRequiresSecretSnapshot || fullSet.containsSecret
        ),
        createdAt: dateValue(fullSet.createdAt),
        figures: (fullSet.figures ?? []).map(figure => ({
          id: figure.orderItemFullSetFigureId.toString(),
          figureId: figure.figureId.toString(),
          position: figure.position,
          name: figure.figureNameSnapshot,
          imageUrl: figure.imageUrlSnapshot,
          isSecret: figure.isSecretSnapshot,
          quantity: figure.quantity ?? 1,
          inventoryPool: figure.inventoryPool ?? 'SELECT'
        }))
      }))
    } : {}),
    createdAt: dateValue(item.createdAt)
  };
}

function mapOrder(order) {
  return {
    id: order.orderId.toString(),
    userId: order.userId.toString(),
    addressId: order.addressId?.toString() ?? null,
    orderCode: order.orderCode,
    recipient: {
      name: order.recipientName,
      phone: order.recipientPhone,
      email: order.recipientEmail,
      province: order.province,
      district: order.district,
      ward: order.ward,
      address: order.shippingAddress
    },
    subtotal: order.subtotal.toString(),
    discountAmount: order.discountAmount.toString(),
    shippingFee: order.shippingFee.toString(),
    finalAmount: order.finalAmount.toString(),
    shippingMethod: order.shippingMethod,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    status: order.orderStatus,
    customerNote: order.customerNote,
    cancelReason: order.cancelReason,
    cancelledAt: dateValue(order.cancelledAt),
    items: (order.items ?? []).map(mapOrderItem),
    coupon: order.coupon ? {
      code: order.coupon.couponCodeSnapshot,
      name: order.coupon.couponNameSnapshot,
      discountType: order.coupon.discountTypeSnapshot,
      discountValue: order.coupon.discountValueSnapshot.toString(),
      discountAmount: order.coupon.discountAmount.toString(),
      shippingDiscountAmount: order.coupon.shippingDiscountAmount.toString(),
      isRestored: order.coupon.isRestored
    } : null,
    payments: (order.payments ?? []).map(payment => ({
      id: payment.paymentId.toString(),
      method: payment.paymentMethod,
      provider: payment.provider,
      transactionCode: payment.transactionCode,
      amount: payment.amount.toString(),
      status: payment.paymentStatus,
      paidAt: payment.paidAt ? dateValue(payment.paidAt) : null,
      createdAt: dateValue(payment.createdAt),
      updatedAt: dateValue(payment.updatedAt)
    })),
    shipment: order.shipment ? {
      id: order.shipment.shipmentId.toString(),
      provider: order.shipment.shippingProvider,
      trackingCode: order.shipment.trackingCode,
      method: order.shipment.shippingMethod,
      fee: order.shipment.shippingFee.toString(),
      status: order.shipment.shipmentStatus,
      shippedAt: order.shipment.shippedAt ? dateValue(order.shipment.shippedAt) : null,
      deliveredAt: order.shipment.deliveredAt ? dateValue(order.shipment.deliveredAt) : null,
      statusHistory: (order.shipment.statusHistory ?? []).map(history => ({
        id: history.historyId.toString(),
        oldStatus: history.oldStatus,
        newStatus: history.newStatus,
        note: history.note,
        changedBy: history.changedBy?.toString() ?? null,
        createdAt: dateValue(history.createdAt)
      }))
    } : null,
    statusHistory: (order.statusHistory ?? []).map(history => ({
      oldStatus: history.oldStatus,
      newStatus: history.newStatus,
      note: history.note,
      changedBy: history.changedBy?.toString() ?? null,
      createdAt: dateValue(history.createdAt)
    })),
    createdAt: dateValue(order.createdAt),
    updatedAt: dateValue(order.updatedAt)
  };
}

function orderCode() {
  return `IM${Date.now().toString(36).toUpperCase()}${randomBytes(6).toString('hex').toUpperCase()}`;
}

function listOrderBy(query) {
  const field = {
    createdAt: 'createdAt',
    finalAmount: 'finalAmount',
    orderCode: 'orderCode'
  }[query.sortBy];
  return [{ [field]: query.sortOrder }, { orderId: 'desc' }];
}

async function lockCart(transaction, userId) {
  const now = new Date();
  const cart = await transaction.cart.upsert({
    where: { userId },
    create: { userId, createdAt: now, updatedAt: now },
    update: { updatedAt: now }
  });
  await transaction.$queryRaw`
    SELECT cart_id FROM carts WHERE cart_id = ${cart.cartId} FOR UPDATE
  `;
  return cart.cartId;
}

async function lockOrder(transaction, orderId) {
  await transaction.$queryRaw`
    SELECT order_id FROM orders WHERE order_id = ${orderId} FOR UPDATE
  `;
}

async function lockCoupon(transaction, couponId) {
  await transaction.$queryRaw`
    SELECT coupon_id FROM coupons WHERE coupon_id = ${couponId} FOR UPDATE
  `;
}

function assertStockUpdate(result) {
  if (result.count !== 1) {
    throw new HttpError(409, 'One or more items no longer have enough stock');
  }
}

async function reserveVariant(transaction, variantId, quantity) {
  const result = await transaction.productVariant.updateMany({
    where: {
      variantId,
      status: 'ACTIVE',
      stockQuantity: { gte: quantity }
    },
    data: { stockQuantity: { decrement: quantity }, updatedAt: new Date() }
  });
  assertStockUpdate(result);
}

function addFigureQuantity(figureQuantities, figure, quantity, inventoryPool = 'SELECT') {
  const key = `${inventoryPool}:${figure.figureId.toString()}`;
  const existing = figureQuantities.get(key);
  figureQuantities.set(key, {
    figureId: figure.figureId,
    seriesId: figure.seriesId,
    quantity: (existing?.quantity ?? 0) + quantity,
    inventoryPool
  });
}

async function reserveFigureStock(transaction, reservations) {
  const orderedReservations = [...reservations.values()]
    .sort((left, right) => (
      left.figureId < right.figureId
        ? -1
        : left.figureId > right.figureId
          ? 1
          : left.inventoryPool.localeCompare(right.inventoryPool)
    ));
  for (const reservation of orderedReservations) {
    const stockField = {
      SELECT: 'selectStock',
      RANDOM: 'randomStock',
      FULL_SET: 'fullSetStock'
    }[reservation.inventoryPool];
    if (!stockField) throw new HttpError(409, 'Stored blind box inventory pool is invalid');
    const result = await transaction.blindboxFigure.updateMany({
      where: {
        figureId: reservation.figureId,
        seriesId: reservation.seriesId,
        status: 'ACTIVE',
        physicalStock: { gte: reservation.quantity },
        [stockField]: { gte: reservation.quantity }
      },
      data: {
        [stockField]: { decrement: reservation.quantity },
        physicalStock: { decrement: reservation.quantity },
        updatedAt: new Date()
      }
    });
    assertStockUpdate(result);
  }
}

async function lockBlindboxSeries(transaction, seriesId) {
  await transaction.$queryRaw`
    SELECT series_id FROM blindbox_series WHERE series_id = ${seriesId} FOR UPDATE
  `;
}

async function allocateRandomBatch(transaction, series, quantity, reservations) {
  const figures = await transaction.blindboxFigure.findMany({
    where: { seriesId: series.seriesId, status: 'ACTIVE' }
  });
  for (const figure of figures) {
    const reserved = reservations.get(`RANDOM:${figure.figureId.toString()}`)?.quantity ?? 0;
    figure.randomStock = Math.max(0, figure.randomStock - reserved);
  }
  const regularStock = figures.reduce((total, figure) => (
    total + (!figure.isSecret ? figure.randomStock : 0)
  ), 0);
  const secretStock = figures.reduce((total, figure) => (
    total + (figure.isSecret ? figure.randomStock : 0)
  ), 0);
  const available = calculateRandomAvailability({
    seriesStock: series.randomStock,
    regularStock,
    secretStock,
    secretRate: series.secretRate,
    remainder: series.randomSecretRemainder ?? 0
  });
  if (quantity > available) {
    throw new HttpError(409, 'Not enough Random Box inventory is available');
  }

  const quota = calculateRandomBatch(
    quantity,
    series.secretRate,
    series.randomSecretRemainder ?? 0
  );
  const allocations = allocateRandomFigures(figures, quantity, quota.secretCount);
  for (const allocation of allocations) {
    addFigureQuantity(reservations, allocation, 1, 'RANDOM');
  }

  const updated = await transaction.blindboxSeries.updateMany({
    where: {
      seriesId: series.seriesId,
      status: 'ACTIVE',
      randomStock: { gte: quantity }
    },
    data: {
      randomStock: { decrement: quantity },
      randomSecretRemainder: quota.remainder,
      updatedAt: new Date()
    }
  });
  assertStockUpdate(updated);
  return allocations;
}

async function allocateFullSets(transaction, series, quantity, reservations) {
  if (!series.fullSetEnabled) {
    throw new HttpError(409, 'Full Set is not available for this series');
  }
  const configuredFigures = await transaction.blindboxSeriesFullSetFigure.findMany({
    where: { seriesId: series.seriesId },
    include: { figure: true },
    orderBy: { figureId: 'asc' }
  });
  if (configuredFigures.length === 0) {
    throw new HttpError(409, 'Full Set has no configured Figures');
  }
  const requirements = configuredFigures.map(configuration => {
    const key = `FULL_SET:${configuration.figureId.toString()}`;
    const reserved = reservations.get(key)?.quantity ?? 0;
    return {
      ...configuration,
      figure: configuration.figure
        ? {
            ...configuration.figure,
            fullSetStock: Math.max(0, configuration.figure.fullSetStock - reserved)
          }
        : null
    };
  });
  if (requirements.some(requirement => (
    !requirement.figure
    || requirement.figure.status !== 'ACTIVE'
    || requirement.figure.seriesId !== series.seriesId
  ))) {
    throw new HttpError(409, 'Full Set configuration is no longer valid');
  }
  const secretCount = requirements.filter(requirement => requirement.figure.isSecret).length;
  if ((series.fullSetRequiresSecret && secretCount !== 1)
    || (!series.fullSetRequiresSecret && secretCount !== 0)) {
    throw new HttpError(409, 'Full Set Secret figures are not available or the configuration is invalid');
  }
  const available = calculateFullSetAvailability(series.fullSetEnabled, requirements);
  if (quantity > available) {
    throw new HttpError(409, 'Not enough Figure stock is available for the Full Set');
  }

  const sets = [];
  for (let setNumber = 1; setNumber <= quantity; setNumber += 1) {
    const allocatedFigures = requirements.map(requirement => {
      const { figure, requiredQuantity } = requirement;
      addFigureQuantity(reservations, figure, requiredQuantity, 'FULL_SET');
      return {
        ...figure,
        quantity: requiredQuantity,
        inventoryPool: 'FULL_SET'
      };
    });
    sets.push({
      setNumber,
      containsSecret: Boolean(series.fullSetRequiresSecret),
      fullSetRequiresSecretSnapshot: Boolean(series.fullSetRequiresSecret),
      secretRateSnapshot: series.secretRate.toString(),
      figures: allocatedFigures
    });
  }

  return sets;
}

function makeDesignSnapshot(design) {
  return {
    designId: design.designId.toString(),
    designName: design.designName,
    template: {
      id: design.templateId.toString(),
      name: design.templateNameSnapshot,
      version: design.templateVersionSnapshot
    },
    size: {
      id: design.sizeId.toString(),
      sizeCm: design.sizeCmSnapshot
    },
    dominantColor: design.dominantColor,
    previewImageUrl: design.previewImageUrl,
    pricing: {
      basePrice: design.basePrice.toString(),
      componentsPrice: design.componentsPrice.toString(),
      accessoriesPrice: design.accessoriesPrice.toString(),
      totalPrice: design.totalPrice.toString()
    },
    components: design.components.map(component => ({
      componentId: component.componentId.toString(),
      type: component.componentType,
      name: component.componentNameSnapshot,
      imageUrl: component.imageUrlSnapshot,
      selectedColor: component.selectedColor,
      positionX: component.positionX.toString(),
      positionY: component.positionY.toString(),
      scale: component.scale.toString(),
      rotation: component.rotation.toString(),
      layerOrder: component.layerOrder,
      price: component.priceSnapshot.toString()
    })),
    items: design.items.map(item => ({
      variantId: item.variantId.toString(),
      sku: item.variant.sku,
      name: item.itemNameSnapshot,
      imageUrl: item.imageUrlSnapshot,
      positionX: item.positionX.toString(),
      positionY: item.positionY.toString(),
      scale: item.scale.toString(),
      rotation: item.rotation.toString(),
      layerOrder: item.layerOrder,
      selectedColor: item.selectedColor,
      quantity: item.quantity,
      unitPrice: item.unitPrice.toString()
    }))
  };
}

async function resolveVariantItem(transaction, cartItem) {
  if (cartItem.designId !== null
    || cartItem.seriesId !== null
    || cartItem.figureId !== null
    || cartItem.blindboxMode !== null) {
    throw new HttpError(409, 'Cart item has an invalid product selection');
  }
  const variant = await transaction.productVariant.findUnique({
    where: { variantId: cartItem.variantId },
    include: {
      product: {
        include: {
          category: true,
          images: {
            where: { isPrimary: true },
            orderBy: { displayOrder: 'asc' },
            take: 1
          }
        }
      }
    }
  });
  if (!variant
    || variant.status !== 'ACTIVE'
    || variant.product.status !== 'ACTIVE'
    || variant.product.isHidden
    || variant.product.category.status !== 'ACTIVE') {
    throw new HttpError(409, 'A product in the cart is no longer available');
  }

  const unitPrice = variant.price ?? variant.product.price;
  const unitPriceCents = amountToCents(unitPrice);
  const subtotalCents = unitPriceCents * BigInt(cartItem.quantity);
  await reserveVariant(transaction, variant.variantId, cartItem.quantity);

  return {
    orderItem: {
      variantId: variant.variantId,
      designId: null,
      seriesId: null,
      figureId: null,
      blindboxMode: null,
      itemNameSnapshot: variant.product.productName,
      itemDescriptionSnapshot: variant.product.description,
      imageUrlSnapshot: variant.imageUrl ?? variant.product.images[0]?.imageUrl ?? null,
      variantNameSnapshot: variant.variantName,
      designSnapshot: null,
      unitPrice: money(unitPriceCents),
      quantity: cartItem.quantity,
      subtotal: money(subtotalCents)
    },
    unitPriceCents,
    subtotalCents,
    couponProductId: variant.product.productId,
    couponCategoryId: variant.product.categoryId,
    couponCategoryStatus: variant.product.category.status
  };
}

async function resolveDesignItem(transaction, userId, cartItem) {
  if (cartItem.variantId !== null
    || cartItem.seriesId !== null
    || cartItem.figureId !== null
    || cartItem.blindboxMode !== null) {
    throw new HttpError(409, 'Cart item has an invalid mascot design selection');
  }
  const design = await transaction.mascotDesign.findUnique({
    where: { designId: cartItem.designId },
    include: {
      components: { orderBy: [{ layerOrder: 'asc' }, { designComponentId: 'asc' }] },
      items: {
        orderBy: [{ layerOrder: 'asc' }, { designItemId: 'asc' }],
        include: {
          variant: {
            include: {
              product: {
                include: { category: true, mascotAccessory: true }
              }
            }
          }
        }
      }
    }
  });
  if (!design || design.userId !== userId) {
    throw new HttpError(404, 'Mascot design not found');
  }
  if (design.status !== 'DRAFT') {
    throw new HttpError(409, 'Mascot design is not eligible for purchase');
  }
  if (await transaction.orderItem.count({ where: { designId: design.designId } })) {
    throw new HttpError(409, 'Mascot design is already used by an order');
  }

  for (const designItem of design.items) {
    const variant = designItem.variant;
    if (!Number.isInteger(designItem.quantity) || designItem.quantity < 1) {
      throw new HttpError(409, 'Stored mascot accessory quantity is invalid');
    }
    if (!variant
      || variant.status !== 'ACTIVE'
      || variant.product.status !== 'ACTIVE'
      || variant.product.isHidden
      || variant.product.category.status !== 'ACTIVE'
      || !variant.product.mascotAccessory?.isActive) {
      throw new HttpError(409, 'An accessory in the mascot design is no longer available');
    }
    const accessoryQuantity = designItem.quantity * cartItem.quantity;
    if (!Number.isSafeInteger(accessoryQuantity) || accessoryQuantity > 2147483647) {
      throw new HttpError(409, 'Mascot accessory quantity exceeds the inventory limit');
    }
    await reserveVariant(transaction, variant.variantId, accessoryQuantity);
  }

  const unitPriceCents = amountToCents(design.totalPrice);
  const subtotalCents = unitPriceCents * BigInt(cartItem.quantity);
  return {
    orderItem: {
      variantId: null,
      designId: design.designId,
      seriesId: null,
      figureId: null,
      blindboxMode: null,
      itemNameSnapshot: design.designName,
      itemDescriptionSnapshot: `Mascot ${design.sizeCmSnapshot} cm`,
      imageUrlSnapshot: design.previewImageUrl,
      variantNameSnapshot: null,
      designSnapshot: makeDesignSnapshot(design),
      unitPrice: money(unitPriceCents),
      quantity: cartItem.quantity,
      subtotal: money(subtotalCents)
    },
    unitPriceCents,
    subtotalCents,
    couponProductId: null,
    couponCategoryId: null,
    couponCategoryStatus: null
  };
}

async function resolveBlindboxItem(transaction, cartItem, figureReservations) {
  if (cartItem.variantId !== null || cartItem.designId !== null || cartItem.seriesId === null) {
    throw new HttpError(409, 'Cart item has an invalid blind box selection');
  }
  if (!['RANDOM', 'SELECT', 'FULL_SET'].includes(cartItem.blindboxMode)) {
    throw new HttpError(409, 'Blind box mode is invalid');
  }
  if ((cartItem.blindboxMode === 'SELECT') !== (cartItem.figureId !== null)) {
    throw new HttpError(409, 'Blind box figure selection does not match its mode');
  }
  await lockBlindboxSeries(transaction, cartItem.seriesId);
  const series = await transaction.blindboxSeries.findUnique({
    where: { seriesId: cartItem.seriesId },
    include: { category: true }
  });
  if (!series
    || series.status !== 'ACTIVE'
    || (series.category && series.category.status !== 'ACTIVE')) {
    throw new HttpError(409, 'A blind box in the cart is no longer available');
  }

  let figure = null;
  let unitPrice;
  let itemName;
  let fullSets = [];
  let randomAllocations = [];
  let imageUrl = series.boxImageUrl;
  let couponCategoryId = series.categoryId;
  let couponCategoryStatus = series.category?.status ?? null;
  if (cartItem.blindboxMode === 'SELECT') {
    figure = await transaction.blindboxFigure.findFirst({
      where: {
        figureId: cartItem.figureId,
        seriesId: series.seriesId,
        status: 'ACTIVE',
        isSecret: false
      }
    });
    if (!figure) throw new HttpError(409, 'Selected blind box figure is no longer available');
    unitPrice = figure.selectPrice;
    itemName = figure.figureName;
    imageUrl = figure.imageUrl ?? series.boxImageUrl;
    addFigureQuantity(figureReservations, figure, cartItem.quantity, 'SELECT');
  } else {
    unitPrice = cartItem.blindboxMode === 'RANDOM' ? series.randomPrice : series.fullSetPrice;
    itemName = series.seriesName;
    if (cartItem.blindboxMode === 'RANDOM') {
      randomAllocations = await allocateRandomBatch(
        transaction,
        series,
        cartItem.quantity,
        figureReservations
      );
    } else {
      fullSets = await allocateFullSets(
        transaction,
        series,
        cartItem.quantity,
        figureReservations
      );
    }
  }

  const unitPriceCents = amountToCents(unitPrice);
  const subtotalCents = unitPriceCents * BigInt(cartItem.quantity);
  return {
    orderItem: {
      variantId: null,
      designId: null,
      seriesId: series.seriesId,
      figureId: figure?.figureId ?? null,
      blindboxMode: cartItem.blindboxMode,
      itemNameSnapshot: itemName,
      itemDescriptionSnapshot: figure?.description ?? series.description,
      imageUrlSnapshot: imageUrl,
      variantNameSnapshot: cartItem.blindboxMode,
      designSnapshot: null,
      unitPrice: money(unitPriceCents),
      quantity: cartItem.quantity,
      subtotal: money(subtotalCents)
    },
    fullSets,
    randomAllocations,
    unitPriceCents,
    subtotalCents,
    couponProductId: null,
    couponCategoryId,
    couponCategoryStatus
  };
}

async function resolveCartItem(transaction, userId, cartItem, figureReservations) {
  if (!Number.isInteger(cartItem.quantity) || cartItem.quantity < 1 || cartItem.quantity > 10000) {
    throw new HttpError(409, 'Cart item quantity is invalid');
  }
  if (cartItem.variantId !== null) return resolveVariantItem(transaction, cartItem);
  if (cartItem.designId !== null) return resolveDesignItem(transaction, userId, cartItem);
  return resolveBlindboxItem(transaction, cartItem, figureReservations);
}

function lineSubtotal(item) {
  return item.unitPriceCents * BigInt(item.orderItem.quantity);
}

function eligibleSubtotal(items, coupon) {
  const categoryIds = new Set(coupon.categories.map(item => item.categoryId.toString()));
  const productIds = new Set(coupon.products.map(item => item.productId.toString()));

  return items.reduce((total, item) => {
    if (coupon.scopeType === 'ALL') return total + lineSubtotal(item);
    if (coupon.scopeType === 'PRODUCT') {
      return item.couponProductId !== null
        && productIds.has(item.couponProductId.toString())
        ? total + lineSubtotal(item)
        : total;
    }
    return item.couponCategoryId !== null
      && item.couponCategoryStatus === 'ACTIVE'
      && categoryIds.has(item.couponCategoryId.toString())
      ? total + lineSubtotal(item)
      : total;
  }, 0n);
}

function couponDiscount(coupon, eligibleCents) {
  const valueCents = amountToCents(coupon.discountValue);
  let discountCents;
  if (coupon.discountType === 'percent') {
    discountCents = (eligibleCents * valueCents + 5000n) / 10000n;
  } else if (coupon.discountType === 'fixed') {
    discountCents = valueCents;
  } else {
    throw new HttpError(409, 'Coupon discount type is not supported');
  }
  if (coupon.maximumDiscount !== null) {
    const maximumCents = amountToCents(coupon.maximumDiscount);
    if (discountCents > maximumCents) discountCents = maximumCents;
  }
  return discountCents > eligibleCents ? eligibleCents : discountCents;
}

async function calculateCoupon(transaction, userId, couponCode, items, subtotalCents, now) {
  let coupon = await transaction.coupon.findUnique({
    where: { couponCode },
    include: { categories: { select: { categoryId: true } }, products: { select: { productId: true } } }
  });
  if (!coupon) throw new HttpError(400, 'Coupon is invalid');

  await lockCoupon(transaction, coupon.couponId);
  coupon = await transaction.coupon.findUnique({
    where: { couponId: coupon.couponId },
    include: { categories: { select: { categoryId: true } }, products: { select: { productId: true } } }
  });
  if (!coupon
    || coupon.status !== 'ACTIVE'
    || now < coupon.startDate
    || now > coupon.endDate
    || (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)) {
    throw new HttpError(409, 'Coupon is no longer valid');
  }
  if (subtotalCents < amountToCents(coupon.minimumOrder)) {
    throw new HttpError(409, 'Order total does not meet the coupon minimum');
  }
  if (coupon.newCustomerOnly && await transaction.order.count({
    where: { userId, orderStatus: { not: 'CANCELLED' } }
  }) > 0) {
    throw new HttpError(409, 'Coupon is only available to new customers');
  }
  if (coupon.perCustomerLimit !== null) {
    const usedByCustomer = await transaction.orderCoupon.count({
      where: { couponId: coupon.couponId, userId, isRestored: false }
    });
    if (usedByCustomer >= coupon.perCustomerLimit) {
      throw new HttpError(409, 'Coupon usage limit for this customer has been reached');
    }
  }

  const eligibleCents = eligibleSubtotal(items, coupon);
  if (eligibleCents <= 0n) throw new HttpError(409, 'Coupon does not apply to these order items');
  const discountCents = couponDiscount(coupon, eligibleCents);
  const usageWhere = {
    couponId: coupon.couponId,
    status: 'ACTIVE',
    startDate: { lte: now },
    endDate: { gte: now },
    ...(coupon.usageLimit === null ? {} : { usedCount: { lt: coupon.usageLimit } })
  };
  const updated = await transaction.coupon.updateMany({
    where: usageWhere,
    data: { usedCount: { increment: 1 }, updatedAt: now }
  });
  if (updated.count !== 1) throw new HttpError(409, 'Coupon usage limit has been reached');

  return { coupon, discountCents };
}

async function resolveAddress(transaction, userId, addressId) {
  const address = await transaction.address.findFirst({
    where: { addressId, userId }
  });
  if (!address) throw new HttpError(404, 'Shipping address not found');
  return address;
}

async function loadOrder(transaction, orderId) {
  return transaction.order.findUnique({
    where: { orderId },
    include: orderInclude
  });
}

export async function createOrder(request, response) {
  const prisma = request.app.locals.prismaClient;
  const userId = request.user.userId;
  const input = request.validatedBody;
  if (input.paymentMethod === 'ONLINE' && !request.app.locals.onlineSimulationEnabled) {
    throw new HttpError(503, 'Online QR payment is unavailable');
  }
  let result;
  try {
    result = await prisma.$transaction(async transaction => {
      const priorOrder = await transaction.order.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: orderInclude
      });
      if (priorOrder) {
        if (priorOrder.userId !== userId) throw new HttpError(409, 'Idempotency key has already been used');
        return { order: priorOrder, replayed: true };
      }
      const bankConfig = request.app.locals.bankTransferConfig;
      if (input.paymentMethod === 'BANK_TRANSFER'
        && !(bankConfig?.bankName && bankConfig?.accountName && bankConfig?.accountNumber)) {
        throw new HttpError(503, 'Bank transfer is not configured');
      }

      const address = await resolveAddress(transaction, userId, input.addressId);
      const figureReservations = new Map();
      let cartId = null;
      let resolvedItems;
      if (input.buyNowBlindBox) {
        const buyNow = input.buyNowBlindBox;
        resolvedItems = [await resolveBlindboxItem(transaction, {
          variantId: null,
          designId: null,
          seriesId: buyNow.seriesId,
          figureId: buyNow.blindboxMode === 'SELECT' ? buyNow.figureId : null,
          blindboxMode: buyNow.blindboxMode,
          quantity: buyNow.quantity
        }, figureReservations)];
      } else {
        cartId = await lockCart(transaction, userId);
        const cart = await transaction.cart.findUnique({
          where: { cartId },
          include: { items: { orderBy: { cartItemId: 'asc' } } }
        });
        if (!cart?.items.length) throw new HttpError(400, 'Cart is empty');
        const resolvedByCartItemId = new Map();
        const selectedFigureItems = cart.items.filter(item => item.blindboxMode === 'SELECT');
        const otherItems = cart.items.filter(item => item.blindboxMode !== 'SELECT');
        for (const cartItem of selectedFigureItems) {
          resolvedByCartItemId.set(
            cartItem.cartItemId.toString(),
            await resolveCartItem(transaction, userId, cartItem, figureReservations)
          );
        }
        for (const cartItem of otherItems) {
          resolvedByCartItemId.set(
            cartItem.cartItemId.toString(),
            await resolveCartItem(transaction, userId, cartItem, figureReservations)
          );
        }
        resolvedItems = cart.items.map(item => (
          resolvedByCartItemId.get(item.cartItemId.toString())
        ));
      }
      let subtotalCents = 0n;
      for (const resolved of resolvedItems) {
        subtotalCents += resolved.subtotalCents;
        if (subtotalCents > maxAmountCents) {
          throw new HttpError(400, 'Order subtotal exceeds the supported range');
        }
      }

      const now = new Date();
      const couponResult = input.couponCode
        ? await calculateCoupon(
          transaction,
          userId,
          input.couponCode,
          resolvedItems,
          subtotalCents,
          now
        )
        : null;
      await reserveFigureStock(transaction, figureReservations);
      const discountCents = couponResult?.discountCents ?? 0n;
      const finalAmountCents = subtotalCents - discountCents + shippingFeeCents;
      const code = orderCode();
      const order = await transaction.order.create({
        data: {
          userId,
          addressId: address.addressId,
          orderCode: code,
          recipientName: address.recipientName,
          recipientPhone: address.phone,
          recipientEmail: request.user.email ?? null,
          province: address.province,
          district: address.district,
          ward: address.ward,
          shippingAddress: address.streetAddress,
          subtotal: money(subtotalCents),
          discountAmount: money(discountCents),
          shippingFee: money(shippingFeeCents),
          finalAmount: money(finalAmountCents),
          shippingMethod: null,
          paymentMethod: input.paymentMethod,
          paymentStatus: 'UNPAID',
          orderStatus: 'PENDING',
          customerNote: input.customerNote ?? null,
          cancelReason: null,
          cancelledAt: null,
          idempotencyKey: input.idempotencyKey,
          createdAt: now,
          updatedAt: now
        }
      });

      for (const resolvedItem of resolvedItems) {
        const orderItem = await transaction.orderItem.create({
          data: {
            orderId: order.orderId,
            ...resolvedItem.orderItem,
            createdAt: now
          }
        });
        for (const fullSet of resolvedItem.fullSets ?? []) {
          await transaction.orderItemFullSet.create({
            data: {
              orderItemId: orderItem.orderItemId,
              setNumber: fullSet.setNumber,
              secretRateSnapshot: fullSet.secretRateSnapshot,
              containsSecret: fullSet.containsSecret,
              fullSetRequiresSecretSnapshot: fullSet.fullSetRequiresSecretSnapshot,
              createdAt: now,
              figures: {
                create: fullSet.figures.map((figure, index) => ({
                  figureId: figure.figureId,
                  position: index + 1,
                  figureNameSnapshot: figure.figureName,
                  imageUrlSnapshot: figure.imageUrl,
                  isSecretSnapshot: figure.isSecret,
                  quantity: figure.quantity,
                  inventoryPool: figure.inventoryPool,
                  createdAt: now
                }))
              }
            }
          });
        }
        for (const allocation of resolvedItem.randomAllocations ?? []) {
          await transaction.orderItemRandomFigure.create({
            data: {
              orderItemId: orderItem.orderItemId,
              figureId: allocation.figureId,
              position: allocation.position,
              figureNameSnapshot: allocation.figureName,
              imageUrlSnapshot: allocation.imageUrl,
              isSecretSnapshot: allocation.isSecret,
              inventoryPool: 'RANDOM',
              createdAt: now
            }
          });
        }
      }
      await transaction.payment.create({
        data: {
          orderId: order.orderId,
          paymentMethod: input.paymentMethod,
          provider: input.paymentMethod === 'ONLINE' ? 'IDOLMATE_QR_LOCAL' : null,
          transactionCode: null,
          amount: money(finalAmountCents),
          paymentStatus: 'PENDING',
          paidAt: null,
          createdAt: now,
          updatedAt: now
        }
      });
      const shipment = await transaction.shipment.create({
        data: {
          orderId: order.orderId,
          shippingProvider: null,
          trackingCode: null,
          shippingMethod: null,
          shippingFee: money(shippingFeeCents),
          shipmentStatus: 'PENDING',
          shippedAt: null,
          deliveredAt: null,
          createdAt: now,
          updatedAt: now
        }
      });
      await transaction.shipmentStatusHistory.create({
        data: {
          shipmentId: shipment.shipmentId,
          oldStatus: null,
          newStatus: 'PENDING',
          note: 'Đơn hàng được ghi nhận, chờ chuẩn bị vận đơn',
          changedBy: userId,
          createdAt: now
        }
      });
      await transaction.orderStatusHistory.create({
        data: {
          orderId: order.orderId,
          oldStatus: null,
          newStatus: 'PENDING',
          note: 'Order created',
          changedBy: userId,
          createdAt: now
        }
      });
      await createStatusNotification(transaction, {
        userId,
        notificationType: 'ORDER',
        referenceType: 'ORDER',
        referenceId: order.orderId,
        title: 'Đơn hàng đã được tạo',
        subject: `Đơn hàng ${order.orderCode}`,
        status: 'PENDING',
        createdAt: now
      });
      if (couponResult) {
        const { coupon } = couponResult;
        await transaction.orderCoupon.create({
          data: {
            orderId: order.orderId,
            couponId: coupon.couponId,
            userId,
            couponCodeSnapshot: coupon.couponCode,
            couponNameSnapshot: coupon.couponName,
            discountTypeSnapshot: coupon.discountType,
            discountValueSnapshot: coupon.discountValue,
            discountAmount: money(discountCents),
            shippingDiscountAmount: '0.00',
            isRestored: false,
            restoredAt: null,
            createdAt: now
          }
        });
      }

      if (cartId !== null) {
        await transaction.cartItem.deleteMany({ where: { cartId } });
      }
      const savedOrder = await loadOrder(transaction, order.orderId);
      return { order: savedOrder, replayed: false };
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      const existing = await prisma.order.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: orderInclude
      });
      if (existing) {
        if (existing.userId !== userId) throw new HttpError(409, 'Idempotency key has already been used');
        response.status(200).json({ order: mapOrder(existing), idempotentReplay: true });
        return;
      }
      throw new HttpError(409, 'Order code already exists; retry with the same idempotency key');
    }
    throw error;
  }
  response.status(result.replayed ? 200 : 201).json({
    order: mapOrder(result.order),
    ...(result.replayed ? { idempotentReplay: true } : {})
  });
}

function customerWhere(userId, query) {
  return {
    userId,
    ...(query.status ? { orderStatus: query.status } : {})
  };
}

function adminWhere(query) {
  return {
    ...(query.status ? { orderStatus: query.status } : {}),
    ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
    ...(query.q ? {
      OR: [
        { orderCode: { contains: query.q } },
        { recipientName: { contains: query.q } },
        { recipientPhone: { contains: query.q } },
        { recipientEmail: { contains: query.q } }
      ]
    } : {})
  };
}

async function listOrders(prisma, where, query, response) {
  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: listOrderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);
  response.status(200).json({
    orders: orders.map(mapOrder),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function listCustomerOrders(request, response) {
  await listOrders(
    request.app.locals.prismaClient,
    customerWhere(request.user.userId, request.orderQuery),
    request.orderQuery,
    response
  );
}

export async function getCustomerOrder(request, response) {
  const order = await request.app.locals.prismaClient.order.findFirst({
    where: { orderId: request.orderId, userId: request.user.userId },
    include: orderInclude
  });
  if (!order) throw new HttpError(404, 'Order not found');
  response.status(200).json({ order: mapOrder(order) });
}

const validTransitions = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPING'],
  SHIPPING: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: []
};

async function restoreOrderInventory(transaction, order) {
  const figureRestorations = new Map();
  for (const item of order.items) {
    if (item.variantId !== null) {
      const result = await transaction.productVariant.updateMany({
        where: { variantId: item.variantId },
        data: { stockQuantity: { increment: item.quantity }, updatedAt: new Date() }
      });
      assertStockUpdate(result);
    } else if (item.designId !== null) {
      let designItems = Array.isArray(item.designSnapshot?.items)
        ? item.designSnapshot.items
        : null;
      if (!designItems) {
        const design = await transaction.mascotDesign.findUnique({
          where: { designId: item.designId },
          include: { items: true }
        });
        designItems = (design?.items ?? []).map(designItem => ({
          variantId: designItem.variantId.toString(),
          quantity: designItem.quantity
        }));
      }
      for (const designItem of designItems) {
        const variantId = BigInt(designItem.variantId);
        const quantity = Number(designItem.quantity) * item.quantity;
        if (!Number.isSafeInteger(quantity) || quantity <= 0) {
          throw new HttpError(409, 'Stored mascot accessory quantity is invalid');
        }
        const result = await transaction.productVariant.updateMany({
          where: { variantId },
          data: { stockQuantity: { increment: quantity }, updatedAt: new Date() }
        });
        assertStockUpdate(result);
      }
    } else if (item.seriesId !== null) {
      if (item.blindboxMode === 'SELECT' && item.figureId !== null) {
        addFigureQuantity(
          figureRestorations,
          { figureId: item.figureId, seriesId: item.seriesId },
          item.quantity,
          'SELECT'
        );
      } else if (item.blindboxMode === 'FULL_SET') {
        const fullSets = item.fullSets ?? [];
        if (fullSets.length > 0) {
          if (fullSets.length !== item.quantity
            || fullSets.some(fullSet => {
              const figures = fullSet.figures ?? [];
              const figureIds = new Set(figures.map(figure => figure.figureId.toString()));
              return figures.length === 0
                || figureIds.size !== figures.length
                || Boolean(fullSet.containsSecret) !== figures.some(figure => figure.isSecretSnapshot)
                || figures.some(figure => (
                  !Number.isSafeInteger(figure.quantity ?? 1)
                  || (figure.quantity ?? 1) < 1
                  || !['SELECT', 'FULL_SET'].includes(figure.inventoryPool ?? 'SELECT')
                ))
            })) {
            throw new HttpError(409, 'Stored Full Set allocations are invalid');
          }
          for (const fullSet of fullSets) {
            for (const figure of fullSet.figures) {
              addFigureQuantity(
                figureRestorations,
                { figureId: figure.figureId, seriesId: item.seriesId },
                figure.quantity ?? 1,
                figure.inventoryPool ?? 'SELECT'
              );
            }
          }
        } else {
          const result = await transaction.blindboxSeries.updateMany({
            where: { seriesId: item.seriesId },
            data: { fullSetStock: { increment: item.quantity }, updatedAt: new Date() }
          });
          assertStockUpdate(result);
        }
      } else {
        if (item.blindboxMode !== 'RANDOM') {
          throw new HttpError(409, 'Stored blind box mode is invalid');
        }
        const randomAllocations = item.randomAllocations ?? [];
        if (randomAllocations.length > 0) {
          const positions = new Set(randomAllocations.map(allocation => allocation.position));
          if (randomAllocations.length !== item.quantity
            || positions.size !== item.quantity
            || randomAllocations.some(allocation => (
              !Number.isInteger(allocation.position)
              || allocation.position < 1
              || allocation.position > item.quantity
              || allocation.inventoryPool !== 'RANDOM'
            ))) {
            throw new HttpError(409, 'Stored Random Box allocations are invalid');
          }
          for (const allocation of randomAllocations) {
            addFigureQuantity(
              figureRestorations,
              { figureId: allocation.figureId, seriesId: item.seriesId },
              1,
              'RANDOM'
            );
          }
        }
        const result = await transaction.blindboxSeries.updateMany({
          where: { seriesId: item.seriesId },
          data: { randomStock: { increment: item.quantity }, updatedAt: new Date() }
        });
        assertStockUpdate(result);
      }
    } else {
      throw new HttpError(409, 'Stored order item has no valid inventory reference');
    }
  }
  const orderedRestorations = [...figureRestorations.values()]
    .sort((left, right) => (left.figureId < right.figureId ? -1 : left.figureId > right.figureId ? 1 : 0));
  for (const restoration of orderedRestorations) {
    const stockField = {
      SELECT: 'selectStock',
      RANDOM: 'randomStock',
      FULL_SET: 'fullSetStock'
    }[restoration.inventoryPool];
    const result = await transaction.blindboxFigure.updateMany({
      where: { figureId: restoration.figureId, seriesId: restoration.seriesId },
      data: {
        [stockField]: { increment: restoration.quantity },
        physicalStock: { increment: restoration.quantity },
        updatedAt: new Date()
      }
    });
    assertStockUpdate(result);
  }
}

async function restoreCouponUsage(transaction, orderId) {
  const usage = await transaction.orderCoupon.findUnique({ where: { orderId } });
  if (!usage || usage.isRestored) return;
  const marked = await transaction.orderCoupon.updateMany({
    where: { orderId, isRestored: false },
    data: { isRestored: true, restoredAt: new Date() }
  });
  if (marked.count !== 1) return;
  const decremented = await transaction.coupon.updateMany({
    where: { couponId: usage.couponId, usedCount: { gt: 0 } },
    data: { usedCount: { decrement: 1 }, updatedAt: new Date() }
  });
  if (decremented.count !== 1) throw new HttpError(409, 'Coupon usage could not be restored');
}

async function transitionOrder(transaction, order, nextStatus, changedBy, note) {
  if (!validTransitions[order.orderStatus]?.includes(nextStatus)) {
    throw new HttpError(409, `Order cannot transition from ${order.orderStatus} to ${nextStatus}`);
  }
  let shipment = null;
  if (['SHIPPING', 'DELIVERED', 'CANCELLED'].includes(nextStatus)) {
    shipment = await transaction.shipment.findUnique({
      where: { orderId: order.orderId },
      select: {
        shipmentId: true,
        shipmentStatus: true,
        shippingProvider: true,
        trackingCode: true,
        shippingMethod: true
      }
    });
  }
  const oldShipmentStatus = shipment?.shipmentStatus;
  const nextShipmentStatus = {
    SHIPPING: 'SHIPPING',
    DELIVERED: 'DELIVERED',
    CANCELLED: 'CANCELLED'
  }[nextStatus];
  if (nextStatus === 'PROCESSING'
    && order.paymentMethod !== 'COD'
    && order.paymentStatus !== 'PAID') {
    throw new HttpError(409, 'Order must be paid before processing');
  }
  if (nextStatus === 'SHIPPING') {
    if (!shipment
      || shipment.shipmentStatus !== 'PREPARING'
      || !shipment.shippingProvider
      || !shipment.trackingCode
      || !shipment.shippingMethod) {
      throw new HttpError(409, 'Create and prepare a shipment before shipping the order');
    }
    if (order.paymentMethod !== 'COD' && order.paymentStatus !== 'PAID') {
      throw new HttpError(409, 'Order must be paid before shipping');
    }
  } else if (nextStatus === 'DELIVERED' && shipment?.shipmentStatus !== 'SHIPPING') {
    throw new HttpError(409, 'Shipment must be SHIPPING before delivery completion');
  }
  const now = new Date();
  if (nextStatus === 'CANCELLED') {
    if (order.paymentStatus !== 'UNPAID') {
      throw new HttpError(409, 'Paid orders cannot be cancelled without a refund process');
    }
    if (order.payments?.some(payment => payment.paymentStatus === 'PAID')) {
      throw new HttpError(409, 'Paid orders cannot be cancelled without a refund process');
    }
    await restoreOrderInventory(transaction, order);
    await restoreCouponUsage(transaction, order.orderId);
    await transaction.payment.updateMany({
      where: { orderId: order.orderId, paymentStatus: 'PENDING' },
      data: { paymentStatus: 'CANCELLED', updatedAt: now }
    });
  }

  await transaction.order.update({
    where: { orderId: order.orderId },
    data: {
      orderStatus: nextStatus,
      ...(nextStatus === 'CANCELLED'
        ? { cancelReason: note ?? null, cancelledAt: now }
        : {}),
      updatedAt: now
    }
  });
  if (nextStatus === 'SHIPPING') {
    await transaction.shipment.updateMany({
      where: { orderId: order.orderId },
      data: { shipmentStatus: 'SHIPPING', shippedAt: now, updatedAt: now }
    });
  } else if (nextStatus === 'DELIVERED') {
    await transaction.shipment.updateMany({
      where: { orderId: order.orderId },
      data: { shipmentStatus: 'DELIVERED', deliveredAt: now, updatedAt: now }
    });
  } else if (nextStatus === 'CANCELLED') {
    await transaction.shipment.updateMany({
      where: { orderId: order.orderId },
      data: { shipmentStatus: 'CANCELLED', updatedAt: now }
    });
  }
  if (shipment && nextShipmentStatus && oldShipmentStatus !== nextShipmentStatus) {
    await transaction.shipmentStatusHistory.create({
      data: {
        shipmentId: shipment.shipmentId,
        oldStatus: oldShipmentStatus,
        newStatus: nextShipmentStatus,
        note: note ?? `Trạng thái vận chuyển được cập nhật: ${nextShipmentStatus}`,
        changedBy,
        createdAt: now
      }
    });
  }
  await transaction.orderStatusHistory.create({
    data: {
      orderId: order.orderId,
      oldStatus: order.orderStatus,
      newStatus: nextStatus,
      note: note ?? null,
      changedBy,
      createdAt: now
    }
  });
  await createStatusNotification(transaction, {
    userId: order.userId,
    notificationType: 'ORDER',
    referenceType: 'ORDER',
    referenceId: order.orderId,
    title: 'Cập nhật trạng thái đơn hàng',
    subject: `Đơn hàng ${order.orderCode}`,
    status: nextStatus,
    createdAt: now
  });
  if (shipment && nextShipmentStatus && oldShipmentStatus !== nextShipmentStatus) {
    await createStatusNotification(transaction, {
      userId: order.userId,
      notificationType: 'SHIPMENT',
      referenceType: 'SHIPMENT',
      referenceId: shipment.shipmentId,
      title: 'Cập nhật vận chuyển',
      subject: `Vận chuyển đơn hàng ${order.orderCode}`,
      status: nextShipmentStatus,
      createdAt: now
    });
  }
  return loadOrder(transaction, order.orderId);
}

export async function cancelCustomerOrder(request, response) {
  const prisma = request.app.locals.prismaClient;
  const order = await prisma.$transaction(async transaction => {
    await lockOrder(transaction, request.orderId);
    const existing = await transaction.order.findFirst({
      where: { orderId: request.orderId, userId: request.user.userId },
      include: orderInclude
    });
    if (!existing) throw new HttpError(404, 'Order not found');
    if (!['PENDING', 'CONFIRMED'].includes(existing.orderStatus)) {
      throw new HttpError(409, 'Order can no longer be cancelled');
    }
    return transitionOrder(
      transaction,
      existing,
      'CANCELLED',
      request.user.userId,
      request.validatedBody.reason
    );
  });
  response.status(200).json({ order: mapOrder(order) });
}

export async function listAdminOrders(request, response) {
  await listOrders(
    request.app.locals.prismaClient,
    adminWhere(request.adminOrderQuery),
    request.adminOrderQuery,
    response
  );
}

export async function getAdminOrder(request, response) {
  const order = await request.app.locals.prismaClient.order.findUnique({
    where: { orderId: request.orderId },
    include: orderInclude
  });
  if (!order) throw new HttpError(404, 'Order not found');
  response.status(200).json({ order: mapOrder(order) });
}

export async function updateAdminOrderStatus(request, response) {
  const order = await request.app.locals.prismaClient.$transaction(async transaction => {
    await lockOrder(transaction, request.orderId);
    const existing = await transaction.order.findUnique({
      where: { orderId: request.orderId },
      include: orderInclude
    });
    if (!existing) throw new HttpError(404, 'Order not found');
    return transitionOrder(
      transaction,
      existing,
      request.validatedBody.status,
      request.user.userId,
      request.validatedBody.note
    );
  });
  response.status(200).json({ order: mapOrder(order) });
}
