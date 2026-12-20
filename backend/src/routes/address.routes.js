import { Router } from 'express';
import {
  createAddress,
  deleteAddress,
  listAddresses,
  setDefaultAddress,
  updateAddress
} from '../controllers/address.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import {
  createAddressSchema,
  updateAddressSchema,
  validateAddressId
} from '../addresses/address.schemas.js';
import { HttpError } from '../utils/http-error.js';

export const addressRoutes = Router();

addressRoutes.use(authenticate);
addressRoutes.get('/', listAddresses);
addressRoutes.post('/', validateBody(createAddressSchema), createAddress);
addressRoutes.patch('/:id', validateAddressId, validateBody(updateAddressSchema), updateAddress);
addressRoutes.delete('/:id', validateAddressId, deleteAddress);
addressRoutes.patch('/:id/default', validateAddressId, setDefaultAddress);

addressRoutes.use((error, _request, response, next) => {
  if (error instanceof HttpError) {
    next(error);
    return;
  }

  console.error('Address API request failed:', error);
  response.status(500).json({ error: 'Unable to process address request' });
});
