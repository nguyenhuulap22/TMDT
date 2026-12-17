import { apiClient, USE_MOCK, mockDelay } from './apiClient';
import { mockOrders } from '../data/mockData';
import { readJSON, writeJSON } from '../utils/storage';
import { productService } from './productService';
import { blindBoxService } from './blindBoxService';
import { voucherService } from './voucherService';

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
    paymentStatus: order.paymentStatus || (paymentMethod === 'cod' ? 'Chưa thanh toán' : 'Đã thanh toán'),
    deliveryStatus,
    createdAt: order.createdAt || now,
    statusHistory: history,
    stockRestored: Boolean(order.stockRestored)
  };
};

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
  list: async () => USE_MOCK ? mockDelay([...readJSON(key, []).map(normalizeOrder), ...mockOrders.map(normalizeOrder)]) : apiClient.get('/orders'),
  getOwned: async (id, user) => {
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
    const paymentStatus = paymentMethod === 'cod' ? 'Chưa thanh toán' : 'Đã thanh toán';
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
  updateStatus: async (id, status, options = {}) => {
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
    const result = await orderService.list();
    const list = result.data || result || [];
    const target = list.find(item => item.id === id);
    if (!target) throw new Error('Không tìm thấy đơn hàng.');
    if (target.userId && target.userId !== user.id) throw new Error('Bạn không có quyền hủy đơn hàng này.');
    if (normalizeOrder(target).deliveryStatus !== 'Chờ xác nhận') throw new Error('Chỉ có thể hủy đơn đang chờ xác nhận.');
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
