import { Router } from 'express';
import {
  addCartItem,
  clearCart,
  getCart,
  removeCartItem,
  updateCartItem
} from '../controllers/cart.controller.js';
import {
  addCartItemSchema,
  updateCartItemSchema,
  validateCartItemId
} from '../cart/cart.schemas.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

export const cartRoutes = Router();

cartRoutes.use(authenticate, requireRole('CUSTOMER'));
cartRoutes.get('/', getCart);
cartRoutes.post('/items', validateBody(addCartItemSchema), addCartItem);
cartRoutes.patch('/items/:id', validateCartItemId, validateBody(updateCartItemSchema), updateCartItem);
cartRoutes.delete('/items/:id', validateCartItemId, removeCartItem);
cartRoutes.delete('/', clearCart);
