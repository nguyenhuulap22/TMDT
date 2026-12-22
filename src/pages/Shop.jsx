import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import CategoryProductGroups, { BlindBoxSeriesCard } from '../components/CategoryProductGroups';
import { ProductCard } from '../components/common';
import { productService } from '../services/productService';
import { blindBoxService } from '../services/blindBoxService';
import { getCategoryDisplayName, getCategoryImage } from '../data/categoryIcons';

const blindBoxCategoryImage = '/images/categories/blind-box.png';
const sortMap = { popular: 'newest', low: 'price_asc', high: 'price_desc', new: 'newest' };

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = React.useState(params.get('q') || '');
  const [searchDraft, setSearchDraft] = React.useState(params.get('q') || '');
  const [sort, setSort] = React.useState('popular');
  const [maxPrice, setMaxPrice] = React.useState('1000000');
  const [products, setProducts] = React.useState([]);
  const [suggestions, setSuggestions] = React.useState([]);
  const [productCount, setProductCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pages, setPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [blindBoxesLoading, setBlindBoxesLoading] = React.useState(true);
  const [collections, setCollections] = React.useState([]);
  const [categories, setCategories] = React.useState([]);
  const [error, setError] = React.useState('');
  const [blindBoxError, setBlindBoxError] = React.useState('');
  const category = params.get('category') || '';
  const categoryId = params.get('category_id') || '';
  const groupedView = !category && !categoryId && !query.trim() && maxPrice === '1000000';

  React.useEffect(() => {
    const urlQuery = params.get('q') || '';
    setQuery(urlQuery);
    setSearchDraft(urlQuery);
    setPage(1);
  }, [params]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(searchDraft);
      setPage(1);
      const next = new URLSearchParams(params);
      if (searchDraft.trim()) next.set('q', searchDraft.trim());
      else next.delete('q');
      const current = params.toString();
      const updated = next.toString();
      if (current !== updated) setParams(next, { replace: true });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchDraft, params, setParams]);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    const categoryFilters = category === 'blind-box'
      ? {}
      : categoryId ? { categoryId: categoryId } : { category };
    Promise.all([
      productService.listCatalog({
        ...categoryFilters,
        q: query.trim() || undefined,
        maxPrice: Number(maxPrice) < 1000000 ? maxPrice : undefined,
        sort: sortMap[sort] || 'newest',
        page,
        limit: 12
      }),
      productService.mainCategories({ includeHidden: false })
    ])
      .then(([result, categoryResult]) => {
        if (active) {
          setProducts(result.data);
          setSuggestions(result.suggestions || []);
          setProductCount(result.total || 0);
          setPages(result.totalPages || 1);
          setCategories(categoryResult.data || []);
          setError('');
        }
      })
      .catch(loadError => {
        if (active) setError(loadError.message || 'Không thể tải sản phẩm. Vui lòng thử lại.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [category, categoryId, maxPrice, page, query, sort]);

  React.useEffect(() => {
    let active = true;
    setBlindBoxesLoading(true);
    blindBoxService.listAllPublicBackend()
      .then(result => {
        if (active) {
          setCollections(result.data);
          setBlindBoxError('');
        }
      })
      .catch(loadError => {
        if (active) setBlindBoxError(loadError.message || 'Không thể tải bộ sưu tập Blind Box. Vui lòng thử lại.');
      })
      .finally(() => { if (active) setBlindBoxesLoading(false); });
    return () => { active = false; };
  }, []);

  const list = products;

  const setCategory = value => {
    const next = new URLSearchParams(params);
    if (value) next.set('category', value);
    else next.delete('category');
    next.delete('category_id');
    setParams(next);
    setPage(1);
  };
  const setAccessoryCategory = value => {
    const next = new URLSearchParams(params);
    if (category) next.set('category', category);
    if (value) next.set('category_id', value);
    else next.delete('category_id');
    setParams(next);
    setPage(1);
  };

  const rootCategories = categories.filter(item => !item.parentId);
  const selectedCategory = categories.find(item => item.id === category || item.slug === category);
  const viewingBlindBox = category === 'blind-box'
    || getCategoryImage(selectedCategory) === blindBoxCategoryImage;
  const subcategoryOptions = selectedCategory
    ? categories.filter(item => item.parentId === selectedCategory.id)
    : [];
  const visibleError = viewingBlindBox ? blindBoxError : error;
  const visibleLoading = viewingBlindBox ? blindBoxesLoading : loading;
  const isPublicCategory = !category || category === 'blind-box'
    || categories.some(item => item.id === category || item.slug === category);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleCollections = collections
    .filter(collection => {
      const matchesCategory = viewingBlindBox
        || !selectedCategory
        || String(collection.category?.id || '') === selectedCategory.id
        || collection.category?.slug === selectedCategory.slug;
      const matchesQuery = !normalizedQuery
        || collection.name.toLowerCase().includes(normalizedQuery)
        || collection.slug?.toLowerCase().includes(normalizedQuery);
      const matchesPrice = maxPrice === '1000000'
        || collection.randomPrice <= Number(maxPrice);
      return matchesCategory && matchesQuery && matchesPrice;
    })
    .sort((left, right) => sort === 'low'
      ? left.randomPrice - right.randomPrice
      : sort === 'high'
        ? right.randomPrice - left.randomPrice
        : 0);
  const productResultsCount = query && !products.length && suggestions.length
    ? suggestions.length
    : productCount;
  const displayedProductCount = viewingBlindBox
    ? visibleCollections.length
    : groupedView
      ? productCount + collections.length
      : !category && !categoryId
        ? productResultsCount + visibleCollections.length
        : productResultsCount;

  return (
    <main className="container py-10">
      <div className="text-xs text-[#948895]">Trang chủ / Cửa hàng</div>
      <div className="flex flex-wrap justify-between gap-5 items-end mt-5">
        <div>
          <p className="text-[10px] uppercase tracking-[.22em] text-[#bd789e] font-bold">Find your favorite</p>
          <h1 className="heading text-4xl md:text-5xl font-bold mt-2">Cửa hàng</h1>
          <p className="text-[#887d8c] mt-2">Một góc nhỏ dành cho những món đồ bạn thương.</p>
        </div>
        <div className="text-sm text-[#887d8c]">
          {displayedProductCount} sản phẩm
        </div>
      </div>

      <div className="grid lg:grid-cols-[220px_1fr] gap-8 mt-9">
        <aside className="shop-filter-sidebar bg-white rounded-[20px] p-5 h-fit">
          <h3 className="font-bold flex items-center gap-2"><SlidersHorizontal size={16} /> Bộ lọc</h3>
          <p className="font-semibold text-sm mt-6 mb-3">Danh mục</p>
          {rootCategories.map(item => (
            <button
              key={item.id}
              onClick={() => setCategory(item.id)}
              className={`shop-category-option${category === item.id || category === item.slug || (category === 'blind-box' && getCategoryImage(item) === blindBoxCategoryImage) ? ' is-selected' : ''}`}
            >
              <span className="shop-category-icon" aria-hidden="true">
                <img src={getCategoryImage(item)} alt="" />
              </span>
              <span className="shop-category-label">{getCategoryDisplayName(item)}</span>
            </button>
          ))}
          {subcategoryOptions.length > 0 && (
            <div className="border-t mt-3 pt-3">
              <p className="font-semibold text-xs mb-2">Danh mục con</p>
              <button
                onClick={() => setAccessoryCategory('')}
                className={`block w-full text-left py-1.5 text-xs ${!categoryId ? 'font-bold text-[#b46e94]' : 'text-[#817787]'}`}
              >
                Tất cả {getCategoryDisplayName(selectedCategory)}
              </button>
              {subcategoryOptions.map(item => (
                <button
                  key={item.id}
                  onClick={() => setAccessoryCategory(item.id)}
                  className={`block w-full text-left py-1.5 text-xs ${categoryId === item.id ? 'font-bold text-[#b46e94]' : 'text-[#817787]'}`}
                >
                  {getCategoryDisplayName(item)}
                </button>
              ))}
            </div>
          )}
          <button
            onClick={() => {
              setParams({});
              setSearchDraft('');
              setQuery('');
              setSort('popular');
              setMaxPrice('1000000');
              setPage(1);
            }}
            className="text-xs underline mt-3"
          >
            Xóa bộ lọc
          </button>
          <p className="font-semibold text-sm mt-6 mb-3">Khoảng giá</p>
          <select
            value={maxPrice}
            onChange={event => { setMaxPrice(event.target.value); setPage(1); }}
            className="w-full border rounded-xl p-2.5 text-xs outline-none"
          >
            <option value="1000000">Tất cả mức giá</option>
            <option value="200000">Dưới 200.000đ</option>
            <option value="300000">Dưới 300.000đ</option>
            <option value="500000">Dưới 500.000đ</option>
          </select>
        </aside>

        <section>
          <div className="flex flex-col sm:flex-row gap-3 justify-between mb-5">
            <label className="flex items-center gap-2 bg-white rounded-xl px-3 py-2.5 flex-1 max-w-sm">
              <Search size={16} />
              <input
                value={searchDraft}
                onChange={event => setSearchDraft(event.target.value)}
                placeholder="Tìm sản phẩm..."
                className="outline-none bg-transparent w-full text-sm"
              />
            </label>
            <select
              value={sort}
              onChange={event => { setSort(event.target.value); setPage(1); }}
              className="bg-white rounded-xl px-3 py-2.5 text-sm outline-none"
            >
              <option value="popular">Sắp xếp: Phổ biến</option>
              <option value="low">Giá tăng dần</option>
              <option value="high">Giá giảm dần</option>
              <option value="new">Mới nhất</option>
            </select>
          </div>
          {groupedView ? (
            <CategoryProductGroups
              categories={categories}
              loadingCategories={loading && !categories.length}
              categoryError={categories.length ? '' : error}
              emptyMessage="Chưa có sản phẩm trong các danh mục đang kinh doanh."
              limit={4}
              sort={sortMap[sort] || 'newest'}
            />
          ) : visibleError ? (
            <div role="alert" className="bg-white rounded-2xl p-14 text-center text-[#d96c75]">{visibleError}</div>
          ) : !isPublicCategory ? (
            <div className="bg-white rounded-2xl p-14 text-center">Danh mục này hiện không được kinh doanh hoặc không còn tồn tại.</div>
          ) : visibleLoading ? (
            <div className="bg-white rounded-2xl p-14 text-center">Đang tải sản phẩm...</div>
          ) : viewingBlindBox ? (
            visibleCollections.length ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                {visibleCollections.map(collection => (
                  <BlindBoxSeriesCard key={collection.id} collection={collection} />
                ))}
              </div>
            ) : <div className="bg-white rounded-2xl p-14 text-center">Không tìm thấy bộ sưu tập Blind Box phù hợp.</div>
          ) : (
            <div className="space-y-8">
              {list.length ? (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-8">
                  {list.map(product => <ProductCard key={product.id} product={product} />)}
                </div>
              ) : suggestions.length ? (
                <div>
                  <p className="text-sm text-[#887d8c] mb-4">Không tìm thấy kết quả chính xác. Có thể bạn đang tìm:</p>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-8">
                    {suggestions.map(product => <ProductCard key={product.id} product={product} />)}
                  </div>
                </div>
              ) : !visibleCollections.length ? (
                <div className="bg-white rounded-2xl p-14 text-center">Không tìm thấy sản phẩm phù hợp. Thử từ khóa khác nhé.</div>
              ) : null}
              {!category && !categoryId && (visibleCollections.length > 0 || blindBoxesLoading || blindBoxError) && (
                <section>
                  <h2 className="heading text-2xl font-bold mb-4">Blind Box</h2>
                  {blindBoxError ? (
                    <p role="alert" className="text-sm text-[#d96c75]">{blindBoxError}</p>
                  ) : blindBoxesLoading ? (
                    <p className="py-6 text-center text-sm text-[#897e8f]">Đang tải bộ sưu tập Blind Box...</p>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                      {visibleCollections.map(collection => (
                        <BlindBoxSeriesCard key={collection.id} collection={collection} />
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
          {!viewingBlindBox && !groupedView && pages > 1 && <div className="admin-pagination mt-6">
            <span>Trang {page} / {pages}</span>
            <div><button disabled={page <= 1} onClick={() => setPage(current => current - 1)}>Trước</button><button disabled={page >= pages} onClick={() => setPage(current => current + 1)}>Sau</button></div>
          </div>}
        </section>
      </div>
    </main>
  );
}
