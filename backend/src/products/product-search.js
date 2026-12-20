import { Prisma } from '@prisma/client';

const fuzzyPatternLimit = 32;
const searchFields = [
  'p.product_name',
  'p.product_code',
  'p.slug',
  'p.description',
  'c.category_name'
];
const variantSearchFields = ['sku', 'variant_name', 'color_name'];

function escapeLikeLiteral(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function likeField(field, pattern) {
  return Prisma.sql`${Prisma.raw(`${field} COLLATE utf8mb4_unicode_ci`)} LIKE ${`%${pattern}%`}`;
}

function variantLike(field, pattern) {
  return Prisma.sql`
    EXISTS (
      SELECT 1 FROM product_variants pv
      WHERE pv.product_id = p.product_id
        AND pv.status = 'ACTIVE'
        AND ${Prisma.raw(`pv.${field} COLLATE utf8mb4_unicode_ci`)} LIKE ${`%${pattern}%`}
    )
  `;
}

function parentCategoryLike(pattern) {
  return Prisma.sql`
    EXISTS (
      SELECT 1 FROM categories pc
      WHERE pc.category_id = c.parent_category_id
        AND pc.category_name COLLATE utf8mb4_unicode_ci LIKE ${`%${pattern}%`}
    )
  `;
}

function or(conditions) {
  return conditions.length ? Prisma.sql`(${Prisma.join(conditions, ' OR ')})` : Prisma.sql`0 = 1`;
}

function and(conditions) {
  return conditions.length ? Prisma.sql`(${Prisma.join(conditions, ' AND ')})` : Prisma.sql`1 = 1`;
}

function exactConditions(query) {
  return [
    ...searchFields.slice(0, 3).map(field => (
      Prisma.sql`${Prisma.raw(`${field} COLLATE utf8mb4_unicode_ci`)} = ${query}`
    )),
    Prisma.sql`c.category_name COLLATE utf8mb4_unicode_ci = ${query}`,
    ...variantSearchFields.map(field => (
      Prisma.sql`
        EXISTS (
          SELECT 1 FROM product_variants pv
          WHERE pv.product_id = p.product_id
            AND pv.status = 'ACTIVE'
            AND ${Prisma.raw(`pv.${field} COLLATE utf8mb4_unicode_ci`)} = ${query}
        )
      `
    ))
  ];
}

function partialConditions(terms) {
  return terms.flatMap(term => {
    const escaped = escapeLikeLiteral(term);
    return [
      ...searchFields.map(field => likeField(field, escaped)),
      ...variantSearchFields.map(field => variantLike(field, escaped)),
      parentCategoryLike(escaped)
    ];
  });
}

function fuzzyPatternsForToken(token) {
  const characters = Array.from(token);
  if (characters.length < 4 || characters.length > 24) return [];

  const patterns = new Set();
  const escaped = characters.map(escapeLikeLiteral);

  for (let index = 0; index < characters.length; index += 1) {
    const prefix = escaped.slice(0, index).join('');
    const suffix = escaped.slice(index + 1).join('');

    patterns.add(`${prefix}_${suffix}`);
    patterns.add(`${prefix}${suffix}`);
    patterns.add(`${prefix}_${escaped.slice(index).join('')}`);

    if (index < characters.length - 1) {
      const swapped = [...characters];
      [swapped[index], swapped[index + 1]] = [swapped[index + 1], swapped[index]];
      patterns.add(escapeLikeLiteral(swapped.join('')));
    }
  }

  return [...patterns];
}

export function getFuzzyPatterns(query) {
  const terms = [...new Set(query.match(/[\p{L}\p{N}]+/gu) ?? [])];
  return terms.flatMap(fuzzyPatternsForToken).slice(0, fuzzyPatternLimit);
}

function fuzzyConditions(patterns) {
  return patterns.flatMap(pattern => [
    ...searchFields.filter(field => field !== 'p.description').map(field => likeField(field, pattern)),
    ...variantSearchFields.map(field => variantLike(field, pattern)),
    parentCategoryLike(pattern)
  ]);
}

function baseConditions(filters, { requireStock = false } = {}) {
  const conditions = filters.includeHidden
    ? []
    : [
        Prisma.sql`p.is_hidden = FALSE`,
        Prisma.sql`p.status = 'ACTIVE'`,
        Prisma.sql`c.status = 'ACTIVE'`
      ];

  if (filters.categoryId !== undefined) {
    conditions.push(Prisma.sql`p.category_id = ${filters.categoryId}`);
  }
  if (filters.categorySlug) {
    conditions.push(Prisma.sql`c.slug = ${filters.categorySlug}`);
  }
  if (filters.minPrice !== undefined) {
    conditions.push(Prisma.sql`p.price >= CAST(${filters.minPrice} AS DECIMAL(12, 2))`);
  }
  if (filters.maxPrice !== undefined) {
    conditions.push(Prisma.sql`p.price <= CAST(${filters.maxPrice} AS DECIMAL(12, 2))`);
  }
  if (filters.customizable !== undefined) {
    conditions.push(Prisma.sql`p.is_customizable = ${filters.customizable}`);
  }

  const hasStock = Prisma.sql`
    EXISTS (
      SELECT 1 FROM product_variants stock_variant
      WHERE stock_variant.product_id = p.product_id
        AND stock_variant.status = 'ACTIVE'
        AND stock_variant.stock_quantity > 0
    )
  `;

  if (filters.customizable === true) {
    conditions.push(Prisma.sql`
      p.is_customizable = TRUE
      AND EXISTS (
        SELECT 1 FROM product_mascot_accessories pma
        WHERE pma.product_id = p.product_id AND pma.is_active = TRUE
      )
    `);
  } else if (filters.customizable === false) {
    conditions.push(Prisma.sql`p.is_customizable = FALSE`);
  }

  if (filters.inStock === true || requireStock) conditions.push(hasStock);
  if (filters.inStock === false) conditions.push(Prisma.sql`NOT ${hasStock}`);

  return and(conditions);
}

function sortSql(sort) {
  switch (sort) {
    case 'price_asc':
      return Prisma.sql`p.price ASC, p.product_id ASC`;
    case 'price_desc':
      return Prisma.sql`p.price DESC, p.product_id DESC`;
    case 'newest':
      return Prisma.sql`p.created_at DESC, p.product_id DESC`;
    case 'name_asc':
      return Prisma.sql`p.product_name ASC, p.product_id ASC`;
    default:
      return Prisma.sql`p.created_at DESC, p.product_id DESC`;
  }
}

export async function searchProducts(prisma, filters) {
  const query = filters.q;
  const base = baseConditions(filters);

  if (!query) {
    const where = {
      ...(filters.includeHidden ? {} : {
        isHidden: false,
        status: 'ACTIVE',
        category: { status: 'ACTIVE' }
      }),
      ...(filters.categoryId !== undefined ? { categoryId: filters.categoryId } : {}),
      ...(filters.categorySlug ? { category: { status: 'ACTIVE', slug: filters.categorySlug } } : {}),
      ...(filters.minPrice !== undefined ? { price: { gte: filters.minPrice } } : {}),
      ...(filters.maxPrice !== undefined
        ? { price: { ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}), lte: filters.maxPrice } }
        : {}),
      ...(filters.customizable === true
        ? { isCustomizable: true, mascotAccessory: { is: { isActive: true } } }
        : filters.customizable === false ? { isCustomizable: false } : {}),
      ...(filters.inStock === true
        ? { variants: { some: { status: 'ACTIVE', stockQuantity: { gt: 0 } } } }
        : {}),
      ...(filters.inStock === false
        ? { variants: { none: { status: 'ACTIVE', stockQuantity: { gt: 0 } } } }
        : {})
    };

    if (filters.categoryId !== undefined && filters.categorySlug) {
      where.category = {
        status: 'ACTIVE',
        slug: filters.categorySlug
      };
    }

    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        include: filters.includeHidden ? adminProductRelations : publicProductRelations,
        orderBy: orderByFor(filters.sort),
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit
      })
    ]);

    return {
      products: products.map(product => toProductResponse(
        product,
        undefined,
        { admin: filters.includeHidden }
      )),
      suggestions: [],
      total,
      page: filters.page,
      pageSize: filters.limit,
      totalPages: Math.ceil(total / filters.limit)
    };
  }

  const terms = [...new Set([
    query,
    ...(query.match(/[\p{L}\p{N}]+/gu) ?? [])
  ])].slice(0, 6);
  const exact = or(exactConditions(query));
  const partial = or(partialConditions(terms));
  const direct = or([exact, partial]);
  const patterns = getFuzzyPatterns(query);
  const fuzzy = or(fuzzyConditions(patterns));
  const from = Prisma.sql`
    FROM products p
    INNER JOIN categories c ON c.category_id = p.category_id
  `;
  const count = async condition => {
    const rows = await prisma.$queryRaw(Prisma.sql`
      SELECT COUNT(DISTINCT p.product_id) AS total
      ${from}
      WHERE ${base} AND ${condition}
    `);
    return Number(rows[0]?.total ?? 0);
  };

  const directTotal = await count(direct);
  const suggestionMode = directTotal === 0 && !filters.includeHidden;
  const requireStock = suggestionMode;
  const resultCondition = suggestionMode
    ? fuzzy
    : or([exact, partial, fuzzy]);
  const filteredBase = baseConditions(filters, { requireStock });
  const total = await countWithBase(prisma, from, filteredBase, resultCondition);
  const pageRows = await prisma.$queryRaw(Prisma.sql`
    SELECT p.product_id AS productId,
      CASE
        WHEN ${exact} THEN 0
        WHEN ${partial} THEN 1
        ELSE 2
      END AS matchRank
    ${from}
    WHERE ${filteredBase} AND ${resultCondition}
    ORDER BY matchRank ASC, ${sortSql(filters.sort)}
    LIMIT ${filters.limit}
    OFFSET ${(filters.page - 1) * filters.limit}
  `);

  const productIds = pageRows.map(row => row.productId);
  const pageProducts = productIds.length
    ? await prisma.product.findMany({
        where: {
          productId: { in: productIds },
          ...(filters.includeHidden ? {} : {
            isHidden: false,
            status: 'ACTIVE',
            category: { status: 'ACTIVE' }
          })
        },
        include: filters.includeHidden ? adminProductRelations : publicProductRelations
      })
    : [];
  const byId = new Map(pageProducts.map(product => [product.productId.toString(), product]));
  const mapped = pageRows.flatMap(row => {
    const product = byId.get(row.productId.toString());
    if (!product) return [];
    return [toProductResponse(
      product,
      ['EXACT', 'PARTIAL', 'FUZZY'][Number(row.matchRank)],
      { admin: filters.includeHidden }
    )];
  });

  const result = {
    products: suggestionMode ? [] : mapped,
    suggestions: suggestionMode ? mapped : [],
    total,
    page: filters.page,
    pageSize: filters.limit,
    totalPages: Math.ceil(total / filters.limit)
  };

  if (suggestionMode) {
    result.message = 'No exact product matches found; similar in-stock products are suggested.';
  }

  return result;
}

async function countWithBase(prisma, from, base, condition) {
  const rows = await prisma.$queryRaw(Prisma.sql`
    SELECT COUNT(DISTINCT p.product_id) AS total
    ${from}
    WHERE ${base} AND ${condition}
  `);
  return Number(rows[0]?.total ?? 0);
}

function orderByFor(sort) {
  switch (sort) {
    case 'price_asc':
      return [{ price: 'asc' }, { productId: 'asc' }];
    case 'price_desc':
      return [{ price: 'desc' }, { productId: 'desc' }];
    case 'newest':
      return [{ createdAt: 'desc' }, { productId: 'desc' }];
    case 'name_asc':
      return [{ productName: 'asc' }, { productId: 'asc' }];
    default:
      return [{ createdAt: 'desc' }, { productId: 'desc' }];
  }
}

const variantSelect = {
  variantId: true,
  sku: true,
  variantName: true,
  colorName: true,
  colorHex: true,
  price: true,
  stockQuantity: true,
  imageUrl: true
};

const productRelations = {
  category: {
    select: { categoryId: true, categoryName: true, slug: true, status: true }
  },
  images: {
    orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }, { imageId: 'asc' }],
    select: { imageId: true, imageUrl: true, isPrimary: true, displayOrder: true }
  },
  mascotAccessory: {
    select: {
      studioImageUrl: true,
      defaultPositionX: true,
      defaultPositionY: true,
      defaultScale: true,
      defaultRotation: true,
      defaultLayerOrder: true,
      isActive: true
    }
  }
};

export const publicProductRelations = {
  ...productRelations,
  variants: {
    where: { status: 'ACTIVE' },
    orderBy: { variantId: 'asc' },
    select: variantSelect
  }
};

export const adminProductRelations = {
  ...productRelations,
  variants: {
    orderBy: { variantId: 'asc' },
    select: { ...variantSelect, status: true }
  }
};

function toProductResponse(product, matchType, { admin = false } = {}) {
  const allVariants = product.variants ?? [];
  const variants = admin
    ? allVariants.filter(variant => variant.status === 'ACTIVE')
    : allVariants;
  const images = product.images ?? [];
  const stockQuantity = variants.reduce((total, variant) => (
    total + Math.max(variant.stockQuantity, 0)
  ), 0);
  const availablePrices = variants.map(variant => Number(variant.price ?? product.price));
  const effectivePrices = availablePrices.length ? availablePrices : [Number(product.price)];
  const keywords = [...new Set([
    product.productName,
    product.productCode,
    product.category.categoryName,
    ...variants.flatMap(variant => [variant.variantName, variant.colorName].filter(Boolean))
  ])];
  const canonicalPath = `/product/${encodeURIComponent(product.slug)}`;
  const imageUrls = [...new Set([
    ...images.map(image => image.imageUrl),
    ...variants.map(variant => variant.imageUrl).filter(Boolean)
  ])];
  const inStock = stockQuantity > 0;
  const studioAccessory = product.mascotAccessory
    ? {
        studioImageUrl: product.mascotAccessory.studioImageUrl,
        defaultPositionX: product.mascotAccessory.defaultPositionX.toString(),
        defaultPositionY: product.mascotAccessory.defaultPositionY.toString(),
        defaultScale: product.mascotAccessory.defaultScale.toString(),
        defaultRotation: product.mascotAccessory.defaultRotation.toString(),
        defaultLayerOrder: product.mascotAccessory.defaultLayerOrder,
        isActive: product.mascotAccessory.isActive
      }
    : null;

  return {
    id: product.productId.toString(),
    categoryId: product.categoryId.toString(),
    category: {
      id: product.category.categoryId.toString(),
      name: product.category.categoryName,
      slug: product.category.slug
    },
    productCode: product.productCode,
    productName: product.productName,
    slug: product.slug,
    description: product.description,
    price: product.price.toString(),
    isCustomizable: admin
      ? product.isCustomizable
      : product.isCustomizable && Boolean(studioAccessory?.isActive),
    mascotAccessory: studioAccessory,
    availability: inStock ? 'IN_STOCK' : 'OUT_OF_STOCK',
    stockQuantity,
    images: images.map(image => ({
      ...(admin ? { id: image.imageId.toString() } : {}),
      url: image.imageUrl,
      isPrimary: image.isPrimary,
      displayOrder: image.displayOrder
    })),
    variants: allVariants.map(variant => ({
      id: variant.variantId.toString(),
      sku: variant.sku,
      name: variant.variantName,
      colorName: variant.colorName,
      colorHex: variant.colorHex,
      price: variant.price?.toString() ?? null,
      stockQuantity: variant.stockQuantity,
      imageUrl: variant.imageUrl,
      ...(admin ? { status: variant.status } : {})
    })),
    seo: {
      metaTitle: product.productName.slice(0, 70),
      metaDescription: product.description?.slice(0, 160) ?? null,
      keywords,
      canonicalPath
    },
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.productName,
      description: product.description ?? undefined,
      image: imageUrls.length ? imageUrls : undefined,
      sku: variants[0]?.sku ?? product.productCode,
      mpn: product.productCode,
      category: product.category.categoryName,
      keywords: keywords.join(', '),
      offers: {
        '@type': 'AggregateOffer',
        priceCurrency: 'VND',
        lowPrice: Math.min(...effectivePrices).toFixed(2),
        highPrice: Math.max(...effectivePrices).toFixed(2),
        offerCount: Math.max(variants.length, 1),
        availability: inStock
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
        url: canonicalPath
      }
    },
    ...(matchType ? { matchType } : {}),
    ...(admin ? { status: product.status, isHidden: product.isHidden } : {})
  };
}

export { orderByFor, toProductResponse };
