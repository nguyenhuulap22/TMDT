import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { env } from '../src/config/env.js';
import { createCategorySchema } from '../src/categories/category.schemas.js';
import { createProductSchema } from '../src/products/product.schemas.js';
import { createProductVariantSchema } from '../src/products/product-variant.schemas.js';

const prisma = new PrismaClient();
const confirmationFlag = '--confirm-development-db';
const now = new Date();

const categories = [
  {
    categoryName: 'Demo Mascots',
    slug: 'demo-mascots',
    description: 'DEMO DATA: Mascot collection for IDOLMATE catalog testing.',
    displayOrder: 10,
    isSystem: false,
    status: 'ACTIVE'
  },
  {
    categoryName: 'Demo Dolls & Plush',
    slug: 'demo-dolls-plush',
    description: 'DEMO DATA: Doll and plush collection for IDOLMATE catalog testing.',
    displayOrder: 20,
    isSystem: false,
    status: 'ACTIVE'
  },
  {
    categoryName: 'Demo Outfits',
    slug: 'demo-outfits',
    description: 'DEMO DATA: Outfit collection for IDOLMATE catalog testing.',
    displayOrder: 30,
    isSystem: false,
    status: 'ACTIVE'
  },
  {
    categoryName: 'Demo Accessories',
    slug: 'demo-accessories',
    description: 'DEMO DATA: Accessory collection for IDOLMATE catalog testing.',
    displayOrder: 40,
    isSystem: false,
    status: 'ACTIVE'
  },
  {
    categoryName: 'Demo Custom',
    slug: 'demo-custom',
    description: 'DEMO DATA: Custom product category reserved for future catalog demos.',
    displayOrder: 50,
    isSystem: false,
    status: 'ACTIVE'
  },
  {
    categoryName: 'Demo Blind Box',
    slug: 'demo-blind-box',
    description: 'DEMO DATA: Category reserved for a separate Blind Box seed.',
    displayOrder: 60,
    isSystem: false,
    status: 'ACTIVE'
  }
].map(category => createCategorySchema.parse(category));

const products = [
  {
    categorySlug: 'demo-mascots',
    productCode: 'IDM-DEMO-MSC-001',
    productName: 'Mochi Bunny Mascot',
    slug: 'demo-mochi-bunny-mascot',
    description: 'DEMO DATA: A soft pastel mascot for catalog and stock testing.',
    price: '259000.00'
  },
  {
    categorySlug: 'demo-mascots',
    productCode: 'IDM-DEMO-MSC-002',
    productName: 'Cloud Cat Mascot',
    slug: 'demo-cloud-cat-mascot',
    description: 'DEMO DATA: A small cat mascot for catalog and stock testing.',
    price: '239000.00'
  },
  {
    categorySlug: 'demo-dolls-plush',
    productCode: 'IDM-DEMO-DOL-001',
    productName: 'Luna Star Plush',
    slug: 'demo-luna-star-plush',
    description: 'DEMO DATA: A star-themed plush for catalog and stock testing.',
    price: '189000.00'
  },
  {
    categorySlug: 'demo-dolls-plush',
    productCode: 'IDM-DEMO-DOL-002',
    productName: 'Pocket Bear Doll',
    slug: 'demo-pocket-bear-doll',
    description: 'DEMO DATA: A pocket-sized bear doll for catalog testing.',
    price: '199000.00'
  },
  {
    categorySlug: 'demo-outfits',
    productCode: 'IDM-DEMO-OFT-001',
    productName: 'Fan Day Hoodie',
    slug: 'demo-fan-day-hoodie',
    description: 'DEMO DATA: A casual hoodie for product variant testing.',
    price: '169000.00'
  },
  {
    categorySlug: 'demo-outfits',
    productCode: 'IDM-DEMO-OFT-002',
    productName: 'Pastel Varsity Jacket',
    slug: 'demo-pastel-varsity-jacket',
    description: 'DEMO DATA: A pastel jacket for product variant testing.',
    price: '189000.00'
  },
  {
    categorySlug: 'demo-accessories',
    productCode: 'IDM-DEMO-ACC-001',
    productName: 'Ribbon Hair Clip Set',
    slug: 'demo-ribbon-hair-clip-set',
    description: 'DEMO DATA: A ribbon accessory set for catalog testing.',
    price: '49000.00'
  },
  {
    categorySlug: 'demo-accessories',
    productCode: 'IDM-DEMO-ACC-002',
    productName: 'Starlight Tote Bag',
    slug: 'demo-starlight-tote-bag',
    description: 'DEMO DATA: A tote accessory for catalog testing.',
    price: '89000.00'
  }
].map(product => {
  const parsed = createProductSchema.parse({
    categoryId: '1',
    productCode: product.productCode,
    productName: product.productName,
    slug: product.slug,
    description: product.description,
    price: product.price,
    isCustomizable: false,
    isHidden: false,
    status: 'ACTIVE'
  });
  const { categoryId: _categoryId, ...fields } = parsed;
  return { ...product, fields };
});

const variantOptions = [
  { code: 'CRM', name: 'Cream', colorName: 'Cream', colorHex: '#F5E6CC' },
  { code: 'LIL', name: 'Lilac', colorName: 'Lilac', colorHex: '#C8B6E2' }
];

const variants = products.flatMap(product => variantOptions.map((option, index) => {
  const variant = createProductVariantSchema.parse({
    sku: `${product.productCode}-${option.code}`,
    variantName: option.name,
    colorName: option.colorName,
    colorHex: option.colorHex,
    price: null,
    stockQuantity: 8 + index * 4,
    imageUrl: null,
    status: 'ACTIVE'
  });
  return { productCode: product.productCode, fields: variant };
}));

function normalized(field, value) {
  if (value === null || value === undefined) return null;
  if (field === 'price') {
    const [whole, fraction = ''] = String(value).split('.');
    return `${whole}.${(fraction + '00').slice(0, 2)}`;
  }
  if (typeof value === 'object' && typeof value.toString === 'function') {
    return value.toString();
  }
  return value;
}

function assertMatches(table, key, record, expected, fields) {
  for (const field of fields) {
    if (normalized(field, record[field]) !== normalized(field, expected[field])) {
      throw new Error(`Seed conflict: ${table} ${key} differs at ${field}.`);
    }
  }
}

function conflict(table, key) {
  throw new Error(`Seed conflict: ${table} key ${key} is already owned by different data.`);
}

async function getOrCreateCategory(transaction, expected) {
  const bySlug = await transaction.category.findUnique({ where: { slug: expected.slug } });
  const byName = await transaction.category.findFirst({
    where: { categoryName: expected.categoryName }
  });

  if (bySlug && byName && bySlug.categoryId !== byName.categoryId) {
    conflict('Category', expected.slug);
  }

  const existing = bySlug || byName;
  if (existing) {
    assertMatches('Category', expected.slug, existing, expected, [
      'categoryName',
      'slug',
      'description',
      'imageUrl',
      'displayOrder',
      'isSystem',
      'status',
      'parentCategoryId'
    ]);
    return { record: existing, created: false };
  }

  const record = await transaction.category.create({
    data: { ...expected, createdAt: now, updatedAt: now }
  });
  return { record, created: true };
}

async function getOrCreateProduct(transaction, expected, categoryId) {
  const [byCode, bySlug, byName] = await Promise.all([
    transaction.product.findUnique({ where: { productCode: expected.productCode } }),
    transaction.product.findUnique({ where: { slug: expected.slug } }),
    transaction.product.findFirst({ where: { productName: expected.productName } })
  ]);
  const records = [byCode, bySlug, byName].filter(Boolean);
  const ids = new Set(records.map(record => record.productId.toString()));
  if (ids.size > 1) conflict('Product', expected.productCode);

  const existing = records[0];
  const expectedFields = { ...expected.fields, categoryId };
  if (existing) {
    assertMatches('Product', expected.productCode, existing, expectedFields, [
      'categoryId',
      'productCode',
      'productName',
      'slug',
      'description',
      'price',
      'isCustomizable',
      'isHidden',
      'status'
    ]);
    return { record: existing, created: false };
  }

  const record = await transaction.product.create({
    data: {
      ...expectedFields,
      createdAt: now,
      updatedAt: now
    }
  });
  return { record, created: true };
}

async function getOrCreateVariant(transaction, expected, productId) {
  const [bySku, byProductAndName] = await Promise.all([
    transaction.productVariant.findUnique({ where: { sku: expected.fields.sku } }),
    transaction.productVariant.findUnique({
      where: {
        productId_variantName: {
          productId,
          variantName: expected.fields.variantName
        }
      }
    })
  ]);
  if (
    bySku
    && byProductAndName
    && bySku.variantId !== byProductAndName.variantId
  ) {
    conflict('ProductVariant', expected.fields.sku);
  }

  const existing = bySku || byProductAndName;
  const expectedFields = { ...expected.fields, productId };
  if (existing) {
    assertMatches('ProductVariant', expected.fields.sku, existing, expectedFields, [
      'productId',
      'sku',
      'variantName',
      'colorName',
      'colorHex',
      'price',
      'stockQuantity',
      'imageUrl',
      'status'
    ]);
    return { created: false };
  }

  await transaction.productVariant.create({
    data: {
      ...expectedFields,
      createdAt: now,
      updatedAt: now
    }
  });
  return { created: true };
}

async function countCatalog(transaction) {
  const [categoriesCount, productsCount, variantsCount, imagesCount, accessoriesCount] =
    await Promise.all([
      transaction.category.count(),
      transaction.product.count(),
      transaction.productVariant.count(),
      transaction.productImage.count(),
      transaction.productMascotAccessory.count()
    ]);

  return {
    categories: categoriesCount,
    products: productsCount,
    productVariants: variantsCount,
    productImages: imagesCount,
    productMascotAccessories: accessoriesCount
  };
}

async function seedCatalog() {
  if (env.NODE_ENV !== 'development') {
    throw new Error('Refusing to seed: Backend NODE_ENV is not development.');
  }
  if (!process.argv.includes(confirmationFlag)) {
    throw new Error(`Refusing to seed: pass ${confirmationFlag} after confirming the target database.`);
  }

  const [database] = await prisma.$queryRaw`SELECT DATABASE() AS databaseName`;
  const databaseName = String(database?.databaseName || '');
  if (
    !databaseName
    || /(^|[_-])(test|staging|prod|production)([_-]|$)/i.test(databaseName)
  ) {
    throw new Error('Refusing to seed: database name is empty or marked as test, staging, or production.');
  }

  const before = await countCatalog(prisma);
  const created = await prisma.$transaction(async transaction => {
    const result = {
      categories: 0,
      products: 0,
      productVariants: 0
    };
    const categoryIds = new Map();
    const productIds = new Map();

    for (const category of categories) {
      const { record, created: wasCreated } = await getOrCreateCategory(transaction, category);
      categoryIds.set(category.slug, record.categoryId);
      if (wasCreated) result.categories += 1;
    }

    for (const product of products) {
      const categoryId = categoryIds.get(product.categorySlug);
      if (!categoryId) conflict('Category', product.categorySlug);
      const { record, created: wasCreated } = await getOrCreateProduct(
        transaction,
        product,
        categoryId
      );
      productIds.set(product.productCode, record.productId);
      if (wasCreated) result.products += 1;
    }

    for (const variant of variants) {
      const productId = productIds.get(variant.productCode);
      if (!productId) conflict('Product', variant.productCode);
      const { created: wasCreated } = await getOrCreateVariant(
        transaction,
        variant,
        productId
      );
      if (wasCreated) result.productVariants += 1;
    }

    return result;
  });
  const after = await countCatalog(prisma);

  return { before, after, created };
}

try {
  const result = await seedCatalog();
  console.log(JSON.stringify({
    database: 'verified by explicit development confirmation; identifier redacted',
    created: result.created,
    before: result.before,
    after: result.after,
    productImages: 'skipped: no suitable product-image assets exist in the repository',
    productMascotAccessories: 'skipped: no verified accessory artwork is available'
  }, null, 2));
} catch (error) {
  const message = error.message?.startsWith('Refusing to seed:')
    || error.message?.startsWith('Seed conflict:')
    ? error.message
    : `Catalog seed failed safely (error code: ${error.code || error.name || 'unknown'}).`;
  console.error(message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
