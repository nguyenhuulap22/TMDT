import cors from 'cors';
import express from 'express';
import { corsOrigins, env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { addressRoutes } from './routes/address.routes.js';
import { authRoutes } from './routes/auth.routes.js';
import {
  sendPasswordResetOtpEmail,
  sendRegistrationOtpEmail
} from './auth/registration-email.service.js';
import { blindboxRoutes } from './routes/blind-box.routes.js';
import { cartRoutes } from './routes/cart.routes.js';
import { categoryRoutes } from './routes/category.routes.js';
import { couponRoutes } from './routes/coupon.routes.js';
import { dashboardRoutes } from './routes/dashboard.routes.js';
import { favoriteRoutes } from './routes/favorite.routes.js';
import { healthRoutes } from './routes/health.routes.js';
import { mascotComponentRoutes } from './routes/mascot-component.routes.js';
import { mascotDesignRoutes } from './routes/mascot-design.routes.js';
import { mascotTemplateRoutes } from './routes/mascot-template.routes.js';
import { mascotSizeRoutes } from './routes/mascot-size.routes.js';
import { mediaRoutes } from './routes/media.routes.js';
import { uploadImageToCloudinary } from './media/cloudinary.service.js';
import { notificationRoutes } from './routes/notification.routes.js';
import { orderRoutes } from './routes/order.routes.js';
import { paymentRoutes } from './routes/payment.routes.js';
import { productRoutes } from './routes/product.routes.js';
import { reviewRoutes } from './routes/review.routes.js';
import { reviewReportRoutes } from './routes/review-report.routes.js';
import { shipmentRoutes } from './routes/shipment.routes.js';
import { userRoutes } from './routes/user.routes.js';

export function createApp({
  prismaClient = prisma,
  jwtSecret = env.JWT_SECRET,
  jwtExpiresIn = env.JWT_EXPIRES_IN,
  registrationOtpEmailSender = sendRegistrationOtpEmail,
  passwordResetOtpEmailSender = sendPasswordResetOtpEmail,
  clock = () => new Date(),
  onlineSimulationEnabled = env.NODE_ENV === 'development',
  bankTransferConfig = {
    bankName: env.BANK_TRANSFER_BANK_NAME || '',
    accountName: env.BANK_TRANSFER_ACCOUNT_NAME || '',
    accountNumber: env.BANK_TRANSFER_ACCOUNT_NUMBER || '',
    branch: env.BANK_TRANSFER_BRANCH || '',
    memoTemplate: env.BANK_TRANSFER_MEMO_TEMPLATE || 'IDOLMATE {orderCode}'
  }
} = {}) {
  const app = express();
  app.locals.prismaClient = prismaClient;
  app.locals.jwtSecret = jwtSecret;
  app.locals.jwtExpiresIn = jwtExpiresIn;
  app.locals.registrationOtpEmailSender = registrationOtpEmailSender;
  app.locals.passwordResetOtpEmailSender = passwordResetOtpEmailSender;
  app.locals.clock = clock;
  app.locals.onlineSimulationEnabled = env.NODE_ENV === 'development' && onlineSimulationEnabled;
  app.locals.bankTransferConfig = bankTransferConfig;
  app.locals.mediaUploader = uploadImageToCloudinary;

  app.use(cors({
    origin(origin, callback) {
      if (!origin || corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error('Origin is not allowed by CORS'));
    },
    credentials: true
  }));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/v1', healthRoutes);
  app.use('/api/v1/addresses', addressRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/blind-boxes', blindboxRoutes);
  app.use('/api/v1/cart', cartRoutes);
  app.use('/api/v1/categories', categoryRoutes);
  app.use('/api/v1/coupons', couponRoutes);
  app.use('/api/v1/dashboard', dashboardRoutes);
  app.use('/api/v1/favorites', favoriteRoutes);
  app.use('/api/v1/components', mascotComponentRoutes);
  app.use('/api/v1/designs', mascotDesignRoutes);
  app.use('/api/v1/mascot-templates', mascotTemplateRoutes);
  app.use('/api/v1/mascot-sizes', mascotSizeRoutes);
  app.use('/api/v1/media', mediaRoutes);
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/orders', orderRoutes);
  app.use('/api/v1/payments', paymentRoutes);
  app.use('/api/v1/shipments', shipmentRoutes);
  app.use('/api/v1/products', productRoutes);
  app.use('/api/v1/reviews', reviewRoutes);
  app.use('/api/v1/review-reports', reviewReportRoutes);
  app.use('/api/v1/users', userRoutes);

  app.use((_request, response) => {
    response.status(404).json({ error: 'Not Found' });
  });

  app.use((error, _request, response, _next) => {
    if (response.headersSent) return;

    if (error.message === 'Origin is not allowed by CORS') {
      response.status(403).json({ error: 'Origin is not allowed by CORS' });
      return;
    }

    if (error instanceof SyntaxError && 'body' in error) {
      response.status(400).json({ error: 'Invalid JSON body' });
      return;
    }

    const status = Number.isInteger(error.statusCode) ? error.statusCode : 500;
    response.status(status).json({
      error: status === 500 && env.NODE_ENV === 'production'
        ? 'Internal Server Error'
        : error.message
    });
  });
  return app;
}

export const app = createApp();
