import { Router } from 'express';
import { getCurrentUser, login, logout, register } from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { loginSchema, registerSchema } from '../auth/auth.schemas.js';

export const authRoutes = Router();

authRoutes.post('/register', validateBody(registerSchema), register);
authRoutes.post('/login', validateBody(loginSchema), login);
authRoutes.get('/me', authenticate, getCurrentUser);
authRoutes.post('/logout', authenticate, logout);
