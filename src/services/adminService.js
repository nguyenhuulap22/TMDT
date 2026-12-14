import {
  apiClient,
  USE_MOCK,
  mockDelay
} from './apiClient';
import {
  products,
  mockOrders,
  mockUsers
} from '../data/mockData';
export const adminService = {
  dashboard: () => USE_MOCK ? mockDelay({
    products,
    orders: mockOrders,
    users: mockUsers
  }) : apiClient.get('/admin/dashboard'),
  orders: () => USE_MOCK ? mockDelay(mockOrders) : apiClient.get('/admin/orders')
};
