import { Router } from 'express';
import {
  createBlindboxFigure,
  createBlindboxSeries,
  deleteBlindboxFigure,
  deleteBlindboxSeries,
  getAdminBlindboxFigure,
  getAdminBlindboxSeries,
  getPublicBlindboxSeries,
  listAdminBlindboxFigures,
  listAdminBlindboxSeries,
  listPublicBlindboxFigures,
  listPublicBlindboxSeries,
  updateBlindboxFigure,
  updateBlindboxSeries,
  updateBlindboxFullSetConfiguration
} from '../controllers/blind-box.controller.js';
import {
  createBlindboxFigureSchema,
  createBlindboxSeriesSchema,
  fullSetConfigurationSchema,
  updateBlindboxFigureSchema,
  updateBlindboxSeriesSchema,
  validateAdminBlindboxQuery,
  validateBlindboxFigureId,
  validateBlindboxSeriesId,
  validatePublicBlindboxQuery
} from '../blind-boxes/blind-box.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const blindboxRoutes = Router();

blindboxRoutes.get('/', validatePublicBlindboxQuery, listPublicBlindboxSeries);
blindboxRoutes.get('/admin', authenticate, requireRole('ADMIN'), validateAdminBlindboxQuery, listAdminBlindboxSeries);
blindboxRoutes.get('/admin/:id', authenticate, requireRole('ADMIN'), validateBlindboxSeriesId, getAdminBlindboxSeries);
blindboxRoutes.get('/admin/:id/figures', authenticate, requireRole('ADMIN'), validateBlindboxSeriesId, listAdminBlindboxFigures);
blindboxRoutes.get('/admin/:id/figures/:figureId', authenticate, requireRole('ADMIN'), validateBlindboxSeriesId, validateBlindboxFigureId, getAdminBlindboxFigure);
blindboxRoutes.get('/:id/figures', validateBlindboxSeriesId, listPublicBlindboxFigures);
blindboxRoutes.get('/:id', validateBlindboxSeriesId, getPublicBlindboxSeries);
blindboxRoutes.post('/', authenticate, requireRole('ADMIN'), validateBody(createBlindboxSeriesSchema), createBlindboxSeries);
blindboxRoutes.patch('/:id', authenticate, requireRole('ADMIN'), validateBlindboxSeriesId, validateBody(updateBlindboxSeriesSchema), updateBlindboxSeries);
blindboxRoutes.put('/:id/full-set-configuration', authenticate, requireRole('ADMIN'), validateBlindboxSeriesId, validateBody(fullSetConfigurationSchema), updateBlindboxFullSetConfiguration);
blindboxRoutes.delete('/:id', authenticate, requireRole('ADMIN'), validateBlindboxSeriesId, deleteBlindboxSeries);
blindboxRoutes.post('/:id/figures', authenticate, requireRole('ADMIN'), validateBlindboxSeriesId, validateBody(createBlindboxFigureSchema), createBlindboxFigure);
blindboxRoutes.patch('/:id/figures/:figureId', authenticate, requireRole('ADMIN'), validateBlindboxSeriesId, validateBlindboxFigureId, validateBody(updateBlindboxFigureSchema), updateBlindboxFigure);
blindboxRoutes.delete('/:id/figures/:figureId', authenticate, requireRole('ADMIN'), validateBlindboxSeriesId, validateBlindboxFigureId, deleteBlindboxFigure);
