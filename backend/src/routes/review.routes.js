import { Router } from 'express';
import {
  createCustomerReview,
  getAdminReview,
  getCustomerReview,
  listAdminReviews,
  listCustomerReviews,
  listEligibleOrderItems,
  listPublicBlindBoxReviews,
  listPublicProductReviews,
  moderateReview,
  updateCustomerReview,
  deleteCustomerReview
} from '../controllers/review.controller.js';
import {
  createReviewSchema,
  moderateReviewSchema,
  updateReviewSchema,
  validateAdminReviewQuery,
  validateCustomerReviewQuery,
  validatePublicReviewQuery,
  validateReviewId,
  validateReviewProductId,
  validateReviewSeriesId
} from '../reviews/review.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const reviewRoutes = Router();

reviewRoutes.get(
  '/products/:productId',
  validateReviewProductId,
  validatePublicReviewQuery,
  listPublicProductReviews
);
reviewRoutes.get(
  '/blind-boxes/:seriesId',
  validateReviewSeriesId,
  validatePublicReviewQuery,
  listPublicBlindBoxReviews
);

reviewRoutes.use(authenticate);
reviewRoutes.get(
  '/eligible-order-items',
  requireRole('CUSTOMER'),
  listEligibleOrderItems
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
reviewRoutes.delete(
  '/mine/:id',
  requireRole('CUSTOMER'),
  validateReviewId,
  deleteCustomerReview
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
