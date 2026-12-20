import { Router } from 'express';
import {
  createCustomerReviewReport,
  getAdminReviewReport,
  listAdminReviewReports,
  listCustomerReviewReports,
  processAdminReviewReport
} from '../controllers/review-report.controller.js';
import {
  createReviewReportSchema,
  reviewReportDecisionSchema,
  validateAdminReviewReportQuery,
  validateCustomerReviewReportQuery,
  validateReviewReportId
} from '../review-reports/review-report.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const reviewReportRoutes = Router();

reviewReportRoutes.use(authenticate);
reviewReportRoutes.post(
  '/',
  requireRole('CUSTOMER'),
  validateBody(createReviewReportSchema),
  createCustomerReviewReport
);
reviewReportRoutes.get(
  '/mine',
  requireRole('CUSTOMER'),
  validateCustomerReviewReportQuery,
  listCustomerReviewReports
);
reviewReportRoutes.get(
  '/admin',
  requireRole('ADMIN'),
  validateAdminReviewReportQuery,
  listAdminReviewReports
);
reviewReportRoutes.get(
  '/admin/:id',
  requireRole('ADMIN'),
  validateReviewReportId,
  getAdminReviewReport
);
reviewReportRoutes.patch(
  '/admin/:id/status',
  requireRole('ADMIN'),
  validateReviewReportId,
  validateBody(reviewReportDecisionSchema),
  processAdminReviewReport
);
