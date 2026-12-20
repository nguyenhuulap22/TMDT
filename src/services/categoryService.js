import { mockDelay, apiClient, toApiError } from './apiClient';
import { categories as legacyCategories, products as initialProducts } from '../data/mockData';
import { authService } from './authService';
import { readJSON, writeJSON } from '../utils/storage';

export const categoryStorageKey = 'idolmate-product-categories';
const productsStorageKey = 'idolcraft-products';
const vouchersStorageKey = 'idolmate-vouchers';

const systemCategories = [
  { id: 'mascot', name: 'Mascot Idol', description: 'Mascot chibi và nhân vật idol sưu tầm.', icon: '🐰', tone: '#f8e5ed', displayOrder: 1, active: true },
  { id: 'doll', name: 'Doll Idol', description: 'Búp bê Idol, cotton doll và chibi doll.', icon: '🧸', tone: '#eee8f8', displayOrder: 2, active: true },
  { id: 'outfit', name: 'Trang phục', description: 'Trang phục mini dành cho Mascot và Doll.', icon: '👗', tone: '#e8f1f8', displayOrder: 3, active: true },
  { id: 'accessory', name: 'Phụ kiện', description: 'Phụ kiện phối đồ và thử trên Mascot.', icon: '🎀', tone: '#f9eee0', displayOrder: 4, active: true },
  { id: 'custom', name: 'Tự thiết kế', description: 'Mascot được cá nhân hóa qua Mascot Studio.', icon: '✨', tone: '#e5f2ec', displayOrder: 5, active: true, protected: true },
  { id: 'blind-box', name: 'Blind Box', description: 'Random Box, Select Box và Full Set sưu tầm.', icon: '🎁', tone: '#f5e8f4', displayOrder: 6, active: true, protected: true }
].map(category => ({ ...category, protected: true }));

const normalizeName = value => String(value || '').trim().toLocaleLowerCase('vi');
const systemIds = new Set(systemCategories.map(category => category.id));

export function canonicalCategoryId(id) {
  if (id === 'design') return 'custom';
  return id;
}

function fromCategoryResponse(category) {
  return {
    id: String(category.id),
    parentId: category.parentCategoryId || null,
    parent: category.parent ? {
      id: String(category.parent.id),
      name: category.parent.categoryName,
      slug: category.parent.slug
    } : null,
    children: (category.children || []).map(child => ({
      id: String(child.id),
      name: child.categoryName,
      slug: child.slug,
      displayOrder: child.displayOrder
    })),
    name: category.categoryName,
    slug: category.slug,
    description: category.description || '',
    icon: '✨',
    image: category.imageUrl || '',
    displayOrder: category.displayOrder,
    active: category.status === 'ACTIVE',
    protected: Boolean(category.isSystem),
    createdAt: category.createdAt,
    updatedAt: category.updatedAt
  };
}

function categorySlug(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'category';
}

function apiFailure(error) {
  throw toApiError(error);
}

function assertAdmin() {
  if (authService.getSession()?.role !== 'admin') {
    throw new Error('Chỉ Admin được quản lý danh mục sản phẩm.');
  }
}

function timestamp() {
  return new Date().toISOString();
}

function initialize() {
  const saved = readJSON(categoryStorageKey, null);
  if (Array.isArray(saved)) {
    const savedById = new Map(saved.filter(item => item?.id).map(item => [item.id, item]));
    const merged = systemCategories.map((systemCategory, index) => {
      const current = savedById.get(systemCategory.id);
      if (current) {
        savedById.delete(systemCategory.id);
        return { ...systemCategory, ...current, id: systemCategory.id, protected: systemCategory.protected || current.protected };
      }
      const legacy = legacyCategories.find(item => item.id === systemCategory.id);
      return {
        ...systemCategory,
        ...(legacy || {}),
        createdAt: timestamp(),
        updatedAt: timestamp(),
        displayOrder: systemCategory.displayOrder || index + 1
      };
    });
    const result = [...merged, ...savedById.values()];
    if (result.length !== saved.length || result.some(category => !saved.some(item => item.id === category.id))) {
      if (!writeJSON(categoryStorageKey, result)) {
        throw new Error('Không thể đồng bộ danh mục hệ thống vào bộ nhớ thiết bị.');
      }
    }
    return result;
  }

  const now = timestamp();
  const seeded = systemCategories.map(category => {
    const legacy = legacyCategories.find(item => item.id === category.id);
    return { ...category, ...(legacy || {}), createdAt: now, updatedAt: now };
  });
  if (!writeJSON(categoryStorageKey, seeded)) {
    throw new Error('Không thể khởi tạo dữ liệu danh mục trong bộ nhớ thiết bị.');
  }
  return seeded;
}

function persist(categories) {
  if (!writeJSON(categoryStorageKey, categories)) {
    throw new Error('Không thể lưu danh mục trong bộ nhớ thiết bị.');
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('idolmate-categories-updated'));
  }
  return categories;
}

function getProductReferences(id) {
  const saved = readJSON(productsStorageKey, null);
  const products = Array.isArray(saved) && saved.length ? saved : initialProducts;
  return Array.isArray(products)
    ? products.filter(product => canonicalCategoryId(product.category) === id)
    : [];
}

function getVoucherReferences(id) {
  const vouchers = readJSON(vouchersStorageKey, []);
  return Array.isArray(vouchers)
    ? vouchers.filter(voucher => voucher.scopeType === 'category'
      && (voucher.scopeIds || []).some(scopeId => canonicalCategoryId(scopeId) === id))
    : [];
}

function validateCategory(input, categories, currentId = null) {
  const errors = {};
  const name = String(input.name || '').trim();
  if (!name) errors.name = 'Vui lòng nhập tên danh mục.';
  else if (categories.some(category => category.id !== currentId && normalizeName(category.name) === normalizeName(name))) {
    errors.name = 'Tên danh mục đã tồn tại.';
  }

  const order = Number(input.displayOrder);
  if (String(input.displayOrder ?? '').trim() === '' || !Number.isInteger(order) || order < 0) {
    errors.displayOrder = 'Thứ tự phải là số nguyên không âm.';
  }

  const image = String(input.image || '').trim();
  if (image && !/^https?:\/\/|^data:image\/(png|jpe?g|webp|svg\+xml);base64,/i.test(image)) {
    errors.image = 'Ảnh phải là URL http(s) hoặc ảnh data URI hợp lệ.';
  }
  return errors;
}

export const categoryService = {
  storageKey: categoryStorageKey,
  systemCategories,
  canonicalId: canonicalCategoryId,
  getAll: () => initialize(),
  getById: id => initialize().find(category => category.id === canonicalCategoryId(id)) || null,
  nameForId: id => initialize().find(category => category.id === canonicalCategoryId(id))?.name || id || '—',
  list: async (options = {}) => {
    const {
      includeHidden = false,
      q,
      status = 'all',
      page,
      limit
    } = options;
    const admin = includeHidden || status !== 'all';
    const params = {
      ...(q ? { q } : {}),
      ...(status === 'active' ? { status: 'ACTIVE' } : {}),
      ...(status === 'hidden' ? { status: 'INACTIVE' } : {}),
      ...(page ? { page } : {}),
      ...(limit ? { limit } : {})
    };
    try {
      const response = await apiClient.get(admin ? '/categories/admin' : '/categories', { params });
      const body = response.data || {};
      return {
        data: (body.categories || []).map(fromCategoryResponse),
        total: body.total ?? body.categories?.length ?? 0,
        activeCount: body.activeCount ?? 0,
        inactiveCount: body.inactiveCount ?? 0,
        page: body.page ?? 1,
        pageSize: body.pageSize ?? body.categories?.length ?? 0,
        totalPages: body.totalPages ?? 1
      };
    } catch (error) {
      apiFailure(error);
    }
  },
  listAll: async (options = {}) => {
    const first = await categoryService.list({ ...options, page: 1, limit: 100 });
    if (first.totalPages <= 1) return first.data;
    const remaining = await Promise.all(Array.from(
      { length: first.totalPages - 1 },
      (_, index) => categoryService.list({ ...options, page: index + 2, limit: 100 })
    ));
    return [...first.data, ...remaining.flatMap(result => result.data)];
  },
  validate: input => {
    const errors = {};
    if (!String(input.name || '').trim()) errors.name = 'Vui lòng nhập tên danh mục.';
    const order = Number(input.displayOrder);
    if (String(input.displayOrder ?? '').trim() === '' || !Number.isInteger(order) || order < 0) {
      errors.displayOrder = 'Thứ tự phải là số nguyên không âm.';
    }
    return errors;
  },
  save: async input => {
    assertAdmin();
    const errors = categoryService.validate(input);
    if (Object.keys(errors).length) throw Object.assign(new Error('Vui lòng kiểm tra thông tin danh mục.'), { fieldErrors: errors });
    const payload = {
      categoryName: String(input.name).trim(),
      slug: String(input.slug || categorySlug(input.name)).trim(),
      description: String(input.description || '').trim() || null,
      imageUrl: String(input.image || '').trim() || null,
      displayOrder: Number(input.displayOrder),
      status: input.active === false ? 'INACTIVE' : 'ACTIVE',
      isSystem: Boolean(input.protected),
      parentCategoryId: input.parentId ? String(input.parentId) : null
    };
    try {
      const response = input.id
        ? await apiClient.patch(`/categories/${input.id}`, payload)
        : await apiClient.post('/categories', payload);
      return { data: fromCategoryResponse(response.data.category) };
    } catch (error) {
      apiFailure(error);
    }
  },
  setActive: async (id, active) => {
    assertAdmin();
    try {
      const response = await apiClient.patch(`/categories/${id}`, {
        status: active ? 'ACTIVE' : 'INACTIVE'
      });
      return { data: fromCategoryResponse(response.data.category) };
    } catch (error) {
      apiFailure(error);
    }
  },
  remove: async id => {
    assertAdmin();
    try {
      return await apiClient.delete(`/categories/${id}`);
    } catch (error) {
      apiFailure(error);
    }
  },
  productCount: id => getProductReferences(id).length,
  productsFor: id => getProductReferences(id),
  voucherReferences: id => getVoucherReferences(id)
};

function createId(name, categories) {
  const slug = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'category';
  let id = slug;
  let suffix = 2;
  while (categories.some(category => category.id === id) || systemIds.has(id)) {
    id = `${slug}-${suffix}`;
    suffix += 1;
  }
  return id;
}
