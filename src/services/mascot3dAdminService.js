import { API_BASE_URL, apiClient, USE_MOCK } from './apiClient';
import { validateGLBFile, validateMascotImage } from '../utils/mascotAssetValidation';
import { getMockAssetUrl, saveMockAsset } from '../utils/mascot3dMockStorage';
import { readJSON, writeJSON } from '../utils/storage';
import { mascot3dAccessoryProducts, mascot3dCharacters } from '../data/mascot3dCatalog';
export { validateGLBFile, validateMascotImage } from '../utils/mascotAssetValidation';

const mockMascotsKey = 'idolmate-3d-mascots';
const mockProductsKey = 'idolmate-3d-products';
let mascotReferencesPromise;

function assetUrl(path) {
  if (!path || /^(https?:|blob:|data:)/i.test(path)) return path;
  if (path.startsWith('/models/')) {
    return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
  }
  const base = new URL(API_BASE_URL, typeof window === 'undefined' ? 'http://localhost' : window.location.origin);
  return new URL(path, base).href;
}

function getList(response, resource = 'mascot') {
  const body = response.data;
  const items = Array.isArray(body) ? body : body?.items || body?.results;
  if (!Array.isArray(items)) {
    throw new Error(`Backend trả về danh sách ${resource} không hợp lệ.`);
  }
  return items;
}

export function normalizeMascot(mascot) {
  const modelUrl = assetUrl(mascot.model_url_3d || mascot.model_url || mascot.modelUrl);
  const thumbnailUrl = assetUrl(mascot.thumbnail_url || mascot.image_url || mascot.image || mascot.thumbnailUrl);
  const price = Number(mascot.price);
  const stock = Number(mascot.stock_quantity ?? mascot.stock);
  const availableIn = mascot.available_in || mascot.usage;
  const accessoryGroups = mascot.available_accessory_groups || mascot.attachment_groups || [];
  const anchors = mascot.anchors || mascot.attachment_anchors || [];
  if (!mascot.id || typeof mascot.name !== 'string' || !mascot.name.trim()
    || typeof modelUrl !== 'string' || !modelUrl.trim()
    || !thumbnailUrl
    || typeof mascot.description !== 'string'
    || !Number.isFinite(price) || price < 0
    || !Number.isInteger(stock) || stock < 0
    || typeof mascot.active !== 'boolean'
    || !['store', 'studio', 'both'].includes(availableIn)
    || !Array.isArray(accessoryGroups)
    || !Array.isArray(anchors)) {
    throw new Error('Mascot từ Backend thiếu dữ liệu bắt buộc hoặc có giá trị không hợp lệ.');
  }
  return {
    ...mascot,
    id: String(mascot.id),
    name: mascot.name,
    modelUrl,
    modelAsset: mascot.modelAsset || modelUrl.split('/').pop(),
    model_url_3d: modelUrl,
    thumbnailUrl,
    price,
    stock,
    stock_quantity: stock,
    available_in: availableIn,
    availableAccessoryGroups: accessoryGroups,
    anchors
  };
}

function announceCatalogChange(eventName) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(eventName));
}

function saveMockRecords(key, records) {
  if (!writeJSON(key, records)) {
    throw new Error('Không thể lưu dữ liệu demo Mascot Studio trên thiết bị.');
  }
}

async function loadMascotReferences() {
  if (!mascotReferencesPromise) {
    const url = `${import.meta.env.BASE_URL}models/idolmate_reference_mascots.json`;
    mascotReferencesPromise = fetch(url)
      .then(response => {
        if (!response.ok) throw new Error(`Không thể đọc danh sách mascot demo (${response.status}).`);
        return response.json();
      })
      .then(references => {
        if (!Array.isArray(references) || !references.length) {
          throw new Error('Tệp mascot demo không chứa dữ liệu hợp lệ.');
        }
        return references;
      })
      .catch(error => {
        mascotReferencesPromise = null;
        throw error;
      });
  }
  return mascotReferencesPromise;
}

async function readMockMascots() {
  const references = await loadMascotReferences();
  const savedRecords = readJSON(mockMascotsKey, null);
  const baseRecords = references.map(reference => {
    const catalogMascot = mascot3dCharacters.find(item => item.id === reference.id);
    if (!catalogMascot) throw new Error(`Thiếu thông tin giá cho mascot ${reference.id}.`);
    return {
      ...catalogMascot,
      ...reference,
      id: reference.id,
      model_url_3d: reference.modelUrl,
      thumbnail_url: reference.thumbnailUrl,
      description: `${reference.name} - mascot 3D IDOLMATE.`,
      price: catalogMascot.price,
      stock_quantity: 24,
      active: true,
      available_in: 'both',
      available_accessory_groups: reference.accessories.map(item => item.node),
      anchors: reference.anchors
    };
  });
  const saved = Array.isArray(savedRecords) ? savedRecords : [];
  const records = baseRecords.map(base => saved.find(item => item.id === base.id)
    ? { ...base, ...saved.find(item => item.id === base.id) }
    : base);
  records.push(...saved.filter(item => !baseRecords.some(base => base.id === item.id)));
  if (!Array.isArray(savedRecords)) saveMockRecords(mockMascotsKey, records);
  return Promise.all(records.map(async record => {
    const modelUrl = record.model_asset_key
      ? await getMockAssetUrl(record.model_asset_key)
      : record.model_url_3d;
    const thumbnailUrl = record.image_asset_key
      ? await getMockAssetUrl(record.image_asset_key)
      : record.thumbnail_url;
    return normalizeMascot({
      ...record,
      model_url_3d: modelUrl,
      thumbnail_url: thumbnailUrl
    });
  }));
}

function readMockProductRecords() {
  const stored = readJSON(mockProductsKey, null);
  if (Array.isArray(stored)) return stored;
  const seed = mascot3dAccessoryProducts.map(product => ({ ...product }));
  saveMockRecords(mockProductsKey, seed);
  return seed;
}

async function listMockProducts({ includeHidden = false } = {}) {
  const products = await Promise.all(readMockProductRecords().map(async product => ({
    ...product,
    model_url_3d: product.model_asset_key
      ? await getMockAssetUrl(product.model_asset_key)
      : product.model_url_3d,
    image_url: product.image_asset_key
      ? await getMockAssetUrl(product.image_asset_key)
      : product.image_url,
    image: product.image_asset_key
      ? await getMockAssetUrl(product.image_asset_key)
      : product.image
  })));
  return products.filter(product => includeHidden || (product.active !== false && !product.hidden));
}

function appendMetadata(formData, value) {
  formData.append('metadata', JSON.stringify(value));
}

export const mascot3dAdminService = {
  async listMascots({ purpose, includeHidden = false } = {}) {
    if (USE_MOCK) {
      const mascots = await readMockMascots();
      return mascots.filter(mascot => (
        (includeHidden || mascot.active !== false)
        && (!purpose || mascot.available_in === purpose || mascot.available_in === 'both')
      ));
    }
    const response = await apiClient.get('/mascots', {
      params: { purpose, include_hidden: includeHidden }
    });
    return getList(response).map(normalizeMascot);
  },

  async getMascot(id) {
    if (USE_MOCK) {
      const mascot = (await readMockMascots()).find(item => item.id === String(id));
      if (!mascot) throw new Error('Không tìm thấy mascot demo.');
      return mascot;
    }
    const response = await apiClient.get(`/mascots/${encodeURIComponent(id)}`);
    return normalizeMascot(response.data);
  },

  async saveMascot(mascot, { modelFile, imageFile } = {}) {
    if (!mascot.id && !modelFile) throw new Error('Vui lòng chọn tệp mô hình GLB.');
    if (!mascot.id && !imageFile) throw new Error('Vui lòng chọn ảnh đại diện mascot.');
    if (modelFile) await validateGLBFile(modelFile);
    validateMascotImage(imageFile);
    if (USE_MOCK) {
      const current = mascot.id
        ? (await readMockMascots()).find(item => item.id === String(mascot.id))
        : null;
      const id = String(mascot.id || `mascot-${globalThis.crypto?.randomUUID?.() || Date.now()}`);
      const modelAssetKey = modelFile ? `mascot:${id}:model` : current?.model_asset_key;
      const imageAssetKey = imageFile ? `mascot:${id}:image` : current?.image_asset_key;
      const modelUrl = modelFile
        ? await saveMockAsset(modelAssetKey, modelFile)
        : current?.modelUrl || mascot.modelUrl || mascot.model_url_3d || mascot.model_url;
      const thumbnailUrl = imageFile
        ? await saveMockAsset(imageAssetKey, imageFile)
        : current?.thumbnailUrl || mascot.thumbnailUrl || mascot.thumbnail_url || mascot.image_url;
      const saved = normalizeMascot({
        ...current,
        ...mascot,
        id,
        modelAsset: modelAssetKey ? `upload:${id}` : current?.modelAsset,
        model_asset_key: modelAssetKey,
        image_asset_key: imageAssetKey,
        model_url_3d: modelUrl,
        thumbnail_url: thumbnailUrl,
        active: mascot.active !== false,
        available_in: mascot.available_in || 'both',
        available_accessory_groups: mascot.available_accessory_groups || current?.available_accessory_groups || [],
        anchors: mascot.anchors || current?.anchors || []
      });
      const records = readJSON(mockMascotsKey, []);
      saveMockRecords(mockMascotsKey, [
        saved,
        ...records.filter(item => item.id !== id)
      ]);
      announceCatalogChange('idolmate-mascots-updated');
      return saved;
    }
    const formData = new FormData();
    appendMetadata(formData, mascot);
    if (modelFile) formData.append('model_file', modelFile);
    if (imageFile) formData.append('image_file', imageFile);
    const response = mascot.id
      ? await apiClient.put(`/mascots/${encodeURIComponent(mascot.id)}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      : await apiClient.post('/mascots', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    const saved = normalizeMascot(response.data);
    announceCatalogChange('idolmate-mascots-updated');
    return saved;
  },

  async listStudioProducts({ includeHidden = false } = {}) {
    if (USE_MOCK) return listMockProducts({ includeHidden });
    const response = await apiClient.get('/products', {
      params: { for_mascot_studio: true, include_hidden: includeHidden }
    });
    const products = getList(response, 'sản phẩm 3D').map(product => ({
      ...product,
      model_url_3d: assetUrl(product.model_url_3d),
      image_url: assetUrl(product.image_url || product.image),
      image: assetUrl(product.image_url || product.image)
    }));
    if (products.some(product => !product.id || !product.name || !product.category_id || !product.model_url_3d
      || !Array.isArray(product.compatible_mascot_ids_3d)
      || !product.compatible_mascot_ids_3d.length
      || !Number.isFinite(Number(product.price))
      || Number(product.price) < 0
      || !Number.isInteger(Number(product.stock_quantity ?? product.stock))
      || Number(product.stock_quantity ?? product.stock) < 0
      || !product.attachment_points_3d
      || product.compatible_mascot_ids_3d.some(id => (
        !product.attachment_points_3d[id]?.group && !product.attachment_points_3d[id]?.anchor
      ))
      || typeof product.active !== 'boolean'
      || typeof product.customizable !== 'boolean')) {
      throw new Error('Sản phẩm 3D từ Backend thiếu GLB, mascot tương thích hoặc điểm gắn.');
    }
    return products.filter(product => includeHidden || (product.active !== false && !product.hidden));
  },

  async saveStudioProduct(product, { modelFile, imageFile } = {}) {
    if (!product.id && !modelFile) throw new Error('Vui lòng chọn tệp mô hình GLB.');
    if (modelFile) await validateGLBFile(modelFile);
    validateMascotImage(imageFile);
    if (USE_MOCK) {
      const currentRecords = readMockProductRecords();
      const id = String(product.id || `product-${globalThis.crypto?.randomUUID?.() || Date.now()}`);
      const current = currentRecords.find(item => item.id === id);
      const modelAssetKey = modelFile ? `product:${id}:model` : current?.model_asset_key;
      const imageAssetKey = imageFile ? `product:${id}:image` : current?.image_asset_key;
      const modelUrl = modelFile
        ? await saveMockAsset(modelAssetKey, modelFile)
        : current?.model_url_3d || product.model_url_3d;
      const imageUrl = imageFile
        ? await saveMockAsset(imageAssetKey, imageFile)
        : current?.image_url || product.image_url || product.image;
      const saved = {
        ...current,
        ...product,
        id,
        product_id: product.product_id || id,
        model_asset_key: modelAssetKey,
        image_asset_key: imageAssetKey,
        model_url_3d: modelUrl,
        image_url: imageUrl,
        image: imageUrl,
        active: product.active !== false,
        hidden: product.hidden === true || product.active === false
      };
      saveMockRecords(mockProductsKey, [
        saved,
        ...currentRecords.filter(item => item.id !== id)
      ]);
      announceCatalogChange('idolmate-products-updated');
      return saved;
    }
    const formData = new FormData();
    appendMetadata(formData, product);
    if (modelFile) formData.append('model_file', modelFile);
    if (imageFile) formData.append('image_file', imageFile);
    const response = product.id
      ? await apiClient.put(`/products/${encodeURIComponent(product.id)}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      : await apiClient.post('/products', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    announceCatalogChange('idolmate-products-updated');
    return response.data;
  },

  async setMascotActive(id, active) {
    if (USE_MOCK) {
      const mascots = await readMockMascots();
      const current = mascots.find(item => item.id === String(id));
      if (!current) throw new Error('Không tìm thấy mascot demo.');
      return this.saveMascot({ ...current, active });
    }
    const response = await apiClient.patch(`/mascots/${encodeURIComponent(id)}`, { active });
    const updated = normalizeMascot(response.data);
    announceCatalogChange('idolmate-mascots-updated');
    return updated;
  }
};
