import { HttpError } from '../utils/http-error.js';
import { detectImageFormat, MIME_FORMATS } from './media.schemas.js';

function isValidCloudinaryResult(result) {
  return typeof result?.secure_url === 'string'
    && result.secure_url.startsWith('https://')
    && typeof result.public_id === 'string'
    && result.public_id.length > 0
    && ['jpg', 'png', 'webp'].includes(result.format)
    && Number.isSafeInteger(result.bytes)
    && result.bytes > 0;
}

export async function uploadValidatedImage(request, file, folder) {
  if (!file) {
    throw new HttpError(400, 'An image file is required');
  }

  const detectedFormat = detectImageFormat(file.buffer);
  const declaredFormat = MIME_FORMATS[file.mimetype];
  if (!detectedFormat || detectedFormat !== declaredFormat) {
    throw new HttpError(415, 'Image content does not match its declared MIME type');
  }

  let result;
  try {
    result = await request.app.locals.mediaUploader(file.buffer, folder);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, 'Cloudinary upload failed');
  }

  if (!isValidCloudinaryResult(result)) {
    throw new HttpError(502, 'Cloudinary returned an invalid upload result');
  }

  return result;
}
