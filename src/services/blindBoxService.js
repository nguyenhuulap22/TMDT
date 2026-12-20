import { initialBlindBoxCollections } from '../data/blindBoxData';
import { readJSON, writeJSON } from '../utils/storage';
import { categoryService } from './categoryService';
import { apiClient, toApiError } from './apiClient';
import {
  adminFigurePayload,
  adminSeriesPayload,
  mapAdminSeries,
  mapAdminSeriesDetail
} from './blindBoxAdminAdapter';

const storageKey = 'idolcraft-blind-box-collections';
const readCollections = () => readJSON(storageKey, initialBlindBoxCollections);

function saveCollections(collections) {
  if (!writeJSON(storageKey, collections)) {
    throw new Error('Không thể lưu dữ liệu Blind Box vào bộ nhớ thiết bị.');
  }
  return collections;
}

function getCollection(collections, id) {
  return collections.find(collection => collection.id === id && collection.active !== false);
}

function validateItem(item, collections) {
  if (item.kind !== 'blindbox') return null;
  const collection = getCollection(collections, item.blindBoxId);
  if (!collection) return 'Bộ sưu tập Blind Box hiện không còn được bán.';

  const quantity = Number(item.qty);
  if (!Number.isInteger(quantity) || quantity < 1) return 'Số lượng Blind Box không hợp lệ.';

  if (item.blindBoxMode === 'random') {
    if (quantity > collection.randomStock) return `Hộp mù chỉ còn ${collection.randomStock} hộp trong kho.`;
    return null;
  }
  if (item.blindBoxMode === 'full-set') {
    if (quantity > collection.fullSetStock) return `Full Set chỉ còn ${collection.fullSetStock} bộ trong kho.`;
    return null;
  }
  if (item.blindBoxMode === 'select') {
    const character = collection.characters.find(entry => entry.id === item.characterId);
    if (!character || character.secret) return 'Nhân vật này không thể chọn mua.';
    if (quantity > character.stock) return `${character.name} chỉ còn ${character.stock} sản phẩm trong kho.`;
    return null;
  }
  return 'Hình thức mua Blind Box không hợp lệ.';
}

function mapPublicSeries(series) {
  return {
    id: String(series.id),
    seriesId: String(series.id),
    name: series.seriesName,
    subtitle: series.subtitle || '',
    description: series.description || '',
    boxImage: series.boxImageUrl || '',
    randomPrice: Number(series.randomPrice),
    fullSetPrice: Number(series.fullSetPrice),
    randomStock: series.randomStock,
    fullSetStock: series.fullSetStock,
    secretRate: Number(series.secretRate),
    active: series.status === 'ACTIVE',
    category: series.category
  };
}

function mapPublicFigure(figure) {
  return {
    id: String(figure.id),
    name: figure.figureName,
    description: figure.description || '',
    image: figure.imageUrl || '',
    price: Number(figure.selectPrice),
    stock: figure.selectStock,
    secret: Boolean(figure.isSecret)
  };
}

async function requestWithApiErrors(request) {
  try {
    return await request();
  } catch (error) {
    throw toApiError(error);
  }
}

export const blindBoxService = {
  listPublicBackend: async params => {
    try {
      const response = await apiClient.get('/blind-boxes', { params });
      return {
        ...response.data,
        data: (response.data.series || []).map(mapPublicSeries)
      };
    } catch (error) {
      throw toApiError(error);
    }
  },
  getPublicBackend: async id => {
    try {
      const response = await apiClient.get(`/blind-boxes/${encodeURIComponent(id)}`);
      const series = mapPublicSeries(response.data.series);
      return {
        data: {
          ...series,
          characters: (response.data.figures || []).map(mapPublicFigure)
        }
      };
    } catch (error) {
      throw toApiError(error);
    }
  },
  list: async () => ({
    data: categoryService.getById('blind-box')?.active === false
      ? []
      : readCollections().filter(collection => collection.active !== false)
  }),
  listAdmin: async () => requestWithApiErrors(async () => {
    const series = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages) {
      const response = await apiClient.get('/blind-boxes/admin', {
        params: { page, limit: 100 }
      });
      series.push(...(response.data.series || []));
      totalPages = response.data.totalPages || 1;
      page += 1;
    }

    return { data: series.map(mapAdminSeries) };
  }),
  getAdmin: async id => requestWithApiErrors(async () => {
    const response = await apiClient.get(`/blind-boxes/admin/${encodeURIComponent(id)}`);
    return {
      data: mapAdminSeriesDetail(response.data.series, response.data.figures || [])
    };
  }),
  createSeries: payload => requestWithApiErrors(
    () => apiClient.post('/blind-boxes', payload)
  ),
  updateSeries: (id, payload) => requestWithApiErrors(
    () => apiClient.patch(`/blind-boxes/${encodeURIComponent(id)}`, payload)
  ),
  deleteSeries: id => requestWithApiErrors(
    () => apiClient.delete(`/blind-boxes/${encodeURIComponent(id)}`)
  ),
  createFigure: (seriesId, payload) => requestWithApiErrors(
    () => apiClient.post(`/blind-boxes/${encodeURIComponent(seriesId)}/figures`, payload)
  ),
  updateFigure: (seriesId, figureId, payload) => requestWithApiErrors(
    () => apiClient.patch(
      `/blind-boxes/${encodeURIComponent(seriesId)}/figures/${encodeURIComponent(figureId)}`,
      payload
    )
  ),
  deleteFigure: (seriesId, figureId) => requestWithApiErrors(
    () => apiClient.delete(
      `/blind-boxes/${encodeURIComponent(seriesId)}/figures/${encodeURIComponent(figureId)}`
    )
  ),
  get: async id => ({
    data: categoryService.getById('blind-box')?.active === false
      ? null
      : getCollection(readCollections(), id) || null
  }),
  save: async collection => {
    let seriesId = collection.id ? String(collection.id) : null;
    try {
      const seriesPayload = adminSeriesPayload(collection);
      const response = seriesId
        ? await blindBoxService.updateSeries(seriesId, seriesPayload)
        : await blindBoxService.createSeries(seriesPayload);
      seriesId = String(response.data.series.id);

      const initialIds = new Set((collection.initialFigureIds || []).map(String));
      const retainedIds = new Set(
        collection.characters
          .filter(character => character.backendId)
          .map(character => String(character.backendId))
      );

      for (let index = 0; index < collection.characters.length; index += 1) {
        const character = collection.characters[index];
        const payload = adminFigurePayload(character, index);
        if (character.backendId) {
          await blindBoxService.updateFigure(seriesId, character.backendId, payload);
        } else {
          await blindBoxService.createFigure(seriesId, payload);
        }
      }

      for (const figureId of initialIds) {
        if (!retainedIds.has(figureId)) {
          try {
            await blindBoxService.deleteFigure(seriesId, figureId);
          } catch (error) {
            error.operation = 'delete-figure';
            throw error;
          }
        }
      }

      return (await blindBoxService.getAdmin(seriesId)).data;
    } catch (error) {
      if (seriesId) error.seriesId = seriesId;
      throw error;
    }
  },
  remove: id => blindBoxService.deleteSeries(id),
  validateInventory: async items => {
    if (items.some(item => item.kind === 'blindbox') && categoryService.getById('blind-box')?.active === false) {
      return 'Danh mục Blind Box hiện không còn kinh doanh.';
    }
    const collections = readCollections();
    const requested = new Map();
    for (const item of items) {
      if (item.kind !== 'blindbox') continue;
      const key = `${item.blindBoxId}:${item.blindBoxMode}:${item.characterId || ''}`;
      const previous = requested.get(key) || 0;
      const error = validateItem({ ...item, qty: previous + Number(item.qty) }, collections);
      if (error) return error;
      requested.set(key, previous + Number(item.qty));
    }
    return null;
  },
  decrementInventory: async items => {
    if (!items.some(item => item.kind === 'blindbox')) return;
    const collections = readCollections();
    const error = await blindBoxService.validateInventory(items);
    if (error) throw new Error(error);

    const next = collections.map(collection => {
      const matchingItems = items.filter(item => item.kind === 'blindbox' && item.blindBoxId === collection.id);
      if (!matchingItems.length) return collection;
      let updated = { ...collection, characters: collection.characters.map(character => ({ ...character })) };
      matchingItems.forEach(item => {
        if (item.blindBoxMode === 'random') updated.randomStock -= item.qty;
        if (item.blindBoxMode === 'full-set') updated.fullSetStock -= item.qty;
        if (item.blindBoxMode === 'select') {
          updated.characters = updated.characters.map(character => (
            character.id === item.characterId ? { ...character, stock: character.stock - item.qty } : character
          ));
        }
      });
      return updated;
    });
    saveCollections(next);
  },
  incrementInventory: async items => {
    if (!items.some(item => item.kind === 'blindbox')) return;
    const collections = readCollections();
    const next = collections.map(collection => {
      const matchingItems = items.filter(item => item.kind === 'blindbox' && item.blindBoxId === collection.id);
      if (!matchingItems.length) return collection;
      let updated = { ...collection, characters: collection.characters.map(character => ({ ...character })) };
      matchingItems.forEach(item => {
        if (item.blindBoxMode === 'random') updated.randomStock = Number(updated.randomStock || 0) + item.qty;
        if (item.blindBoxMode === 'full-set') updated.fullSetStock = Number(updated.fullSetStock || 0) + item.qty;
        if (item.blindBoxMode === 'select') {
          updated.characters = updated.characters.map(character => (
            character.id === item.characterId ? { ...character, stock: Number(character.stock || 0) + item.qty } : character
          ));
        }
      });
      return updated;
    });
    saveCollections(next);
  }
};
