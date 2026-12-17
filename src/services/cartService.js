import {
  apiClient,
  USE_MOCK,
  mockDelay
} from './apiClient';
import { readJSON, writeJSON } from '../utils/storage';
const key = 'idolcraft-cart';
const activeKey = () => {
  const session = readJSON('idolmate-auth-session', null) || readJSON('idolmate-auth-session-session', null, 'session');
  return session?.id ? `${key}:${session.id}` : key;
};
export const cartService = {
  get: async () => USE_MOCK ? mockDelay(readJSON(activeKey(), [])) : apiClient.get('/cart'),
  save: async items => {
    if (!USE_MOCK) return apiClient.post('/cart/items', items);
    writeJSON(activeKey(), items);
    return mockDelay(items)
  }
};
