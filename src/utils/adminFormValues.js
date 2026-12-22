const componentLayerOrders = {
  body: 1,
  ears: 2,
  eyes: 3,
  mouth: 4,
  hair: 5,
  outfit: 6,
  accessory: 7
};

export const mascotComponentTypes = [
  { value: 'body', label: 'Thân mascot' },
  { value: 'ears', label: 'Tai' },
  { value: 'eyes', label: 'Mắt' },
  { value: 'mouth', label: 'Miệng' },
  { value: 'hair', label: 'Tóc' },
  { value: 'outfit', label: 'Trang phục' },
  { value: 'accessory', label: 'Phụ kiện' }
];

export function generateAdminCode(prefix) {
  const token = globalThis.crypto?.randomUUID?.()
    || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${token.replace(/[^a-z\d]/gi, '').toUpperCase()}`;
}

export function defaultComponentLayerOrder(type, components = []) {
  const normalizedType = String(type || '').trim().toLowerCase();
  if (componentLayerOrders[normalizedType] !== undefined) {
    return componentLayerOrders[normalizedType];
  }
  return components.reduce(
    (maximum, component) => Math.max(maximum, Number(component.layerOrder) || 0),
    0
  ) + 1;
}

export function nextDisplayOrder(items = []) {
  return items.reduce(
    (maximum, item) => Math.max(maximum, Number(item.displayOrder) || 0),
    -1
  ) + 1;
}

export function isStudioCompatibleCategory(category) {
  const value = `${category?.slug || ''} ${category?.name || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return /(^|[-\s])(outfits?|clothes|clothing|apparel|wear|accessories|accessory|phu-kien|thoi-trang)([-\s]|$)/.test(value);
}
