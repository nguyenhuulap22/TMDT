import { apiClient, USE_MOCK, mockDelay, toApiError } from './apiClient';
import { accessoryCategories, products } from '../data/mockData';
import { readJSON, writeJSON } from '../utils/storage';
import { authService } from './authService';
import { canonicalCategoryId, categoryService } from './categoryService';
import { mediaService } from './mediaService';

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

function fromCatalogProduct(product) {
  const images = (product.images || []).map(image => ({
    id: image.id || image.url,
    imageUrl: image.url,
    url: image.url,
    isPrimary: image.isPrimary,
    displayOrder: image.displayOrder
  }));
  const variants = (product.variants || []).map(variant => ({
    id: variant.id,
    variant_id: variant.id,
    sku: variant.sku,
    name: variant.name,
    variantName: variant.name,
    colorName: variant.colorName,
    colorHex: variant.colorHex,
    value: variant.colorHex || variant.colorName || variant.id,
    price: variant.price === null ? null : Number(variant.price),
    stockQuantity: variant.stockQuantity,
    stock_quantity: variant.stockQuantity,
    imageUrl: variant.imageUrl,
    status: variant.status || 'ACTIVE',
    active: (variant.status || 'ACTIVE') === 'ACTIVE'
  }));
  const primaryImage = images.find(image => image.isPrimary) || images[0];
  const activeVariants = variants.filter(variant => variant.active);
  const categoryId = String(product.category?.id || product.categoryId || '');

  return {
    ...product,
    id: String(product.id),
    product_id: String(product.id),
    productCode: product.productCode,
    name: product.productName,
    category: categoryId,
    category_id: categoryId,
    categoryName: product.category?.name || '',
    categorySlug: product.category?.slug || '',
    description: product.description || '',
    price: Number(product.price),
    image: primaryImage?.url || activeVariants.find(variant => variant.imageUrl)?.imageUrl || '',
    image_url: primaryImage?.url || activeVariants.find(variant => variant.imageUrl)?.imageUrl || '',
    images,
    variants,
    available_colors: activeVariants.map(variant => ({
      ...variant,
      color: variant.colorName,
      name: variant.colorName || variant.name
    })),
    default_color: activeVariants[0]?.value || '',
    stock: Number(product.stockQuantity || 0),
    stock_quantity: Number(product.stockQuantity || 0),
    active: product.status !== 'INACTIVE' && !product.isHidden,
    hidden: Boolean(product.isHidden),
    customizable: Boolean(product.isCustomizable),
    isCustomizable: Boolean(product.isCustomizable),
    mascotAccessory: product.mascotAccessory || null,
    rating: product.rating || '5.0',
    reviews: Number(product.reviews || 0)
  };
}

function slugifyProductName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'product';
}

function toCatalogProductPayload(product) {
  const categoryId = product.categoryId
    ?? product.category_id
    ?? (typeof product.category === 'object' ? product.category?.id : product.category);
  const productName = String(product.productName || product.name || '').trim();
  const productCode = String(product.productCode || product.product_code || `IDM-${Date.now()}`).trim();

  return {
    categoryId: String(categoryId || ''),
    productCode,
    productName,
    slug: String(product.slug || slugifyProductName(productName)),
    description: String(product.description || '').trim() || null,
    price: String(product.price ?? '0'),
    isCustomizable: Boolean(product.isCustomizable ?? product.customizable),
    isHidden: Boolean(product.isHidden ?? product.hidden ?? product.active === false),
    status: product.status || (product.active === false ? 'INACTIVE' : 'ACTIVE')
  };
}

function catalogResponse(response) {
  const body = response.data || {};
  return {
    ...body,
    data: (body.products || []).map(fromCatalogProduct),
    suggestions: (body.suggestions || []).map(fromCatalogProduct)
  };
}

function catalogApiError(error) {
  throw toApiError(error);
}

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
  listBackend: params => apiClient.get('/products', { params }).catch(error => {
    throw toApiError(error);
  }),
  listCatalog: async (params = {}) => {
    const {
      includeHidden = false,
      category,
      category_id,
      categoryId,
      categorySlug,
      inStock,
      ...query
    } = params;
    const numericCategory = categoryId || category_id
      || (category && /^\d+$/.test(String(category)) ? category : undefined);
    const categoryName = categorySlug
      || (category && !/^\d+$/.test(String(category)) ? category : undefined);
    const apiParams = {
      ...query,
      ...(numericCategory ? { categoryId: String(numericCategory) } : {}),
      ...(categoryName ? { categorySlug: categoryName } : {}),
      ...(inStock !== undefined ? { inStock: String(inStock) } : {})
    };
    try {
      const response = includeHidden
        ? await apiClient.get('/products/admin', { params: apiParams })
        : await apiClient.get('/products', { params: apiParams });
      return catalogResponse(response);
    } catch (error) {
      catalogApiError(error);
    }
  },
  listAllCatalog: async params => {
    const firstPage = await productService.listCatalog({ ...params, page: 1, limit: 50 });
    if (firstPage.totalPages <= 1) return firstPage;
    const remaining = await Promise.all(Array.from(
      { length: firstPage.totalPages - 1 },
      (_, index) => productService.listCatalog({ ...params, page: index + 2, limit: 50 })
    ));
    return {
      ...firstPage,
      data: [...firstPage.data, ...remaining.flatMap(result => result.data)]
    };
  },
  getCatalog: async id => {
    try {
      const response = await apiClient.get(`/products/${encodeURIComponent(id)}`);
      return { data: fromCatalogProduct(response.data.product) };
    } catch (error) {
      catalogApiError(error);
    }
  },
  createCatalog: async product => {
    try {
      const response = await apiClient.post('/products', toCatalogProductPayload(product));
      return { data: fromCatalogProduct(response.data.product) };
    } catch (error) {
      catalogApiError(error);
    }
  },
  updateCatalog: async (id, changes) => {
    try {
      const response = await apiClient.patch(`/products/${id}`, toCatalogProductPayload(changes));
      return { data: fromCatalogProduct(response.data.product) };
    } catch (error) {
      catalogApiError(error);
    }
  },
  archiveCatalog: async id => {
    try {
      const response = await apiClient.delete(`/products/${id}`);
      return { data: fromCatalogProduct(response.data.product) };
    } catch (error) {
      catalogApiError(error);
    }
  },
  uploadCatalogImage: file => mediaService.upload(file, 'products'),
  addCatalogImage: async (productId, imageUrl, isPrimary = false) => {
    try {
      const response = await apiClient.post(`/products/${productId}/images`, { imageUrl, isPrimary });
      return response.data.image;
    } catch (error) {
      catalogApiError(error);
    }
  },
  removeCatalogImage: async (productId, imageId) => {
    try {
      return await apiClient.delete(`/products/${productId}/images/${imageId}`);
    } catch (error) {
      catalogApiError(error);
    }
  },
  createVariant: async (productId, variant) => {
    try {
      const response = await apiClient.post(`/products/${productId}/variants`, variant);
      return response.data.variant;
    } catch (error) {
      catalogApiError(error);
    }
  },
  updateVariant: async (productId, variantId, changes) => {
    try {
      const response = await apiClient.patch(`/products/${productId}/variants/${variantId}`, changes);
      return response.data.variant;
    } catch (error) {
      catalogApiError(error);
    }
  },
  deactivateVariant: async (productId, variantId) => {
    try {
      const response = await apiClient.delete(`/products/${productId}/variants/${variantId}`);
      return response.data.variant;
    } catch (error) {
      catalogApiError(error);
    }
  },
  saveStudioAccessory: async (productId, accessory) => {
    try {
      const response = await apiClient.put(`/products/${productId}/mascot-accessory`, accessory);
      return response.data.accessory;
    } catch (error) {
      catalogApiError(error);
    }
  },
  deactivateStudioAccessory: async productId => {
    try {
      return await apiClient.delete(`/products/${productId}/mascot-accessory`);
    } catch (error) {
      catalogApiError(error);
    }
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
