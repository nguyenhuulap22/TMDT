import { Router } from 'express';
import { changePassword, getProfile, updateProfile } from '../controllers/user.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { changePasswordSchema, updateUserSchema } from '../auth/auth.schemas.js';

export const userRoutes = Router();

userRoutes.use(authenticate);
userRoutes.get('/me', getProfile);
userRoutes.patch('/me', validateBody(updateUserSchema), updateProfile);
userRoutes.patch('/me/password', validateBody(changePasswordSchema), changePassword);
