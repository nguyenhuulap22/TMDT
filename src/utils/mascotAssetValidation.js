export const MAX_GLB_SIZE = 50 * 1024 * 1024;
export const MAX_MASCOT_IMAGE_SIZE = 5 * 1024 * 1024;

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function validateGLBFile(file) {
  if (!file) throw new Error('Vui lòng chọn tệp mô hình GLB.');
  if (!/\.glb$/i.test(file.name || '')) {
    throw new Error('Mô hình phải có định dạng .glb.');
  }
  if (file.type && file.type !== 'model/gltf-binary' && file.type !== 'application/octet-stream') {
    throw new Error('Tệp đã chọn không phải mô hình GLB.');
  }
  if (file.size > MAX_GLB_SIZE) {
    throw new Error('Mô hình GLB không được vượt quá 50 MB.');
  }
  if (file.size < 12) {
    throw new Error('Tệp GLB không hợp lệ hoặc bị hỏng.');
  }
  const header = await file.slice(0, 12).arrayBuffer();
  const view = new DataView(header);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
    throw new Error('Tệp phải là GLB 2.0 hợp lệ.');
  }
  if (view.getUint32(8, true) !== file.size) {
    throw new Error('Kích thước khai báo trong GLB không khớp tệp.');
  }
  return file;
}

export function validateMascotImage(file) {
  if (!file) return null;
  if (!imageTypes.has(file.type)) {
    throw new Error('Ảnh đại diện chỉ hỗ trợ PNG, JPEG hoặc WebP.');
  }
  if (file.size > MAX_MASCOT_IMAGE_SIZE) {
    throw new Error('Ảnh đại diện không được vượt quá 5 MB.');
  }
  return file;
}
