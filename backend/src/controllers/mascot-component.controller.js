import { HttpError } from '../utils/http-error.js';

function toComponentResponse(component) {
  return {
    id: component.componentId.toString(),
    componentCode: component.componentCode,
    componentType: component.componentType,
    componentName: component.componentName,
    description: component.description,
    imageUrl: component.imageUrl,
    thumbnailUrl: component.thumbnailUrl,
    recolorMaskUrl: component.recolorMaskUrl,
    supportsRecolor: component.supportsRecolor,
    defaultColor: component.defaultColor,
    additionalPrice: component.additionalPrice.toString(),
    layerOrder: component.layerOrder,
    displayOrder: component.displayOrder,
    status: component.status,
    createdAt: component.createdAt.toISOString(),
    updatedAt: component.updatedAt.toISOString()
  };
}

function componentWhere(query, admin = false) {
  return {
    ...(admin ? (query.status ? { status: query.status } : {}) : { status: 'ACTIVE' }),
    ...(query.type ? { componentType: query.type } : {}),
    ...(query.q
      ? {
          OR: [
            { componentName: { contains: query.q } },
            { componentCode: { contains: query.q } }
          ]
        }
      : {})
  };
}

function orderBy(query) {
  const field = {
    name: 'componentName',
    displayOrder: 'displayOrder',
    layerOrder: 'layerOrder',
    createdAt: 'createdAt'
  }[query.sortBy];

  return [
    { [field]: query.sortOrder },
    { componentId: 'asc' }
  ];
}

function assertRecolorConfiguration(component) {
  if (component.supportsRecolor && !component.recolorMaskUrl) {
    throw new HttpError(400, 'A recolor mask image is required when recolor is enabled');
  }
}

export async function listPublicMascotComponents(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.componentQuery;
  const where = componentWhere(query);
  const [total, components] = await Promise.all([
    prisma.mascotComponent.count({ where }),
    prisma.mascotComponent.findMany({
      where,
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);

  response.status(200).json({
    components: components.map(toComponentResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function listAdminMascotComponents(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.adminComponentQuery;
  const where = componentWhere(query, true);
  const [total, components] = await Promise.all([
    prisma.mascotComponent.count({ where }),
    prisma.mascotComponent.findMany({
      where,
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);

  response.status(200).json({
    components: components.map(toComponentResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

async function findComponentOrThrow(prisma, componentId, activeOnly = false) {
  const component = await prisma.mascotComponent.findFirst({
    where: {
      componentId,
      ...(activeOnly ? { status: 'ACTIVE' } : {})
    }
  });
  if (!component) throw new HttpError(404, 'Mascot component not found');
  return component;
}

export async function getPublicMascotComponent(request, response) {
  const component = await findComponentOrThrow(
    request.app.locals.prismaClient,
    request.componentId,
    true
  );
  response.status(200).json({ component: toComponentResponse(component) });
}

export async function getAdminMascotComponent(request, response) {
  const component = await findComponentOrThrow(
    request.app.locals.prismaClient,
    request.componentId
  );
  response.status(200).json({ component: toComponentResponse(component) });
}

function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

function isForeignKeyError(error) {
  return error?.code === 'P2003';
}

export async function createMascotComponent(request, response) {
  const prisma = request.app.locals.prismaClient;
  const data = {
    ...request.validatedBody,
    supportsRecolor: request.validatedBody.supportsRecolor ?? false,
    status: request.validatedBody.status ?? 'ACTIVE'
  };
  assertRecolorConfiguration(data);
  const now = new Date();

  try {
    const component = await prisma.mascotComponent.create({
      data: { ...data, createdAt: now, updatedAt: now }
    });
    response.status(201).json({ component: toComponentResponse(component) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Component code already exists');
    }
    throw error;
  }
}

export async function updateMascotComponent(request, response) {
  const prisma = request.app.locals.prismaClient;
  const existing = await findComponentOrThrow(prisma, request.componentId);
  const merged = { ...existing, ...request.validatedBody };
  assertRecolorConfiguration(merged);

  try {
    const component = await prisma.mascotComponent.update({
      where: { componentId: request.componentId },
      data: { ...request.validatedBody, updatedAt: new Date() }
    });
    response.status(200).json({ component: toComponentResponse(component) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Component code already exists');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Mascot component not found');
    }
    throw error;
  }
}

export async function deleteMascotComponent(request, response) {
  const prisma = request.app.locals.prismaClient;
  await findComponentOrThrow(prisma, request.componentId);
  const [templateUseCount, designUseCount] = await Promise.all([
    prisma.mascotTemplateComponent.count({
      where: { componentId: request.componentId }
    }),
    prisma.mascotDesignComponent.count({
      where: { componentId: request.componentId }
    })
  ]);

  if (templateUseCount > 0 || designUseCount > 0) {
    throw new HttpError(
      409,
      'Component is used by a mascot template or design; set its status to INACTIVE instead'
    );
  }

  try {
    await prisma.mascotComponent.delete({
      where: { componentId: request.componentId }
    });
    response.status(200).json({ message: 'Mascot component deleted successfully' });
  } catch (error) {
    if (isForeignKeyError(error)) {
      throw new HttpError(
        409,
        'Component is still referenced by a mascot template or design; set its status to INACTIVE instead'
      );
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Mascot component not found');
    }
    throw error;
  }
}
