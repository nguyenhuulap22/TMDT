import { apiClient, USE_MOCK, mockDelay } from './apiClient';
import { mockOrders } from '../data/mockData';
import { readJSON, writeJSON } from '../utils/storage';
import { productService } from './productService';
import { blindBoxService } from './blindBoxService';
import { voucherService } from './voucherService';
import { authService } from './authService';

const key = 'idolcraft-orders';
const notificationKey = 'idolmate-order-notifications';
const statuses = ['Chờ xác nhận', 'Đã xác nhận', 'Đang chuẩn bị hàng', 'Đang giao hàng', 'Đã giao hàng'];

const normalizeDeliveryStatus = status => status === 'Đang sản xuất mascot' ? 'Đang chuẩn bị hàng' : status === 'Hoàn thành' ? 'Đã giao hàng' : status || 'Chờ xác nhận';

const normalizeOrder = order => {
  const paymentMethod = order.paymentMethod || (order.payment === 'bank' ? 'bank' : order.payment === 'sandbox' || order.payment === 'wallet' ? 'wallet' : 'cod');
  const deliveryStatus = normalizeDeliveryStatus(order.deliveryStatus || order.status);
  const now = order.createdAt || (order.date ? `${order.date}T00:00:00.000Z` : new Date().toISOString());
  const history = Array.isArray(order.statusHistory) && order.statusHistory.length
    ? order.statusHistory
    : [{ status: deliveryStatus, at: now, by: 'Hệ thống', note: 'Đơn hàng được ghi nhận' }];
  return {
    ...order,
    status: deliveryStatus,
    paymentMethod,
    paymentStatus: order.paymentStatus || 'Chưa thanh toán',
    deliveryStatus,
    createdAt: order.createdAt || now,
    statusHistory: history,
    stockRestored: Boolean(order.stockRestored)
  };
};

const backendOrderStatus = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang chuẩn bị hàng',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao hàng',
  CANCELLED: 'Đã hủy'
};

function mapBackendOrder(order) {
  const paymentMethod = order.paymentMethod === 'BANK_TRANSFER'
    ? 'bank'
    : order.paymentMethod === 'ONLINE' ? 'wallet' : 'cod';
  const paymentStatus = order.paymentStatus === 'PAID'
    ? 'Đã thanh toán'
    : order.paymentStatus === 'FAILED' ? 'Thanh toán thất bại' : 'Chưa thanh toán';
  const deliveryStatus = backendOrderStatus[order.status] || 'Chờ xác nhận';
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
    paymentStatus,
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
      shippedAt: order.shipment.shippedAt,
      deliveredAt: order.shipment.deliveredAt
    } : null
  });
}

const addNotification = (order, title, message) => {
  const notifications = readJSON(notificationKey, []);
  writeJSON(notificationKey, [{ id: `notification-${Date.now()}-${order.id}`, orderId: order.id, userId: order.userId || null, title, message, read: false, createdAt: new Date().toISOString() }, ...notifications]);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('idolmate-orders-updated'));
};

const allowedTransition = (oldStatus, newStatus) => {
  if (newStatus === 'Đã hủy') return oldStatus !== 'Đã giao hàng';
  const from = statuses.indexOf(oldStatus);
  const to = statuses.indexOf(newStatus);
  return from >= 0 && to === from + 1;
};

export const orderService = {
  statuses,
  normalizeOrder,
  list: async () => {
    if (authService.hasBackendSession()) {
      const user = authService.getSession();
      const response = await apiClient.get(user?.role === 'admin' ? '/orders/admin' : '/orders', {
        params: { limit: 100 }
      });
      return { data: (response.data.orders || []).map(mapBackendOrder) };
    }
    return USE_MOCK
      ? mockDelay([...readJSON(key, []).map(normalizeOrder), ...mockOrders.map(normalizeOrder)])
      : apiClient.get('/orders');
  },
  listAdmin: async ({ q, status, paymentMethod, page = 1, limit = 8 } = {}) => {
    if (!authService.hasBackendSession()) {
      const result = await orderService.list();
      const query = q?.toLowerCase();
      const all = (result.data || result || []).map(normalizeOrder).filter(order => (
        (!query || `${order.id} ${order.orderCode || ''} ${order.customer || ''} ${order.email || ''} ${order.phone || ''}`.toLowerCase().includes(query))
        && (!status || Object.entries(backendOrderStatus).find(([, label]) => label === order.deliveryStatus)?.[0] === status)
        && (!paymentMethod || ({ cod: 'COD', wallet: 'ONLINE', bank: 'BANK_TRANSFER' }[order.paymentMethod] === paymentMethod))
      ));
      const offset = (page - 1) * limit;
      return {
        data: all.slice(offset, offset + limit),
        total: all.length,
        page,
        pageSize: limit,
        totalPages: Math.ceil(all.length / limit)
      };
    }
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
  },
  getAdmin: async id => {
    if (!authService.hasBackendSession()) {
      const result = await orderService.list();
      const order = (result.data || result || []).map(normalizeOrder)
        .find(item => String(item.id) === String(id));
      if (!order) throw new Error('Không tìm thấy đơn hàng.');
      return order;
    }
    const response = await apiClient.get(`/orders/admin/${id}`);
    return mapBackendOrder(response.data.order);
  },
  getOwned: async (id, user) => {
    if (authService.hasBackendSession()) {
      const response = await apiClient.get(`/orders/${id}`);
      const order = mapBackendOrder(response.data.order);
      if (user?.role !== 'admin' && order.userId !== user?.id) {
        throw new Error('Bạn không có quyền xem đơn hàng này.');
      }
      return order;
    }
    const result = await orderService.list();
    const list = result.data || result || [];
    const order = list.find(item => item.id === id);
    if (!order) throw new Error('Không tìm thấy đơn hàng.');
    if (user?.role !== 'admin' && order.userId && order.userId !== user?.id) throw new Error('Bạn không có quyền xem đơn hàng này.');
    if (user?.role !== 'admin' && !order.userId && order.email !== user?.email) throw new Error('Bạn không có quyền xem đơn hàng này.');
    return normalizeOrder(order);
  },
  create: async order => {
    if (!USE_MOCK) return apiClient.post('/orders', order);
    const inventoryError = await productService.validateInventory(order.items || []);
    if (inventoryError) throw new Error(inventoryError);
    const blindBoxInventoryError = await blindBoxService.validateInventory(order.items || []);
    if (blindBoxInventoryError) throw new Error(blindBoxInventoryError);
    const existing = readJSON(key, []).find(item => item.idempotencyKey === order.idempotencyKey || item.id === order.id);
    if (existing) return mockDelay(normalizeOrder(existing));
    const paymentMethod = order.paymentMethod || (order.payment === 'bank' ? 'bank' : order.payment === 'sandbox' ? 'wallet' : 'cod');
    const paymentStatus = 'Chưa thanh toán';
    const createdAt = new Date().toISOString();
    const item = normalizeOrder({
      ...order,
      id: order.id || `IC${Date.now()}`,
      status: 'Chờ xác nhận',
      deliveryStatus: 'Chờ xác nhận',
      paymentMethod,
      paymentStatus,
      date: createdAt.slice(0, 10),
      createdAt,
      statusHistory: [{ status: 'Chờ xác nhận', at: createdAt, by: 'Hệ thống', note: 'Đơn hàng được ghi nhận' }]
    });
    await productService.decrementInventory(order.items || []);
    await blindBoxService.decrementInventory(order.items || []);
    if (!writeJSON(key, [item, ...readJSON(key, [])])) throw new Error('Không thể lưu đơn hàng. Vui lòng thử lại.');
    await voucherService.recordUsage(item);
    addNotification(item, 'Đặt hàng thành công', `Đơn hàng ${item.id} đã được ghi nhận.`);
    return mockDelay(item);
  },
  createFromCart: async input => {
    try {
      const response = await apiClient.post('/orders', input);
      return { data: mapBackendOrder(response.data.order) };
    } catch (error) {
      throw Object.assign(
        new Error(error?.response?.data?.error || error?.message || 'Không thể tạo đơn hàng.'),
        { status: error?.response?.status, details: error?.response?.data?.details }
      );
    }
  },
  updateStatus: async (id, status, options = {}) => {
    if (authService.hasBackendSession() && authService.getSession()?.role === 'admin') {
      const backendStatus = {
        'Chờ xác nhận': 'PENDING',
        'Đã xác nhận': 'CONFIRMED',
        'Đang chuẩn bị hàng': 'PROCESSING',
        'Đang giao hàng': 'SHIPPING',
        'Đã giao hàng': 'DELIVERED',
        'Đã hủy': 'CANCELLED'
      }[status];
      if (!backendStatus) throw new Error('Trạng thái đơn hàng không hợp lệ.');
      const response = await apiClient.patch(`/orders/admin/${id}/status`, {
        status: backendStatus,
        ...(options.note ? { note: options.note } : {})
      });
      return mapBackendOrder(response.data.order);
    }
    if (!USE_MOCK) return apiClient.patch(`/orders/${id}`, { status, ...options });
    const orders = readJSON(key, []);
    let target = orders.find(item => item.id === id);
    if (!target) {
      target = mockOrders.find(item => item.id === id);
      if (!target) throw new Error(`Không tìm thấy đơn hàng ${id}.`);
      target = normalizeOrder(target);
      orders.push(target);
    }
    const normalized = normalizeOrder(target);
    const oldStatus = normalized.deliveryStatus;
    if (oldStatus === 'Đã hủy' || oldStatus === 'Đã giao hàng') throw new Error('Không thể thay đổi trạng thái cuối của đơn hàng.');
    if (!allowedTransition(oldStatus, status)) throw new Error('Chuyển trạng thái không hợp lệ hoặc bỏ qua bước nghiệp vụ.');
    const at = new Date().toISOString();
    const entry = { status, at, by: options.actor || 'Quản trị viên', note: options.note || '' };
    const updatedOrder = normalizeOrder({ ...normalized, status, deliveryStatus: status, statusHistory: [...normalized.statusHistory, entry] });
    const updated = orders.map(item => item.id === id ? updatedOrder : item);
    if (!writeJSON(key, updated)) throw new Error('Không thể cập nhật trạng thái đơn hàng.');
    addNotification(updatedOrder, 'Cập nhật đơn hàng', `Đơn hàng ${id} chuyển sang "${status}".`);
    return mockDelay(updatedOrder);
  },
  cancelByCustomer: async (id, user, reason) => {
    if (authService.hasBackendSession()) {
      const response = await apiClient.post(`/orders/${id}/cancel`, { reason });
      return mapBackendOrder(response.data.order);
    }
    const result = await orderService.list();
    const list = result.data || result || [];
    const target = list.find(item => item.id === id);
    if (!target) throw new Error('Không tìm thấy đơn hàng.');
    if (target.userId && target.userId !== user.id) throw new Error('Bạn không có quyền hủy đơn hàng này.');
    if (!['Chờ xác nhận', 'Đã xác nhận'].includes(normalizeOrder(target).deliveryStatus)) {
      throw new Error('Chỉ đơn chờ xác nhận hoặc đã xác nhận mới có thể hủy.');
    }
    const at = new Date().toISOString();
    const normalized = normalizeOrder(target);
    const paymentStatus = normalized.paymentStatus === 'Đã thanh toán' ? 'Chờ hoàn tiền' : normalized.paymentStatus;
    const updatedOrder = normalizeOrder({ ...normalized, status: 'Đã hủy', deliveryStatus: 'Đã hủy', cancelReason: reason, cancelledAt: at, paymentStatus, statusHistory: [...normalized.statusHistory, { status: 'Đã hủy', at, by: user.name || user.email, note: reason }] });
    const orders = readJSON(key, []);
    if (!orders.some(item => item.id === id)) throw new Error('Không thể hủy đơn hàng mẫu từ LocalStorage.');
    const updated = orders.map(item => item.id === id ? updatedOrder : item);
    if (!normalized.stockRestored) {
      await productService.incrementInventory(normalized.items || []);
      await blindBoxService.incrementInventory(normalized.items || []);
      updatedOrder.stockRestored = true;
    }
    await voucherService.restoreUsage(updatedOrder);
    const withRestored = updated.map(item => item.id === id ? updatedOrder : item);
    if (!writeJSON(key, withRestored)) throw new Error('Không thể lưu trạng thái hủy đơn.');
    addNotification(updatedOrder, 'Đơn hàng đã hủy', `Đơn hàng ${id} đã được hủy.`);
    return mockDelay(updatedOrder);
  },
  cancelByAdmin: async (id, reason, actor = 'Quản trị viên') => {
    if (authService.hasBackendSession()) {
      const response = await apiClient.patch(`/orders/admin/${id}/status`, {
        status: 'CANCELLED',
        note: reason
      });
      return mapBackendOrder(response.data.order);
    }
    const orders = readJSON(key, []);
    let target = orders.find(item => item.id === id);
    if (!target) {
      target = mockOrders.find(item => item.id === id);
      if (!target) throw new Error(`Không tìm thấy đơn hàng ${id}.`);
      target = normalizeOrder(target);
      orders.push(target);
    }
    const normalized = normalizeOrder(target);
    if (normalized.deliveryStatus === 'Đã giao hàng') throw new Error('Không thể hủy đơn đã giao.');
    const at = new Date().toISOString();
    const paymentStatus = normalized.paymentStatus === 'Đã thanh toán' ? 'Chờ hoàn tiền' : normalized.paymentStatus;
    const updatedOrder = normalizeOrder({ ...normalized, status: 'Đã hủy', deliveryStatus: 'Đã hủy', cancelReason: reason, cancelledAt: at, paymentStatus, statusHistory: [...normalized.statusHistory, { status: 'Đã hủy', at, by: actor, note: reason }] });
    if (!normalized.stockRestored) {
      await productService.incrementInventory(normalized.items || []);
      await blindBoxService.incrementInventory(normalized.items || []);
      updatedOrder.stockRestored = true;
    }
    await voucherService.restoreUsage(updatedOrder);
    const updated = orders.map(item => item.id === id ? updatedOrder : item);
    if (!writeJSON(key, updated.map(item => item.id === id ? updatedOrder : item))) throw new Error('Không thể lưu trạng thái hủy đơn.');
    addNotification(updatedOrder, 'Đơn hàng đã hủy', `Đơn hàng ${id} đã bị hủy.`);
    return mockDelay(updatedOrder);
  },
  updatePaymentStatus: async (id, paymentStatus) => {
    if (authService.hasBackendSession()) {
      throw new Error('Không thể thay đổi trạng thái thanh toán trực tiếp từ quản lý đơn hàng.');
    }
    if (!USE_MOCK) return apiClient.patch(`/orders/${id}`, { paymentStatus });
    const orders = readJSON(key, []);
    if (!orders.some(item => item.id === id)) {
      const mock = mockOrders.find(item => item.id === id);
      if (!mock) throw new Error(`Không tìm thấy đơn hàng ${id}.`);
      orders.push(normalizeOrder(mock));
    }
    const updated = orders.map(item => item.id === id ? normalizeOrder({ ...normalizeOrder(item), paymentStatus }) : item);
    if (!writeJSON(key, updated)) throw new Error('Không thể cập nhật trạng thái thanh toán.');
    return mockDelay(updated.find(item => item.id === id));
  },
  notifications: async userId => mockDelay(readJSON(notificationKey, []).filter(item => !item.userId || item.userId === userId)),
  markNotificationRead: async id => {
    const notifications = readJSON(notificationKey, []);
    writeJSON(notificationKey, notifications.map(item => item.id === id ? { ...item, read: true } : item));
  }
};
