import { apiClient, USE_MOCK, mockDelay } from './apiClient';
import { accessoryCategories, products } from '../data/mockData';
import { readJSON, writeJSON } from '../utils/storage';

const productsKey = 'idolcraft-products';
const categoriesKey = 'idolcraft-accessory-categories';
const readProducts = () => readJSON(productsKey, products);
const readCategories = () => readJSON(categoriesKey, accessoryCategories);

function cartProductQuantities(cart) {
  const quantities = new Map();
  const add = (productId, quantity) => {
    if (!productId) return;
    quantities.set(productId, (quantities.get(productId) || 0) + quantity);
  };

  cart.forEach(item => {
    if (item.kind === 'design') {
      (item.design?.items || []).forEach(designItem => {
        add(designItem.product_id, (designItem.quantity || 1) * item.qty);
      });
    } else {
      add(item.product_id || item.id, item.qty);
    }
  });
  return quantities;
}

function saveProducts(nextProducts) {
  if (!writeJSON(productsKey, nextProducts)) {
    throw new Error('Không thể lưu danh mục sản phẩm vào bộ nhớ thiết bị.');
  }
  return nextProducts;
}

export const productService = {
  list: async (params = {}) => {
    if (!USE_MOCK) return apiClient.get('/products', { params });
    const list = readProducts().filter(product => (
      (!params.category || product.category === params.category)
      && (!params.category_id || product.category_id === params.category_id)
      && (params.includeHidden || (product.active !== false && !product.hidden))
    ));
    return mockDelay(list);
  },
  get: async id => {
    if (!USE_MOCK) return apiClient.get(`/products/${id}`);
    return mockDelay(readProducts().find(product => (
      (product.id === id || product.product_id === id)
      && product.active !== false
      && !product.hidden
    )));
  },
  categories: async () => USE_MOCK ? mockDelay(readCategories()) : apiClient.get('/product-categories'),
  saveCategories: async nextCategories => {
    if (!USE_MOCK) return apiClient.put('/product-categories', nextCategories);
    if (!writeJSON(categoriesKey, nextCategories)) {
      throw new Error('Không thể lưu danh mục phụ kiện.');
    }
    return mockDelay(nextCategories);
  },
  create: async product => {
    if (!USE_MOCK) return apiClient.post('/products', product);
    const next = [product, ...readProducts().filter(item => item.id !== product.id)];
    saveProducts(next);
    return mockDelay(product);
  },
  update: async (id, changes) => {
    if (!USE_MOCK) return apiClient.put(`/products/${id}`, changes);
    const updated = readProducts().map(product => {
      if (product.id !== id && product.product_id !== id) return product;
      const next = { ...product, ...changes };
      if (changes.stock_quantity !== undefined) next.stock = changes.stock_quantity;
      if (changes.stock !== undefined) next.stock_quantity = changes.stock;
      if (changes.image_url !== undefined) next.image = changes.image_url;
      return next;
    });
    const product = updated.find(item => item.id === id || item.product_id === id);
    if (!product) throw new Error(`Không tìm thấy sản phẩm ${id}.`);
    saveProducts(updated);
    return mockDelay(product);
  },
  validateInventory: async cart => {
    if (!USE_MOCK) return null;
    const catalog = readProducts();
    for (const [productId, quantity] of cartProductQuantities(cart)) {
      const product = catalog.find(item => item.id === productId || item.product_id === productId);
      if (!product || product.active === false || product.hidden) {
        return `Sản phẩm ${product?.name || productId} hiện không còn được bán.`;
      }
      const stock = product.stock_quantity ?? product.stock ?? 0;
      if (quantity > stock) {
        return `${product.name} chỉ còn ${stock} sản phẩm trong kho.`;
      }
    }
    return null;
  },
  decrementInventory: async cart => {
    if (!USE_MOCK) return;
    const quantities = cartProductQuantities(cart);
    const current = readProducts();
    const error = await productService.validateInventory(cart);
    if (error) throw new Error(error);
    saveProducts(current.map(product => {
      const quantity = quantities.get(product.product_id || product.id) || 0;
      if (!quantity) return product;
      const stock = (product.stock_quantity ?? product.stock ?? 0) - quantity;
      return { ...product, stock, stock_quantity: stock };
    }));
  }
};
