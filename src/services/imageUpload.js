export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;

const supportedImageTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp'
]);

export function getImageUploadError(file) {
  if (!file || !supportedImageTypes.has(file.type)) {
    return 'Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.';
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return 'Tệp ảnh không hợp lệ hoặc đang trống.';
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return 'Mỗi ảnh không được vượt quá 5 MiB.';
  }
  return '';
}

export function getImageFileIdentity(file) {
  if (!file) return '';
  return [file.name || '', file.size, file.type, file.lastModified || 0].join(':');
}

export function createImageAssetId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

export function getUploadedImageError(asset) {
  if (!asset || typeof asset.secure_url !== 'string'
    || !asset.secure_url.startsWith('https://')
    || typeof asset.public_id !== 'string'
    || !asset.public_id
    || typeof asset.asset_id !== 'string'
    || !asset.asset_id) {
    return 'Media API không trả về thông tin ảnh đã lưu hợp lệ.';
  }
  return '';
}

export async function uploadImageIfNeeded({
  file,
  folder,
  asset,
  currentUrl,
  assetId,
  uploader
}) {
  if (asset && asset.secure_url === currentUrl && !getUploadedImageError(asset)) {
    return asset;
  }

  const validationError = getImageUploadError(file);
  if (validationError) throw new Error(validationError);

  const uploaded = await uploader(file, folder, assetId);
  const uploadError = getUploadedImageError(uploaded);
  if (uploadError) throw new Error(uploadError);
  return uploaded;
}

export function createAsyncLock() {
  let locked = false;
  return {
    get locked() {
      return locked;
    },
    async run(operation) {
      if (locked) return undefined;
      locked = true;
      try {
        return await operation();
      } finally {
        locked = false;
      }
    }
  };
}

export function createObjectUrlLease(urlApi = URL) {
  let currentUrl = '';
  return {
    replace(file) {
      if (currentUrl) urlApi.revokeObjectURL(currentUrl);
      currentUrl = file ? urlApi.createObjectURL(file) : '';
      return currentUrl;
    },
    clear(expectedUrl) {
      if (!currentUrl || (expectedUrl && expectedUrl !== currentUrl)) return;
      urlApi.revokeObjectURL(currentUrl);
      currentUrl = '';
    },
    dispose() {
      if (!currentUrl) return;
      urlApi.revokeObjectURL(currentUrl);
      currentUrl = '';
    }
  };
}
