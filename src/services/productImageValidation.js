export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;

const supportedImageTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp'
]);

export function getProductImageFileError(file) {
  if (!file || !supportedImageTypes.has(file.type)) {
    return 'Chỉ hỗ trợ ảnh JPG, JPEG, PNG hoặc WebP.';
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return 'Tệp ảnh không hợp lệ hoặc đang trống.';
  }
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
    return 'Mỗi ảnh không được vượt quá 5 MB.';
  }
  return '';
}
