const legacyIllustratedCategories = new Set(['mascot', 'doll']);

export function isLegacy2DMascotProduct(product) {
  return product?.artwork_source === 'generated'
    && legacyIllustratedCategories.has(product.category);
}
