import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { money, ProductCard } from '../components/common';
import { productService } from '../services/productService';
import { blindBoxService } from '../services/blindBoxService';
import SafeImage from '../components/SafeImage';

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = React.useState(params.get('q') || '');
  const [sort, setSort] = React.useState('popular');
  const [maxPrice, setMaxPrice] = React.useState('1000000');
  const [stockFilter, setStockFilter] = React.useState('');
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

  React.useEffect(() => {
    setQuery(params.get('q') || '');
    setPage(1);
  }, [params]);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    const sortMap = { popular: 'newest', low: 'price_asc', high: 'price_desc', new: 'newest' };
    const categoryFilters = category === 'blind-box'
      ? {}
      : categoryId ? { categoryId: categoryId } : { category };
    Promise.all([
      productService.listCatalog({
        ...categoryFilters,
        q: query.trim() || undefined,
        maxPrice: Number(maxPrice) < 1000000 ? maxPrice : undefined,
        inStock: stockFilter === '' ? undefined : stockFilter === 'available',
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
  }, [category, categoryId, maxPrice, page, query, sort, stockFilter]);

  React.useEffect(() => {
    let active = true;
    setBlindBoxesLoading(true);
    blindBoxService.listPublicBackend()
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

  const selectedCategory = categories.find(item => item.id === category || item.slug === category);
  const rootCategories = categories.filter(item => !item.parentId);
  const subcategoryOptions = selectedCategory
    ? categories.filter(item => item.parentId === selectedCategory.id)
    : [];
  const visibleError = category === 'blind-box' ? blindBoxError : error;
  const visibleLoading = category === 'blind-box' ? blindBoxesLoading : loading;
  const isPublicCategory = !category || category === 'blind-box'
    || categories.some(item => item.id === category || item.slug === category);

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
          {category === 'blind-box'
            ? `${collections.length} sản phẩm`
            : query && !products.length && suggestions.length
              ? `${suggestions.length} gợi ý`
              : `${productCount} sản phẩm`}
        </div>
      </div>

      <div className="grid lg:grid-cols-[220px_1fr] gap-8 mt-9">
        <aside className="bg-white rounded-[20px] p-5 h-fit">
          <h3 className="font-bold flex items-center gap-2"><SlidersHorizontal size={16} /> Bộ lọc</h3>
          <p className="font-semibold text-sm mt-6 mb-3">Danh mục</p>
          {rootCategories.map(item => (
            <button
              key={item.id}
              onClick={() => setCategory(item.slug === 'blind-box' ? 'blind-box' : item.id)}
              className={`block w-full text-left py-2 text-sm ${category === item.id || category === item.slug ? 'font-bold text-[#b46e94]' : 'text-[#817787]'}`}
            >
              {item.icon}　{item.name}
            </button>
          ))}
          {subcategoryOptions.length > 0 && (
            <div className="border-t mt-3 pt-3">
              <p className="font-semibold text-xs mb-2">Danh mục con</p>
              <button
                onClick={() => setAccessoryCategory('')}
                className={`block w-full text-left py-1.5 text-xs ${!categoryId ? 'font-bold text-[#b46e94]' : 'text-[#817787]'}`}
              >
                Tất cả {selectedCategory?.name}
              </button>
              {subcategoryOptions.map(item => (
                <button
                  key={item.id}
                  onClick={() => setAccessoryCategory(item.id)}
                  className={`block w-full text-left py-1.5 text-xs ${categoryId === item.id ? 'font-bold text-[#b46e94]' : 'text-[#817787]'}`}
                >
                  {item.name}
                </button>
              ))}
            </div>
          )}
          <button onClick={() => setParams({})} className="text-xs underline mt-3">Xóa bộ lọc</button>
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
          <p className="font-semibold text-sm mt-6 mb-3">Tình trạng</p>
          <select value={stockFilter} onChange={event => { setStockFilter(event.target.value); setPage(1); }} className="w-full border rounded-xl p-2.5 text-xs outline-none">
            <option value="">Tất cả tình trạng</option>
            <option value="available">Còn hàng</option>
            <option value="unavailable">Hết hàng</option>
          </select>
        </aside>

        <section>
          <div className="flex flex-col sm:flex-row gap-3 justify-between mb-5">
            <label className="flex items-center gap-2 bg-white rounded-xl px-3 py-2.5 flex-1 max-w-sm">
              <Search size={16} />
              <input
                value={query}
                onChange={event => { setQuery(event.target.value); setPage(1); }}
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
          {visibleError ? (
            <div role="alert" className="bg-white rounded-2xl p-14 text-center text-[#d96c75]">{visibleError}</div>
          ) : !isPublicCategory ? (
            <div className="bg-white rounded-2xl p-14 text-center">Danh mục này hiện không được kinh doanh hoặc không còn tồn tại.</div>
          ) : visibleLoading ? (
            <div className="bg-white rounded-2xl p-14 text-center">Đang tải sản phẩm...</div>
          ) : category === 'blind-box' ? (
            collections.filter(item => item.name.toLowerCase().includes(query.toLowerCase())).length ? (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {collections.filter(item => item.name.toLowerCase().includes(query.toLowerCase())).map(collection => {
                  const randomAvailable = collection.randomStock > 0;
                  return (
                    <article key={collection.id} className="overflow-hidden rounded-[22px] bg-white soft-shadow">
                      <Link to={`/blind-box/${collection.id}`} className="block relative aspect-[1.15] overflow-hidden">
                        <SafeImage src={collection.boxImage} alt={`Hộp ${collection.name}`} className="w-full h-full object-cover transition-transform duration-500 hover:scale-[1.04]" />
                        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold text-[#44364d]">Blind Box · sealed</span>
                      </Link>
                      <div className="p-4">
                        <Link to={`/blind-box/${collection.id}`} className="heading text-xl font-bold hover:text-[#b46e94]">{collection.name}</Link>
                        <p className="mt-2 text-xs leading-5 text-[#897e8f]">{collection.subtitle}</p>
                        <div className="mt-3 flex flex-wrap gap-2 text-[10px] text-[#817787]">
                          <span className="rounded-full bg-[#faf6f8] px-2.5 py-1">Full Set gồm 6 Figure</span>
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
                })}
              </div>
            ) : <div className="bg-white rounded-2xl p-14 text-center">Không tìm thấy bộ sưu tập Blind Box phù hợp.</div>
          ) : list.length ? (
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
          ) : (
            <div className="bg-white rounded-2xl p-14 text-center">Không tìm thấy sản phẩm phù hợp. Thử từ khóa khác nhé.</div>
          )}
          {category !== 'blind-box' && pages > 1 && <div className="admin-pagination mt-6">
            <span>Trang {page} / {pages}</span>
            <div><button disabled={page <= 1} onClick={() => setPage(current => current - 1)}>Trước</button><button disabled={page >= pages} onClick={() => setPage(current => current + 1)}>Sau</button></div>
          </div>}
        </section>
      </div>
    </main>
  );
}
