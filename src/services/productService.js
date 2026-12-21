import { apiClient, toApiError } from './apiClient';
import { categoryService } from './categoryService';
import { mediaService } from './mediaService';

function fromCatalogProduct(product) {
  const images = (product.images || []).map(fromCatalogImage);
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
    rating: product.rating ? String(product.rating) : undefined,
    reviews: Number(product.reviews || 0)
  };
}

function fromCatalogImage(image) {
  const url = image.url || image.imageUrl || '';
  return {
    id: String(image.id ?? image.imageId ?? url),
    productId: image.productId === undefined ? undefined : String(image.productId),
    imageUrl: url,
    url,
    isPrimary: Boolean(image.isPrimary),
    displayOrder: Number(image.displayOrder || 0)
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

export const productService = {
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
  getAdminCatalog: async id => {
    try {
      const response = await apiClient.get(`/products/admin/${encodeURIComponent(id)}`);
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
  uploadCatalogImage: (file, _folder, assetId) => mediaService.upload(file, 'products', assetId),
  addCatalogImage: async (productId, imageUrl, isPrimary = false) => {
    try {
      const response = await apiClient.post(`/products/${productId}/images`, { imageUrl, isPrimary });
      return fromCatalogImage(response.data.image);
    } catch (error) {
      catalogApiError(error);
    }
  },
  updateCatalogImage: async (productId, imageId, changes) => {
    try {
      const response = await apiClient.patch(
        `/products/${productId}/images/${imageId}`,
        changes
      );
      return fromCatalogImage(response.data.image);
    } catch (error) {
      catalogApiError(error);
    }
  },
  reorderCatalogImages: async (productId, imageIds) => {
    try {
      const response = await apiClient.put(
        `/products/${productId}/images/order`,
        { imageIds: imageIds.map(String) }
      );
      return (response.data.images || []).map(fromCatalogImage);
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
  get: id => productService.getCatalog(id),
  mainCategories: options => categoryService.list(options)
};
