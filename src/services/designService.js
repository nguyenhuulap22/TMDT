import {
  apiClient,
  USE_MOCK,
  mockDelay,
  toApiError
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
  list: async params => {
    if (authService.hasBackendSession()) {
      const request = authService.getSession()?.role === 'admin'
        ? apiClient.get('/designs/admin', { params })
        : apiClient.get('/designs', { params });
      const response = await request.catch(error => {
        throw toApiError(error);
      });
      return { ...response, data: response.data.designs || [] };
    }
    if (USE_MOCK) return mockDelay(read());
    const response = await apiClient.get('/designs', { params }).catch(error => {
      throw toApiError(error);
    });
    return { ...response, data: response.data.designs || [] };
  },
  listBackend: params => apiClient.get('/designs', { params }).catch(error => {
    throw toApiError(error);
  }),
  listAdminBackend: params => apiClient.get('/designs/admin', { params }).catch(error => {
    throw toApiError(error);
  }),
  getBackend: id => apiClient.get(`/designs/${id}`).catch(error => {
    throw toApiError(error);
  }),
  createBackend: design => apiClient.post('/designs', design).catch(error => {
    throw toApiError(error);
  }),
  duplicateBackend: async (id, designName) => {
    const response = await apiClient.get(`/designs/${id}`).catch(error => {
      throw toApiError(error);
    });
    const design = response.data.design;
    return apiClient.post('/designs', {
      templateId: design.templateId,
      sizeId: design.sizeId,
      designName,
      dominantColor: design.dominantColor,
      previewImageUrl: design.previewImageUrl,
      components: design.components.map(component => ({
        componentId: component.componentId,
        selectedColor: component.selectedColor,
        positionX: component.positionX,
        positionY: component.positionY,
        scale: component.scale,
        rotation: component.rotation,
        layerOrder: component.layerOrder
      })),
      items: design.items.map(item => ({
        variantId: item.variantId,
        quantity: item.quantity,
        selectedColor: item.selectedColor,
        positionX: item.positionX,
        positionY: item.positionY,
        scale: item.scale,
        rotation: item.rotation,
        layerOrder: item.layerOrder
      }))
    }).catch(error => {
      throw toApiError(error);
    });
  },
  updateBackend: (id, changes) => apiClient.patch(`/designs/${id}`, changes).catch(error => {
    throw toApiError(error);
  }),
  uploadPreview: (id, file) => {
    const formData = new FormData();
    formData.append('file', file, 'preview.png');
    return apiClient.post(`/designs/${id}/preview`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }).catch(error => {
      throw toApiError(error);
    });
  },
  get: async id => {
    if (authService.hasBackendSession() || !USE_MOCK) {
      return apiClient.get(`/designs/${id}`).catch(error => {
        throw toApiError(error);
      });
    }
    return mockDelay(read().find(design => design.id === id));
  },
  save: async design => {
    if (authService.hasBackendSession() || !USE_MOCK) {
      return apiClient.post('/designs', design).catch(error => {
        throw toApiError(error);
      });
    }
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
    if (authService.hasBackendSession() || !USE_MOCK) {
      return apiClient.delete(`/designs/${id}`).catch(error => {
        throw toApiError(error);
      });
    }
    writeJSON(key, read().filter(d => d.id !== id));
    return mockDelay(true)
  }
};
