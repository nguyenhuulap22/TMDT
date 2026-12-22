import { HttpError } from '../utils/http-error.js';
import {
  calculateFullSetAvailability,
  calculateRandomAvailability
} from '../blind-boxes/inventory-allocation.js';

const cartItemsInclude = {
  items: {
    orderBy: { cartItemId: 'asc' },
    include: { design: { select: { sizeCmSnapshot: true } } }
  }
};

const maxUnitPriceCents = 999999999999n;

function amountToCents(value) {
  const [whole, fraction = ''] = value.toString().split('.');
  if (!/^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction)) {
    throw new HttpError(500, 'Stored cart price is invalid');
  }

  const cents = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  if (cents > maxUnitPriceCents) {
    throw new HttpError(500, 'Stored cart price exceeds the supported range');
  }
  return cents;
}

function fromCents(cents) {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

function mapCartItem(item) {
  const type = item.variantId !== null
    ? 'PRODUCT_VARIANT'
    : item.designId !== null
      ? 'MASCOT_DESIGN'
      : 'BLINDBOX';
  const unitPriceCents = amountToCents(item.resolvedUnitPrice ?? item.unitPrice);

  return {
    id: item.cartItemId.toString(),
    type,
    variantId: item.variantId?.toString() ?? null,
    designId: item.designId?.toString() ?? null,
    seriesId: item.seriesId?.toString() ?? null,
    figureId: item.figureId?.toString() ?? null,
    blindboxMode: item.blindboxMode,
    name: item.resolvedName ?? item.itemNameSnapshot,
    variantName: item.resolvedVariantName ?? item.variantNameSnapshot,
    imageUrl: item.resolvedImageUrl ?? item.imageUrlSnapshot,
    sizeCm: type === 'MASCOT_DESIGN'
      ? item.resolvedSizeCm ?? item.design?.sizeCmSnapshot ?? null
      : null,
    unitPrice: fromCents(unitPriceCents),
    quantity: item.quantity,
    subtotal: fromCents(unitPriceCents * BigInt(item.quantity)),
    availability: item.availability ?? { available: true, message: null }
  };
}

function mapCart(cart) {
  const items = (cart?.items ?? []).map(mapCartItem);
  const subtotalCents = items.reduce((total, item) => (
    total + amountToCents(item.unitPrice) * BigInt(item.quantity)
  ), 0n);
  return {
    id: cart?.cartId.toString() ?? null,
    items,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotal: fromCents(subtotalCents)
  };
}

function itemSelector(cartId, item) {
  if (item.variantId !== undefined) {
    return {
      cartId,
      variantId: item.variantId,
      designId: null,
      seriesId: null,
      figureId: null,
      blindboxMode: null
    };
  }
  if (item.designId !== undefined) {
    return {
      cartId,
      variantId: null,
      designId: item.designId,
      seriesId: null,
      figureId: null,
      blindboxMode: null
    };
  }
  return {
    cartId,
    variantId: null,
    designId: null,
    seriesId: item.seriesId,
    figureId: item.blindboxMode === 'SELECT' ? item.figureId : null,
    blindboxMode: item.blindboxMode
  };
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

async function loadCart(transaction, userId) {
  return transaction.cart.findUnique({
    where: { userId },
    include: cartItemsInclude
  });
}

function availableQuantityError() {
  return new HttpError(409, 'Requested quantity is not available');
}

async function resolveProductVariant(transaction, item) {
  const variant = await transaction.productVariant.findUnique({
    where: { variantId: item.variantId },
    include: {
      product: {
        include: {
          category: { select: { status: true } },
          images: {
            where: { isPrimary: true },
            orderBy: { displayOrder: 'asc' },
            take: 1,
            select: { imageUrl: true }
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
    throw new HttpError(404, 'Product variant is not available for sale');
  }
  if (item.quantity > variant.stockQuantity) throw availableQuantityError();

  return {
    variantId: variant.variantId,
    designId: null,
    seriesId: null,
    figureId: null,
    blindboxMode: null,
    itemNameSnapshot: variant.product.productName,
    imageUrlSnapshot: variant.imageUrl ?? variant.product.images[0]?.imageUrl ?? null,
    variantNameSnapshot: variant.variantName,
    unitPrice: (variant.price ?? variant.product.price).toString()
  };
}

async function resolveMascotDesign(transaction, userId, item) {
  const design = await transaction.mascotDesign.findUnique({
    where: { designId: item.designId },
    include: {
      items: {
        include: {
          variant: {
            include: {
              product: {
                include: {
                  category: { select: { status: true } },
                  mascotAccessory: true
                }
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

  const orderItemCount = await transaction.orderItem.count({
    where: { designId: design.designId }
  });
  if (orderItemCount > 0) {
    throw new HttpError(409, 'Mascot design is already used by an order');
  }
  for (const designItem of design.items ?? []) {
    const variant = designItem.variant;
    const accessoryQuantity = designItem.quantity * item.quantity;
    if (!variant
      || variant.status !== 'ACTIVE'
      || variant.product.status !== 'ACTIVE'
      || variant.product.isHidden
      || variant.product.category.status !== 'ACTIVE'
      || !variant.product.mascotAccessory?.isActive) {
      throw new HttpError(409, 'An accessory in the mascot design is no longer available');
    }
    if (!Number.isSafeInteger(accessoryQuantity)
      || accessoryQuantity < 1
      || accessoryQuantity > variant.stockQuantity) {
      throw availableQuantityError();
    }
  }

  return {
    variantId: null,
    designId: design.designId,
    seriesId: null,
    figureId: null,
    blindboxMode: null,
    itemNameSnapshot: design.designName,
    imageUrlSnapshot: design.previewImageUrl,
    variantNameSnapshot: null,
    unitPrice: design.totalPrice.toString()
  };
}

async function resolveBlindbox(transaction, item) {
  const series = await transaction.blindboxSeries.findUnique({
    where: { seriesId: item.seriesId },
    include: { category: { select: { status: true } } }
  });
  if (!series
    || series.status !== 'ACTIVE'
    || (series.category && series.category.status !== 'ACTIVE')) {
    throw new HttpError(404, 'Blind box series is not available for sale');
  }

  let figure = null;
  let stockQuantity;
  let unitPrice;
  let itemNameSnapshot;
  let imageUrlSnapshot = series.boxImageUrl;
  const figureId = item.blindboxMode === 'SELECT' ? item.figureId : null;

  if (item.blindboxMode === 'SELECT') {
    figure = await transaction.blindboxFigure.findFirst({
      where: {
        figureId,
        seriesId: series.seriesId,
        status: 'ACTIVE',
        isSecret: false
      }
    });
    if (!figure) {
      throw new HttpError(404, 'Blind box figure is not available in this series');
    }
    stockQuantity = figure.selectStock;
    unitPrice = figure.selectPrice;
    itemNameSnapshot = figure.figureName;
    imageUrlSnapshot = figure.imageUrl ?? series.boxImageUrl;
  } else if (item.blindboxMode === 'RANDOM') {
    const figures = await transaction.blindboxFigure.findMany({
      where: { seriesId: series.seriesId, status: 'ACTIVE' }
    });
    stockQuantity = calculateRandomAvailability({
      seriesStock: series.randomStock,
      regularStock: figures.reduce((total, current) => (
        total + (!current.isSecret ? current.randomStock : 0)
      ), 0),
      secretStock: figures.reduce((total, current) => (
        total + (current.isSecret ? current.randomStock : 0)
      ), 0),
      secretRate: series.secretRate,
      remainder: series.randomSecretRemainder ?? 0
    });
    unitPrice = series.randomPrice;
    itemNameSnapshot = series.seriesName;
  } else {
    const requirements = await transaction.blindboxSeriesFullSetFigure.findMany({
      where: { seriesId: series.seriesId },
      include: { figure: true }
    });
    stockQuantity = calculateFullSetAvailability(series.fullSetEnabled, requirements);
    unitPrice = series.fullSetPrice;
    itemNameSnapshot = series.seriesName;
  }

  if (item.quantity > stockQuantity) {
    throw availableQuantityError();
  }
  return {
    variantId: null,
    designId: null,
    seriesId: series.seriesId,
    figureId,
    blindboxMode: item.blindboxMode,
    itemNameSnapshot,
    imageUrlSnapshot,
    variantNameSnapshot: item.blindboxMode,
    unitPrice: unitPrice.toString()
  };
}

async function resolveItem(transaction, userId, item) {
  if (item.variantId !== undefined) return resolveProductVariant(transaction, item);
  if (item.designId !== undefined) return resolveMascotDesign(transaction, userId, item);
  return resolveBlindbox(transaction, item);
}

function storedCartItemInput(item) {
  const common = { quantity: item.quantity };
  if (item.variantId !== null) return { ...common, variantId: item.variantId };
  if (item.designId !== null) return { ...common, designId: item.designId };
  return {
    ...common,
    seriesId: item.seriesId,
    figureId: item.figureId,
    blindboxMode: item.blindboxMode
  };
}

function normalizeUnitPrice(price) {
  const cents = amountToCents(price);
  if (cents > maxUnitPriceCents) throw new HttpError(400, 'Item price exceeds the supported range');
  return fromCents(cents);
}

export async function getCart(request, response) {
  const prisma = request.app.locals.prismaClient;
  const cart = await prisma.cart.findUnique({
    where: { userId: request.user.userId },
    include: cartItemsInclude
  });
  if (!cart) {
    response.status(200).json({ cart: mapCart(null) });
    return;
  }

  const items = [];
  for (const item of cart.items) {
    try {
      const current = await resolveItem(prisma, request.user.userId, storedCartItemInput(item));
      items.push({
        ...item,
        resolvedUnitPrice: current.unitPrice,
        resolvedName: current.itemNameSnapshot,
        resolvedVariantName: current.variantNameSnapshot,
        resolvedImageUrl: current.imageUrlSnapshot,
        availability: { available: true, message: null }
      });
    } catch (error) {
      if (!(error instanceof HttpError) || ![404, 409].includes(error.statusCode)) throw error;
      items.push({
        ...item,
        availability: { available: false, message: error.message }
      });
    }
  }
  response.status(200).json({ cart: mapCart({ ...cart, items }) });
}

export async function addCartItem(request, response) {
  const prisma = request.app.locals.prismaClient;
  const item = request.validatedBody;
  const result = await prisma.$transaction(async transaction => {
    const cartId = await lockCart(transaction, request.user.userId);
    const selector = itemSelector(cartId, item);
    const existing = await transaction.cartItem.findFirst({ where: selector });
    const quantity = (existing?.quantity ?? 0) + item.quantity;
    if (quantity > 10000) {
      throw new HttpError(400, 'Cart item quantity cannot exceed 10000');
    }

    const resolved = await resolveItem(transaction, request.user.userId, {
      ...item,
      quantity
    });
    resolved.unitPrice = normalizeUnitPrice(resolved.unitPrice);

    if (existing) {
      await transaction.cartItem.update({
        where: { cartItemId: existing.cartItemId },
        data: { ...resolved, quantity, updatedAt: new Date() }
      });
    } else {
      const now = new Date();
      await transaction.cartItem.create({
        data: { cartId, ...resolved, quantity, createdAt: now, updatedAt: now }
      });
    }
    await transaction.cart.update({
      where: { cartId },
      data: { updatedAt: new Date() }
    });
    return {
      cart: await loadCart(transaction, request.user.userId),
      merged: Boolean(existing)
    };
  });

  response.status(result.merged ? 200 : 201).json({ cart: mapCart(result.cart) });
}

function patchItemInput(existing, patch, quantity) {
  if (existing.seriesId === null) {
    if (patch.blindboxMode !== undefined || patch.figureId !== undefined) {
      throw new HttpError(400, 'Blind box selections can only update blind box items');
    }
    return existing.variantId !== null
      ? { variantId: existing.variantId, quantity }
      : { designId: existing.designId, quantity };
  }

  const blindboxMode = patch.blindboxMode ?? existing.blindboxMode;
  let figureId = null;
  if (blindboxMode === 'SELECT') {
    figureId = patch.figureId === undefined ? existing.figureId : patch.figureId;
    if (figureId === null) {
      throw new HttpError(400, 'figureId is required when blindboxMode is SELECT');
    }
  } else if (patch.figureId != null) {
    throw new HttpError(400, 'figureId is only allowed when blindboxMode is SELECT');
  }

  return { seriesId: existing.seriesId, blindboxMode, figureId, quantity };
}

export async function updateCartItem(request, response) {
  const prisma = request.app.locals.prismaClient;
  const cart = await prisma.cart.findUnique({ where: { userId: request.user.userId } });
  if (!cart) throw new HttpError(404, 'Cart item not found');

  const updatedCart = await prisma.$transaction(async transaction => {
    await transaction.$queryRaw`
      SELECT cart_id FROM carts WHERE cart_id = ${cart.cartId} FOR UPDATE
    `;
    const existing = await transaction.cartItem.findFirst({
      where: { cartItemId: request.cartItemId, cartId: cart.cartId }
    });
    if (!existing) throw new HttpError(404, 'Cart item not found');

    const quantity = request.validatedBody.quantity ?? existing.quantity;
    const input = patchItemInput(existing, request.validatedBody, quantity);
    const resolved = await resolveItem(transaction, request.user.userId, input);
    resolved.unitPrice = normalizeUnitPrice(resolved.unitPrice);
    const selector = itemSelector(cart.cartId, input);
    const duplicate = await transaction.cartItem.findFirst({
      where: {
        ...selector,
        cartItemId: { not: existing.cartItemId }
      }
    });
    const finalQuantity = quantity + (duplicate?.quantity ?? 0);
    if (finalQuantity > 10000) {
      throw new HttpError(400, 'Cart item quantity cannot exceed 10000');
    }
    if (duplicate) {
      const duplicateResolved = await resolveItem(transaction, request.user.userId, {
        ...input,
        quantity: finalQuantity
      });
      duplicateResolved.unitPrice = normalizeUnitPrice(duplicateResolved.unitPrice);
      await transaction.cartItem.update({
        where: { cartItemId: duplicate.cartItemId },
        data: { ...duplicateResolved, quantity: finalQuantity, updatedAt: new Date() }
      });
      await transaction.cartItem.delete({ where: { cartItemId: existing.cartItemId } });
    } else {
      await transaction.cartItem.update({
        where: { cartItemId: existing.cartItemId },
        data: { ...resolved, quantity, updatedAt: new Date() }
      });
    }
    await transaction.cart.update({
      where: { cartId: cart.cartId },
      data: { updatedAt: new Date() }
    });
    return loadCart(transaction, request.user.userId);
  });

  response.status(200).json({ cart: mapCart(updatedCart) });
}

export async function removeCartItem(request, response) {
  const prisma = request.app.locals.prismaClient;
  const cart = await prisma.cart.findUnique({ where: { userId: request.user.userId } });
  if (!cart) throw new HttpError(404, 'Cart item not found');

  const updatedCart = await prisma.$transaction(async transaction => {
    await transaction.$queryRaw`
      SELECT cart_id FROM carts WHERE cart_id = ${cart.cartId} FOR UPDATE
    `;
    const result = await transaction.cartItem.deleteMany({
      where: { cartId: cart.cartId, cartItemId: request.cartItemId }
    });
    if (result.count === 0) throw new HttpError(404, 'Cart item not found');
    await transaction.cart.update({
      where: { cartId: cart.cartId },
      data: { updatedAt: new Date() }
    });
    return loadCart(transaction, request.user.userId);
  });

  response.status(200).json({ cart: mapCart(updatedCart) });
}

export async function clearCart(request, response) {
  const prisma = request.app.locals.prismaClient;
  const cart = await prisma.cart.findUnique({ where: { userId: request.user.userId } });
  if (!cart) {
    response.status(200).json({ cart: mapCart(null) });
    return;
  }

  const emptyCart = await prisma.$transaction(async transaction => {
    await transaction.$queryRaw`
      SELECT cart_id FROM carts WHERE cart_id = ${cart.cartId} FOR UPDATE
    `;
    await transaction.cartItem.deleteMany({ where: { cartId: cart.cartId } });
    await transaction.cart.update({
      where: { cartId: cart.cartId },
      data: { updatedAt: new Date() }
    });
    return loadCart(transaction, request.user.userId);
  });
  response.status(200).json({ cart: mapCart(emptyCart) });
}
