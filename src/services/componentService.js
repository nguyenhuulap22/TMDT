import { apiClient, toApiError } from './apiClient';
import { mediaService } from './mediaService';

function requestWithApiErrors(request) {
  return request.catch(error => {
    throw toApiError(error);
  });
}

export const componentService = {
  list: params => requestWithApiErrors(apiClient.get('/components', { params })),
  listAdmin: params => requestWithApiErrors(apiClient.get('/components/admin', { params })),
  create: component => requestWithApiErrors(apiClient.post('/components', component)),
  update: (id, changes) => requestWithApiErrors(apiClient.patch(`/components/${id}`, changes)),
  remove: id => requestWithApiErrors(apiClient.delete(`/components/${id}`)),
  upload: (file, _folder, assetId) => mediaService.upload(file, 'components', assetId)
};
