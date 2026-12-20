import { HttpError } from '../utils/http-error.js';
import {
  adminProductRelations,
  publicProductRelations,
  searchProducts,
  toProductResponse
} from '../products/product-search.js';

function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

function isForeignKeyError(error) {
  return error?.code === 'P2003';
}

async function ensureCategoryExists(prisma, categoryId) {
  const category = await prisma.category.findUnique({ where: { categoryId } });
  if (!category) {
    throw new HttpError(400, 'Category does not exist');
  }
}

function adminResponse(product) {
  return toProductResponse(product, undefined, { admin: true });
}

export async function listProducts(request, response) {
  const result = await searchProducts(
    request.app.locals.prismaClient,
    request.productQuery
  );
  response.status(200).json(result);
}

export async function getProduct(request, response) {
  const prisma = request.app.locals.prismaClient;
  const identifier = request.productId
    ? { productId: request.productId }
    : { slug: request.productSlug };
  const product = await prisma.product.findFirst({
    where: {
      ...identifier,
      isHidden: false,
      status: 'ACTIVE',
      category: { status: 'ACTIVE' }
    },
    include: publicProductRelations
  });

  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  response.status(200).json({ product: toProductResponse(product) });
}

export async function getProductSitemapData(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { page, limit } = request.adminProductQuery;
  const skip = (page - 1) * limit;
  const productWhere = {
    isHidden: false,
    status: 'ACTIVE',
    category: { status: 'ACTIVE' }
  };
  const categoryWhere = { status: 'ACTIVE' };
  const [productCount, categoryCount, products, categories] = await Promise.all([
    prisma.product.count({ where: productWhere }),
    prisma.category.count({ where: categoryWhere }),
    prisma.product.findMany({
      where: productWhere,
      select: { slug: true, updatedAt: true },
      orderBy: { slug: 'asc' },
      skip,
      take: limit
    }),
    prisma.category.findMany({
      where: categoryWhere,
      select: { slug: true, updatedAt: true },
      orderBy: { slug: 'asc' },
      skip,
      take: limit
    })
  ]);

  response.status(200).json({
    products: products.map(product => ({
      path: `/product/${encodeURIComponent(product.slug)}`,
      lastModified: product.updatedAt.toISOString()
    })),
    categories: categories.map(category => ({
      path: `/category/${encodeURIComponent(category.slug)}`,
      lastModified: category.updatedAt.toISOString()
    })),
    page,
    pageSize: limit,
    totalProducts: productCount,
    totalCategories: categoryCount
  });
}

export async function listAdminProducts(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { q, categoryId, status, page, limit } = request.adminProductQuery;
  const where = {
    ...(categoryId !== undefined ? { categoryId } : {}),
    ...(status ? { status } : {}),
    ...(q ? {
      OR: [
        { productName: { contains: q } },
        { productCode: { contains: q } }
      ]
    } : {})
  };
  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      include: adminProductRelations,
      orderBy: [{ createdAt: 'desc' }, { productId: 'desc' }],
      skip: (page - 1) * limit,
      take: limit
    })
  ]);
  const data = products.map(adminResponse);

  response.status(200).json({
    products: data,
    total,
    page,
    pageSize: limit,
    totalPages: Math.ceil(total / limit)
  });
}

export async function getAdminProduct(request, response) {
  const product = await request.app.locals.prismaClient.product.findUnique({
    where: { productId: request.productId },
    include: adminProductRelations
  });

  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  response.status(200).json({ product: adminResponse(product) });
}

export async function createProduct(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { categoryId, ...data } = request.validatedBody;

  try {
    await ensureCategoryExists(prisma, categoryId);
    const product = await prisma.product.create({
      data: {
        ...data,
        categoryId,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      include: adminProductRelations
    });

    response.status(201).json({ product: adminResponse(product) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Product code or slug already exists');
    }
    if (isForeignKeyError(error)) {
      throw new HttpError(400, 'Category does not exist');
    }
    throw error;
  }
}

export async function updateProduct(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { productId, validatedBody } = request;

  try {
    const existing = await prisma.product.findUnique({ where: { productId } });
    if (!existing) {
      throw new HttpError(404, 'Product not found');
    }
    if (validatedBody.categoryId !== undefined) {
      await ensureCategoryExists(prisma, validatedBody.categoryId);
    }

    const product = await prisma.product.update({
      where: { productId },
      data: { ...validatedBody, updatedAt: new Date() },
      include: adminProductRelations
    });
    if (validatedBody.isCustomizable === false && prisma.productMascotAccessory) {
      await prisma.productMascotAccessory.updateMany({
        where: { productId, isActive: true },
        data: { isActive: false, updatedAt: new Date() }
      });
    }

    response.status(200).json({ product: adminResponse(product) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Product code or slug already exists');
    }
    if (isForeignKeyError(error)) {
      throw new HttpError(400, 'Category does not exist');
    }
    throw error;
  }
}

export async function archiveProduct(request, response) {
  try {
    const product = await request.app.locals.prismaClient.product.update({
      where: { productId: request.productId },
      data: {
        status: 'INACTIVE',
        isHidden: true,
        updatedAt: new Date()
      },
      include: adminProductRelations
    });

    response.status(200).json({ product: adminResponse(product) });
  } catch (error) {
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Product not found');
    }
    throw error;
  }
}

