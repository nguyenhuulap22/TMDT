export function toCategoryResponse(category) {
  return {
    id: category.categoryId.toString(),
    parentCategoryId: category.parentCategoryId?.toString() ?? null,
    categoryName: category.categoryName,
    slug: category.slug,
    description: category.description,
    imageUrl: category.imageUrl,
    displayOrder: category.displayOrder,
    isSystem: category.isSystem,
    status: category.status,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
    parent: category.parent
      ? {
          id: category.parent.categoryId.toString(),
          categoryName: category.parent.categoryName,
          slug: category.parent.slug
        }
      : null,
    children: (category.children ?? []).map(child => ({
      id: child.categoryId.toString(),
      categoryName: child.categoryName,
      slug: child.slug,
      displayOrder: child.displayOrder
    }))
  };
}
