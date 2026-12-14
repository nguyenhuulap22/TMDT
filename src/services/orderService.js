import {
  apiClient,
  USE_MOCK,
  mockDelay
} from './apiClient';
import {
  mockOrders
} from '../data/mockData';
import { readJSON, writeJSON } from '../utils/storage';
import { productService } from './productService';
const key = 'idolcraft-orders';
export const orderService = {
  list: async () => USE_MOCK ? mockDelay([...readJSON(key, []), ...mockOrders]) : apiClient.get('/orders'),
  create: async order => {
    if (!USE_MOCK) return apiClient.post('/orders', order);
    const inventoryError = await productService.validateInventory(order.items || []);
    if (inventoryError) throw new Error(inventoryError);
    const item = {
      ...order,
      id: `IC${Date.now()}`,
      status: 'Chờ xác nhận',
      date: new Date().toISOString().slice(0, 10)
    };
    await productService.decrementInventory(order.items || []);
    if (!writeJSON(key, [item, ...readJSON(key, [])])) {
      throw new Error('Không thể lưu đơn hàng. Vui lòng thử lại.');
    }
    return mockDelay(item)
  }
};
