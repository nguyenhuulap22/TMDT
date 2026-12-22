import { Router } from 'express';
import {
  getCurrentUser,
  login,
  logout,
  requestPasswordReset,
  resendPasswordResetOtp,
  resetPassword,
  verifyPasswordResetOtp
} from '../controllers/auth.controller.js';
import {
  register,
  resendRegistrationOtp,
  verifyRegistrationOtp
} from '../controllers/registration.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import {
  loginSchema,
  passwordResetRequestSchema,
  passwordResetResendSchema,
  passwordResetSchema,
  passwordResetVerifySchema,
  registerSchema,
  resendRegistrationOtpSchema,
  verifyRegistrationOtpSchema
} from '../auth/auth.schemas.js';

export const authRoutes = Router();

authRoutes.post('/register', validateBody(registerSchema), register);
authRoutes.post('/register/resend', validateBody(resendRegistrationOtpSchema), resendRegistrationOtp);
authRoutes.post('/register/verify', validateBody(verifyRegistrationOtpSchema), verifyRegistrationOtp);
authRoutes.post('/login', validateBody(loginSchema), login);
authRoutes.post('/password/forgot', validateBody(passwordResetRequestSchema), requestPasswordReset);
authRoutes.post('/password/forgot/resend', validateBody(passwordResetResendSchema), resendPasswordResetOtp);
authRoutes.post('/password/forgot/verify', validateBody(passwordResetVerifySchema), verifyPasswordResetOtp);
authRoutes.post('/password/reset', validateBody(passwordResetSchema), resetPassword);
authRoutes.get('/me', authenticate, getCurrentUser);
authRoutes.post('/logout', authenticate, logout);
