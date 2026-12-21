import { apiClient, toApiError } from './apiClient';
import { authService } from './authService';

const categoryPresentation = {
  mascot: { icon: '🐰', tone: '#f8e5ed' },
  doll: { icon: '🧸', tone: '#eee8f8' },
  outfit: { icon: '👗', tone: '#e8f1f8' },
  accessory: { icon: '🎀', tone: '#f9eee0' },
  custom: { icon: '✨', tone: '#e5f2ec' },
  'blind-box': { icon: '🎁', tone: '#f5e8f4' }
};

export function canonicalCategoryId(id) {
  return id === 'design' ? 'custom' : id;
}

function fromCategoryResponse(category) {
  const slug = category.slug || '';
  const presentation = categoryPresentation[slug] || { icon: '✨', tone: '#f7f1f5' };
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
    slug,
    description: category.description || '',
    icon: presentation.icon,
    tone: presentation.tone,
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

function assertAdmin() {
  if (authService.getSession()?.role !== 'admin' || !authService.hasBackendSession()) {
    throw new Error('Chỉ Admin đã đăng nhập qua Backend được quản lý danh mục.');
  }
}

function apiFailure(error) {
  throw toApiError(error);
}

export const categoryService = {
  canonicalId: canonicalCategoryId,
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
    if (Object.keys(errors).length) {
      throw Object.assign(new Error('Vui lòng kiểm tra thông tin danh mục.'), { fieldErrors: errors });
    }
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
  }
};
