import React from 'react';
import { Link } from 'react-router-dom';
import { money, ProductCard } from './common';
import { blindBoxService } from '../services/blindBoxService';
import { productService } from '../services/productService';
import { getCategoryDisplayName, getCategoryImage } from '../data/categoryIcons';
import SafeImage from './SafeImage';

const blindBoxCategoryImage = '/images/categories/blind-box.png';
const categoryGroupImages = [
  '/images/categories/mascots.png',
  '/images/categories/dolls-plush.png',
  '/images/categories/outfits.png',
  '/images/categories/accessories.png',
  '/images/categories/custom.png',
  blindBoxCategoryImage
];

export function BlindBoxSeriesCard({ collection }) {
  const randomAvailable = collection.randomStock > 0;
  return (
    <article className="overflow-hidden rounded-[22px] bg-white soft-shadow">
      <Link to={`/blind-box/${collection.id}`} className="block relative aspect-[1.15] overflow-hidden">
        <SafeImage src={collection.boxImage} alt={`Hộp ${collection.name}`} className="w-full h-full object-cover transition-transform duration-500 hover:scale-[1.04]" />
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold text-[#44364d]">Blind Box · sealed</span>
      </Link>
      <div className="p-4">
        <Link to={`/blind-box/${collection.id}`} className="heading text-xl font-bold hover:text-[#b46e94]">{collection.name}</Link>
        <p className="mt-2 text-xs leading-5 text-[#897e8f]">{collection.subtitle}</p>
        <div className="mt-3 flex flex-wrap gap-2 text-[10px] text-[#817787]">
          <span className="rounded-full bg-[#faf6f8] px-2.5 py-1">
            Full Set gồm {collection.regularFigureCount || '—'} Figure
          </span>
          <span className="rounded-full bg-[#faf6f8] px-2.5 py-1">Tỷ lệ Secret {collection.secretRate}%</span>
        </div>
        <div className="mt-4 flex items-end justify-between gap-2">
          <div>
            <b className="text-lg">{money(collection.randomPrice)}</b>
            <p className={`mt-1 text-xs ${randomAvailable ? 'text-[#78a589]' : 'text-[#d96c75]'}`}>
              {randomAvailable ? `Random còn ${collection.randomStock} hộp` : 'Random Box tạm hết hàng'}
            </p>
            <p className="mt-1 text-[10px] text-[#897e8f]">
              Full Set {money(collection.fullSetPrice)} · tồn Figure xác nhận tại Checkout
            </p>
          </div>
          <Link to={`/blind-box/${collection.id}`} className="rounded-xl bg-[#44364d] px-4 py-2.5 text-xs font-semibold text-white">Khám phá</Link>
        </div>
      </div>
    </article>
  );
}

export default function CategoryProductGroups({
  categories = [],
  loadingCategories = false,
  categoryError = '',
  emptyMessage = '',
  limit = 4,
  sort = 'newest'
}) {
  const [groups, setGroups] = React.useState([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let active = true;
    if (loadingCategories || !categories.length) {
      setGroups([]);
      setLoading(false);
      setError('');
      return () => { active = false; };
    }

    const categoryGroups = categoryGroupImages
      .map(image => {
        const category = categories.find(item => !item.parentId && getCategoryImage(item) === image);
        return category ? {
          category,
          image,
          title: getCategoryDisplayName(category)
        } : null;
      })
      .filter(Boolean);

    if (!categoryGroups.length) {
      setGroups([]);
      setLoading(false);
      setError('');
      return () => { active = false; };
    }

    setLoading(true);
    setError('');
    Promise.all(categoryGroups.map(async group => {
      const result = group.image === blindBoxCategoryImage
        ? await blindBoxService.listPublicBackend({
          categoryId: group.category.id,
          page: 1,
          limit
        })
        : await productService.listCatalog({
          categoryId: group.category.id,
          sort,
          page: 1,
          limit
        });
      return { ...group, products: result.data || [] };
    }))
      .then(results => {
        if (active) setGroups(results.filter(group => group.products.length > 0));
      })
      .catch(loadError => {
        if (active) setError(loadError.message || 'Không thể tải sản phẩm theo danh mục.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [categories, limit, loadingCategories, sort]);

  if (categoryError && !categories.length) {
    return <p role="alert" className="text-sm text-[#d96c75]">{categoryError}</p>;
  }
  if (loadingCategories) {
    return <p className="py-8 text-center text-sm text-[#897e8f]">Đang tải danh mục...</p>;
  }
  if (error) {
    return <p role="alert" className="text-sm text-[#d96c75]">{error}</p>;
  }
  if (loading) {
    return <p className="py-8 text-center text-sm text-[#897e8f]">Đang tải sản phẩm theo danh mục...</p>;
  }
  if (!groups.length) {
    return emptyMessage
      ? <p className="py-8 text-center text-sm text-[#897e8f]">{emptyMessage}</p>
      : null;
  }

  return (
    <div className="category-product-groups">
      {groups.map(group => (
        <section key={group.category.id} className="category-product-group">
          <div className="category-product-group-heading">
            <div className="category-product-group-title">
              <img src={group.image} alt="" />
              <h2 className="heading">{group.title}</h2>
            </div>
            <Link
              to={`/shop?category=${encodeURIComponent(group.category.id)}`}
              className="category-product-group-all"
            >
              Xem tất cả
            </Link>
          </div>
          {group.image === blindBoxCategoryImage ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {group.products.map(collection => (
                <BlindBoxSeriesCard key={collection.id} collection={collection} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-8">
              {group.products.map(product => <ProductCard key={product.id} product={product} />)}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
