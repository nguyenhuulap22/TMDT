import 'dotenv/config';
import { access } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { hashPassword, passwordSchema, verifyPassword } from '../src/utils/password.js';

const databaseUrlVariable = 'BLINDBOX_TEST_DATABASE_URL';
const createdAt = new Date('2026-01-01T00:00:00.000Z');
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const categoryFixtures = [
  {
    categoryName: 'QA Mascots',
    slug: 'qa-idm-mascots',
    description: 'QA fixture category for commercial mascot products.',
    displayOrder: 910,
    isSystem: false,
    status: 'ACTIVE'
  },
  {
    categoryName: 'QA Apparel',
    slug: 'qa-idm-apparel',
    description: 'QA fixture category for apparel products.',
    displayOrder: 920,
    isSystem: false,
    status: 'ACTIVE'
  },
  {
    categoryName: 'QA Accessories',
    slug: 'qa-idm-accessories',
    description: 'QA fixture category for separately sold accessories.',
    displayOrder: 930,
    isSystem: false,
    status: 'ACTIVE'
  },
  {
    categoryName: 'QA Blind Box',
    slug: 'qa-idm-blind-box',
    description: 'QA fixture category for Blind Box series.',
    displayOrder: 940,
    isSystem: false,
    status: 'ACTIVE'
  },
  {
    categoryName: 'QA Inactive Category',
    slug: 'qa-idm-inactive-category',
    description: 'QA fixture category for inactive-category filtering.',
    displayOrder: 950,
    isSystem: false,
    status: 'INACTIVE'
  }
];

const productFixtures = [
  {
    key: 'mochi',
    categorySlug: 'qa-idm-mascots',
    productCode: 'QA-IDM-MSC-001',
    productName: 'QA Mochi Bunny Mascot',
    slug: 'qa-idm-mochi-bunny',
    description: 'QA commercial mascot product.',
    price: '259000.00',
    isCustomizable: false,
    isHidden: false,
    status: 'ACTIVE',
    images: [
      '/images/products/mochi-bunny-mascot.jpg',
      '/images/products/mochi-bunny-mascot-detail.jpg'
    ]
  },
  {
    key: 'hoodie',
    categorySlug: 'qa-idm-apparel',
    productCode: 'QA-IDM-APP-001',
    productName: 'QA Fan Day Hoodie',
    slug: 'qa-idm-fan-day-hoodie',
    description: 'QA apparel product with size variants.',
    price: '169000.00',
    isCustomizable: false,
    isHidden: false,
    status: 'ACTIVE',
    images: [
      '/images/products/fan-day-hoodie.jpg',
      '/images/products/pastel-varsity-jacket.jpg'
    ]
  },
  {
    key: 'ribbon',
    categorySlug: 'qa-idm-accessories',
    productCode: 'QA-IDM-ACC-001',
    productName: 'QA Ribbon Hair Clip Set',
    slug: 'qa-idm-ribbon-hair-clip',
    description: 'QA accessory sold separately and usable in Mascot Studio.',
    price: '49000.00',
    isCustomizable: false,
    isHidden: false,
    status: 'ACTIVE',
    images: ['/images/products/ribbon-hair-clip-set.jpg']
  },
  {
    key: 'plush',
    categorySlug: 'qa-idm-mascots',
    productCode: 'QA-IDM-PLU-001',
    productName: 'QA Luna Star Plush',
    slug: 'qa-idm-luna-star-plush',
    description: 'QA commercial plush with low inventory.',
    price: '189000.00',
    isCustomizable: false,
    isHidden: false,
    status: 'ACTIVE',
    images: ['/images/products/luna-star-plush.jpg']
  },
  {
    key: 'hidden',
    categorySlug: 'qa-idm-mascots',
    productCode: 'QA-IDM-MSC-099',
    productName: 'QA Hidden Mascot Product',
    slug: 'qa-idm-hidden-mascot',
    description: 'QA fixture for hidden-product filtering.',
    price: '99000.00',
    isCustomizable: false,
    isHidden: true,
    status: 'ACTIVE',
    images: ['/images/products/cloud-cat-mascot.jpg']
  },
  {
    key: 'inactive',
    categorySlug: 'qa-idm-inactive-category',
    productCode: 'QA-IDM-MSC-098',
    productName: 'QA Inactive Mascot Product',
    slug: 'qa-idm-inactive-mascot',
    description: 'QA fixture for inactive product and category filtering.',
    price: '79000.00',
    isCustomizable: false,
    isHidden: false,
    status: 'INACTIVE',
    images: ['/images/products/pocket-bear-doll.jpg']
  }
];

const variantFixtures = [
  { productKey: 'mochi', sku: 'QA-IDM-MSC-001-CRM', variantName: 'Cream', colorName: 'Cream', colorHex: '#F5E6CC', stockQuantity: 12, status: 'ACTIVE' },
  { productKey: 'mochi', sku: 'QA-IDM-MSC-001-LIL', variantName: 'Lilac', colorName: 'Lilac', colorHex: '#C8B6E2', stockQuantity: 0, status: 'ACTIVE' },
  { productKey: 'hoodie', sku: 'QA-IDM-APP-001-S', variantName: 'Small', colorName: 'Pink', colorHex: '#F2A7C6', stockQuantity: 2, status: 'ACTIVE' },
  { productKey: 'hoodie', sku: 'QA-IDM-APP-001-M', variantName: 'Medium', colorName: 'Pink', colorHex: '#F2A7C6', stockQuantity: 8, status: 'ACTIVE' },
  { productKey: 'hoodie', sku: 'QA-IDM-APP-001-L', variantName: 'Large', colorName: 'Pink', colorHex: '#F2A7C6', stockQuantity: 0, status: 'INACTIVE' },
  { productKey: 'ribbon', sku: 'QA-IDM-ACC-001-RED', variantName: 'Red', colorName: 'Red', colorHex: '#D94A54', stockQuantity: 6, status: 'ACTIVE' },
  { productKey: 'ribbon', sku: 'QA-IDM-ACC-001-BLU', variantName: 'Blue', colorName: 'Blue', colorHex: '#6094D0', stockQuantity: 0, status: 'ACTIVE' },
  { productKey: 'plush', sku: 'QA-IDM-PLU-001-STD', variantName: 'Standard', colorName: 'Yellow', colorHex: '#F3D36A', stockQuantity: 1, status: 'ACTIVE' },
  { productKey: 'hidden', sku: 'QA-IDM-MSC-099-STD', variantName: 'Standard', colorName: 'Blue', colorHex: '#759BCB', stockQuantity: 5, status: 'ACTIVE' },
  { productKey: 'inactive', sku: 'QA-IDM-MSC-098-STD', variantName: 'Standard', colorName: 'Brown', colorHex: '#9A7258', stockQuantity: 5, status: 'ACTIVE' }
];

const componentFixtures = [
  {
    key: 'body',
    componentCode: 'QA-IDM-CMP-BODY',
    componentType: 'body',
    componentName: 'QA Body',
    imageUrl: '/mascots/png-test/body.png',
    layerOrder: 1,
    displayOrder: 1
  },
  {
    key: 'ears',
    componentCode: 'QA-IDM-CMP-EARS',
    componentType: 'ears',
    componentName: 'QA Ears',
    imageUrl: '/mascots/png-test/ears.png',
    layerOrder: 2,
    displayOrder: 2
  },
  {
    key: 'eyes',
    componentCode: 'QA-IDM-CMP-EYES',
    componentType: 'eyes',
    componentName: 'QA Eyes',
    imageUrl: '/mascots/png-test/eyes.png',
    layerOrder: 3,
    displayOrder: 3
  },
  {
    key: 'mouth',
    componentCode: 'QA-IDM-CMP-MOUTH',
    componentType: 'mouth',
    componentName: 'QA Mouth',
    imageUrl: '/mascots/png-test/mouth.png',
    layerOrder: 4,
    displayOrder: 4
  }
];

const templateFixtures = [
  {
    key: 'mochi',
    templateCode: 'QA-IDM-TPL-MOCHI',
    templateName: 'QA Mochi Mascot',
    description: 'QA template for required and default mascot components.',
    previewImageUrl: '/mascots/png-test/body.png',
    rendererType: 'SVG',
    canvasWidth: 500,
    canvasHeight: 500,
    version: 1,
    status: 'ACTIVE',
    displayOrder: 910
  },
  {
    key: 'cloud',
    templateCode: 'QA-IDM-TPL-CLOUD',
    templateName: 'QA Cloud Mascot',
    description: 'QA alternate template using the same component asset set.',
    previewImageUrl: '/images/products/cloud-cat-mascot.jpg',
    rendererType: 'SVG',
    canvasWidth: 500,
    canvasHeight: 500,
    version: 1,
    status: 'ACTIVE',
    displayOrder: 920
  }
];

const sizeFixtures = [
  { sizeName: 'QA 10 cm', sizeCm: 10, basePrice: '99000.00', status: 'ACTIVE', displayOrder: 1 },
  { sizeName: 'QA 20 cm', sizeCm: 20, basePrice: '179000.00', status: 'ACTIVE', displayOrder: 2 },
  { sizeName: 'QA 30 cm', sizeCm: 30, basePrice: '259000.00', status: 'ACTIVE', displayOrder: 3 }
];

const blindboxSeriesFixtures = [
  {
    key: 'active',
    categorySlug: 'qa-idm-blind-box',
    seriesName: 'QA Starlight Friends',
    slug: 'qa-idm-starlight-friends',
    subtitle: 'QA in-stock series',
    description: 'QA fixture with six regular figures and one secret figure.',
    boxImageUrl: '/images/products/mochi-bunny-mascot.jpg',
    randomPrice: '39000.00',
    fullSetPrice: '199000.00',
    randomStock: 20,
    fullSetStock: 5,
    secretRate: '5.00',
    status: 'ACTIVE'
  },
  {
    key: 'soldOut',
    categorySlug: 'qa-idm-blind-box',
    seriesName: 'QA Sold Out Series',
    slug: 'qa-idm-sold-out-series',
    subtitle: 'QA sold-out series',
    description: 'QA fixture for random and full-set stock boundaries.',
    boxImageUrl: '/images/products/cloud-cat-mascot.jpg',
    randomPrice: '29000.00',
    fullSetPrice: '149000.00',
    randomStock: 0,
    fullSetStock: 0,
    secretRate: '0.00',
    status: 'ACTIVE'
  },
  {
    key: 'inactive',
    categorySlug: 'qa-idm-blind-box',
    seriesName: 'QA Inactive Series',
    slug: 'qa-idm-inactive-series',
    subtitle: 'QA inactive series',
    description: 'QA fixture for public visibility and admin management.',
    boxImageUrl: '/images/products/luna-star-plush.jpg',
    randomPrice: '35000.00',
    fullSetPrice: '179000.00',
    randomStock: 10,
    fullSetStock: 2,
    secretRate: '10.00',
    status: 'INACTIVE'
  }
];

const blindboxFigureFixtures = [
  ...[
    'Star Buddy',
    'Moon Buddy',
    'Cloud Buddy',
    'Berry Buddy',
    'Comet Buddy',
    'Dream Buddy'
  ].map((figureName, index) => ({
    seriesKey: 'active',
    figureName,
    description: `QA regular figure ${index + 1}.`,
    imageUrl: '/images/products/mochi-bunny-mascot.jpg',
    isSecret: false,
    selectPrice: '25000.00',
    selectStock: 20,
    status: 'ACTIVE',
    displayOrder: index
  })),
  {
    seriesKey: 'active',
    figureName: 'Starlight Secret',
    description: 'QA secret figure.',
    imageUrl: '/images/products/cloud-cat-mascot.jpg',
    isSecret: true,
    selectPrice: '25000.00',
    selectStock: 3,
    status: 'ACTIVE',
    displayOrder: 6
  },
  {
    seriesKey: 'soldOut',
    figureName: 'QA Sold Out Figure',
    description: 'QA selectable figure with zero stock.',
    imageUrl: '/images/products/luna-star-plush.jpg',
    isSecret: false,
    selectPrice: '20000.00',
    selectStock: 0,
    status: 'ACTIVE',
    displayOrder: 0
  },
  {
    seriesKey: 'inactive',
    figureName: 'QA Inactive Figure',
    description: 'QA inactive figure.',
    imageUrl: '/images/products/pocket-bear-doll.jpg',
    isSecret: false,
    selectPrice: '20000.00',
    selectStock: 4,
    status: 'INACTIVE',
    displayOrder: 0
  },
  {
    seriesKey: 'inactive',
    figureName: 'QA Hidden Figure',
    description: 'QA hidden figure.',
    imageUrl: '/images/products/ribbon-hair-clip-set.jpg',
    isSecret: true,
    selectPrice: '30000.00',
    selectStock: 1,
    status: 'HIDDEN',
    displayOrder: 1
  }
];

const couponFixtures = [
  {
    couponCode: 'QAIDM10',
    couponName: 'QA Storewide Discount',
    description: 'QA all-products percentage coupon.',
    discountType: 'percent',
    discountValue: '10.00',
    minimumOrder: '50000.00',
    maximumDiscount: '50000.00',
    scopeType: 'ALL',
    newCustomerOnly: false,
    isPublic: true,
    usageLimit: 100,
    perCustomerLimit: 1,
    usedCount: 0,
    startDate: new Date('2026-01-01T00:00:00.000Z'),
    endDate: new Date('2099-12-31T00:00:00.000Z'),
    status: 'ACTIVE'
  },
  {
    couponCode: 'QAIDMCAT',
    couponName: 'QA Mascot Category Discount',
    description: 'QA category-scoped fixed coupon.',
    discountType: 'fixed',
    discountValue: '20000.00',
    minimumOrder: '100000.00',
    maximumDiscount: null,
    scopeType: 'CATEGORY',
    newCustomerOnly: false,
    isPublic: true,
    usageLimit: 50,
    perCustomerLimit: 1,
    usedCount: 0,
    startDate: new Date('2026-01-01T00:00:00.000Z'),
    endDate: new Date('2099-12-31T00:00:00.000Z'),
    status: 'ACTIVE',
    scopeCategorySlug: 'qa-idm-mascots'
  },
  {
    couponCode: 'QAIDMNEW',
    couponName: 'QA New Customer Product Discount',
    description: 'QA product-scoped new-customer coupon.',
    discountType: 'percent',
    discountValue: '15.00',
    minimumOrder: '0.00',
    maximumDiscount: '30000.00',
    scopeType: 'PRODUCT',
    newCustomerOnly: true,
    isPublic: true,
    usageLimit: 20,
    perCustomerLimit: 1,
    usedCount: 0,
    startDate: new Date('2026-01-01T00:00:00.000Z'),
    endDate: new Date('2099-12-31T00:00:00.000Z'),
    status: 'ACTIVE',
    scopeProductKey: 'mochi'
  }
];

const customerFixtures = [
  { key: 'main', username: 'qa-idm-customer-main', email: 'qa-customer-main@example.invalid', fullName: 'QA Customer Main', status: 'ACTIVE' },
  { key: 'second', username: 'qa-idm-customer-second', email: 'qa-customer-second@example.invalid', fullName: 'QA Customer Second', status: 'ACTIVE' },
  { key: 'noAddress', username: 'qa-idm-customer-no-address', email: 'qa-customer-no-address@example.invalid', fullName: 'QA Customer No Address', status: 'ACTIVE' },
  { key: 'inactive', username: 'qa-idm-customer-inactive', email: 'qa-customer-inactive@example.invalid', fullName: 'QA Customer Inactive', status: 'INACTIVE' },
  { key: 'banned', username: 'qa-idm-customer-banned', email: 'qa-customer-banned@example.invalid', fullName: 'QA Customer Banned', status: 'BANNED' }
];

const adminFixture = {
  key: 'admin',
  username: 'qa-idm-admin',
  email: 'qa-admin@example.invalid',
  fullName: 'QA Admin',
  role: 'ADMIN',
  status: 'ACTIVE'
};

const activeCustomerKeys = ['main', 'second', 'noAddress'];

function normalize(value) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  if (value === null || value === undefined) return value;

  const stringValue = typeof value === 'object' && typeof value.toString === 'function'
    ? value.toString()
    : value;
  if (typeof stringValue === 'string' && /^-?\d+(?:\.\d+)?$/.test(stringValue)) {
    return stringValue.includes('.')
      ? stringValue.replace(/0+$/, '').replace(/\.$/, '')
      : stringValue;
  }
  return stringValue;
}

function assertExactRecord(modelName, record, expected, fields) {
  for (const field of fields) {
    if (normalize(record[field]) !== normalize(expected[field])) {
      throw new Error(`Seed conflict in ${modelName} fixture; refusing to overwrite existing data.`);
    }
  }
}

function recordIdentity(modelName, record) {
  const primaryKeyFields = {
    user: ['userId'],
    category: ['categoryId'],
    product: ['productId'],
    productImage: ['imageId'],
    productVariant: ['variantId'],
    productMascotAccessory: ['productId'],
    mascotComponent: ['componentId'],
    mascotTemplate: ['templateId'],
    mascotTemplateComponent: ['templateComponentId'],
    mascotSize: ['sizeId'],
    mascotDesign: ['designId'],
    mascotDesignComponent: ['designComponentId'],
    mascotDesignItem: ['designItemId'],
    blindboxSeries: ['seriesId'],
    blindboxFigure: ['figureId'],
    coupon: ['couponId'],
    couponCategory: ['couponId', 'categoryId'],
    couponProduct: ['couponId', 'productId'],
    cart: ['cartId']
  }[modelName];
  if (!primaryKeyFields) {
    throw new Error(`Seed conflict in ${modelName} fixture; primary key is not configured.`);
  }
  return primaryKeyFields.map(field => String(record[field])).join(':');
}

async function ensureUniqueRecord(
  transaction,
  modelName,
  lookups,
  data,
  fields,
  naturalLookups = []
) {
  const delegate = transaction[modelName];
  const candidates = (await Promise.all(
    lookups.map(where => delegate.findUnique({ where }))
  )).filter(Boolean);
  for (const where of naturalLookups) {
    const matches = await delegate.findMany({ where, take: 2 });
    if (matches.length > 1) {
      throw new Error(`Seed conflict in ${modelName} fixture; alternate key is ambiguous.`);
    }
    candidates.push(...matches);
  }
  const candidateIds = new Set(candidates.map(record => recordIdentity(modelName, record)));
  if (candidateIds.size > 1) {
    throw new Error(`Seed conflict in ${modelName} fixture; unique keys point to different records.`);
  }

  const existing = candidates[0];
  if (existing) {
    assertExactRecord(modelName, existing, data, fields);
    return { record: existing, created: false };
  }

  return {
    record: await delegate.create({ data }),
    created: true
  };
}

async function ensureNaturalRecord(
  transaction,
  modelName,
  where,
  data,
  fields,
  alternateWheres = []
) {
  const delegate = transaction[modelName];
  const candidates = await delegate.findMany({ where, take: 2 });
  if (candidates.length > 1) {
    throw new Error(`Seed conflict in ${modelName} fixture; natural key is ambiguous.`);
  }
  const matches = [...candidates];
  for (const alternateWhere of alternateWheres) {
    const alternateMatches = await delegate.findMany({ where: alternateWhere, take: 2 });
    if (alternateMatches.length > 1) {
      throw new Error(`Seed conflict in ${modelName} fixture; alternate key is ambiguous.`);
    }
    matches.push(...alternateMatches);
  }
  const matchIds = new Set(matches.map(record => recordIdentity(modelName, record)));
  if (matchIds.size > 1) {
    throw new Error(`Seed conflict in ${modelName} fixture; natural keys point to different records.`);
  }
  if (matches[0]) {
    assertExactRecord(modelName, matches[0], data, fields);
    return { record: matches[0], created: false };
  }
  return {
    record: await delegate.create({ data }),
    created: true
  };
}

function addCreatedCount(counts, modelName, created) {
  counts[modelName] = (counts[modelName] || 0) + Number(created);
}

export function validateTestDatabaseUrl(value) {
  if (!value) {
    throw new Error(`${databaseUrlVariable} is required; refusing to use DATABASE_URL.`);
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${databaseUrlVariable} is invalid; refusing database access.`);
  }

  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (
    url.protocol !== 'mysql:'
    || url.hostname !== '127.0.0.1'
    || url.port !== '3308'
    || databaseName !== 'idolmate_test'
  ) {
    throw new Error(`Refusing database access: target must be 127.0.0.1:3308/idolmate_test.`);
  }
  return value;
}

function getPassword(environmentName) {
  const result = passwordSchema.safeParse(process.env[environmentName]);
  if (!result.success) {
    throw new Error(`${environmentName} must meet the Backend password policy.`);
  }
  return result.data;
}

async function ensureUser(transaction, fixture, role, password, counts) {
  const [byEmail, byUsername] = await Promise.all([
    transaction.user.findUnique({ where: { email: fixture.email } }),
    transaction.user.findUnique({ where: { username: fixture.username } })
  ]);
  if (byEmail && byUsername && byEmail.userId !== byUsername.userId) {
    throw new Error('Seed conflict in User fixture; unique keys point to different records.');
  }

  const expected = {
    email: fixture.email,
    username: fixture.username,
    fullName: fixture.fullName,
    phone: null,
    avatarUrl: null,
    role,
    status: fixture.status,
    authVersion: 0,
    emailVerifiedAt: null,
    lastLoginAt: null,
    createdAt,
    updatedAt: createdAt
  };
  const existing = byEmail || byUsername;
  if (existing) {
    assertExactRecord('User', existing, expected, [
      'email',
      'username',
      'fullName',
      'phone',
      'avatarUrl',
      'role',
      'status',
      'authVersion',
      'emailVerifiedAt',
      'createdAt'
    ]);
    if (!await verifyPassword(password, existing.passwordHash)) {
      throw new Error('Seed conflict in User fixture password; refusing to overwrite existing data.');
    }
    return existing;
  }

  const user = await transaction.user.create({
    data: {
      ...expected,
      passwordHash: await hashPassword(password)
    }
  });
  addCreatedCount(counts, 'users', true);
  return user;
}

async function ensureAssetsExist() {
  const assetUrls = new Set([
    ...productFixtures.flatMap(product => product.images),
    ...componentFixtures.map(component => component.imageUrl),
    ...templateFixtures.map(template => template.previewImageUrl),
    ...blindboxSeriesFixtures.map(series => series.boxImageUrl),
    ...blindboxFigureFixtures.map(figure => figure.imageUrl)
  ]);

  for (const assetUrl of assetUrls) {
    if (!assetUrl.startsWith('/') || assetUrl.startsWith('//')) {
      throw new Error('QA image fixtures must be same-origin absolute paths.');
    }
    const assetPath = resolve(repositoryRoot, 'public', `.${assetUrl}`);
    try {
      await access(assetPath);
    } catch {
      throw new Error('A referenced QA image fixture is missing from public assets.');
    }
  }
}

async function ensureProductImages(transaction, productId, imageUrls, counts) {
  const existing = await transaction.productImage.findMany({
    where: { productId },
    orderBy: { displayOrder: 'asc' }
  });
  if (existing.length) {
    if (existing.length !== imageUrls.length) {
      throw new Error('Seed conflict in ProductImage fixture; refusing to overwrite existing data.');
    }
    for (const [index, image] of existing.entries()) {
      const expected = {
        productId,
        imageUrl: imageUrls[index],
        isPrimary: index === 0,
        displayOrder: index,
        createdAt
      };
      assertExactRecord('ProductImage', image, expected, Object.keys(expected));
    }
    return;
  }

  for (const [index, imageUrl] of imageUrls.entries()) {
    await transaction.productImage.create({
      data: {
        productId,
        imageUrl,
        isPrimary: index === 0,
        displayOrder: index,
        createdAt
      }
    });
    addCreatedCount(counts, 'productImages', true);
  }
}

async function seedBase(transaction, adminPassword, customerPassword) {
  const counts = {};
  const categories = new Map();
  const products = new Map();
  const variants = new Map();
  const components = new Map();
  const templates = new Map();
  const templateComponents = new Map();
  const sizes = new Map();
  const series = new Map();
  const users = new Map();

  users.set('admin', await ensureUser(
    transaction,
    adminFixture,
    'ADMIN',
    adminPassword,
    counts
  ));
  for (const customer of customerFixtures) {
    users.set(customer.key, await ensureUser(
      transaction,
      customer,
      'CUSTOMER',
      customerPassword,
      counts
    ));
  }

  for (const fixture of categoryFixtures) {
    const data = {
      ...fixture,
      parentCategoryId: null,
      imageUrl: null,
      createdAt,
      updatedAt: createdAt
    };
    const result = await ensureUniqueRecord(
      transaction,
      'category',
      [{ slug: fixture.slug }],
      data,
      Object.keys(data),
      [{ categoryName: fixture.categoryName }]
    );
    categories.set(fixture.slug, result.record);
    addCreatedCount(counts, 'categories', result.created);
  }

  for (const fixture of productFixtures) {
    const data = {
      categoryId: categories.get(fixture.categorySlug).categoryId,
      productCode: fixture.productCode,
      productName: fixture.productName,
      slug: fixture.slug,
      description: fixture.description,
      price: fixture.price,
      isCustomizable: fixture.isCustomizable,
      isHidden: fixture.isHidden,
      status: fixture.status,
      createdAt,
      updatedAt: createdAt
    };
    const result = await ensureUniqueRecord(
      transaction,
      'product',
      [{ productCode: fixture.productCode }, { slug: fixture.slug }],
      data,
      Object.keys(data),
      [{ productName: fixture.productName }]
    );
    products.set(fixture.key, result.record);
    addCreatedCount(counts, 'products', result.created);

    await ensureProductImages(
      transaction,
      result.record.productId,
      fixture.images,
      counts
    );
  }

  for (const fixture of variantFixtures) {
    const product = products.get(fixture.productKey);
    const data = {
      productId: product.productId,
      sku: fixture.sku,
      variantName: fixture.variantName,
      colorName: fixture.colorName,
      colorHex: fixture.colorHex,
      price: null,
      stockQuantity: fixture.stockQuantity,
      imageUrl: null,
      status: fixture.status,
      createdAt,
      updatedAt: createdAt
    };
    const result = await ensureUniqueRecord(
      transaction,
      'productVariant',
      [
        { sku: fixture.sku },
        {
          productId_variantName: {
            productId: product.productId,
            variantName: fixture.variantName
          }
        }
      ],
      data,
      Object.keys(data)
    );
    variants.set(fixture.sku, result.record);
    addCreatedCount(counts, 'productVariants', result.created);
  }

  const ribbonProduct = products.get('ribbon');
  const accessoryData = {
    productId: ribbonProduct.productId,
    studioImageUrl: '/images/products/ribbon-hair-clip-set.jpg',
    defaultPositionX: '0.00',
    defaultPositionY: '-70.00',
    defaultScale: '0.35',
    defaultRotation: '0.00',
    defaultLayerOrder: 100,
    isActive: true,
    createdAt,
    updatedAt: createdAt
  };
  const accessoryResult = await ensureUniqueRecord(
    transaction,
    'productMascotAccessory',
    [{ productId: ribbonProduct.productId }],
    accessoryData,
    Object.keys(accessoryData)
  );
  addCreatedCount(counts, 'productMascotAccessories', accessoryResult.created);

  for (const fixture of componentFixtures) {
    const data = {
      componentCode: fixture.componentCode,
      componentType: fixture.componentType,
      componentName: fixture.componentName,
      description: `QA Studio asset: ${fixture.componentType}.`,
      imageUrl: fixture.imageUrl,
      thumbnailUrl: fixture.imageUrl,
      recolorMaskUrl: null,
      supportsRecolor: false,
      defaultColor: null,
      additionalPrice: '0.00',
      layerOrder: fixture.layerOrder,
      displayOrder: fixture.displayOrder,
      status: 'ACTIVE',
      createdAt,
      updatedAt: createdAt
    };
    const result = await ensureUniqueRecord(
      transaction,
      'mascotComponent',
      [{ componentCode: fixture.componentCode }],
      data,
      Object.keys(data),
      [{ componentName: fixture.componentName }]
    );
    components.set(fixture.key, result.record);
    addCreatedCount(counts, 'mascotComponents', result.created);
  }

  for (const fixture of templateFixtures) {
    const data = {
      templateCode: fixture.templateCode,
      templateName: fixture.templateName,
      description: fixture.description,
      previewImageUrl: fixture.previewImageUrl,
      rendererType: fixture.rendererType,
      canvasWidth: fixture.canvasWidth,
      canvasHeight: fixture.canvasHeight,
      version: fixture.version,
      status: fixture.status,
      displayOrder: fixture.displayOrder,
      createdAt,
      updatedAt: createdAt
    };
    const result = await ensureUniqueRecord(
      transaction,
      'mascotTemplate',
      [{ templateCode: fixture.templateCode }],
      data,
      Object.keys(data),
      [{ templateName: fixture.templateName }]
    );
    templates.set(fixture.key, result.record);
    addCreatedCount(counts, 'mascotTemplates', result.created);

    for (const componentFixture of componentFixtures) {
      const component = components.get(componentFixture.key);
      const linkData = {
        templateId: result.record.templateId,
        componentId: component.componentId,
        isRequired: ['body', 'eyes', 'mouth'].includes(componentFixture.key),
        isDefault: true,
        positionX: '0.00',
        positionY: '0.00',
        scale: '1.00',
        rotation: '0.00',
        layerOrder: componentFixture.layerOrder,
        displayOrder: componentFixture.displayOrder,
        createdAt,
        updatedAt: createdAt
      };
      const link = await ensureUniqueRecord(
        transaction,
        'mascotTemplateComponent',
        [{
          templateId_componentId: {
            templateId: result.record.templateId,
            componentId: component.componentId
          }
        }],
        linkData,
        Object.keys(linkData),
        [{
          templateId: result.record.templateId,
          displayOrder: componentFixture.displayOrder
        }]
      );
      templateComponents.set(
        `${fixture.key}:${componentFixture.key}`,
        link.record
      );
      addCreatedCount(counts, 'mascotTemplateComponents', link.created);
    }
  }

  for (const fixture of sizeFixtures) {
    const data = {
      ...fixture,
      createdAt,
      updatedAt: createdAt
    };
    const result = await ensureUniqueRecord(
      transaction,
      'mascotSize',
      [{ sizeCm: fixture.sizeCm }],
      data,
      Object.keys(data)
    );
    sizes.set(fixture.sizeCm, result.record);
    addCreatedCount(counts, 'mascotSizes', result.created);
  }

  const designTemplate = templates.get('mochi');
  const designSize = sizes.get(20);
  const designData = {
    userId: users.get('main').userId,
    templateId: designTemplate.templateId,
    sizeId: designSize.sizeId,
    templateNameSnapshot: designTemplate.templateName,
    templateVersionSnapshot: designTemplate.version,
    designName: 'QA-IDM-Design-Reopen',
    dominantColor: '#F5E6CC',
    previewImageUrl: designTemplate.previewImageUrl,
    sizeCmSnapshot: designSize.sizeCm,
    basePrice: designSize.basePrice,
    componentsPrice: '0.00',
    accessoriesPrice: '49000.00',
    totalPrice: '228000.00',
    status: 'DRAFT',
    createdAt,
    updatedAt: createdAt
  };
  const designResult = await ensureNaturalRecord(
    transaction,
    'mascotDesign',
    { userId: designData.userId, templateId: designData.templateId, sizeId: designData.sizeId, createdAt },
    designData,
    Object.keys(designData),
    [{ userId: designData.userId, designName: designData.designName }]
  );
  const design = designResult.record;
  addCreatedCount(counts, 'mascotDesigns', designResult.created);

  for (const fixture of componentFixtures) {
    const component = components.get(fixture.key);
    const templateComponent = templateComponents.get(`mochi:${fixture.key}`);
    const componentData = {
      designId: design.designId,
      templateComponentId: templateComponent.templateComponentId,
      componentId: component.componentId,
      componentType: component.componentType,
      componentNameSnapshot: component.componentName,
      imageUrlSnapshot: component.imageUrl,
      selectedColor: null,
      positionX: templateComponent.positionX,
      positionY: templateComponent.positionY,
      scale: templateComponent.scale,
      rotation: templateComponent.rotation,
      layerOrder: templateComponent.layerOrder,
      priceSnapshot: component.additionalPrice,
      createdAt
    };
    const result = await ensureUniqueRecord(
      transaction,
      'mascotDesignComponent',
      [{
        designId_componentType: {
          designId: design.designId,
          componentType: component.componentType
        }
      }],
      componentData,
      Object.keys(componentData),
      [{
        designId: design.designId,
        createdAt,
        layerOrder: componentFixture.layerOrder
      }]
    );
    addCreatedCount(counts, 'mascotDesignComponents', result.created);
  }

  const accessoryVariant = variants.get('QA-IDM-ACC-001-RED');
  const designItemData = {
    designId: design.designId,
    variantId: accessoryVariant.variantId,
    itemNameSnapshot: 'QA Ribbon Hair Clip Set',
    imageUrlSnapshot: '/images/products/ribbon-hair-clip-set.jpg',
    positionX: '0.00',
    positionY: '-70.00',
    scale: '0.35',
    rotation: '0.00',
    layerOrder: 100,
    selectedColor: '#D94A54',
    quantity: 1,
    unitPrice: '49000.00',
    createdAt,
    updatedAt: createdAt
  };
  const designItemResult = await ensureNaturalRecord(
    transaction,
    'mascotDesignItem',
    { designId: design.designId, createdAt },
    designItemData,
    Object.keys(designItemData),
    [{ designId: design.designId, variantId: accessoryVariant.variantId }]
  );
  addCreatedCount(counts, 'mascotDesignItems', designItemResult.created);

  for (const fixture of blindboxSeriesFixtures) {
    const category = categories.get(fixture.categorySlug);
    const data = {
      categoryId: category.categoryId,
      seriesName: fixture.seriesName,
      slug: fixture.slug,
      subtitle: fixture.subtitle,
      description: fixture.description,
      boxImageUrl: fixture.boxImageUrl,
      randomPrice: fixture.randomPrice,
      fullSetPrice: fixture.fullSetPrice,
      randomStock: fixture.randomStock,
      fullSetStock: fixture.fullSetStock,
      secretRate: fixture.secretRate,
      status: fixture.status,
      createdAt,
      updatedAt: createdAt
    };
    const result = await ensureUniqueRecord(
      transaction,
      'blindboxSeries',
      [{ slug: fixture.slug }],
      data,
      Object.keys(data),
      [{ seriesName: fixture.seriesName }]
    );
    series.set(fixture.key, result.record);
    addCreatedCount(counts, 'blindboxSeries', result.created);
  }

  for (const fixture of blindboxFigureFixtures) {
    const seriesRecord = series.get(fixture.seriesKey);
    const data = {
      seriesId: seriesRecord.seriesId,
      figureName: fixture.figureName,
      description: fixture.description,
      imageUrl: fixture.imageUrl,
      isSecret: fixture.isSecret,
      selectPrice: fixture.selectPrice,
      selectStock: fixture.selectStock,
      status: fixture.status,
      displayOrder: fixture.displayOrder,
      createdAt,
      updatedAt: createdAt
    };
    const result = await ensureUniqueRecord(
      transaction,
      'blindboxFigure',
      [{
        seriesId_figureName: {
          seriesId: seriesRecord.seriesId,
          figureName: fixture.figureName
        }
      }],
      data,
      Object.keys(data),
      [{
        seriesId: seriesRecord.seriesId,
        createdAt,
        displayOrder: fixture.displayOrder
      }]
    );
    addCreatedCount(counts, 'blindboxFigures', result.created);
  }

  for (const fixture of couponFixtures) {
    const {
      scopeCategorySlug,
      scopeProductKey,
      ...couponFields
    } = fixture;
    const data = {
      ...couponFields,
      createdAt,
      updatedAt: createdAt
    };
    const result = await ensureUniqueRecord(
      transaction,
      'coupon',
      [{ couponCode: fixture.couponCode }],
      data,
      Object.keys(data),
      [{ couponName: fixture.couponName }]
    );
    addCreatedCount(counts, 'coupons', result.created);

    if (scopeCategorySlug) {
      const category = categories.get(scopeCategorySlug);
      const scope = await ensureUniqueRecord(
        transaction,
        'couponCategory',
        [{
          couponId_categoryId: {
            couponId: result.record.couponId,
            categoryId: category.categoryId
          }
        }],
        { couponId: result.record.couponId, categoryId: category.categoryId },
        ['couponId', 'categoryId'],
        [{ couponId: result.record.couponId }]
      );
      addCreatedCount(counts, 'couponCategories', scope.created);
    }

    if (scopeProductKey) {
      const product = products.get(scopeProductKey);
      const scope = await ensureUniqueRecord(
        transaction,
        'couponProduct',
        [{
          couponId_productId: {
            couponId: result.record.couponId,
            productId: product.productId
          }
        }],
        { couponId: result.record.couponId, productId: product.productId },
        ['couponId', 'productId'],
        [{ couponId: result.record.couponId }]
      );
      addCreatedCount(counts, 'couponProducts', scope.created);
    }
  }

  for (const key of activeCustomerKeys) {
    const user = users.get(key);
    const data = { userId: user.userId, createdAt, updatedAt: createdAt };
    const result = await ensureUniqueRecord(
      transaction,
      'cart',
      [{ userId: user.userId }],
      data,
      Object.keys(data)
    );
    addCreatedCount(counts, 'carts', result.created);
  }

  return counts;
}

async function runSeed() {
  const databaseUrl = validateTestDatabaseUrl(process.env[databaseUrlVariable]);
  const adminPassword = getPassword('QA_ADMIN_PASSWORD');
  const customerPassword = getPassword('QA_CUSTOMER_PASSWORD');
  await ensureAssetsExist();

  const prisma = new PrismaClient({
    datasources: { db: { url: databaseUrl } }
  });
  try {
    const [selectedDatabase] = await prisma.$queryRaw`SELECT DATABASE() AS databaseName`;
    if (selectedDatabase?.databaseName !== 'idolmate_test') {
      throw new Error('Refusing to seed: connected database is not idolmate_test.');
    }

    const counts = await prisma.$transaction(
      transaction => seedBase(transaction, adminPassword, customerPassword),
      { maxWait: 10000, timeout: 60000 }
    );
    console.log(JSON.stringify({
      database: 'idolmate_test',
      createdRecordCounts: counts,
      rerunPolicy: 'Existing exact fixtures were preserved; conflicting fixtures abort without overwrite.'
    }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  runSeed().catch(error => {
    const message = error.message?.startsWith('Refusing to seed:')
      || error.message?.startsWith('Seed conflict')
      ? error.message
      : `QA base seed failed safely (error code: ${error.code || error.name || 'unknown'}).`;
    console.error(message);
    process.exitCode = 1;
  });
}
