import { HttpError } from '../utils/http-error.js';
import { toCategoryResponse } from '../utils/category-response.js';

const categoryRelations = {
  parent: {
    select: { categoryId: true, categoryName: true, slug: true }
  },
  children: {
    select: { categoryId: true, categoryName: true, slug: true, displayOrder: true },
    orderBy: { displayOrder: 'asc' }
  }
};

function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

function isForeignKeyError(error) {
  return error?.code === 'P2003';
}

async function withCategoryGraphLock(prisma, operation) {
  return prisma.$transaction(async transaction => {
    // Serialize hierarchy mutations so concurrent updates cannot create a cycle.
    await transaction.$queryRaw`
      SELECT category_id FROM categories FOR UPDATE
    `;
    return operation(transaction);
  });
}

async function ensureValidParent(transaction, categoryId, parentCategoryId) {
  if (parentCategoryId === null || parentCategoryId === undefined) return;

  const visited = new Set(categoryId === null ? [] : [categoryId.toString()]);
  let parent = await transaction.category.findUnique({
    where: { categoryId: parentCategoryId }
  });

  if (!parent) {
    throw new HttpError(400, 'Parent category does not exist');
  }

  while (parent) {
    const currentId = parent.categoryId.toString();
    if (visited.has(currentId)) {
      throw new HttpError(400, 'Parent category would create a hierarchy cycle');
    }

    visited.add(currentId);
    if (parent.parentCategoryId === null) break;
    parent = await transaction.category.findUnique({
      where: { categoryId: parent.parentCategoryId }
    });
  }
}

export async function listCategories(request, response) {
  const categories = await request.app.locals.prismaClient.category.findMany({
    include: categoryRelations,
    orderBy: [{ displayOrder: 'asc' }, { categoryName: 'asc' }]
  });

  response.status(200).json({ categories: categories.map(toCategoryResponse) });
}

export async function getCategory(request, response) {
  const category = await request.app.locals.prismaClient.category.findUnique({
    where: request.categoryId
      ? { categoryId: request.categoryId }
      : { slug: request.categorySlug },
    include: categoryRelations
  });

  if (!category) {
    throw new HttpError(404, 'Category not found');
  }

  response.status(200).json({ category: toCategoryResponse(category) });
}

export async function createCategory(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { parentCategoryId = null, ...data } = request.validatedBody;

  try {
    const category = await withCategoryGraphLock(prisma, async transaction => {
      await ensureValidParent(transaction, null, parentCategoryId);
      const now = new Date();
      return transaction.category.create({
        data: {
          ...data,
          parentCategoryId,
          createdAt: now,
          updatedAt: now
        },
        include: categoryRelations
      });
    });

    response.status(201).json({ category: toCategoryResponse(category) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Category slug already exists');
    }
    throw error;
  }
}

export async function updateCategory(request, response) {
  const { categoryId, validatedBody } = request;
  const prisma = request.app.locals.prismaClient;

  try {
    const category = await withCategoryGraphLock(prisma, async transaction => {
      const currentCategory = await transaction.category.findUnique({
        where: { categoryId }
      });

      if (!currentCategory) {
        throw new HttpError(404, 'Category not found');
      }

      if (Object.hasOwn(validatedBody, 'parentCategoryId')) {
        await ensureValidParent(transaction, categoryId, validatedBody.parentCategoryId);
      }

      return transaction.category.update({
        where: { categoryId },
        data: { ...validatedBody, updatedAt: new Date() },
        include: categoryRelations
      });
    });

    response.status(200).json({ category: toCategoryResponse(category) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Category slug already exists');
    }
    throw error;
  }
}

export async function deleteCategory(request, response) {
  const { categoryId } = request;
  const prisma = request.app.locals.prismaClient;

  try {
    await withCategoryGraphLock(prisma, async transaction => {
      const category = await transaction.category.findUnique({
        where: { categoryId }
      });

      if (!category) {
        throw new HttpError(404, 'Category not found');
      }

      const [childCount, productCount] = await Promise.all([
        transaction.category.count({ where: { parentCategoryId: categoryId } }),
        transaction.product.count({ where: { categoryId } })
      ]);

      if (childCount > 0) {
        throw new HttpError(409, 'Category has child categories and cannot be deleted');
      }
      if (productCount > 0) {
        throw new HttpError(409, 'Category is used by products and cannot be deleted');
      }

      await transaction.category.delete({ where: { categoryId } });
    });

    response.status(200).json({ message: 'Category deleted successfully' });
  } catch (error) {
    if (isForeignKeyError(error)) {
      throw new HttpError(409, 'Category is still referenced and cannot be deleted');
    }
    throw error;
  }
}
