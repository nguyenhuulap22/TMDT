import multer from 'multer';
import { HttpError } from '../utils/http-error.js';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const allowedMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp'
]);

const multipartUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
    fields: 1,
    parts: 2,
    fieldNameSize: 32,
    fieldSize: 32
  },
  fileFilter(_request, file, callback) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new HttpError(415, 'Only JPEG, PNG, and WebP images are allowed'));
      return;
    }
    callback(null, true);
  }
});

export function parseMediaMultipart(request, response, next) {
  multipartUpload.single('file')(request, response, error => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE';
      response.status(tooLarge ? 413 : 400).json({
        error: tooLarge
          ? 'Image exceeds the 5 MiB size limit'
          : 'Invalid multipart upload'
      });
      return;
    }

    if (error instanceof HttpError) {
      response.status(error.statusCode).json({ error: error.message });
      return;
    }

    next(error);
  });
}
