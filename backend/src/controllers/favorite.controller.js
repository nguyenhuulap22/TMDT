import { HttpError } from '../utils/http-error.js';

const publicProductWhere = {
  status: 'ACTIVE',
  isHidden: false,
  category: { status: 'ACTIVE' }
};

const publicProductInclude = {
  category: {
    select: { categoryId: true, categoryName: true, slug: true }
  },
  images: {
    orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
    select: { imageUrl: true, isPrimary: true, displayOrder: true }
  },
  variants: {
    where: { status: 'ACTIVE' },
    select: { stockQuantity: true }
  }
};

function toFavoriteResponse(favorite) {
  const product = favorite.product;
  const stockQuantity = product.variants.reduce((total, variant) => (
    total + Math.max(variant.stockQuantity, 0)
  ), 0);

  return {
    createdAt: favorite.createdAt.toISOString(),
    product: {
      id: product.productId.toString(),
      productCode: product.productCode,
      productName: product.productName,
      slug: product.slug,
      description: product.description,
      category: {
        id: product.category.categoryId.toString(),
        name: product.category.categoryName,
        slug: product.category.slug
      },
      price: product.price.toString(),
      isCustomizable: product.isCustomizable,
      availability: stockQuantity > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK',
      stockQuantity,
      images: product.images.map(image => ({
        url: image.imageUrl,
        isPrimary: image.isPrimary,
        displayOrder: image.displayOrder
      }))
    }
  };
}

function favoriteWhere(userId) {
  return {
    userId,
    product: publicProductWhere
  };
}

function orderBy(query) {
  const productField = {
    name: 'productName',
    price: 'price'
  }[query.sortBy];

  return [
    query.sortBy === 'createdAt'
      ? { createdAt: query.sortOrder }
      : { product: { [productField]: query.sortOrder } },
    { productId: 'asc' }
  ];
}

function favoriteKey(userId, productId) {
  return { userId_productId: { userId, productId } };
}

async function findExistingFavorite(prisma, userId, productId) {
  return prisma.userFavorite.findUnique({
    where: favoriteKey(userId, productId),
    include: { product: { include: publicProductInclude } }
  });
}

export async function listFavorites(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.favoriteQuery;
  const where = favoriteWhere(request.user.userId);
  const [total, favorites] = await Promise.all([
    prisma.userFavorite.count({ where }),
    prisma.userFavorite.findMany({
      where,
      include: { product: { include: publicProductInclude } },
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);

  response.status(200).json({
    favorites: favorites.map(toFavoriteResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function addFavorite(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { userId } = request.user;
  const { productId } = request.validatedBody;
  const product = await prisma.product.findFirst({
    where: { productId, ...publicProductWhere },
    include: { ...publicProductInclude }
  });

  if (!product) {
    throw new HttpError(404, 'Product is not available');
  }

  const existing = await findExistingFavorite(prisma, userId, productId);
  if (existing) {
    response.status(200).json({
      favorite: toFavoriteResponse(existing),
      alreadyFavorited: true
    });
    return;
  }

  try {
    const favorite = await prisma.userFavorite.create({
      data: { userId, productId, createdAt: new Date() },
      include: { product: { include: publicProductInclude } }
    });
    response.status(201).json({
      favorite: toFavoriteResponse(favorite),
      alreadyFavorited: false
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      const concurrentFavorite = await findExistingFavorite(prisma, userId, productId);
      if (concurrentFavorite) {
        response.status(200).json({
          favorite: toFavoriteResponse(concurrentFavorite),
          alreadyFavorited: true
        });
        return;
      }
    }
    if (error?.code === 'P2003') {
      throw new HttpError(404, 'Product is not available');
    }
    throw error;
  }
}

export async function removeFavorite(request, response) {
  const result = await request.app.locals.prismaClient.userFavorite.deleteMany({
    where: {
      userId: request.user.userId,
      productId: request.favoriteProductId
    }
  });

  if (result.count === 0) {
    throw new HttpError(404, 'Favorite product not found');
  }

  response.status(200).json({ message: 'Favorite removed successfully' });
}
