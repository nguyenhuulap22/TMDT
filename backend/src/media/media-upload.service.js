import { randomUUID } from 'node:crypto';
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

export async function uploadValidatedImage(request, file, folder, requestedAssetId) {
  if (!file) {
    throw new HttpError(400, 'An image file is required');
  }

  const detectedFormat = detectImageFormat(file.buffer);
  const declaredFormat = MIME_FORMATS[file.mimetype];
  if (!detectedFormat || detectedFormat !== declaredFormat) {
    throw new HttpError(415, 'Image content does not match its declared MIME type');
  }

  const prisma = request.app.locals.prismaClient;
  const mediaAssetId = requestedAssetId || randomUUID();
  const existingAsset = requestedAssetId
    ? await prisma.mediaAsset.findUnique({ where: { mediaAssetId } })
    : null;

  if (existingAsset) {
    if (existingAsset.folder !== folder) {
      throw new HttpError(409, 'Upload identifier is already registered for another folder');
    }
    if (existingAsset.status === 'UPLOADED' && existingAsset.secureUrl) {
      return {
        secure_url: existingAsset.secureUrl,
        public_id: existingAsset.publicId,
        format: existingAsset.format,
        bytes: Number(existingAsset.bytes),
        media_asset_id: mediaAssetId
      };
    }
    throw new HttpError(409, 'Upload identifier is already in use; check the registered media asset before retrying');
  }

  const expectedPublicId = `idolmate/${folder}/${mediaAssetId}`;
  const timestamp = new Date();
  try {
    await prisma.mediaAsset.create({
      data: {
        mediaAssetId,
        publicId: expectedPublicId,
        folder,
        status: 'UPLOADING',
        createdAt: timestamp,
        updatedAt: timestamp
      }
    });
  } catch (error) {
    if (requestedAssetId && error?.code === 'P2002') {
      const competingAsset = await prisma.mediaAsset.findUnique({ where: { mediaAssetId } });
      if (competingAsset?.status === 'UPLOADED' && competingAsset.folder === folder
        && competingAsset.secureUrl) {
        return {
          secure_url: competingAsset.secureUrl,
          public_id: competingAsset.publicId,
          format: competingAsset.format,
          bytes: Number(competingAsset.bytes),
          media_asset_id: mediaAssetId
        };
      }
      throw new HttpError(409, 'Upload identifier is already in use; check the registered media asset before retrying');
    }
    throw error;
  }

  let result;
  try {
    result = await request.app.locals.mediaUploader(file.buffer, folder, mediaAssetId);
  } catch (error) {
    await prisma.mediaAsset.update({
      where: { mediaAssetId },
      data: { status: 'FAILED', updatedAt: new Date() }
    });
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, 'Cloudinary upload failed');
  }

  if (!isValidCloudinaryResult(result)) {
    await prisma.mediaAsset.update({
      where: { mediaAssetId },
      data: { status: 'FAILED', updatedAt: new Date() }
    });
    throw new HttpError(502, 'Cloudinary returned an invalid upload result');
  }

  await prisma.mediaAsset.update({
    where: { mediaAssetId },
    data: {
      publicId: result.public_id,
      secureUrl: result.secure_url,
      format: result.format,
      bytes: BigInt(result.bytes),
      status: 'UPLOADED',
      updatedAt: new Date()
    }
  });

  return { ...result, media_asset_id: mediaAssetId };
}
