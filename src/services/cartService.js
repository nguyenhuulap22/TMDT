import { API_SESSION_KEY, apiClient, toApiError } from './apiClient';
import { readJSON, writeJSON } from '../utils/storage';

const guestCartKey = 'idolcraft-cart';

const modeToApi = {
  random: 'RANDOM',
  select: 'SELECT',
  'full-set': 'FULL_SET'
};

const modeFromApi = {
  RANDOM: 'random',
  SELECT: 'select',
  FULL_SET: 'full-set'
};

function mapRemoteItem(item) {
  const kind = item.type === 'PRODUCT_VARIANT'
    ? 'product'
    : item.type === 'MASCOT_DESIGN'
      ? 'design'
      : 'blindbox';
  const blindBoxMode = modeFromApi[item.blindboxMode] || null;
  return {
    id: String(item.id),
    backendCart: true,
    kind,
    variant_id: item.variantId,
    design_id: item.designId,
    series_id: item.seriesId,
    figure_id: item.figureId,
    blindBoxId: item.seriesId,
    characterId: item.figureId,
    blindBoxMode,
    modeLabel: blindBoxMode === 'random' ? 'Random Box'
      : blindBoxMode === 'select' ? 'Select Box'
        : blindBoxMode === 'full-set' ? 'Full Set' : '',
    unitCount: blindBoxMode === 'full-set' ? 6 : 1,
    name: item.name,
    characterName: kind === 'blindbox' && blindBoxMode === 'select' ? item.name : null,
    color: item.variantName,
    size: kind === 'design' && item.sizeCm ? `${item.sizeCm} cm` : '',
    image: item.imageUrl,
    image_url: item.imageUrl,
    price: Number(item.unitPrice),
    qty: item.quantity,
    lineSubtotal: Number(item.subtotal),
    availability: item.availability || { available: true, message: null }
  };
}

function mapRemoteCart(response) {
  const remoteCart = response.data?.cart || {};
  return {
    id: remoteCart.id || null,
    items: (remoteCart.items || []).map(mapRemoteItem),
    itemCount: Number(remoteCart.itemCount || 0),
    subtotal: Number(remoteCart.subtotal || 0)
  };
}

async function requestCart(request) {
  try {
    return mapRemoteCart(await request());
  } catch (error) {
    throw toApiError(error);
  }
}

export const cartService = {
  get: () => requestCart(() => apiClient.get('/cart')),
  addProduct: (variantId, quantity = 1) => requestCart(() => apiClient.post('/cart/items', {
    variantId: String(variantId),
    quantity
  })),
  addDesign: (designId, quantity = 1) => requestCart(() => apiClient.post('/cart/items', {
    designId: String(designId),
    quantity
  })),
  addBlindBox: ({ seriesId, figureId, blindBoxMode, quantity = 1 }) => {
    const apiMode = modeToApi[blindBoxMode];
    if (!apiMode) throw new Error('Hình thức mua Blind Box không hợp lệ.');
    return requestCart(() => apiClient.post('/cart/items', {
      seriesId: String(seriesId),
      ...(apiMode === 'SELECT' ? { figureId: String(figureId) } : {}),
      blindboxMode: apiMode,
      quantity
    }));
  },
  updateItem: (id, quantity) => requestCart(() => apiClient.patch(`/cart/items/${id}`, { quantity })),
  removeItem: id => requestCart(() => apiClient.delete(`/cart/items/${id}`)),
  clearRemote: () => requestCart(() => apiClient.delete('/cart')),
  saveGuest: items => {
    if (!writeJSON(guestCartKey, items)) {
      throw new Error('Không thể lưu giỏ hàng trên thiết bị.');
    }
    return items;
  },
  readGuest: () => readJSON(guestCartKey, []),
  hasBackendSession: () => {
    return Boolean(
      readJSON(API_SESSION_KEY, null)?.token
      || readJSON(API_SESSION_KEY, null, 'session')?.token
    );
  }
};
