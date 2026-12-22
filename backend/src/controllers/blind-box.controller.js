import { HttpError } from '../utils/http-error.js';

const categorySelect = {
  categoryId: true,
  categoryName: true,
  slug: true,
  status: true
};
const secretMysteryImageUrl =
  'https://res.cloudinary.com/deg8uaejc/image/upload/v1797873158/idolmate/blind-box/ae048fc4-3d29-4bba-91bf-5dfb55db4c7d.webp';

function publicSeriesWhere(seriesId) {
  return {
    ...(seriesId === undefined ? {} : { seriesId }),
    status: 'ACTIVE',
    OR: [
      { categoryId: null },
      { category: { is: { status: 'ACTIVE' } } }
    ]
  };
}

function isBlindboxCategory(category) {
  return category?.status === 'ACTIVE'
    && /(^|-)(?:blind-?box(?:es)?)(?:$|-)/i.test(category.slug || '');
}

async function defaultBlindboxCategoryId(transaction) {
  const categories = await transaction.category.findMany({
    where: { status: 'ACTIVE' },
    select: { categoryId: true, slug: true, status: true }
  });
  return categories.find(isBlindboxCategory)?.categoryId ?? null;
}

function toSeriesResponse(series) {
  return {
    id: series.seriesId.toString(),
    categoryId: series.categoryId?.toString() ?? null,
    seriesName: series.seriesName,
    slug: series.slug,
    subtitle: series.subtitle,
    description: series.description,
    boxImageUrl: series.boxImageUrl,
    randomPrice: series.randomPrice.toString(),
    fullSetPrice: series.fullSetPrice.toString(),
    randomStock: series.randomStock,
    fullSetStock: series.fullSetStock,
    secretRate: series.secretRate.toString(),
    status: series.status,
    ...(series.figures
      ? { regularFigureCount: series.figures.filter(figure =>
          !figure.isSecret && figure.status === 'ACTIVE').length }
      : {}),
    createdAt: series.createdAt.toISOString(),
    updatedAt: series.updatedAt.toISOString(),
    category: series.category ? {
      id: series.category.categoryId.toString(),
      name: series.category.categoryName,
      slug: series.category.slug
    } : null
  };
}

function toFigureResponse(figure) {
  return {
    id: figure.figureId.toString(),
    seriesId: figure.seriesId.toString(),
    figureName: figure.figureName,
    description: figure.description,
    imageUrl: figure.imageUrl,
    isSecret: figure.isSecret,
    selectPrice: figure.selectPrice.toString(),
    selectStock: figure.selectStock,
    status: figure.status,
    displayOrder: figure.displayOrder,
    createdAt: figure.createdAt.toISOString(),
    updatedAt: figure.updatedAt.toISOString()
  };
}

function toPublicFigureResponse(figure) {
  const response = toFigureResponse(figure);
  if (!figure.isSecret) return response;
  return {
    ...response,
    figureName: 'Secret Edition',
    description: null,
    imageUrl: secretMysteryImageUrl,
    selectPrice: null,
    selectStock: null,
    inStock: figure.selectStock > 0
  };
}

function orderBy(query) {
  const field = {
    name: 'seriesName',
    createdAt: 'createdAt',
    randomPrice: 'randomPrice'
  }[query.sortBy];
  return [{ [field]: query.sortOrder }, { seriesId: 'desc' }];
}

function seriesWhere(query, admin = false, includeUnassignedCategory = false) {
  const where = {
    ...(admin ? (query.status ? { status: query.status } : {}) : publicSeriesWhere()),
    ...(query.categoryId !== undefined && !includeUnassignedCategory
      ? { categoryId: query.categoryId }
      : {}),
    ...(query.q ? {
      OR: [
        { seriesName: { contains: query.q } },
        { slug: { contains: query.q } }
      ]
    } : {})
  };
  if (!admin && query.q) {
    where.status = 'ACTIVE';
    where.OR = [
      { categoryId: null, OR: [
        { seriesName: { contains: query.q } },
        { slug: { contains: query.q } }
      ] },
      {
        category: { is: { status: 'ACTIVE' } },
        OR: [
          { seriesName: { contains: query.q } },
          { slug: { contains: query.q } }
        ]
      }
    ];
  } else if (!admin && query.categoryId === undefined) {
    where.OR = publicSeriesWhere().OR;
  }
  if (includeUnassignedCategory && query.categoryId !== undefined) {
    where.AND = [
      ...(where.AND || []),
      { OR: [{ categoryId: query.categoryId }, { categoryId: null }] }
    ];
  }
  return where;
}

async function findPublicSeriesOrThrow(prisma, seriesId) {
  const series = await prisma.blindboxSeries.findFirst({
    where: publicSeriesWhere(seriesId),
    include: { category: { select: categorySelect } }
  });
  if (!series) throw new HttpError(404, 'Blind box series not found');
  return series;
}

async function ensureCategoryExists(transaction, categoryId) {
  if (categoryId === undefined || categoryId === null) return;
  const category = await transaction.category.findUnique({ where: { categoryId } });
  if (!category) throw new HttpError(400, 'Category does not exist');
}

function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

function isForeignKeyError(error) {
  return error?.code === 'P2003';
}

export async function listPublicBlindboxSeries(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.blindboxQuery;
  const requestedCategory = query.categoryId === undefined
    ? null
    : await prisma.category.findUnique({
      where: { categoryId: query.categoryId },
      select: { slug: true, status: true }
    });
  const where = seriesWhere(query, false, isBlindboxCategory(requestedCategory));
  const [total, series] = await Promise.all([
    prisma.blindboxSeries.count({ where }),
    prisma.blindboxSeries.findMany({
      where,
      include: {
        category: { select: categorySelect },
        figures: {
          where: { status: 'ACTIVE' },
          select: { isSecret: true, status: true }
        }
      },
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);
  response.status(200).json({
    series: series.map(toSeriesResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function getPublicBlindboxSeries(request, response) {
  const prisma = request.app.locals.prismaClient;
  const series = await findPublicSeriesOrThrow(prisma, request.seriesId);
  const figures = await prisma.blindboxFigure.findMany({
    where: {
      seriesId: series.seriesId,
      status: 'ACTIVE'
    },
    orderBy: [{ displayOrder: 'asc' }, { figureId: 'asc' }]
  });
  response.status(200).json({
    series: toSeriesResponse(series),
    figures: figures.map(toPublicFigureResponse)
  });
}

export async function listPublicBlindboxFigures(request, response) {
  const prisma = request.app.locals.prismaClient;
  const series = await findPublicSeriesOrThrow(prisma, request.seriesId);
  const figures = await prisma.blindboxFigure.findMany({
    where: {
      seriesId: series.seriesId,
      status: 'ACTIVE'
    },
    orderBy: [{ displayOrder: 'asc' }, { figureId: 'asc' }]
  });
  response.status(200).json({
    seriesId: series.seriesId.toString(),
    figures: figures.map(toPublicFigureResponse)
  });
}

export async function listAdminBlindboxSeries(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.adminBlindboxQuery;
  const where = seriesWhere(query, true);
  const [total, series] = await Promise.all([
    prisma.blindboxSeries.count({ where }),
    prisma.blindboxSeries.findMany({
      where,
      include: { category: { select: categorySelect } },
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);
  response.status(200).json({
    series: series.map(toSeriesResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function getAdminBlindboxSeries(request, response) {
  const series = await request.app.locals.prismaClient.blindboxSeries.findUnique({
    where: { seriesId: request.seriesId },
    include: {
      category: { select: categorySelect },
      figures: { orderBy: [{ displayOrder: 'asc' }, { figureId: 'asc' }] }
    }
  });
  if (!series) throw new HttpError(404, 'Blind box series not found');
  response.status(200).json({
    series: toSeriesResponse(series),
    figures: series.figures.map(toFigureResponse)
  });
}

export async function createBlindboxSeries(request, response) {
  const prisma = request.app.locals.prismaClient;
  const data = request.validatedBody;
  const now = new Date();
  try {
    const series = await prisma.$transaction(async transaction => {
      const categoryId = data.categoryId ?? await defaultBlindboxCategoryId(transaction);
      await ensureCategoryExists(transaction, categoryId);
      return transaction.blindboxSeries.create({
        data: {
          ...data,
          categoryId,
          createdAt: now,
          updatedAt: now
        },
        include: { category: { select: categorySelect } }
      });
    });
    response.status(201).json({ series: toSeriesResponse(series) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Blind box series slug already exists');
    }
    if (isForeignKeyError(error)) {
      throw new HttpError(400, 'Category does not exist');
    }
    throw error;
  }
}

export async function updateBlindboxSeries(request, response) {
  const prisma = request.app.locals.prismaClient;
  const data = request.validatedBody;
  try {
    const series = await prisma.$transaction(async transaction => {
      const existing = await transaction.blindboxSeries.findUnique({
        where: { seriesId: request.seriesId }
      });
      if (!existing) throw new HttpError(404, 'Blind box series not found');
      const updateData = { ...data };
      if (updateData.categoryId === null) {
        updateData.categoryId = await defaultBlindboxCategoryId(transaction);
      }
      await ensureCategoryExists(transaction, updateData.categoryId);
      return transaction.blindboxSeries.update({
        where: { seriesId: request.seriesId },
        data: { ...updateData, updatedAt: new Date() },
        include: { category: { select: categorySelect } }
      });
    });
    response.status(200).json({ series: toSeriesResponse(series) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Blind box series slug already exists');
    }
    if (isForeignKeyError(error)) {
      throw new HttpError(400, 'Category does not exist');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Blind box series not found');
    }
    throw error;
  }
}

export async function deleteBlindboxSeries(request, response) {
  const prisma = request.app.locals.prismaClient;
  try {
    await prisma.$transaction(async transaction => {
      const series = await transaction.blindboxSeries.findUnique({
        where: { seriesId: request.seriesId },
        include: { figures: { select: { figureId: true } } }
      });
      if (!series) throw new HttpError(404, 'Blind box series not found');

      const figureIds = series.figures.map(figure => figure.figureId);
      const figureWhere = figureIds.length ? { figureId: { in: figureIds } } : null;
      const [
        cartSeriesCount,
        orderSeriesCount,
        cartFigureCount,
        orderFigureCount,
        allocationFigureCount
      ] = await Promise.all([
        transaction.cartItem.count({ where: { seriesId: series.seriesId } }),
        transaction.orderItem.count({ where: { seriesId: series.seriesId } }),
        figureWhere
          ? transaction.cartItem.count({ where: figureWhere })
          : 0,
        figureWhere
          ? transaction.orderItem.count({ where: figureWhere })
          : 0,
        figureWhere
          ? transaction.orderItemFullSetFigure.count({ where: figureWhere })
          : 0
      ]);
      if (cartSeriesCount + orderSeriesCount + cartFigureCount + orderFigureCount + allocationFigureCount > 0) {
        throw new HttpError(409, 'Blind box series is referenced by a cart or order');
      }

      await transaction.blindboxFigure.deleteMany({
        where: { seriesId: series.seriesId }
      });
      await transaction.blindboxSeries.delete({
        where: { seriesId: series.seriesId }
      });
    });
    response.status(200).json({ message: 'Blind box series deleted successfully' });
  } catch (error) {
    if (isForeignKeyError(error)) {
      throw new HttpError(409, 'Blind box series is still referenced by a cart or order');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Blind box series not found');
    }
    throw error;
  }
}

async function findSeriesForAdmin(transaction, seriesId) {
  const series = await transaction.blindboxSeries.findUnique({ where: { seriesId } });
  if (!series) throw new HttpError(404, 'Blind box series not found');
  return series;
}

export async function listAdminBlindboxFigures(request, response) {
  const series = await request.app.locals.prismaClient.blindboxSeries.findUnique({
    where: { seriesId: request.seriesId },
    select: { seriesId: true }
  });
  if (!series) throw new HttpError(404, 'Blind box series not found');

  const figures = await request.app.locals.prismaClient.blindboxFigure.findMany({
    where: { seriesId: series.seriesId },
    orderBy: [{ displayOrder: 'asc' }, { figureId: 'asc' }]
  });
  response.status(200).json({
    seriesId: series.seriesId.toString(),
    figures: figures.map(toFigureResponse)
  });
}

export async function getAdminBlindboxFigure(request, response) {
  const figure = await request.app.locals.prismaClient.blindboxFigure.findFirst({
    where: { seriesId: request.seriesId, figureId: request.figureId }
  });
  if (!figure) throw new HttpError(404, 'Blind box figure not found in this series');
  response.status(200).json({ figure: toFigureResponse(figure) });
}

export async function createBlindboxFigure(request, response) {
  const prisma = request.app.locals.prismaClient;
  try {
    const figure = await prisma.$transaction(async transaction => {
      await findSeriesForAdmin(transaction, request.seriesId);
      const now = new Date();
      const data = request.validatedBody;
      return transaction.blindboxFigure.create({
        data: {
          ...data,
          ...(data.isSecret ? { selectPrice: '0.00' } : {}),
          seriesId: request.seriesId,
          createdAt: now,
          updatedAt: now
        }
      });
    });
    response.status(201).json({ figure: toFigureResponse(figure) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Figure name already exists in this series');
    }
    if (isForeignKeyError(error)) {
      throw new HttpError(404, 'Blind box series not found');
    }
    throw error;
  }
}

export async function updateBlindboxFigure(request, response) {
  const prisma = request.app.locals.prismaClient;
  try {
    const figure = await prisma.$transaction(async transaction => {
      await findSeriesForAdmin(transaction, request.seriesId);
      const existing = await transaction.blindboxFigure.findFirst({
        where: { seriesId: request.seriesId, figureId: request.figureId }
      });
      if (!existing) throw new HttpError(404, 'Blind box figure not found in this series');
      const data = { ...request.validatedBody };
      if (data.isSecret === true || (data.isSecret === undefined && existing.isSecret)) {
        data.selectPrice = '0.00';
      }
      return transaction.blindboxFigure.update({
        where: { figureId: request.figureId },
        data: { ...data, updatedAt: new Date() }
      });
    });
    response.status(200).json({ figure: toFigureResponse(figure) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Figure name already exists in this series');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Blind box figure not found in this series');
    }
    throw error;
  }
}

export async function deleteBlindboxFigure(request, response) {
  const prisma = request.app.locals.prismaClient;
  try {
    await prisma.$transaction(async transaction => {
      await findSeriesForAdmin(transaction, request.seriesId);
      const figure = await transaction.blindboxFigure.findFirst({
        where: { seriesId: request.seriesId, figureId: request.figureId }
      });
      if (!figure) throw new HttpError(404, 'Blind box figure not found in this series');

      const [cartCount, orderCount, allocationCount] = await Promise.all([
        transaction.cartItem.count({ where: { figureId: figure.figureId } }),
        transaction.orderItem.count({ where: { figureId: figure.figureId } }),
        transaction.orderItemFullSetFigure.count({ where: { figureId: figure.figureId } })
      ]);
      if (cartCount + orderCount + allocationCount > 0) {
        throw new HttpError(409, 'Blind box figure is referenced by a cart or order');
      }

      await transaction.blindboxFigure.delete({
        where: { figureId: figure.figureId }
      });
    });
    response.status(200).json({ message: 'Blind box figure deleted successfully' });
  } catch (error) {
    if (isForeignKeyError(error)) {
      throw new HttpError(409, 'Blind box figure is still referenced by a cart or order');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Blind box figure not found in this series');
    }
    throw error;
  }
}
