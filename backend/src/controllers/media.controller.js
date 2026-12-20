import { HttpError } from '../utils/http-error.js';
import { mediaUploadSchema } from '../media/media.schemas.js';
import { uploadValidatedImage } from '../media/media-upload.service.js';

export async function uploadMedia(request, response) {
  const file = request.file;
  try {
    const body = mediaUploadSchema.safeParse(request.body);
    if (!body.success) {
      throw new HttpError(400, 'A permitted media folder is required');
    }

    const result = await uploadValidatedImage(request, file, body.data.folder);

    response.status(201).json({
      secure_url: result.secure_url,
      public_id: result.public_id,
      format: result.format,
      bytes: result.bytes
    });
  } finally {
    if (file) file.buffer = null;
  }
}
