import { createBoxArtwork, initialBlindBoxCollections } from '../data/blindBoxData';
import { readJSON, writeJSON } from '../utils/storage';
import { categoryService } from './categoryService';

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

export const blindBoxService = {
  list: async () => ({
    data: categoryService.getById('blind-box')?.active === false
      ? []
      : readCollections().filter(collection => collection.active !== false)
  }),
  listAdmin: async () => ({ data: readCollections() }),
  get: async id => ({
    data: categoryService.getById('blind-box')?.active === false
      ? null
      : getCollection(readCollections(), id) || null
  }),
  save: async collection => {
    if (!collection.id || !collection.name?.trim()) throw new Error('Vui lòng nhập tên bộ sưu tập.');
    if (!Array.isArray(collection.characters) || collection.characters.length !== 7
      || collection.characters.filter(character => character.secret).length !== 1) {
      throw new Error('Mỗi bộ sưu tập cần có đúng 6 mascot thường và 1 Secret Edition.');
    }
    const regularCharacters = collection.characters.filter(character => !character.secret);
    const validMoney = value => Number.isFinite(value) && value >= 0;
    const validStock = value => Number.isInteger(value) && value >= 0;
    if (!validMoney(collection.randomPrice) || !validMoney(collection.fullSetPrice)
      || !validStock(collection.randomStock) || !validStock(collection.fullSetStock)
      || !Number.isFinite(collection.secretRate) || collection.secretRate < 0 || collection.secretRate > 100) {
      throw new Error('Giá, tồn kho hoặc tỷ lệ Secret Edition không hợp lệ.');
    }
    if (collection.fullSetPrice >= regularCharacters.reduce((sum, character) => sum + character.price, 0)) {
      throw new Error('Giá Full Set cần thấp hơn tổng giá của 6 mascot thường.');
    }
    if (collection.characters.some(character => !character.name?.trim()
      || !validMoney(character.price) || !validStock(character.stock))) {
      throw new Error('Tên, giá hoặc tồn kho mascot không hợp lệ.');
    }
    const savedCollection = collection.boxImage?.startsWith('data:image/svg+xml,')
      ? {
          ...collection,
          boxImage: createBoxArtwork(
            collection.name,
            collection.accent || '#f5dce9',
            Math.max(0, initialBlindBoxCollections.findIndex(item => item.id === collection.id))
          )
        }
      : collection;
    const collections = readCollections();
    const next = [savedCollection, ...collections.filter(item => item.id !== collection.id)];
    saveCollections(next);
    return { data: savedCollection };
  },
  remove: async id => {
    saveCollections(readCollections().filter(collection => collection.id !== id));
  },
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
