import { Readable } from 'node:stream';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';

const CLOUDINARY_ROOT_FOLDER = 'idolmate';

export async function uploadImageToCloudinary(buffer, folder, assetId) {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env;
  if (![CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET]
    .every(value => typeof value === 'string' && value.trim().length > 0)) {
    throw new HttpError(503, 'Cloudinary upload is not configured');
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME.trim(),
    api_key: CLOUDINARY_API_KEY.trim(),
    api_secret: CLOUDINARY_API_SECRET.trim(),
    secure: true
  });

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream({
      folder: `${CLOUDINARY_ROOT_FOLDER}/${folder}`,
      public_id: assetId,
      resource_type: 'image',
      unique_filename: false,
      use_filename: false,
      overwrite: false
    }, (error, result) => {
      if (error) {
        reject(error);
        return;
      }
      if (!result) {
        reject(new Error('Cloudinary returned no upload result'));
        return;
      }
      resolve(result);
    });

    Readable.from([buffer]).pipe(uploadStream);
  });
}
