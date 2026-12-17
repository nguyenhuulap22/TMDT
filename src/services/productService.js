import { apiClient, USE_MOCK, mockDelay } from './apiClient';
import { accessoryCategories, products } from '../data/mockData';
import { readJSON, writeJSON } from '../utils/storage';
import { authService } from './authService';
import { canonicalCategoryId, categoryService } from './categoryService';

const productsKey = 'idolcraft-products';
const categoriesKey = 'idolcraft-accessory-categories';
const readProducts = () => {
  const saved = readJSON(productsKey, products);
  const stored = Array.isArray(saved) && saved.length ? saved : products;
  const catalogById = new Map(products.map(product => [product.id, product]));

  return stored.map(product => {
    const catalogProduct = catalogById.get(product.id);
    if (!catalogProduct || !/^p\d+$/.test(product.id) || catalogProduct.artwork_source !== 'generated') {
      return product;
    }
    if (catalogProduct.image !== product.image || catalogProduct.image_url !== product.image_url) {
      return {
        ...product,
        image: catalogProduct.image,
        image_url: catalogProduct.image_url,
        artwork_source: 'generated'
      };
    }
    return product;
  });
};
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
    } else if (item.kind !== 'blindbox') {
      add(item.product_id || item.id, item.qty);
    }
  });
  return quantities;
}

function saveProducts(nextProducts) {
  if (!writeJSON(productsKey, nextProducts)) {
    throw new Error('Không thể lưu danh mục sản phẩm vào bộ nhớ thiết bị.');
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('idolmate-products-updated'));
  return nextProducts;
}

function assertAdmin() {
  if (authService.getSession()?.role !== 'admin') {
    throw new Error('Chỉ Admin được quản lý sản phẩm.');
  }
}

function isCategoryActive(id) {
  const category = categoryService.getById(id);
  return Boolean(category && category.active !== false);
}

export const productService = {
  list: async (params = {}) => {
    if (!USE_MOCK) return apiClient.get('/products', { params });
    const list = readProducts().filter(product => (
      (!params.category || canonicalCategoryId(product.category) === canonicalCategoryId(params.category))
      && (!params.category_id || product.category_id === params.category_id)
      && (params.includeHidden || (
        product.active !== false
        && !product.hidden
        && isCategoryActive(product.category)
      ))
    ));
    return mockDelay(list);
  },
  get: async id => {
    if (!USE_MOCK) return apiClient.get(`/products/${id}`);
    return mockDelay(readProducts().find(product => (
      (product.id === id || product.product_id === id)
      && product.active !== false
      && !product.hidden
      && isCategoryActive(product.category)
    )));
  },
  mainCategories: async options => categoryService.list(options),
  categories: async () => USE_MOCK ? mockDelay(readCategories()) : apiClient.get('/product-categories'),
  saveCategories: async nextCategories => {
    if (!USE_MOCK) return apiClient.put('/product-categories', nextCategories);
    assertAdmin();
    if (!writeJSON(categoriesKey, nextCategories)) {
      throw new Error('Không thể lưu danh mục phụ kiện.');
    }
    return mockDelay(nextCategories);
  },
  create: async product => {
    if (!USE_MOCK) return apiClient.post('/products', product);
    assertAdmin();
    if (!categoryService.getById(product.category)) throw new Error('Vui lòng chọn danh mục hợp lệ.');
    if (canonicalCategoryId(product.category) === 'blind-box') {
      throw new Error('Bộ sưu tập Blind Box được quản lý riêng trong mục Blind Box.');
    }
    const next = [product, ...readProducts().filter(item => item.id !== product.id)];
    saveProducts(next);
    return mockDelay(product);
  },
  update: async (id, changes) => {
    if (!USE_MOCK) return apiClient.put(`/products/${id}`, changes);
    assertAdmin();
    const categoryId = changes.category;
    if (categoryId && !categoryService.getById(categoryId)) throw new Error('Vui lòng chọn danh mục hợp lệ.');
    if (categoryId && canonicalCategoryId(categoryId) === 'blind-box') {
      throw new Error('Bộ sưu tập Blind Box được quản lý riêng trong mục Blind Box.');
    }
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
    const categories = categoryService.getAll();
    for (const [productId, quantity] of cartProductQuantities(cart)) {
      const product = catalog.find(item => item.id === productId || item.product_id === productId);
      if (!product || product.active === false || product.hidden) {
        return `Sản phẩm ${product?.name || productId} hiện không còn được bán.`;
      }
      const category = categories.find(item => item.id === canonicalCategoryId(product.category));
      if (!category || category.active === false) {
        return `Danh mục của ${product.name} hiện không còn kinh doanh.`;
      }
      const stock = product.stock_quantity ?? product.stock ?? 0;
      if (quantity > stock) {
        return `${product.name} chỉ còn ${stock} sản phẩm trong kho.`;
      }
    }
    for (const item of cart) {
      const categoryId = item.kind === 'design' ? 'custom' : item.kind === 'blindbox' ? 'blind-box' : null;
      if (categoryId) {
        const category = categories.find(value => value.id === categoryId);
        if (!category || category.active === false) return `Danh mục ${category?.name || categoryId} hiện không còn kinh doanh.`;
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
  },
  incrementInventory: async cart => {
    if (!USE_MOCK) return;
    const quantities = cartProductQuantities(cart);
    const current = readProducts();
    saveProducts(current.map(product => {
      const quantity = quantities.get(product.product_id || product.id) || 0;
      if (!quantity) return product;
      const stock = (product.stock_quantity ?? product.stock ?? 0) + quantity;
      return { ...product, stock, stock_quantity: stock };
    }));
  }
};
