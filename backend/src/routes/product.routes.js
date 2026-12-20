import { Router } from 'express';
import {
  archiveProduct,
  createProduct,
  getAdminProduct,
  getProduct,
  getProductSitemapData,
  listAdminProducts,
  listProducts,
  updateProduct
} from '../controllers/product.controller.js';
import {
  createProductImage,
  deleteProductImage,
  reorderProductImages,
  updateProductImage,
  updateProductVariantImage
} from '../controllers/product-image.controller.js';
import { authenticate, requireRole } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import {
  createProductSchema,
  updateProductSchema,
  validateProductAdminQuery,
  validateProductId,
  validateProductIdentifier,
  validateProductSearch
} from '../products/product.schemas.js';
import {
  createProductImageSchema,
  reorderProductImagesSchema,
  updateProductImageSchema,
  updateProductVariantImageSchema,
  validateProductImageId,
  validateProductVariantId
} from '../products/product-image.schemas.js';
import { HttpError } from '../utils/http-error.js';

export const productRoutes = Router();

function authorizeHiddenProductSearch(request, response, next) {
  if (!request.productQuery.includeHidden) {
    next();
    return;
  }

  authenticate(request, response, error => {
    if (error) {
      next(error);
      return;
    }
    requireRole('ADMIN')(request, response, next);
  });
}

productRoutes.get('/', validateProductSearch, authorizeHiddenProductSearch, listProducts);
productRoutes.get('/sitemap', validateProductAdminQuery, getProductSitemapData);
productRoutes.get('/admin', authenticate, requireRole('ADMIN'), validateProductAdminQuery, listAdminProducts);
productRoutes.get('/admin/:id', authenticate, requireRole('ADMIN'), validateProductId, getAdminProduct);
productRoutes.put(
  '/:id/images/order',
  authenticate,
  requireRole('ADMIN'),
  validateProductId,
  validateBody(reorderProductImagesSchema),
  reorderProductImages
);
productRoutes.post(
  '/:id/images',
  authenticate,
  requireRole('ADMIN'),
  validateProductId,
  validateBody(createProductImageSchema),
  createProductImage
);
productRoutes.patch(
  '/:id/images/:imageId',
  authenticate,
  requireRole('ADMIN'),
  validateProductId,
  validateProductImageId,
  validateBody(updateProductImageSchema),
  updateProductImage
);
productRoutes.delete(
  '/:id/images/:imageId',
  authenticate,
  requireRole('ADMIN'),
  validateProductId,
  validateProductImageId,
  deleteProductImage
);
productRoutes.patch(
  '/:id/variants/:variantId/image',
  authenticate,
  requireRole('ADMIN'),
  validateProductId,
  validateProductVariantId,
  validateBody(updateProductVariantImageSchema),
  updateProductVariantImage
);
productRoutes.post('/', authenticate, requireRole('ADMIN'), validateBody(createProductSchema), createProduct);
productRoutes.put('/:id', authenticate, requireRole('ADMIN'), validateProductId, validateBody(updateProductSchema), updateProduct);
productRoutes.patch('/:id', authenticate, requireRole('ADMIN'), validateProductId, validateBody(updateProductSchema), updateProduct);
productRoutes.delete('/:id', authenticate, requireRole('ADMIN'), validateProductId, archiveProduct);
productRoutes.get('/:slug', validateProductIdentifier, getProduct);

productRoutes.use((error, _request, response, next) => {
  if (error instanceof HttpError) {
    next(error);
    return;
  }

  console.error('Product API request failed:', error);
  response.status(500).json({ error: 'Unable to process product request' });
});
