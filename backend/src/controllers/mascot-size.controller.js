import { HttpError } from '../utils/http-error.js';

function toMascotSizeResponse(size) {
  return {
    id: size.sizeId.toString(),
    sizeName: size.sizeName,
    sizeCm: size.sizeCm,
    basePrice: size.basePrice.toString(),
    status: size.status,
    displayOrder: size.displayOrder,
    createdAt: size.createdAt.toISOString(),
    updatedAt: size.updatedAt.toISOString()
  };
}

function sizeWhere(query, admin = false) {
  const numericQuery = query.q !== undefined
    && /^\d+$/.test(query.q)
    && Number(query.q) <= 2147483647
    ? Number(query.q)
    : undefined;

  return {
    ...(admin ? (query.status ? { status: query.status } : {}) : { status: 'ACTIVE' }),
    ...(query.q
      ? {
          OR: [
            { sizeName: { contains: query.q } },
            ...(numericQuery === undefined ? [] : [{ sizeCm: numericQuery }])
          ]
        }
      : {})
  };
}

function orderBy(query) {
  const field = {
    name: 'sizeName',
    sizeCm: 'sizeCm',
    basePrice: 'basePrice',
    displayOrder: 'displayOrder',
    createdAt: 'createdAt'
  }[query.sortBy];

  return [{ [field]: query.sortOrder }, { sizeId: 'asc' }];
}

async function findSizeOrThrow(prisma, sizeId, activeOnly = false) {
  const size = await prisma.mascotSize.findFirst({
    where: {
      sizeId,
      ...(activeOnly ? { status: 'ACTIVE' } : {})
    }
  });
  if (!size) throw new HttpError(404, 'Mascot size not found');
  return size;
}

export async function listPublicMascotSizes(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.mascotSizeQuery;
  const where = sizeWhere(query);
  const [total, sizes] = await Promise.all([
    prisma.mascotSize.count({ where }),
    prisma.mascotSize.findMany({
      where,
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);

  response.status(200).json({
    sizes: sizes.map(toMascotSizeResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function listAdminMascotSizes(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.adminMascotSizeQuery;
  const where = sizeWhere(query, true);
  const [total, sizes] = await Promise.all([
    prisma.mascotSize.count({ where }),
    prisma.mascotSize.findMany({
      where,
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);

  response.status(200).json({
    sizes: sizes.map(toMascotSizeResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function getPublicMascotSize(request, response) {
  const size = await findSizeOrThrow(
    request.app.locals.prismaClient,
    request.mascotSizeId,
    true
  );
  response.status(200).json({ size: toMascotSizeResponse(size) });
}

export async function getAdminMascotSize(request, response) {
  const size = await findSizeOrThrow(
    request.app.locals.prismaClient,
    request.mascotSizeId
  );
  response.status(200).json({ size: toMascotSizeResponse(size) });
}

function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

function isForeignKeyError(error) {
  return error?.code === 'P2003';
}

export async function createMascotSize(request, response) {
  const prisma = request.app.locals.prismaClient;
  const data = {
    ...request.validatedBody,
    status: request.validatedBody.status ?? 'ACTIVE',
    displayOrder: request.validatedBody.displayOrder ?? 0
  };
  const now = new Date();

  try {
    const size = await prisma.mascotSize.create({
      data: { ...data, createdAt: now, updatedAt: now }
    });
    response.status(201).json({ size: toMascotSizeResponse(size) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Size in centimeters already exists');
    }
    throw error;
  }
}

export async function updateMascotSize(request, response) {
  const prisma = request.app.locals.prismaClient;
  await findSizeOrThrow(prisma, request.mascotSizeId);

  try {
    const size = await prisma.mascotSize.update({
      where: { sizeId: request.mascotSizeId },
      data: { ...request.validatedBody, updatedAt: new Date() }
    });
    response.status(200).json({ size: toMascotSizeResponse(size) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Size in centimeters already exists');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Mascot size not found');
    }
    throw error;
  }
}

export async function deleteMascotSize(request, response) {
  const prisma = request.app.locals.prismaClient;

  try {
    await prisma.$transaction(async transaction => {
      const size = await transaction.mascotSize.findUnique({
        where: { sizeId: request.mascotSizeId }
      });
      if (!size) throw new HttpError(404, 'Mascot size not found');

      const designCount = await transaction.mascotDesign.count({
        where: { sizeId: request.mascotSizeId }
      });
      if (designCount > 0) {
        throw new HttpError(409, 'Mascot size is used by saved designs and cannot be deleted');
      }

      await transaction.mascotSize.delete({
        where: { sizeId: request.mascotSizeId }
      });
    });

    response.status(200).json({ message: 'Mascot size deleted successfully' });
  } catch (error) {
    if (isForeignKeyError(error)) {
      throw new HttpError(409, 'Mascot size is still referenced by a saved design');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Mascot size not found');
    }
    throw error;
  }
}
