import { HttpError } from '../utils/http-error.js';
import { mediaUploadSchema } from '../media/media.schemas.js';
import { uploadValidatedImage } from '../media/media-upload.service.js';
import { z } from 'zod';

export async function uploadMedia(request, response) {
  const file = request.file;
  try {
    const body = mediaUploadSchema.safeParse(request.body);
    if (!body.success) {
      throw new HttpError(400, 'A permitted media folder is required');
    }

    const result = await uploadValidatedImage(
      request,
      file,
      body.data.folder,
      body.data.asset_id
    );

    response.status(201).json({
      secure_url: result.secure_url,
      public_id: result.public_id,
      asset_id: result.media_asset_id,
      format: result.format,
      bytes: result.bytes
    });
  } finally {
    if (file) file.buffer = null;
  }
}

const mediaAssetQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50)
}).strict();

export async function listMediaAssets(request, response) {
  const query = mediaAssetQuerySchema.safeParse(request.query);
  if (!query.success) {
    response.status(400).json({ error: 'Invalid media asset query' });
    return;
  }

  const { page, limit } = query.data;
  const prisma = request.app.locals.prismaClient;
  const [total, assets] = await Promise.all([
    prisma.mediaAsset.count(),
    prisma.mediaAsset.findMany({
      orderBy: [{ createdAt: 'desc' }, { mediaAssetId: 'desc' }],
      skip: (page - 1) * limit,
      take: limit
    })
  ]);

  response.status(200).json({
    assets: assets.map(asset => ({
      assetId: asset.mediaAssetId,
      public_id: asset.publicId,
      secure_url: asset.secureUrl,
      folder: asset.folder,
      format: asset.format,
      bytes: asset.bytes === null ? null : Number(asset.bytes),
      status: asset.status,
      createdAt: asset.createdAt.toISOString(),
      updatedAt: asset.updatedAt.toISOString()
    })),
    total,
    page,
    pageSize: limit,
    totalPages: Math.ceil(total / limit)
  });
}
