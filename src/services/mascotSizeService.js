import { apiClient, toApiError } from './apiClient';

export const mascotSizeService = {
  list: params => apiClient.get('/mascot-sizes', { params }).catch(error => {
    throw toApiError(error);
  })
};
