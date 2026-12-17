import {
  apiClient,
  USE_MOCK,
  mockDelay
} from './apiClient';
import { readJSON, writeJSON } from '../utils/storage';
const key = 'idolcraft-designs';
import { authService } from './authService';
const read = () => {
  const all = readJSON(key, []);
  const user = authService.getSession();
  return user ? all.filter(design => !design.userId || design.userId === user.id) : [];
};
export const designService = {
  list: async () => USE_MOCK ? mockDelay(read()) : apiClient.get('/designs'),
  get: async id => {
    if (!USE_MOCK) return apiClient.get(`/designs/${id}`);
    return mockDelay(read().find(design => design.id === id));
  },
  save: async design => {
    if (!USE_MOCK) return apiClient.post('/designs', design);
    const all = read(),
      item = {
        ...design,
        id: design.id || `d${Date.now()}`,
      createdAt: design.createdAt || new Date().toISOString(),
      userId: authService.getSession()?.id
      };
    if (item.items) item.items = item.items.map(layer => ({ ...layer, design_id: item.id }));
    if (!writeJSON(key, [item, ...all.filter(d => d.id !== item.id)])) {
      throw new Error('Không thể lưu thiết kế vào bộ nhớ thiết bị.');
    }
    return mockDelay(item)
  },
  remove: async id => {
    if (!USE_MOCK) return apiClient.delete(`/designs/${id}`);
    writeJSON(key, read().filter(d => d.id !== id));
    return mockDelay(true)
  }
};
