import { Router } from 'express';
import {
  collectCodPayment,
  confirmOnlinePayment,
  getPaymentConfig,
  getAdminPayment,
  initiateOnlinePayment,
  listAdminPayments,
  listCustomerPayments,
  reviewBankTransfer,
  retryOnlinePayment,
  setMockOnlineResult,
  submitBankTransfer
} from '../controllers/payment.controller.js';
import {
  bankTransferSubmissionSchema,
  codCollectionSchema,
  paymentReviewSchema,
  validateAdminPaymentQuery,
  validatePaymentId,
  validatePaymentOrderId
} from '../payments/payment.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const paymentRoutes = Router();

paymentRoutes.use(authenticate);
paymentRoutes.get('/config', getPaymentConfig);
paymentRoutes.get(
  '/admin',
  requireRole('ADMIN'),
  validateAdminPaymentQuery,
  listAdminPayments
);
paymentRoutes.get('/admin/:paymentId', requireRole('ADMIN'), validatePaymentId, getAdminPayment);
paymentRoutes.post(
  '/admin/:paymentId/bank-transfer/review',
  requireRole('ADMIN'),
  validatePaymentId,
  validateBody(paymentReviewSchema),
  reviewBankTransfer
);
paymentRoutes.post(
  '/admin/:paymentId/online/mock-result',
  requireRole('ADMIN'),
  validatePaymentId,
  validateBody(paymentReviewSchema),
  setMockOnlineResult
);
paymentRoutes.post(
  '/admin/:paymentId/cod/collect',
  requireRole('ADMIN'),
  validatePaymentId,
  validateBody(codCollectionSchema),
  collectCodPayment
);
paymentRoutes.get('/orders/:orderId', validatePaymentOrderId, listCustomerPayments);
paymentRoutes.post(
  '/orders/:orderId/bank-transfer',
  validatePaymentOrderId,
  validateBody(bankTransferSubmissionSchema),
  submitBankTransfer
);
paymentRoutes.post(
  '/orders/:orderId/online',
  validatePaymentOrderId,
  initiateOnlinePayment
);
paymentRoutes.post(
  '/orders/:orderId/online/retry',
  validatePaymentOrderId,
  retryOnlinePayment
);
paymentRoutes.post(
  '/orders/:orderId/online/confirm',
  validatePaymentOrderId,
  confirmOnlinePayment
);
