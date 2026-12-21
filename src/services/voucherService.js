import { apiClient, toApiError } from './apiClient';
import { authService } from './authService';

function apiFailure(error) {
  throw toApiError(error);
}

function mapCoupon(coupon) {
  return {
    ...coupon,
    value: Number(coupon.value || 0),
    maxDiscount: coupon.maxDiscount == null ? null : Number(coupon.maxDiscount),
    minSubtotal: Number(coupon.minSubtotal || 0),
    scopeIds: coupon.scopeIds || []
  };
}

function couponPayload(coupon) {
  const { id, ...fields } = coupon;
  return {
    ...fields,
    code: String(fields.code || '').trim().toUpperCase(),
    name: String(fields.name || '').trim(),
    description: String(fields.description || '').trim() || null,
    value: Number(fields.value),
    maxDiscount: fields.maxDiscount === '' || fields.maxDiscount == null
      ? null
      : Number(fields.maxDiscount),
    minSubtotal: Number(fields.minSubtotal || 0),
    totalLimit: Number(fields.totalLimit || 0),
    perCustomerLimit: Number(fields.perCustomerLimit || 1),
    scopeIds: (fields.scopeIds || []).map(String),
    newCustomerOnly: Boolean(fields.newCustomerOnly),
    active: fields.active !== false,
    public: fields.public !== false
  };
}

async function validateBackend(code) {
  if (!authService.hasBackendSession()) {
    return {
      valid: false,
      code: 'authentication-required',
      message: 'Vui lòng đăng nhập để kiểm tra mã giảm giá.'
    };
  }
  try {
    const response = await apiClient.post('/coupons/validate', { code });
    const result = response.data;
    if (!result.valid) {
      return { valid: false, code: result.code, message: result.message };
    }
    return {
      valid: true,
      voucher: mapCoupon(result.coupon),
      snapshot: {
        voucherId: result.coupon.id,
        code: result.coupon.code,
        name: result.coupon.name,
        type: result.coupon.type,
        value: Number(result.coupon.value),
        maxDiscount: result.coupon.maxDiscount,
        minSubtotal: Number(result.coupon.minSubtotal || 0),
        scopeType: result.coupon.scopeType,
        scopeIds: result.coupon.scopeIds || []
      },
      subtotal: Number(result.subtotal),
      discount: Number(result.discountAmount),
      shippingDiscount: 0,
      totalAfterDiscount: Number(result.totalAfterDiscount)
    };
  } catch (error) {
    apiFailure(error);
  }
}

export const voucherService = {
  list: async ({ q, status, pageSize = 100 } = {}) => {
    try {
      const coupons = [];
      let page = 1;
      let totalPages = 1;
      while (page <= totalPages) {
        const response = await apiClient.get('/coupons/admin', {
          params: {
            ...(q ? { q } : {}),
            ...(status ? { status } : {}),
            page,
            limit: Math.min(pageSize, 100)
          }
        });
        const body = response.data || {};
        coupons.push(...(body.coupons || []).map(mapCoupon));
        totalPages = body.totalPages || 1;
        page += 1;
      }
      return { data: coupons };
    } catch (error) {
      apiFailure(error);
    }
  },
  listPublic: async () => {
    try {
      const response = await apiClient.get('/coupons');
      return (response.data.coupons || []).map(mapCoupon);
    } catch (error) {
      apiFailure(error);
    }
  },
  save: async voucher => {
    if (authService.getSession()?.role !== 'admin' || !authService.hasBackendSession()) {
      throw new Error('Chỉ Admin đã đăng nhập qua Backend được quản lý Voucher.');
    }
    const payload = couponPayload(voucher);
    try {
      const response = voucher.id
        ? await apiClient.patch(`/coupons/${voucher.id}`, payload)
        : await apiClient.post('/coupons', payload);
      return mapCoupon(response.data.coupon);
    } catch (error) {
      apiFailure(error);
    }
  },
  remove: async id => {
    if (authService.getSession()?.role !== 'admin' || !authService.hasBackendSession()) {
      throw new Error('Chỉ Admin đã đăng nhập qua Backend được quản lý Voucher.');
    }
    try {
      return await apiClient.delete(`/coupons/${id}`);
    } catch (error) {
      apiFailure(error);
    }
  },
  validate: async code => {
    const normalized = String(code || '').trim().toUpperCase();
    if (!normalized) {
      return { valid: false, code: 'missing', message: 'Vui lòng nhập mã giảm giá.' };
    }
    return validateBackend(normalized);
  },
  calculateCart: (cart, shipping = 0, voucher = null) => {
    const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
    const discount = Number(voucher?.discount || 0);
    const shippingDiscount = Number(voucher?.shippingDiscount || 0);
    const payableShipping = Math.max(0, shipping - shippingDiscount);
    return {
      subtotal,
      shipping: payableShipping,
      discount,
      shippingDiscount,
      total: Math.max(0, subtotal + payableShipping - discount)
    };
  }
};
