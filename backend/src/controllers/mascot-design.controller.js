import { HttpError } from '../utils/http-error.js';
import { uploadValidatedImage } from '../media/media-upload.service.js';
import { z } from 'zod';

const previewUploadSchema = z.object({
  asset_id: z.string().uuid().optional()
});

const designRelations = {
  components: { orderBy: [{ layerOrder: 'asc' }, { designComponentId: 'asc' }] },
  items: { orderBy: [{ layerOrder: 'asc' }, { designItemId: 'asc' }] }
};

const MAX_PRICE_CENTS = 999999999999n;

function fromCents(cents) {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

function ensurePriceRange(cents) {
  if (cents < 0n || cents > MAX_PRICE_CENTS) {
    throw new HttpError(400, 'Calculated design price exceeds the database limit');
  }
}

function toDesignComponentResponse(component) {
  return {
    id: component.designComponentId.toString(),
    componentId: component.componentId.toString(),
    templateComponentId: component.templateComponentId.toString(),
    componentType: component.componentType,
    componentName: component.componentNameSnapshot,
    imageUrl: component.imageUrlSnapshot,
    selectedColor: component.selectedColor,
    positionX: component.positionX.toString(),
    positionY: component.positionY.toString(),
    scale: component.scale.toString(),
    rotation: component.rotation.toString(),
    layerOrder: component.layerOrder,
    price: component.priceSnapshot.toString()
  };
}

function toDesignItemResponse(item) {
  return {
    id: item.designItemId.toString(),
    variantId: item.variantId.toString(),
    itemName: item.itemNameSnapshot,
    imageUrl: item.imageUrlSnapshot,
    positionX: item.positionX.toString(),
    positionY: item.positionY.toString(),
    scale: item.scale.toString(),
    rotation: item.rotation.toString(),
    layerOrder: item.layerOrder,
    selectedColor: item.selectedColor,
    quantity: item.quantity,
    unitPrice: item.unitPrice.toString(),
    subtotal: fromCents(amountToCents(item.unitPrice) * BigInt(item.quantity))
  };
}

function toDesignResponse(design) {
  return {
    id: design.designId.toString(),
    designName: design.designName,
    templateId: design.templateId.toString(),
    templateName: design.templateNameSnapshot,
    templateVersion: design.templateVersionSnapshot,
    sizeId: design.sizeId.toString(),
    sizeCm: design.sizeCmSnapshot,
    dominantColor: design.dominantColor,
    previewImageUrl: design.previewImageUrl,
    basePrice: design.basePrice.toString(),
    componentsPrice: design.componentsPrice.toString(),
    accessoriesPrice: design.accessoriesPrice.toString(),
    totalPrice: design.totalPrice.toString(),
    status: design.status,
    createdAt: design.createdAt.toISOString(),
    updatedAt: design.updatedAt.toISOString(),
    components: (design.components ?? []).map(toDesignComponentResponse),
    items: (design.items ?? []).map(toDesignItemResponse)
  };
}

function listWhere(query, userId) {
  return {
    ...(userId === undefined ? {} : { userId }),
    ...(query.status ? { status: query.status } : { status: { not: 'ARCHIVED' } }),
    ...(query.q ? { designName: { contains: query.q } } : {})
  };
}

function orderBy(query) {
  const field = {
    name: 'designName',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
    totalPrice: 'totalPrice'
  }[query.sortBy];
  return [{ [field]: query.sortOrder }, { designId: 'desc' }];
}

function amountToCents(value) {
  const [whole, fraction = ''] = value.toString().split('.');
  const sign = whole.startsWith('-') ? -1n : 1n;
  const cents = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2)) * sign;
  if (cents < 0n) throw new HttpError(400, 'Calculated prices cannot be negative');
  return cents;
}

async function loadActiveTemplate(transaction, templateId) {
  const template = await transaction.mascotTemplate.findFirst({
    where: { templateId, status: 'ACTIVE' },
    include: { components: { include: { component: true } } }
  });
  if (!template) throw new HttpError(400, 'Template does not exist or is not ACTIVE');
  if (!template.components.length
    || template.components.some(link => link.component.status !== 'ACTIVE')) {
    throw new HttpError(400, 'Template must contain only ACTIVE components');
  }
  return template;
}

async function loadActiveSize(transaction, sizeId) {
  const size = await transaction.mascotSize.findFirst({
    where: { sizeId, status: 'ACTIVE' }
  });
  if (!size) throw new HttpError(400, 'Size does not exist or is not ACTIVE');
  return size;
}

function serializeTemplateComponent(link, selection) {
  const { component } = link;
  if (selection.selectedColor !== undefined
    && selection.selectedColor !== null
    && !component.supportsRecolor) {
    throw new HttpError(400, `Component ${component.componentName} does not support recoloring`);
  }

  return {
    templateComponentId: link.templateComponentId,
    componentId: component.componentId,
    componentType: component.componentType,
    componentNameSnapshot: component.componentName,
    imageUrlSnapshot: component.imageUrl,
    selectedColor: selection.selectedColor === undefined
      ? component.defaultColor
      : selection.selectedColor,
    positionX: selection.positionX ?? link.positionX.toString(),
    positionY: selection.positionY ?? link.positionY.toString(),
    scale: selection.scale ?? link.scale.toString(),
    rotation: selection.rotation ?? link.rotation.toString(),
    layerOrder: selection.layerOrder ?? link.layerOrder,
    priceSnapshot: component.additionalPrice.toString()
  };
}

async function resolveDesignComponents(template, selections, existingComponents = []) {
  const availableLinks = template.components.filter(link => link.component.status === 'ACTIVE');
  const linksByComponentId = new Map(availableLinks.map(link => [
    link.componentId.toString(),
    link
  ]));
  const existingByComponentId = new Map(existingComponents.map(component => [
    component.componentId.toString(),
    component
  ]));
  const selectedTypes = new Set();
  const resolved = selections.map(selection => {
    const link = linksByComponentId.get(selection.componentId.toString());
    if (!link) {
      throw new HttpError(400, 'Selected component is not ACTIVE or does not belong to this template');
    }

    const componentType = link.component.componentType.toLowerCase();
    if (selectedTypes.has(componentType)) {
      throw new HttpError(400, `Only one component of type ${link.component.componentType} can be selected`);
    }
    selectedTypes.add(componentType);
    const component = serializeTemplateComponent(link, selection);
    const existing = existingByComponentId.get(selection.componentId.toString());
    if (!existing || existing.templateComponentId !== link.templateComponentId) {
      return component;
    }

    return {
      ...component,
      componentNameSnapshot: existing.componentNameSnapshot,
      imageUrlSnapshot: existing.imageUrlSnapshot,
      priceSnapshot: existing.priceSnapshot
    };
  });

  const requiredTypes = new Set(availableLinks
    .filter(link => link.isRequired)
    .map(link => link.component.componentType.toLowerCase()));
  for (const componentType of requiredTypes) {
    if (!selectedTypes.has(componentType)) {
      throw new HttpError(400, `A required component of type ${componentType} must be selected`);
    }
  }

  return resolved;
}

async function resolveDesignItems(transaction, items) {
  if (!items.length) return [];
  const variantIds = [...new Set(items.map(item => item.variantId.toString()))]
    .map(value => BigInt(value));
  const variants = await transaction.productVariant.findMany({
    where: {
      variantId: { in: variantIds },
      status: 'ACTIVE',
      product: {
        status: 'ACTIVE',
        isHidden: false,
        category: { status: 'ACTIVE' },
        mascotAccessory: { is: { isActive: true } }
      }
    },
    include: {
      product: {
        include: {
          mascotAccessory: true
        }
      }
    }
  });
  if (variants.length !== variantIds.length) {
    throw new HttpError(400, 'Every accessory variant must be ACTIVE and available in Mascot Studio');
  }

  const variantsById = new Map(variants.map(variant => [
    variant.variantId.toString(),
    variant
  ]));

  return items.map(item => {
    const variant = variantsById.get(item.variantId.toString());
    const accessory = variant.product.mascotAccessory;
    const unitPrice = variant.price ?? variant.product.price;
    if (unitPrice === null || unitPrice === undefined) {
      throw new HttpError(400, 'Accessory variant has no valid price');
    }

    return {
      variantId: variant.variantId,
      itemNameSnapshot: variant.variantName,
      imageUrlSnapshot: accessory.studioImageUrl || variant.imageUrl,
      positionX: item.positionX ?? accessory.defaultPositionX.toString(),
      positionY: item.positionY ?? accessory.defaultPositionY.toString(),
      scale: item.scale ?? accessory.defaultScale.toString(),
      rotation: item.rotation ?? accessory.defaultRotation.toString(),
      layerOrder: item.layerOrder ?? accessory.defaultLayerOrder,
      selectedColor: item.selectedColor === undefined ? variant.colorHex : item.selectedColor,
      quantity: item.quantity,
      unitPrice: unitPrice.toString()
    };
  });
}

function totalCents(rows, priceField, quantityField) {
  return rows.reduce((total, row) => (
    total + amountToCents(row[priceField]) * BigInt(quantityField ? row[quantityField] : 1)
  ), 0n);
}

async function resolveFinancialSnapshot(transaction, data, existing) {
  const templateId = data.templateId ?? existing?.templateId;
  const sizeId = data.sizeId ?? existing?.sizeId;
  if (existing && data.templateId !== undefined
    && data.templateId !== existing.templateId
    && data.components === undefined) {
    throw new HttpError(400, 'Components must be supplied when changing the template');
  }

  const [template, size] = await Promise.all([
    loadActiveTemplate(transaction, templateId),
    loadActiveSize(transaction, sizeId)
  ]);
  const componentRows = data.components === undefined
    ? (existing?.components ?? [])
    : await resolveDesignComponents(template, data.components, existing?.components ?? []);
  const itemRows = data.items === undefined
    ? (existing?.items ?? [])
    : await resolveDesignItems(transaction, data.items);
  const componentCents = totalCents(componentRows, 'priceSnapshot');
  const accessoryCents = totalCents(itemRows, 'unitPrice', 'quantity');
  const baseCents = amountToCents(size.basePrice);
  const total = baseCents + componentCents + accessoryCents;
  ensurePriceRange(baseCents);
  ensurePriceRange(componentCents);
  ensurePriceRange(accessoryCents);
  ensurePriceRange(total);

  return {
    templateId: template.templateId,
    sizeId: size.sizeId,
    templateNameSnapshot: template.templateName,
    templateVersionSnapshot: template.version,
    sizeCmSnapshot: size.sizeCm,
    basePrice: fromCents(baseCents),
    componentsPrice: fromCents(componentCents),
    accessoriesPrice: fromCents(accessoryCents),
    totalPrice: fromCents(total),
    componentRows,
    itemRows
  };
}

async function persistComponents(transaction, designId, rows) {
  const now = new Date();
  for (const row of rows) {
    await transaction.mascotDesignComponent.create({
      data: { ...row, designId, createdAt: now }
    });
  }
}

async function persistItems(transaction, designId, rows) {
  const now = new Date();
  for (const row of rows) {
    await transaction.mascotDesignItem.create({
      data: { ...row, designId, createdAt: now, updatedAt: now }
    });
  }
}

async function findDesignOrThrow(transaction, designId) {
  const design = await transaction.mascotDesign.findUnique({
    where: { designId },
    include: designRelations
  });
  if (!design) throw new HttpError(404, 'Mascot design not found');
  return design;
}

function assertCanManageDesign(design, user) {
  if (user.role !== 'ADMIN' && design.userId !== user.userId) {
    throw new HttpError(404, 'Mascot design not found');
  }
}

async function assertEditable(transaction, design) {
  if (design.status !== 'DRAFT') {
    throw new HttpError(409, 'Only DRAFT mascot designs can be changed');
  }
  const orderItemCount = await transaction.orderItem.count({
    where: { designId: design.designId }
  });
  if (orderItemCount > 0) {
    throw new HttpError(409, 'Mascot design is used by an order and cannot be changed');
  }
}

export async function listUserMascotDesigns(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.designQuery;
  const where = listWhere(query, request.user.userId);
  const [total, designs] = await Promise.all([
    prisma.mascotDesign.count({ where }),
    prisma.mascotDesign.findMany({
      where,
      include: designRelations,
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);

  response.status(200).json({
    designs: designs.map(toDesignResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function listAdminMascotDesigns(request, response) {
  const prisma = request.app.locals.prismaClient;
  const query = request.designQuery;
  const where = listWhere(query);
  const [total, designs] = await Promise.all([
    prisma.mascotDesign.count({ where }),
    prisma.mascotDesign.findMany({
      where,
      include: designRelations,
      orderBy: orderBy(query),
      skip: (query.page - 1) * query.limit,
      take: query.limit
    })
  ]);

  response.status(200).json({
    designs: designs.map(toDesignResponse),
    total,
    page: query.page,
    pageSize: query.limit,
    totalPages: Math.ceil(total / query.limit)
  });
}

export async function getMascotDesign(request, response) {
  const design = await findDesignOrThrow(
    request.app.locals.prismaClient,
    request.designId
  );
  assertCanManageDesign(design, request.user);
  response.status(200).json({ design: toDesignResponse(design) });
}

export async function uploadMascotDesignPreview(request, response) {
  const prisma = request.app.locals.prismaClient;
  const file = request.file;
  try {
    if (!file) {
      throw new HttpError(400, 'An image file is required');
    }

    const existing = await findDesignOrThrow(prisma, request.designId);
    assertCanManageDesign(existing, request.user);
    await assertEditable(prisma, existing);

    const body = previewUploadSchema.safeParse(request.body);
    if (!body.success) {
      throw new HttpError(400, 'Preview upload identifier must be a UUID');
    }

    const upload = await uploadValidatedImage(
      request,
      file,
      'design-previews',
      body.data.asset_id
    );
    const design = await prisma.$transaction(async transaction => {
      await transaction.$queryRaw`
        SELECT design_id FROM mascot_designs WHERE design_id = ${request.designId} FOR UPDATE
      `;
      const current = await findDesignOrThrow(transaction, request.designId);
      assertCanManageDesign(current, request.user);
      await assertEditable(transaction, current);
      await transaction.mascotDesign.update({
        where: { designId: request.designId },
        data: {
          previewImageUrl: upload.secure_url,
          updatedAt: new Date()
        }
      });
      return transaction.mascotDesign.findUnique({
        where: { designId: request.designId },
        include: designRelations
      });
    });

    response.status(200).json({ design: toDesignResponse(design) });
  } finally {
    if (file) file.buffer = null;
  }
}

export async function createMascotDesign(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { components, items, ...data } = request.validatedBody;

  const design = await prisma.$transaction(async transaction => {
    const financialSnapshot = await resolveFinancialSnapshot(
      transaction,
      { ...data, components, items }
    );
    const {
      componentRows,
      itemRows,
      ...snapshotData
    } = financialSnapshot;
    const now = new Date();
    const created = await transaction.mascotDesign.create({
      data: {
        userId: request.user.userId,
        ...data,
        ...snapshotData,
        status: 'DRAFT',
        createdAt: now,
        updatedAt: now
      }
    });
    await persistComponents(transaction, created.designId, componentRows);
    await persistItems(transaction, created.designId, itemRows);
    return transaction.mascotDesign.findUnique({
      where: { designId: created.designId },
      include: designRelations
    });
  });

  response.status(201).json({ design: toDesignResponse(design) });
}

export async function updateMascotDesign(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { designId, validatedBody } = request;

  const design = await prisma.$transaction(async transaction => {
    await transaction.$queryRaw`
      SELECT design_id FROM mascot_designs WHERE design_id = ${designId} FOR UPDATE
    `;
    const existing = await findDesignOrThrow(transaction, designId);
    assertCanManageDesign(existing, request.user);
    await assertEditable(transaction, existing);

    const {
      components,
      items,
      ...designData
    } = validatedBody;
    const hasConfigurationChanges = designData.templateId !== undefined
      || designData.sizeId !== undefined
      || components !== undefined
      || items !== undefined;
    const financialSnapshot = hasConfigurationChanges
      ? await resolveFinancialSnapshot(transaction, {
          ...designData,
          ...(components === undefined ? {} : { components }),
          ...(items === undefined ? {} : { items })
        }, existing)
      : null;
    const now = new Date();
    const updated = await transaction.mascotDesign.update({
      where: { designId },
      data: {
        ...designData,
        ...(financialSnapshot ? {
          templateId: financialSnapshot.templateId,
          sizeId: financialSnapshot.sizeId,
          templateNameSnapshot: financialSnapshot.templateNameSnapshot,
          templateVersionSnapshot: financialSnapshot.templateVersionSnapshot,
          sizeCmSnapshot: financialSnapshot.sizeCmSnapshot,
          basePrice: financialSnapshot.basePrice,
          componentsPrice: financialSnapshot.componentsPrice,
          accessoriesPrice: financialSnapshot.accessoriesPrice,
          totalPrice: financialSnapshot.totalPrice
        } : {}),
        updatedAt: now
      }
    });

    if (components !== undefined) {
      await transaction.mascotDesignComponent.deleteMany({ where: { designId } });
      await persistComponents(transaction, designId, financialSnapshot.componentRows);
    }
    if (items !== undefined) {
      await transaction.mascotDesignItem.deleteMany({ where: { designId } });
      await persistItems(transaction, designId, financialSnapshot.itemRows);
    }

    return transaction.mascotDesign.findUnique({
      where: { designId: updated.designId },
      include: designRelations
    });
  });

  response.status(200).json({ design: toDesignResponse(design) });
}

export async function deleteMascotDesign(request, response) {
  const prisma = request.app.locals.prismaClient;
  let result;

  try {
    result = await prisma.$transaction(async transaction => {
      await transaction.$queryRaw`
        SELECT design_id FROM mascot_designs WHERE design_id = ${request.designId} FOR UPDATE
      `;
      const design = await findDesignOrThrow(transaction, request.designId);
      assertCanManageDesign(design, request.user);
      const [cartItemCount, orderItemCount] = await Promise.all([
        transaction.cartItem.count({ where: { designId: request.designId } }),
        transaction.orderItem.count({ where: { designId: request.designId } })
      ]);
      if (cartItemCount > 0 || orderItemCount > 0) {
        await transaction.mascotDesign.update({
          where: { designId: request.designId },
          data: { status: 'ARCHIVED', updatedAt: new Date() }
        });
        return { archived: true };
      }
      await transaction.mascotDesignComponent.deleteMany({
        where: { designId: request.designId }
      });
      await transaction.mascotDesignItem.deleteMany({
        where: { designId: request.designId }
      });
      await transaction.mascotDesign.delete({
        where: { designId: request.designId }
      });
      return { archived: false };
    });
  } catch (error) {
    if (error?.code === 'P2003') {
      throw new HttpError(409, 'Mascot design is still referenced by a cart or order');
    }
    if (error?.code === 'P2025') {
      throw new HttpError(404, 'Mascot design not found');
    }
    throw error;
  }

  response.status(200).json({
    message: result.archived
      ? 'Mascot design archived successfully'
      : 'Mascot design deleted successfully',
    archived: result.archived
  });
}
