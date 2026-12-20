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

function mapProductImage(image) {
  return {
    id: image.imageId.toString(),
    productId: image.productId.toString(),
    imageUrl: image.imageUrl,
    isPrimary: image.isPrimary,
    displayOrder: image.displayOrder,
    createdAt: image.createdAt.toISOString()
  };
}

function imageOrderBy() {
  return [
    { isPrimary: 'desc' },
    { displayOrder: 'asc' },
    { imageId: 'asc' }
  ];
}

export async function createProductImage(request, response) {
  const { productId, validatedBody } = request;
  const image = await withLockedProduct(
    request.app.locals.prismaClient,
    productId,
    async transaction => {
      const [imageCount, lastImage, currentPrimary] = await Promise.all([
        transaction.productImage.count({ where: { productId } }),
        transaction.productImage.findFirst({
          where: { productId },
          orderBy: [{ displayOrder: 'desc' }, { imageId: 'desc' }],
          select: { displayOrder: true }
        }),
        transaction.productImage.findFirst({
          where: { productId, isPrimary: true },
          select: { imageId: true }
        })
      ]);
      const isPrimary = imageCount === 0 || validatedBody.isPrimary === true;
      if (isPrimary) {
        await transaction.productImage.updateMany({
          where: { productId, isPrimary: true },
          data: { isPrimary: false }
        });
      }

      return transaction.productImage.create({
        data: {
          productId,
          imageUrl: validatedBody.imageUrl,
          isPrimary: isPrimary || !currentPrimary,
          displayOrder: validatedBody.displayOrder ?? (lastImage?.displayOrder ?? -1) + 1,
          createdAt: new Date()
        }
      });
    }
  );
  response.status(201).json({ image: mapProductImage(image) });
}

export async function updateProductImage(request, response) {
  const { productId, productImageId, validatedBody } = request;
  const image = await withLockedProduct(
    request.app.locals.prismaClient,
    productId,
    async transaction => {
      const existing = await transaction.productImage.findFirst({
        where: { imageId: productImageId, productId }
      });
      if (!existing) throw new HttpError(404, 'Product image not found');

      if (validatedBody.isPrimary === true) {
        await transaction.productImage.updateMany({
          where: { productId, isPrimary: true, imageId: { not: productImageId } },
          data: { isPrimary: false }
        });
      } else if (validatedBody.isPrimary === false && existing.isPrimary) {
        const replacement = await transaction.productImage.findFirst({
          where: { productId, imageId: { not: productImageId } },
          orderBy: [{ displayOrder: 'asc' }, { imageId: 'asc' }]
        });
        if (!replacement) {
          throw new HttpError(409, 'A product with images must keep one primary image');
        }
        await transaction.productImage.update({
          where: { imageId: replacement.imageId },
          data: { isPrimary: true }
        });
      }

      return transaction.productImage.update({
        where: { imageId: productImageId },
        data: validatedBody
      });
    }
  );
  response.status(200).json({ image: mapProductImage(image) });
}

export async function deleteProductImage(request, response) {
  const { productId, productImageId } = request;
  await withLockedProduct(
    request.app.locals.prismaClient,
    productId,
    async transaction => {
      const existing = await transaction.productImage.findFirst({
        where: { imageId: productImageId, productId }
      });
      if (!existing) throw new HttpError(404, 'Product image not found');

      const replacement = existing.isPrimary
        ? await transaction.productImage.findFirst({
            where: { productId, imageId: { not: productImageId } },
            orderBy: [{ displayOrder: 'asc' }, { imageId: 'asc' }]
          })
        : null;

      await transaction.productImage.delete({ where: { imageId: productImageId } });
      if (replacement) {
        await transaction.productImage.update({
          where: { imageId: replacement.imageId },
          data: { isPrimary: true }
        });
      }
    }
  );
  response.status(200).json({ message: 'Product image deleted successfully' });
}

export async function reorderProductImages(request, response) {
  const { productId, validatedBody } = request;
  const images = await withLockedProduct(
    request.app.locals.prismaClient,
    productId,
    async transaction => {
      const currentImages = await transaction.productImage.findMany({
        where: { productId },
        select: { imageId: true }
      });
      const currentIds = new Set(currentImages.map(image => image.imageId.toString()));
      const requestedIds = validatedBody.imageIds.map(imageId => imageId.toString());
      if (
        requestedIds.length !== currentIds.size
        || requestedIds.some(imageId => !currentIds.has(imageId))
      ) {
        throw new HttpError(400, 'Image IDs must include every image belonging to the product');
      }

      await transaction.productImage.updateMany({
        where: { productId },
        data: { isPrimary: false }
      });
      for (const [displayOrder, imageId] of validatedBody.imageIds.entries()) {
        await transaction.productImage.update({
          where: { imageId },
          data: { displayOrder, isPrimary: displayOrder === 0 }
        });
      }

      return transaction.productImage.findMany({
        where: { productId },
        orderBy: imageOrderBy()
      });
    }
  );
  response.status(200).json({ images: images.map(mapProductImage) });
}

export async function updateProductVariantImage(request, response) {
  const { productId, productVariantId, validatedBody } = request;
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
        data: { imageUrl: validatedBody.imageUrl, updatedAt: new Date() }
      });
    }
  );
  response.status(200).json({
    variant: {
      id: variant.variantId.toString(),
      productId: variant.productId.toString(),
      imageUrl: variant.imageUrl
    }
  });
}
