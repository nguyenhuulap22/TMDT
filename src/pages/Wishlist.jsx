import React from 'react';
import { useShopStore } from '../stores/useShopStore';
import { ProductCard } from '../components/common';
import { productService } from '../services/productService';

export default function Wishlist() {
  const ids = useShopStore(state => state.favorites);
  const [products, setProducts] = React.useState([]);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let active = true;
    productService.listAllCatalog()
      .then(result => {
        if (active) setProducts(result.data.filter(product => ids.includes(product.product_id || product.id)));
      })
      .catch(() => {
        if (active) setError('Không thể tải sản phẩm yêu thích. Vui lòng thử lại.');
      });
    return () => { active = false; };
  }, [ids]);

  return (
    <main className="container py-12">
      <p className="text-[10px] uppercase tracking-[.2em] text-[#bd789e] font-bold">Saved with love</p>
      <h1 className="heading text-4xl font-bold mt-2">Sản phẩm yêu thích</h1>
      {error ? (
        <p role="alert" className="text-center py-24 text-[#d96c75]">{error}</p>
      ) : products.length ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5 mt-8">
          {products.map(product => <ProductCard key={product.id} product={product} />)}
        </div>
      ) : (
        <div className="text-center py-24">
          <div className="text-5xl">♡</div>
          <h2 className="heading text-2xl font-bold mt-4">Chưa có món nào được lưu</h2>
          <p className="text-[#897e8f] mt-2">Chạm trái tim để giữ lại những món bạn thích.</p>
        </div>
      )}
    </main>
  );
}
