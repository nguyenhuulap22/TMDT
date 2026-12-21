import { apiClient, toApiError } from './apiClient';
import {
  createImageAssetId,
  getImageUploadError,
  getUploadedImageError
} from './imageUpload';

export const mediaService = {
  upload: async (file, folder, assetId = createImageAssetId()) => {
    const validationError = getImageUploadError(file);
    if (validationError) throw new Error(validationError);

    const formData = new FormData();
    formData.append('folder', folder);
    formData.append('asset_id', assetId);
    formData.append('file', file, file.name || 'upload.png');
    let response;
    try {
      response = await apiClient.post('/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    } catch (error) {
      throw toApiError(error);
    }

    const uploadError = getUploadedImageError(response.data);
    if (uploadError) throw new Error(uploadError);
    return response.data;
  }
};
