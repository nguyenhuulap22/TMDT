import { apiClient, toApiError } from './apiClient';
import { mediaService } from './mediaService';

function requestWithApiErrors(request) {
  return request.catch(error => {
    throw toApiError(error);
  });
}

export const mascotTemplateService = {
  list: params => requestWithApiErrors(apiClient.get('/mascot-templates', { params })),
  listAdmin: params => requestWithApiErrors(apiClient.get('/mascot-templates/admin', { params })),
  getAdmin: id => requestWithApiErrors(apiClient.get(`/mascot-templates/admin/${id}`)),
  create: template => requestWithApiErrors(apiClient.post('/mascot-templates', template)),
  update: (id, changes) => requestWithApiErrors(apiClient.patch(`/mascot-templates/${id}`, changes)),
  remove: id => requestWithApiErrors(apiClient.delete(`/mascot-templates/${id}`)),
  upload: (file, _folder, assetId) => mediaService.upload(file, 'templates', assetId)
};
