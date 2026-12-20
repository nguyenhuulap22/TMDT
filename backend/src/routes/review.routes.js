import { Router } from 'express';
import {
  createCustomerReview,
  getAdminReview,
  getCustomerReview,
  listAdminReviews,
  listCustomerReviews,
  listPublicProductReviews,
  moderateReview,
  updateCustomerReview
} from '../controllers/review.controller.js';
import {
  createReviewSchema,
  moderateReviewSchema,
  updateReviewSchema,
  validateAdminReviewQuery,
  validateCustomerReviewQuery,
  validatePublicReviewQuery,
  validateReviewId,
  validateReviewProductId
} from '../reviews/review.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const reviewRoutes = Router();

reviewRoutes.use(authenticate);
reviewRoutes.get(
  '/products/:productId',
  requireRole('CUSTOMER'),
  validateReviewProductId,
  validatePublicReviewQuery,
  listPublicProductReviews
);
reviewRoutes.get(
  '/mine',
  requireRole('CUSTOMER'),
  validateCustomerReviewQuery,
  listCustomerReviews
);
reviewRoutes.post(
  '/',
  requireRole('CUSTOMER'),
  validateBody(createReviewSchema),
  createCustomerReview
);
reviewRoutes.get(
  '/mine/:id',
  requireRole('CUSTOMER'),
  validateReviewId,
  getCustomerReview
);
reviewRoutes.patch(
  '/mine/:id',
  requireRole('CUSTOMER'),
  validateReviewId,
  validateBody(updateReviewSchema),
  updateCustomerReview
);
reviewRoutes.get(
  '/admin',
  requireRole('ADMIN'),
  validateAdminReviewQuery,
  listAdminReviews
);
reviewRoutes.get(
  '/admin/:id',
  requireRole('ADMIN'),
  validateReviewId,
  getAdminReview
);
reviewRoutes.patch(
  '/admin/:id/status',
  requireRole('ADMIN'),
  validateReviewId,
  validateBody(moderateReviewSchema),
  moderateReview
);
