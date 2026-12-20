import { HttpError } from '../utils/http-error.js';

async function withLockedProduct(prisma, productId, operation) {
  return prisma.$transaction(async transaction => {
    await transaction.$queryRaw`
      SELECT product_id FROM products WHERE product_id = ${productId} FOR UPDATE
    `;
    const product = await transaction.product.findUnique({
      where: { productId },
      select: { productId: true }
    });
    if (!product) throw new HttpError(404, 'Product not found');
    return operation(transaction);
  });
}

function toVariantResponse(variant) {
  return {
    id: variant.variantId.toString(),
    productId: variant.productId.toString(),
    sku: variant.sku,
    name: variant.variantName,
    colorName: variant.colorName,
    colorHex: variant.colorHex,
    price: variant.price?.toString() ?? null,
    stockQuantity: variant.stockQuantity,
    imageUrl: variant.imageUrl,
    status: variant.status
  };
}

function handleUniqueConstraint(error) {
  if (error?.code === 'P2002') {
    throw new HttpError(409, 'Variant SKU or name already exists for this product');
  }
  throw error;
}

export async function createProductVariant(request, response) {
  const { productId, validatedBody } = request;
  try {
    const variant = await withLockedProduct(
      request.app.locals.prismaClient,
      productId,
      transaction => transaction.productVariant.create({
        data: {
          ...validatedBody,
          productId,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      })
    );
    response.status(201).json({ variant: toVariantResponse(variant) });
  } catch (error) {
    handleUniqueConstraint(error);
  }
}

export async function updateProductVariant(request, response) {
  const { productId, productVariantId, validatedBody } = request;
  try {
    const variant = await withLockedProduct(
      request.app.locals.prismaClient,
      productId,
      async transaction => {
        const existing = await transaction.productVariant.findFirst({
          where: { productId, variantId: productVariantId },
          select: { variantId: true }
        });
        if (!existing) throw new HttpError(404, 'Product variant not found');
        return transaction.productVariant.update({
          where: { variantId: productVariantId },
          data: { ...validatedBody, updatedAt: new Date() }
        });
      }
    );
    response.status(200).json({ variant: toVariantResponse(variant) });
  } catch (error) {
    handleUniqueConstraint(error);
  }
}

export async function deactivateProductVariant(request, response) {
  const { productId, productVariantId } = request;
  const variant = await withLockedProduct(
    request.app.locals.prismaClient,
    productId,
    async transaction => {
      const existing = await transaction.productVariant.findFirst({
        where: { productId, variantId: productVariantId },
        select: { variantId: true }
      });
      if (!existing) throw new HttpError(404, 'Product variant not found');
      return transaction.productVariant.update({
        where: { variantId: productVariantId },
        data: { status: 'INACTIVE', updatedAt: new Date() }
      });
    }
  );
  response.status(200).json({ variant: toVariantResponse(variant) });
}
