import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { accessoryCategories, categories } from '../data/mockData';
import { ProductCard } from '../components/common';
import { productService } from '../services/productService';

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = React.useState(params.get('q') || '');
  const [sort, setSort] = React.useState('popular');
  const [maxPrice, setMaxPrice] = React.useState('1000000');
  const [products, setProducts] = React.useState([]);
  const [subcategoryOptions, setSubcategoryOptions] = React.useState(accessoryCategories);
  const [error, setError] = React.useState('');
  const category = params.get('category') || '';
  const categoryId = params.get('category_id') || '';

  React.useEffect(() => {
    let active = true;
    Promise.all([
      productService.list({ category, category_id: categoryId }),
      productService.categories()
    ])
      .then(([result, categoryResult]) => {
        if (active) {
          setProducts(result.data);
          setSubcategoryOptions(categoryResult.data);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError('Không thể tải sản phẩm. Vui lòng thử lại.');
      });
    return () => { active = false; };
  }, [category, categoryId]);

  let list = products.filter(product => (
    product.name.toLowerCase().includes(query.toLowerCase())
    && product.price <= Number(maxPrice)
  ));
  if (sort === 'low') list = [...list].sort((a, b) => a.price - b.price);
  if (sort === 'high') list = [...list].sort((a, b) => b.price - a.price);
  if (sort === 'new') list = [...list].reverse();

  const setCategory = value => {
    const next = new URLSearchParams(params);
    if (value) next.set('category', value);
    else next.delete('category');
    next.delete('category_id');
    setParams(next);
  };
  const setAccessoryCategory = value => {
    const next = new URLSearchParams(params);
    next.set('category', 'accessory');
    if (value) next.set('category_id', value);
    else next.delete('category_id');
    setParams(next);
  };

  return (
    <main className="container py-10">
      <div className="text-xs text-[#948895]">Trang chủ / Cửa hàng</div>
      <div className="flex flex-wrap justify-between gap-5 items-end mt-5">
        <div>
          <p className="text-[10px] uppercase tracking-[.22em] text-[#bd789e] font-bold">Find your favorite</p>
          <h1 className="heading text-4xl md:text-5xl font-bold mt-2">Cửa hàng</h1>
          <p className="text-[#887d8c] mt-2">Một góc nhỏ dành cho những món đồ bạn thương.</p>
        </div>
        <div className="text-sm text-[#887d8c]">{list.length} sản phẩm</div>
      </div>

      <div className="grid lg:grid-cols-[220px_1fr] gap-8 mt-9">
        <aside className="bg-white rounded-[20px] p-5 h-fit">
          <h3 className="font-bold flex items-center gap-2"><SlidersHorizontal size={16} /> Bộ lọc</h3>
          <p className="font-semibold text-sm mt-6 mb-3">Danh mục</p>
          {categories.map(item => (
            <button
              key={item.id}
              onClick={() => setCategory(item.id)}
              className={`block w-full text-left py-2 text-sm ${category === item.id ? 'font-bold text-[#b46e94]' : 'text-[#817787]'}`}
            >
              {item.icon}　{item.name}
            </button>
          ))}
          {category === 'accessory' && (
            <div className="border-t mt-3 pt-3">
              <p className="font-semibold text-xs mb-2">Loại phụ kiện</p>
              <button
                onClick={() => setAccessoryCategory('')}
                className={`block w-full text-left py-1.5 text-xs ${!categoryId ? 'font-bold text-[#b46e94]' : 'text-[#817787]'}`}
              >
                Tất cả phụ kiện
              </button>
              {subcategoryOptions.map(item => (
                <button
                  key={item.id}
                  onClick={() => setAccessoryCategory(item.id)}
                  className={`block w-full text-left py-1.5 text-xs ${categoryId === item.id ? 'font-bold text-[#b46e94]' : 'text-[#817787]'}`}
                >
                  {item.icon}　{item.name}
                </button>
              ))}
            </div>
          )}
          <button onClick={() => setParams({})} className="text-xs underline mt-3">Xóa bộ lọc</button>
          <p className="font-semibold text-sm mt-6 mb-3">Khoảng giá</p>
          <select
            value={maxPrice}
            onChange={event => setMaxPrice(event.target.value)}
            className="w-full border rounded-xl p-2.5 text-xs outline-none"
          >
            <option value="1000000">Tất cả mức giá</option>
            <option value="200000">Dưới 200.000đ</option>
            <option value="300000">Dưới 300.000đ</option>
            <option value="500000">Dưới 500.000đ</option>
          </select>
          <p className="font-semibold text-sm mt-6 mb-3">Tình trạng</p>
          <p className="text-xs text-[#847988]">✓ Hàng có sẵn · Đổi trả trong 7 ngày</p>
        </aside>

        <section>
          <div className="flex flex-col sm:flex-row gap-3 justify-between mb-5">
            <label className="flex items-center gap-2 bg-white rounded-xl px-3 py-2.5 flex-1 max-w-sm">
              <Search size={16} />
              <input
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="Tìm sản phẩm..."
                className="outline-none bg-transparent w-full text-sm"
              />
            </label>
            <select
              value={sort}
              onChange={event => setSort(event.target.value)}
              className="bg-white rounded-xl px-3 py-2.5 text-sm outline-none"
            >
              <option value="popular">Sắp xếp: Phổ biến</option>
              <option value="low">Giá tăng dần</option>
              <option value="high">Giá giảm dần</option>
              <option value="new">Mới nhất</option>
            </select>
          </div>
          {error ? (
            <div role="alert" className="bg-white rounded-2xl p-14 text-center text-[#d96c75]">{error}</div>
          ) : list.length ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-8">
              {list.map(product => <ProductCard key={product.id} product={product} />)}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-14 text-center">Không tìm thấy sản phẩm phù hợp. Thử từ khóa khác nhé.</div>
          )}
        </section>
      </div>
    </main>
  );
}
