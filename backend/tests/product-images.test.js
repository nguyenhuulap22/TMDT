import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'product-image-test-secret-long-enough-for-hs256';

function makeProduct(productId) {
  return {
    productId: BigInt(productId),
    categoryId: 10n,
    productName: `Product ${productId}`,
    productCode: `P-${productId}`,
    slug: `product-${productId}`,
    description: null,
    price: '100.00',
    isCustomizable: false,
    isHidden: false,
    status: 'ACTIVE',
    category: {
      categoryId: 10n,
      categoryName: 'Mascots',
      slug: 'mascots',
      status: 'ACTIVE'
    }
  };
}

function makeProductImage(imageId, productId, overrides = {}) {
  return {
    imageId: BigInt(imageId),
    productId: BigInt(productId),
    imageUrl: `https://res.cloudinary.com/demo/products/${imageId}.png`,
    isPrimary: false,
    displayOrder: imageId,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides
  };
}

function makeVariant(variantId, productId, overrides = {}) {
  return {
    variantId: BigInt(variantId),
    productId: BigInt(productId),
    sku: `SKU-${variantId}`,
    variantName: `Variant ${variantId}`,
    colorName: null,
    colorHex: null,
    price: '100.00',
    stockQuantity: 3,
    imageUrl: null,
    status: 'ACTIVE',
    ...overrides
  };
}

function matchesImage(image, where = {}) {
  if (where.productId !== undefined && image.productId !== where.productId) return false;
  if (where.isPrimary !== undefined && image.isPrimary !== where.isPrimary) return false;
  if (where.imageId !== undefined) {
    if (typeof where.imageId === 'bigint' && image.imageId !== where.imageId) return false;
    if (where.imageId.not !== undefined && image.imageId === where.imageId.not) return false;
  }
  return true;
}

function sortImages(images, orderBy = []) {
  return [...images].sort((left, right) => {
    for (const order of orderBy) {
      for (const [field, direction] of Object.entries(order)) {
        if (left[field] === right[field]) continue;
        const comparison = left[field] < right[field] ? -1 : 1;
        return direction === 'desc' ? -comparison : comparison;
      }
    }
    return 0;
  });
}

function makeProductImagesApp({
  products = [makeProduct(1), makeProduct(2)],
  images = [],
  variants = [makeVariant(101, 1), makeVariant(201, 2)]
} = {}) {
  const storedImages = images.map(image => ({ ...image }));
  const storedVariants = variants.map(variant => ({ ...variant }));
  const users = [
    { userId: 1n, role: 'ADMIN', status: 'ACTIVE' },
    { userId: 2n, role: 'CUSTOMER', status: 'ACTIVE' }
  ];
  let nextImageId = storedImages.reduce(
    (max, image) => Math.max(max, Number(image.imageId)),
    0
  ) + 1;

  function hydrateProduct(product) {
    if (!product) return null;
    return {
      ...product,
      images: sortImages(
        storedImages.filter(image => image.productId === product.productId),
        [{ isPrimary: 'desc' }, { displayOrder: 'asc' }, { imageId: 'asc' }]
      ),
      variants: storedVariants.filter(variant => variant.productId === product.productId)
    };
  }

  const productModel = {
    async findUnique({ where }) {
      return hydrateProduct(products.find(product => product.productId === where.productId));
    },
    async findFirst({ where }) {
      const product = products.find(candidate => (
        (where.productId === undefined || candidate.productId === where.productId)
        && (where.slug === undefined || candidate.slug === where.slug)
        && (where.isHidden === undefined || candidate.isHidden === where.isHidden)
        && (where.status === undefined || candidate.status === where.status)
      ));
      return hydrateProduct(product);
    }
  };

  const productImageModel = {
    async count({ where }) {
      return storedImages.filter(image => matchesImage(image, where)).length;
    },
    async findFirst({ where, orderBy } = {}) {
      return sortImages(storedImages.filter(image => matchesImage(image, where)), orderBy)[0] ?? null;
    },
    async findMany({ where, orderBy } = {}) {
      return sortImages(storedImages.filter(image => matchesImage(image, where)), orderBy)
        .map(image => ({ ...image }));
    },
    async create({ data }) {
      const image = {
        imageId: BigInt(nextImageId++),
        ...data
      };
      storedImages.push(image);
      return { ...image };
    },
    async updateMany({ where, data }) {
      const matching = storedImages.filter(image => matchesImage(image, where));
      for (const image of matching) Object.assign(image, data);
      return { count: matching.length };
    },
    async update({ where, data }) {
      const image = storedImages.find(candidate => candidate.imageId === where.imageId);
      if (!image) throw new Error('Image not found');
      Object.assign(image, data);
      return { ...image };
    },
    async delete({ where }) {
      const index = storedImages.findIndex(image => image.imageId === where.imageId);
      if (index < 0) throw new Error('Image not found');
      return storedImages.splice(index, 1)[0];
    }
  };

  const productVariantModel = {
    async findFirst({ where }) {
      return storedVariants.find(variant => (
        variant.variantId === where.variantId
        && variant.productId === where.productId
      )) ?? null;
    },
    async update({ where, data }) {
      const variant = storedVariants.find(candidate => candidate.variantId === where.variantId);
      if (!variant) throw new Error('Variant not found');
      Object.assign(variant, data);
      return { ...variant };
    }
  };

  const prismaClient = {
    product: productModel,
    productImage: productImageModel,
    productVariant: productVariantModel,
    user: {
      async findUnique({ where }) {
        return users.find(user => user.userId === where.userId) ?? null;
      }
    },
    async $queryRaw() {
      return [];
    },
    async $transaction(operation) {
      return operation(prismaClient);
    }
  };
  const app = createApp({ prismaClient, jwtSecret });
  const tokenFor = userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' });
  return { app, tokenFor, storedImages, storedVariants };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

test('ADMIN can add, update, reorder, and delete product images while maintaining a primary image', async () => {
  const { app, tokenFor, storedImages } = makeProductImagesApp();
  const admin = auth(tokenFor(1));
  const first = await request(app)
    .post('/api/v1/products/1/images')
    .set(admin)
    .send({ imageUrl: 'https://res.cloudinary.com/demo/products/cover.png' });
  const second = await request(app)
    .post('/api/v1/products/1/images')
    .set(admin)
    .send({
      imageUrl: '/legacy/product-detail.png',
      isPrimary: false
    });

  assert.equal(first.status, 201);
  assert.equal(first.body.image.isPrimary, true);
  assert.equal(first.body.image.displayOrder, 0);
  assert.equal(second.status, 201);
  assert.equal(second.body.image.isPrimary, false);
  assert.equal(second.body.image.displayOrder, 1);

  const setSecondAsPrimary = await request(app)
    .patch(`/api/v1/products/1/images/${second.body.image.id}`)
    .set(admin)
    .send({
      imageUrl: 'https://res.cloudinary.com/demo/products/updated-detail.webp',
      isPrimary: true
    });
  assert.equal(setSecondAsPrimary.status, 200);
  assert.equal(setSecondAsPrimary.body.image.isPrimary, true);
  assert.equal(storedImages.find(image => image.imageId === BigInt(first.body.image.id)).isPrimary, false);

  const reordered = await request(app)
    .put('/api/v1/products/1/images/order')
    .set(admin)
    .send({ imageIds: [first.body.image.id, second.body.image.id] });
  assert.equal(reordered.status, 200);
  assert.deepEqual(
    reordered.body.images.map(image => image.displayOrder),
    [0, 1]
  );

  const deletedPrimary = await request(app)
    .delete(`/api/v1/products/1/images/${second.body.image.id}`)
    .set(admin);
  assert.equal(deletedPrimary.status, 200);
  assert.equal(storedImages.length, 1);
  assert.equal(storedImages[0].imageId, BigInt(first.body.image.id));
  assert.equal(storedImages[0].isPrimary, true);
});

test('validates complete image ordering and image ownership by product', async () => {
  const { app, tokenFor } = makeProductImagesApp({
    images: [
      makeProductImage(11, 1, { isPrimary: true, displayOrder: 0 }),
      makeProductImage(12, 1, { displayOrder: 1 }),
      makeProductImage(21, 2, { isPrimary: true, displayOrder: 0 })
    ]
  });
  const admin = auth(tokenFor(1));
  const partialOrder = await request(app)
    .put('/api/v1/products/1/images/order')
    .set(admin)
    .send({ imageIds: ['11'] });
  const duplicateOrder = await request(app)
    .put('/api/v1/products/1/images/order')
    .set(admin)
    .send({ imageIds: ['11', '11'] });
  const foreignImage = await request(app)
    .patch('/api/v1/products/1/images/21')
    .set(admin)
    .send({ imageUrl: 'https://res.cloudinary.com/demo/products/foreign.png' });
  const missingProduct = await request(app)
    .post('/api/v1/products/99/images')
    .set(admin)
    .send({ imageUrl: 'https://res.cloudinary.com/demo/products/missing.png' });

  assert.equal(partialOrder.status, 400);
  assert.equal(duplicateOrder.status, 400);
  assert.equal(foreignImage.status, 404);
  assert.equal(missingProduct.status, 404);
});

test('ADMIN can update a variant image only when the variant belongs to the product', async () => {
  const { app, tokenFor, storedVariants } = makeProductImagesApp();
  const admin = auth(tokenFor(1));
  const updated = await request(app)
    .patch('/api/v1/products/1/variants/101/image')
    .set(admin)
    .send({ imageUrl: 'https://res.cloudinary.com/demo/products/variant.png' });
  const cleared = await request(app)
    .patch('/api/v1/products/1/variants/101/image')
    .set(admin)
    .send({ imageUrl: null });
  const foreignVariant = await request(app)
    .patch('/api/v1/products/1/variants/201/image')
    .set(admin)
    .send({ imageUrl: 'https://res.cloudinary.com/demo/products/wrong.png' });
  const invalidUrl = await request(app)
    .patch('/api/v1/products/1/variants/101/image')
    .set(admin)
    .send({ imageUrl: 'javascript:alert(1)' });

  assert.equal(updated.status, 200);
  assert.equal(updated.body.variant.imageUrl, 'https://res.cloudinary.com/demo/products/variant.png');
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.variant.imageUrl, null);
  assert.equal(foreignVariant.status, 404);
  assert.equal(invalidUrl.status, 400);
  assert.equal(storedVariants[0].imageUrl, null);
});

test('CUSTOMER cannot manage images but can view images of public products', async () => {
  const { app, tokenFor } = makeProductImagesApp({
    images: [
      makeProductImage(11, 1, {
        imageUrl: 'https://res.cloudinary.com/demo/products/public.png',
        isPrimary: true
      })
    ],
    variants: [
      makeVariant(101, 1, {
        imageUrl: 'https://res.cloudinary.com/demo/products/variant-public.png'
      })
    ]
  });
  const customer = auth(tokenFor(2));
  const create = await request(app)
    .post('/api/v1/products/1/images')
    .set(customer)
    .send({ imageUrl: 'https://res.cloudinary.com/demo/products/private.png' });
  const update = await request(app)
    .patch('/api/v1/products/1/variants/101/image')
    .set(customer)
    .send({ imageUrl: 'https://res.cloudinary.com/demo/products/private.png' });
  const publicProduct = await request(app).get('/api/v1/products/1');
  const adminProduct = await request(app)
    .get('/api/v1/products/admin/1')
    .set(auth(tokenFor(1)));
  const unauthenticatedDelete = await request(app)
    .delete('/api/v1/products/1/images/11');

  assert.equal(create.status, 403);
  assert.equal(update.status, 403);
  assert.equal(unauthenticatedDelete.status, 401);
  assert.equal(publicProduct.status, 200);
  assert.equal(publicProduct.body.product.images[0].url, 'https://res.cloudinary.com/demo/products/public.png');
  assert.equal(publicProduct.body.product.images[0].id, undefined);
  assert.equal(publicProduct.body.product.variants[0].imageUrl, 'https://res.cloudinary.com/demo/products/variant-public.png');
  assert.equal(adminProduct.status, 200);
  assert.equal(adminProduct.body.product.images[0].id, '11');
});
