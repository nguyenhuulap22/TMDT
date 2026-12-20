import { Router } from 'express';
import {
  addFavorite,
  listFavorites,
  removeFavorite
} from '../controllers/favorite.controller.js';
import {
  addFavoriteSchema,
  validateFavoriteListQuery,
  validateFavoriteProductId
} from '../favorites/favorite.schemas.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const favoriteRoutes = Router();

favoriteRoutes.use(authenticate);
favoriteRoutes.get('/', validateFavoriteListQuery, listFavorites);
favoriteRoutes.post('/', validateBody(addFavoriteSchema), addFavorite);
favoriteRoutes.delete('/:productId', validateFavoriteProductId, removeFavorite);
