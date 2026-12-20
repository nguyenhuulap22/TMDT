import { Router } from 'express';
import { uploadMedia } from '../controllers/media.controller.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { parseMediaMultipart } from '../media/media-upload.middleware.js';

export const mediaRoutes = Router();

mediaRoutes.use(authenticate, requireRole('ADMIN'));
mediaRoutes.post('/', parseMediaMultipart, uploadMedia);
