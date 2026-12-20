import { Router } from 'express';
import {
  createCoupon,
  deleteCoupon,
  getPublicCoupon,
  listAdminCoupons,
  listPublicCoupons,
  updateCoupon,
  validateCoupon
} from '../controllers/coupon.controller.js';
import {
  createCouponSchema,
  updateCouponSchema,
  validateAdminCouponListQuery,
  validateCouponId,
  validateCouponSchema
} from '../coupons/coupon.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const couponRoutes = Router();

couponRoutes.get('/', listPublicCoupons);
couponRoutes.get('/admin', authenticate, requireRole('ADMIN'), validateAdminCouponListQuery, listAdminCoupons);
couponRoutes.post('/validate', authenticate, validateBody(validateCouponSchema), validateCoupon);
couponRoutes.get('/:id', validateCouponId, getPublicCoupon);
couponRoutes.post('/', authenticate, requireRole('ADMIN'), validateBody(createCouponSchema), createCoupon);
couponRoutes.patch('/:id', authenticate, requireRole('ADMIN'), validateCouponId, validateBody(updateCouponSchema), updateCoupon);
couponRoutes.delete('/:id', authenticate, requireRole('ADMIN'), validateCouponId, deleteCoupon);
