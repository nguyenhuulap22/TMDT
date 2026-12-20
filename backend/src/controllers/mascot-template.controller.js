import { HttpError } from '../utils/http-error.js';

const componentOrder = [
  { layerOrder: 'asc' },
  { displayOrder: 'asc' },
  { templateComponentId: 'asc' }
];

function templateInclude(admin = false) {
  return {
    components: {
      ...(admin ? {} : { where: { component: { status: 'ACTIVE' } } }),
      include: { component: true },
      orderBy: componentOrder
    }
  };
}

function toTemplateComponentResponse(link) {
  const component = link.component;
  return {
    id: link.templateComponentId.toString(),
    componentId: link.componentId.toString(),
    isRequired: link.isRequired,
    isDefault: link.isDefault,
    positionX: link.positionX.toString(),
    positionY: link.positionY.toString(),
    scale: link.scale.toString(),
    rotation: link.rotation.toString(),
    layerOrder: link.layerOrder,
    displayOrder: link.displayOrder,
    component: {
      id: component.componentId.toString(),
      componentCode: component.componentCode,
      componentType: component.componentType,
      componentName: component.componentName,
      imageUrl: component.imageUrl,
      thumbnailUrl: component.thumbnailUrl,
      recolorMaskUrl: component.recolorMaskUrl,
      supportsRecolor: component.supportsRecolor,
      defaultColor: component.defaultColor,
      additionalPrice: component.additionalPrice.toString(),
      status: component.status
    }
  };
}

function toTemplateResponse(template) {
  return {
    id: template.templateId.toString(),
    templateCode: template.templateCode,
    templateName: template.templateName,
    description: template.description,
    previewImageUrl: template.previewImageUrl,
    rendererType: template.rendererType,
    canvasWidth: template.canvasWidth,
    canvasHeight: template.canvasHeight,
    version: template.version,
    status: template.status,
    displayOrder: template.displayOrder,
    createdAt: template.createdAt.toISOString(),
    updatedAt: template.updatedAt.toISOString(),
    components: (template.components ?? []).map(toTemplateComponentResponse)
  };
}

function templateWhere(query, admin = false) {
  return {
    ...(admin ? (query.status ? { status: query.status } : {}) : {
      status: 'ACTIVE',
      components: {
        some: { component: { status: 'ACTIVE' } },
        every: { component: { status: 'ACTIVE' } }
      }
    }),
    ...(query.q
      ? {
          OR: [
            { templateName: { contains: query.q } },
            { templateCode: { contains: query.q } }
          ]
        }
      : {})
  };
}

function orderBy(query) {
  const field = {
    name: 'templateName',
    displayOrder: 'displayOrder',
    createdAt: 'createdAt'
  }[query.sortBy];

  return [{ [field]: query.sortOrder }, { templateId: 'asc' }];
}

async function validateActiveComponents(transaction, links) {
  if (!links?.length) return new Map();

  const ids = links.map(link => link.componentId);
  const components = await transaction.mascotComponent.findMany({
    where: { componentId: { in: ids }, status: 'ACTIVE' },
    select: { componentId: true, componentType: true }
  });

  if (components.length !== ids.length) {
    throw new HttpError(400, 'Every template component must exist and be ACTIVE');
  }

  const byId = new Map(components.map(component => [
    component.componentId.toString(),
    component
  ]));
  const defaultTypes = new Set();
  for (const link of links) {
    if (!link.isDefault) continue;
    const component = byId.get(link.componentId.toString());
    const type = component.componentType.toLowerCase();
    if (defaultTypes.has(type)) {
      throw new HttpError(400, 'Only one default component is allowed for each component type');
    }
    defaultTypes.add(type);
  }

  return byId;
}

function linkData(link) {
  return {
    componentId: link.componentId,
    isRequired: link.isRequired,
    isDefault: link.isDefault,
    positionX: link.positionX,
    positionY: link.positionY,
    scale: link.scale,
    rotation: link.rotation,
    layerOrder: link.layerOrder,
    displayOrder: link.displayOrder
  };
}

async function synchronizeTemplateComponents(transaction, templateId, desiredLinks) {
  const existingLinks = await transaction.mascotTemplateComponent.findMany({
    where: { templateId }
  });
  const desiredIds = new Set(desiredLinks.map(link => link.componentId.toString()));
  const removedLinks = existingLinks.filter(link =>
    !desiredIds.has(link.componentId.toString())
  );

  if (removedLinks.length) {
    const designComponentCount = await transaction.mascotDesignComponent.count({
      where: {
        templateComponentId: {
          in: removedLinks.map(link => link.templateComponentId)
        }
      }
    });
    if (designComponentCount > 0) {
      throw new HttpError(409, 'A component link is used by a saved mascot design and cannot be removed');
    }

    try {
      await transaction.mascotTemplateComponent.deleteMany({
        where: {
          templateComponentId: {
            in: removedLinks.map(link => link.templateComponentId)
          }
        }
      });
    } catch (error) {
      if (error?.code === 'P2003') {
        throw new HttpError(409, 'A component link is used by a saved mascot design and cannot be removed');
      }
      throw error;
    }
  }

  const existingByComponentId = new Map(existingLinks.map(link => [
    link.componentId.toString(),
    link
  ]));
  const now = new Date();
  for (const desiredLink of desiredLinks) {
    const currentLink = existingByComponentId.get(desiredLink.componentId.toString());
    const data = { ...linkData(desiredLink), updatedAt: now };
    if (currentLink) {
      await transaction.mascotTemplateComponent.update({
        where: { templateComponentId: currentLink.templateComponentId },
        data
      });
    } else {
      await transaction.mascotTemplateComponent.create({
        data: {
          templateId,
          ...data,
          createdAt: now
        }
      });
    }
  }
}

export async function listPublicMascotTemplates(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.templateQuery;
  const where = templateWhere(query);
  const [total, templates] = await Promise.all([
    prisma.mascotTemplate.count({ where }),
    prisma.mascotTemplate.findMany({
      where,
      include: templateInclude(),
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);

  response.status(200).json({
    templates: templates.map(toTemplateResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function listAdminMascotTemplates(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.adminTemplateQuery;
  const where = templateWhere(query, true);
  const [total, templates] = await Promise.all([
    prisma.mascotTemplate.count({ where }),
    prisma.mascotTemplate.findMany({
      where,
      include: templateInclude(true),
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);

  response.status(200).json({
    templates: templates.map(toTemplateResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

async function findTemplateOrThrow(prisma, templateId, activeOnly = false) {
  const template = await prisma.mascotTemplate.findFirst({
    where: {
      templateId,
      ...(activeOnly ? templateWhere({}) : {})
    },
    include: templateInclude(!activeOnly)
  });
  if (!template) throw new HttpError(404, 'Mascot template not found');
  return template;
}

export async function getPublicMascotTemplate(request, response) {
  const template = await findTemplateOrThrow(
    request.app.locals.prismaClient,
    request.templateId,
    true
  );
  response.status(200).json({ template: toTemplateResponse(template) });
}

export async function getAdminMascotTemplate(request, response) {
  const template = await findTemplateOrThrow(
    request.app.locals.prismaClient,
    request.templateId
  );
  response.status(200).json({ template: toTemplateResponse(template) });
}

function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

function isForeignKeyError(error) {
  return error?.code === 'P2003';
}

export async function createMascotTemplate(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { components, ...templateData } = request.validatedBody;

  try {
    const template = await prisma.$transaction(async transaction => {
      await validateActiveComponents(transaction, components);
      const now = new Date();
      const created = await transaction.mascotTemplate.create({
        data: {
          ...templateData,
          rendererType: templateData.rendererType ?? 'SVG',
          canvasWidth: templateData.canvasWidth ?? 500,
          canvasHeight: templateData.canvasHeight ?? 500,
          version: templateData.version ?? 1,
          status: templateData.status ?? 'ACTIVE',
          displayOrder: templateData.displayOrder ?? 0,
          createdAt: now,
          updatedAt: now
        }
      });
      await synchronizeTemplateComponents(transaction, created.templateId, components);
      return transaction.mascotTemplate.findUnique({
        where: { templateId: created.templateId },
        include: templateInclude(true)
      });
    });

    response.status(201).json({ template: toTemplateResponse(template) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Template code already exists');
    }
    if (isForeignKeyError(error)) {
      throw new HttpError(400, 'Template component does not exist');
    }
    throw error;
  }
}

export async function updateMascotTemplate(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { templateId, validatedBody } = request;
  const { components, ...templateData } = validatedBody;

  try {
    const template = await prisma.$transaction(async transaction => {
      const existing = await transaction.mascotTemplate.findUnique({
        where: { templateId }
      });
      if (!existing) throw new HttpError(404, 'Mascot template not found');

      if (components !== undefined) {
        await validateActiveComponents(transaction, components);
      }

      await transaction.mascotTemplate.update({
        where: { templateId },
        data: { ...templateData, updatedAt: new Date() }
      });

      if (components !== undefined) {
        await synchronizeTemplateComponents(transaction, templateId, components);
      }

      return transaction.mascotTemplate.findUnique({
        where: { templateId },
        include: templateInclude(true)
      });
    });

    response.status(200).json({ template: toTemplateResponse(template) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Template code already exists');
    }
    if (isForeignKeyError(error)) {
      throw new HttpError(400, 'Template component does not exist');
    }
    throw error;
  }
}

export async function deleteMascotTemplate(request, response) {
  const prisma = request.app.locals.prismaClient;

  try {
    await prisma.$transaction(async transaction => {
      const template = await transaction.mascotTemplate.findUnique({
        where: { templateId: request.templateId }
      });
      if (!template) throw new HttpError(404, 'Mascot template not found');

      const [designCount, links] = await Promise.all([
        transaction.mascotDesign.count({
          where: { templateId: request.templateId }
        }),
        transaction.mascotTemplateComponent.findMany({
          where: { templateId: request.templateId },
          select: { templateComponentId: true }
        })
      ]);
      const linkedDesignCount = links.length
        ? await transaction.mascotDesignComponent.count({
            where: {
              templateComponentId: {
                in: links.map(link => link.templateComponentId)
              }
            }
          })
        : 0;

      if (designCount > 0 || linkedDesignCount > 0) {
        throw new HttpError(409, 'Template is used by a saved mascot design and cannot be deleted');
      }

      await transaction.mascotTemplateComponent.deleteMany({
        where: { templateId: request.templateId }
      });
      await transaction.mascotTemplate.delete({
        where: { templateId: request.templateId }
      });
    });
    response.status(200).json({ message: 'Mascot template deleted successfully' });
  } catch (error) {
    if (isForeignKeyError(error)) {
      throw new HttpError(409, 'Template is still referenced by a saved mascot design');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Mascot template not found');
    }
    throw error;
  }
}
