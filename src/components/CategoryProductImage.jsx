import React from 'react';
import SafeImage from './SafeImage';

export function isCompactProductCategory(categorySlug = '', categoryName = '') {
  const category = `${categorySlug} ${categoryName}`.toLowerCase();
  return /(^|[-_\s])(outfits|accessories|trang phục|phụ kiện)([-_\s]|$)/i.test(category)
    || /demo-(outfits|accessories)/i.test(category);
}

export default function CategoryProductImage({
  src,
  alt,
  product,
  categorySlug,
  categoryName,
  className = '',
  ...imageProps
}) {
  const slug = categorySlug || product?.categorySlug || '';
  const name = categoryName || product?.categoryName || '';
  const compact = isCompactProductCategory(slug, name);
  let resolvedSrc = src || product?.image_url || product?.image || '';
  const productName = `${product?.name || product?.productName || alt || ''}`.trim();
  if (!resolvedSrc && /fan day hoodie/i.test(productName)) {
    resolvedSrc = '/images/products/fan-day-hoodie.jpg';
  }

  return (
    <SafeImage
      {...imageProps}
      src={resolvedSrc}
      alt={alt}
      className={[
        compact ? 'w-[65%] h-[65%] object-contain object-center' : 'w-full h-full object-cover',
        className
      ].filter(Boolean).join(' ')}
    />
  );
}
