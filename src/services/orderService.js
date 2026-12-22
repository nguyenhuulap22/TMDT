import { apiClient, toApiError } from './apiClient';
import { authService } from './authService';
import { paymentStatusLabel } from './paymentStatus';
import { shipmentStatusLabel } from './shipmentStatus';

const backendOrderStatus = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang chuẩn bị hàng',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao hàng',
  CANCELLED: 'Đã hủy'
};

const normalizeDeliveryStatus = status => status === 'Đang sản xuất mascot'
  ? 'Đang chuẩn bị hàng'
  : status === 'Hoàn thành' ? 'Đã giao hàng' : status || 'Chờ xác nhận';

const normalizeOrder = order => {
  const paymentMethod = order.paymentMethod
    || (order.payment === 'bank' ? 'bank'
      : order.payment === 'sandbox' || order.payment === 'wallet' ? 'online' : 'cod');
  const deliveryStatus = normalizeDeliveryStatus(order.deliveryStatus || order.status);
  const createdAt = order.createdAt || (order.date ? `${order.date}T00:00:00.000Z` : undefined);
  return {
    ...order,
    status: deliveryStatus,
    paymentMethod,
    paymentStatus: order.paymentStatus || 'Chưa xác định',
    deliveryStatus,
    createdAt,
    statusHistory: Array.isArray(order.statusHistory) ? order.statusHistory : []
  };
};

function mapBackendOrder(order) {
  const latestPayment = order.payments?.[order.payments.length - 1];
  const paymentStatusCode = latestPayment?.status || order.paymentStatus;
  const paymentMethod = order.paymentMethod === 'BANK_TRANSFER'
    ? 'bank'
    : order.paymentMethod === 'ONLINE' ? 'online' : 'cod';
  const deliveryStatus = backendOrderStatus[order.status] || order.status;
  return normalizeOrder({
    id: String(order.id),
    orderCode: order.orderCode,
    userId: String(order.userId),
    customer: order.recipient?.name || '',
    email: order.recipient?.email || '',
    phone: order.recipient?.phone || '',
    address: [order.recipient?.address, order.recipient?.ward, order.recipient?.district]
      .filter(Boolean).join(', '),
    city: order.recipient?.province || '',
    subtotal: Number(order.subtotal),
    shippingFee: Number(order.shippingFee),
    discount: Number(order.discountAmount),
    total: Number(order.finalAmount),
    paymentMethod,
    paymentStatus: paymentStatusCode ? paymentStatusLabel(paymentStatusCode) : 'Chưa xác định',
    paymentStatusCode,
    payments: (order.payments || []).map(payment => ({
      id: String(payment.id),
      method: payment.method,
      provider: payment.provider,
      transactionCode: payment.transactionCode || null,
      amount: Number(payment.amount),
      statusCode: payment.status,
      status: paymentStatusLabel(payment.status),
      paidAt: payment.paidAt,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt
    })),
    status: deliveryStatus,
    deliveryStatus,
    cancelReason: order.cancelReason,
    cancelledAt: order.cancelledAt,
    date: order.createdAt?.slice(0, 10),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    voucher: order.coupon ? {
      code: order.coupon.code,
      name: order.coupon.name,
      discount: Number(order.coupon.discountAmount)
    } : null,
    items: (order.items || []).map(item => {
      const kind = item.designId ? 'design' : item.seriesId ? 'blindbox' : 'product';
      const blindBoxMode = item.blindboxMode === 'RANDOM'
        ? 'random'
        : item.blindboxMode === 'SELECT' ? 'select'
          : item.blindboxMode === 'FULL_SET' ? 'full-set' : null;
      return {
        id: item.id,
        kind,
        name: item.name,
        image: item.imageUrl,
        image_url: item.imageUrl,
        preview_image: item.imageUrl,
        price: Number(item.unitPrice),
        qty: item.quantity,
        variant_id: item.variantId,
        design_id: item.designId,
        series_id: item.seriesId,
        figure_id: item.figureId,
        blindBoxMode,
        ...(blindBoxMode === 'full-set' ? {
          fullSets: (item.fullSets || []).map(fullSet => ({
            id: String(fullSet.id),
            setNumber: fullSet.setNumber,
            secretRate: Number(fullSet.secretRate),
            containsSecret: Boolean(fullSet.containsSecret),
            figures: (fullSet.figures || []).map(figure => ({
              id: String(figure.id),
              figureId: String(figure.figureId),
              position: figure.position,
              name: figure.name,
              imageUrl: figure.imageUrl,
              isSecret: Boolean(figure.isSecret)
            }))
          }))
        } : {}),
        designSnapshot: item.designSnapshot
      };
    }),
    statusHistory: (order.statusHistory || []).map(history => ({
      status: backendOrderStatus[history.newStatus] || history.newStatus,
      at: history.createdAt,
      by: history.changedBy || 'Hệ thống',
      note: history.note || ''
    })),
    shipment: order.shipment ? {
      id: String(order.shipment.id),
      provider: order.shipment.provider,
      trackingCode: order.shipment.trackingCode,
      method: order.shipment.method,
      fee: Number(order.shipment.fee),
      status: order.shipment.status,
      statusLabel: shipmentStatusLabel(order.shipment.status),
      shippedAt: order.shipment.shippedAt,
      deliveredAt: order.shipment.deliveredAt,
      statusHistory: (order.shipment.statusHistory || []).map(history => ({
        id: String(history.id),
        oldStatus: history.oldStatus,
        newStatus: history.newStatus,
        oldStatusLabel: history.oldStatus ? shipmentStatusLabel(history.oldStatus) : null,
        newStatusLabel: shipmentStatusLabel(history.newStatus),
        note: history.note || '',
        changedBy: history.changedBy,
        createdAt: history.createdAt
      }))
    } : null
  });
}

function apiFailure(error) {
  throw toApiError(error);
}

export const orderService = {
  normalizeOrder,
  list: async () => {
    try {
      const path = authService.getSession()?.role === 'admin' ? '/orders/admin' : '/orders';
      const response = await apiClient.get(path, { params: { limit: 100 } });
      return { data: (response.data.orders || []).map(mapBackendOrder) };
    } catch (error) {
      apiFailure(error);
    }
  },
  listAdmin: async ({ q, status, paymentMethod, page = 1, limit = 8 } = {}) => {
    try {
      const response = await apiClient.get('/orders/admin', {
        params: {
          ...(q ? { q } : {}),
          ...(status ? { status } : {}),
          ...(paymentMethod ? { paymentMethod } : {}),
          page,
          limit
        }
      });
      return {
        data: (response.data.orders || []).map(mapBackendOrder),
        total: response.data.total,
        page: response.data.page,
        pageSize: response.data.pageSize,
        totalPages: response.data.totalPages
      };
    } catch (error) {
      apiFailure(error);
    }
  },
  getAdmin: async id => {
    try {
      const response = await apiClient.get(`/orders/admin/${id}`);
      return mapBackendOrder(response.data.order);
    } catch (error) {
      apiFailure(error);
    }
  },
  getOwned: async (id, user) => {
    try {
      const response = await apiClient.get(`/orders/${id}`);
      const order = mapBackendOrder(response.data.order);
      if (user?.role !== 'admin' && order.userId !== String(user?.id)) {
        throw new Error('Bạn không có quyền xem đơn hàng này.');
      }
      return order;
    } catch (error) {
      if (error instanceof Error && !error.response) throw error;
      apiFailure(error);
    }
  },
  createFromCart: async input => {
    try {
      const response = await apiClient.post('/orders', input);
      return { data: mapBackendOrder(response.data.order) };
    } catch (error) {
      apiFailure(error);
    }
  },
  createBlindBoxBuyNow: async input => {
    try {
      const response = await apiClient.post('/orders', input);
      return { data: mapBackendOrder(response.data.order) };
    } catch (error) {
      apiFailure(error);
    }
  },
  updateStatus: async (id, status, options = {}) => {
    const backendStatus = {
      'Chờ xác nhận': 'PENDING',
      'Đã xác nhận': 'CONFIRMED',
      'Đang chuẩn bị hàng': 'PROCESSING',
      'Đang giao hàng': 'SHIPPING',
      'Đã giao hàng': 'DELIVERED',
      'Đã hủy': 'CANCELLED'
    }[status];
    if (!backendStatus) throw new Error('Trạng thái đơn hàng không hợp lệ.');
    try {
      const response = await apiClient.patch(`/orders/admin/${id}/status`, {
        status: backendStatus,
        ...(options.note ? { note: options.note } : {})
      });
      return mapBackendOrder(response.data.order);
    } catch (error) {
      apiFailure(error);
    }
  },
  cancelByCustomer: async (id, user, reason) => {
    try {
      const response = await apiClient.post(`/orders/${id}/cancel`, { reason });
      return mapBackendOrder(response.data.order);
    } catch (error) {
      apiFailure(error);
    }
  },
  cancelByAdmin: async (id, reason) => {
    try {
      const response = await apiClient.patch(`/orders/admin/${id}/status`, {
        status: 'CANCELLED',
        note: reason
      });
      return mapBackendOrder(response.data.order);
    } catch (error) {
      apiFailure(error);
    }
  }
};
