import { Router } from 'express';
import { listMediaAssets, uploadMedia } from '../controllers/media.controller.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { parseMediaMultipart } from '../media/media-upload.middleware.js';

export const mediaRoutes = Router();

mediaRoutes.use(authenticate, requireRole('ADMIN'));
mediaRoutes.get('/assets', listMediaAssets);
mediaRoutes.post('/', parseMediaMultipart, uploadMedia);
