import { apiClient, toApiError } from './apiClient';

const request = promise => promise.catch(error => {
  throw toApiError(error);
});

export const mascotSizeService = {
  list: params => request(apiClient.get('/mascot-sizes', { params })),
  listAdmin: params => request(apiClient.get('/mascot-sizes/admin', { params })),
  create: size => request(apiClient.post('/mascot-sizes', size)),
  update: (id, changes) => request(apiClient.patch(`/mascot-sizes/${id}`, changes)),
  remove: id => request(apiClient.delete(`/mascot-sizes/${id}`))
};
