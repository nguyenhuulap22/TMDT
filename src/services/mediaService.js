import { apiClient, toApiError } from './apiClient';

export const mediaService = {
  upload: async (file, folder) => {
    const formData = new FormData();
    formData.append('folder', folder);
    formData.append('file', file);
    try {
      const response = await apiClient.post('/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      return response.data;
    } catch (error) {
      throw toApiError(error);
    }
  }
};
