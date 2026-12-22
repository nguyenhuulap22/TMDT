const categoryPresentationConfig = [
  { pattern: /(^|-)(mascots?|bunnies?)($|-)/, image: '/images/categories/mascots.png', emoji: '🐰', displayName: 'Mascot thành phẩm' },
  { pattern: /(^|-)(dolls?|plush|bears?)($|-)/, image: '/images/categories/dolls-plush.png', emoji: '🧸', displayName: 'Thú nhồi bông' },
  { pattern: /(^|-)(outfits?|apparel|clothes|clothing|hoodies?|shirts?)($|-)/, image: '/images/categories/outfits.png', emoji: '👕', displayName: 'Trang phục' },
  { pattern: /(^|-)(accessories|accessory)($|-)/, image: '/images/categories/accessories.png', emoji: '🎀', displayName: 'Phụ kiện' },
  { pattern: /(^|-)(custom|designs?)($|-)/, image: '/images/categories/custom.png', emoji: '🎨', displayName: 'Tự thiết kế' },
  { pattern: /(^|-)blind-?box(?:es)?($|-)/, image: '/images/categories/blind-box.png', emoji: '🎁', displayName: 'Blind Box' }
];

function findCategoryPresentation(category) {
  const identifiers = [category?.slug, category?.id]
    .map(value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'));
  return categoryPresentationConfig.find(({ pattern }) => identifiers.some(identifier => pattern.test(identifier)));
}

export function getCategoryImage(category) {
  return findCategoryPresentation(category)?.image || '';
}

export function getCategoryIcon(category) {
  return findCategoryPresentation(category)?.emoji || '';
}

export function getCategoryDisplayName(category) {
  const presentation = findCategoryPresentation(category);
  if (presentation) return presentation.displayName;
  return String(category?.name || '').replace(/^Demo\s+/i, '');
}
