import { HttpError } from '../utils/http-error.js';

async function withLockedProduct(prisma, productId, operation) {
  return prisma.$transaction(async transaction => {
    await transaction.$queryRaw`
      SELECT product_id FROM products WHERE product_id = ${productId} FOR UPDATE
    `;
    const product = await transaction.product.findUnique({
      where: { productId },
      select: { productId: true, isCustomizable: true }
    });
    if (!product) throw new HttpError(404, 'Product not found');
    return operation(transaction, product);
  });
}

function mapAccessory(accessory) {
  return {
    productId: accessory.productId.toString(),
    studioImageUrl: accessory.studioImageUrl,
    defaultPositionX: accessory.defaultPositionX.toString(),
    defaultPositionY: accessory.defaultPositionY.toString(),
    defaultScale: accessory.defaultScale.toString(),
    defaultRotation: accessory.defaultRotation.toString(),
    defaultLayerOrder: accessory.defaultLayerOrder,
    isActive: accessory.isActive
  };
}

export async function saveProductMascotAccessory(request, response) {
  const { productId, validatedBody } = request;
  const accessory = await withLockedProduct(
    request.app.locals.prismaClient,
    productId,
    async (transaction, product) => {
      if (!product.isCustomizable && validatedBody.isActive) {
        throw new HttpError(409, 'Enable Mascot customization on the product before activating its Studio accessory');
      }

      const now = new Date();
      return transaction.productMascotAccessory.upsert({
        where: { productId },
        create: {
          productId,
          ...validatedBody,
          createdAt: now,
          updatedAt: now
        },
        update: { ...validatedBody, updatedAt: now }
      });
    }
  );
  response.status(200).json({ accessory: mapAccessory(accessory) });
}

export async function deactivateProductMascotAccessory(request, response) {
  const { productId } = request;
  const result = await withLockedProduct(
    request.app.locals.prismaClient,
    productId,
    transaction => transaction.productMascotAccessory.updateMany({
      where: { productId },
      data: { isActive: false, updatedAt: new Date() }
    })
  );
  response.status(200).json({
    message: 'Studio accessory disabled',
    deactivated: result.count > 0
  });
}
