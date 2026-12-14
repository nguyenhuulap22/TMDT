import {
  apiClient,
  USE_MOCK,
  mockDelay
} from './apiClient';
import { readJSON, writeJSON } from '../utils/storage';
const key = 'idolcraft-cart';
export const cartService = {
  get: async () => USE_MOCK ? mockDelay(readJSON(key, [])) : apiClient.get('/cart'),
  save: async items => {
    if (!USE_MOCK) return apiClient.post('/cart/items', items);
    writeJSON(key, items);
    return mockDelay(items)
  }
};
