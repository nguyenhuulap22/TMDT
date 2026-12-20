import { validateGLBFile, validateMascotImage } from '../utils/mascotAssetValidation';
import { getMockAssetUrl, saveMockAsset } from '../utils/mascot3dMockStorage';
import { readJSON, writeJSON } from '../utils/storage';

const storageKey = 'idolmate-ready-made-mascots';
const samplePricing = {
  'ready-woody': { price: 329000, stock: 12 },
  'ready-professorowl': { price: 359000, stock: 10 },
  'ready-bunnybarista': { price: 339000, stock: 14 },
  'ready-finnexplorer': { price: 369000, stock: 9 }
};
let catalogPromise;

function localAssetUrl(path) {
  if (!path || /^(https?:|blob:|data:)/i.test(path)) return path;
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
}

function persist(records) {
  if (!writeJSON(storageKey, records)) {
    throw new Error('Không thể lưu sản phẩm Mascot bán sẵn trên thiết bị.');
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('idolmate-products-updated'));
  }
  return records;
}

async function loadCatalog() {
  if (!catalogPromise) {
    catalogPromise = fetch(`${import.meta.env.BASE_URL}models/ready-made/idolmate_ready_mascots.json`)
      .then(response => {
        if (!response.ok) throw new Error(`Không thể tải catalog Mascot bán sẵn (${response.status}).`);
        return response.json();
      })
      .then(items => {
        if (!Array.isArray(items) || !items.length) {
          throw new Error('Catalog Mascot bán sẵn không có sản phẩm hợp lệ.');
        }
        return items;
      })
      .catch(error => {
        catalogPromise = null;
        throw error;
      });
  }
  return catalogPromise;
}

function initialProducts(items) {
  return items.map(item => {
    const defaults = samplePricing[item.id];
    if (!defaults) throw new Error(`Thiếu giá và tồn kho mẫu cho ${item.id}.`);
    const image = localAssetUrl(item.image);
    return {
      ...item,
      product_id: item.id,
      sku: item.id.toUpperCase(),
      category: 'mascot',
      category_id: 'mascot',
      price: defaults.price,
      stock: defaults.stock,
      stock_quantity: defaults.stock,
      rating: '5.0',
      reviews: 0,
      badge: 'Mascot nguyên bộ',
      image,
      image_url: image,
      gallery: item.gallery.map(localAssetUrl),
      model_url_3d: localAssetUrl(item.modelUrl),
      active: true,
      hidden: false,
      readyMade: true,
      productType: 'ready-made',
      customizable: false,
      isCustomizable: false
    };
  });
}

async function hydrate(product) {
  const image = product.image_asset_key
    ? await getMockAssetUrl(product.image_asset_key)
    : localAssetUrl(product.image_url || product.image);
  const modelUrl = product.model_asset_key
    ? await getMockAssetUrl(product.model_asset_key)
    : localAssetUrl(product.model_url_3d || product.modelUrl);
  const gallery = (product.gallery || []).map(localAssetUrl);
  if (gallery.length) gallery[0] = image;
  else gallery.push(image);
  return {
    ...product,
    image,
    image_url: image,
    model_url_3d: modelUrl,
    gallery,
    stock: Number(product.stock_quantity ?? product.stock ?? 0),
    stock_quantity: Number(product.stock_quantity ?? product.stock ?? 0),
    readyMade: true,
    productType: 'ready-made',
    customizable: false,
    isCustomizable: false
  };
}

async function all({ includeHidden = true } = {}) {
  const [catalog, stored] = await Promise.all([
    loadCatalog(),
    Promise.resolve(readJSON(storageKey, null))
  ]);
  const base = initialProducts(catalog);
  const saved = Array.isArray(stored) ? stored : [];
  const merged = base.map(item => {
    const override = saved.find(record => record.id === item.id);
    return override ? { ...item, ...override } : item;
  });
  merged.push(...saved.filter(item => !base.some(baseItem => baseItem.id === item.id)));
  if (!Array.isArray(stored)) persist(merged);
  const products = await Promise.all(merged.map(hydrate));
  return includeHidden ? products : products.filter(item => item.active !== false && !item.hidden);
}

export const readyMadeMascotService = {
  list: all,

  async get(id, { includeHidden = false } = {}) {
    const product = (await all({ includeHidden: true })).find(item => item.id === id || item.product_id === id);
    if (!product || (!includeHidden && (product.active === false || product.hidden))) return null;
    return product;
  },

  async save(product, { modelFile, imageFile } = {}) {
    if (!product.id && !modelFile) throw new Error('Vui lòng chọn tệp GLB cho mascot bán sẵn.');
    if (!product.id && !imageFile) throw new Error('Vui lòng chọn ảnh render cho mascot bán sẵn.');
    if (modelFile) await validateGLBFile(modelFile);
    validateMascotImage(imageFile);

    const records = await all({ includeHidden: true });
    const id = String(product.id || `ready-custom-${globalThis.crypto?.randomUUID?.() || Date.now()}`);
    const current = records.find(item => item.id === id);
    const modelAssetKey = modelFile ? `ready-made:${id}:model` : current?.model_asset_key;
    const imageAssetKey = imageFile ? `ready-made:${id}:image` : current?.image_asset_key;
    const modelUrl = modelFile
      ? await saveMockAsset(modelAssetKey, modelFile)
      : current?.model_url_3d || product.model_url_3d;
    const image = imageFile
      ? await saveMockAsset(imageAssetKey, imageFile)
      : current?.image_url || product.image_url || product.image;
    const saved = {
      ...current,
      ...product,
      id,
      product_id: id,
      sku: product.sku || current?.sku || id.toUpperCase(),
      category: 'mascot',
      category_id: 'mascot',
      image,
      image_url: image,
      image_asset_key: imageAssetKey,
      model_url_3d: modelUrl,
      model_asset_key: modelAssetKey,
      gallery: product.gallery || current?.gallery || [],
      price: Number(product.price),
      stock: Number(product.stock_quantity ?? product.stock),
      stock_quantity: Number(product.stock_quantity ?? product.stock),
      active: product.active !== false,
      hidden: product.active === false,
      readyMade: true,
      productType: 'ready-made',
      isCustomizable: false,
      customizable: false
    };
    const next = [saved, ...records.filter(item => item.id !== id)];
    persist(next);
    return hydrate(saved);
  },

  async updateStock(id, stock) {
    const records = await all({ includeHidden: true });
    const product = records.find(item => item.id === id || item.product_id === id);
    if (!product) throw new Error(`Không tìm thấy Mascot bán sẵn ${id}.`);
    const updated = {
      ...product,
      stock: Number(stock),
      stock_quantity: Number(stock)
    };
    persist([updated, ...records.filter(item => item.id !== product.id)]);
    return updated;
  }
};
