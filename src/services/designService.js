import { apiClient, toApiError } from './apiClient';
import { getImageUploadError } from './imageUpload';

function request(requestPromise) {
  return requestPromise.catch(error => {
    throw toApiError(error);
  });
}

export const designService = {
  list: async params => {
    const response = await request(apiClient.get('/designs', { params }));
    return { ...response, data: response.data.designs || [] };
  },
  listBackend: params => request(apiClient.get('/designs', { params })),
  listAdminBackend: params => request(apiClient.get('/designs/admin', { params })),
  getBackend: id => request(apiClient.get(`/designs/${id}`)),
  createBackend: design => request(apiClient.post('/designs', design)),
  duplicateBackend: async (id, designName) => {
    const response = await request(apiClient.get(`/designs/${id}`));
    const design = response.data.design;
    return request(apiClient.post('/designs', {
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
    }));
  },
  updateBackend: (id, changes) => request(apiClient.patch(`/designs/${id}`, changes)),
  uploadPreview: (id, file, assetId) => {
    const validationError = getImageUploadError(file);
    if (validationError) {
      return Promise.reject(new Error(validationError));
    }
    const formData = new FormData();
    formData.append('file', file, 'preview.png');
    formData.append('asset_id', assetId);
    return request(apiClient.post(`/designs/${id}/preview`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }));
  },
  get: id => request(apiClient.get(`/designs/${id}`)),
  save: design => request(apiClient.post('/designs', design)),
  remove: id => request(apiClient.delete(`/designs/${id}`))
};
