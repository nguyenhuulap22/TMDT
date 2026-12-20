import { Router } from 'express';
import {
  getDashboardOverview,
  getDashboardTrends
} from '../controllers/dashboard.controller.js';
import { validateDashboardTrendQuery } from '../dashboard/dashboard.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';

export const dashboardRoutes = Router();

dashboardRoutes.use(authenticate, requireRole('ADMIN'));
dashboardRoutes.get('/overview', getDashboardOverview);
dashboardRoutes.get('/trends', validateDashboardTrendQuery, getDashboardTrends);
