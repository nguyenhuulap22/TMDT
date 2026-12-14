import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Heart, Minus, Plus, ShoppingBag, Star } from 'lucide-react';
import { accessoryCategories, components } from '../data/mockData';
import { money, ProductCard } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { productService } from '../services/productService';

export default function Product() {
  const { id } = useParams();
  const [product, setProduct] = React.useState(null);
  const [suggestions, setSuggestions] = React.useState([]);
  const [quantity, setQuantity] = React.useState(1);
  const [selectedColor, setSelectedColor] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const add = useShopStore(state => state.add);
  const favorites = useShopStore(state => state.favorites);
  const toggleFavorite = useShopStore(state => state.toggleFavorite);
  const navigate = useNavigate();

  React.useEffect(() => {
    let active = true;
    Promise.all([productService.get(id), productService.list()])
      .then(([result, list]) => {
        if (!active) return;
        const found = result.data;
        setProduct(found);
        setSelectedColor(found?.default_color || found?.available_colors?.[0]?.value || '');
        setSuggestions(list.data.filter(item => item.id !== id).slice(0, 4));
      })
      .catch(() => {
        if (active) setProduct(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [id]);

  if (loading) return <main className="container py-24 text-center">Đang tải sản phẩm...</main>;
  if (!product) {
    return (
      <main className="container py-24 text-center">
        Không tìm thấy sản phẩm. <Link className="underline" to="/shop">Quay lại cửa hàng</Link>
      </main>
    );
  }

  const productId = product.product_id || product.id;
  const selectedVariant = product.available_colors?.find(color => color.value === selectedColor);
  const price = selectedVariant?.price ?? product.price;
  const stock = product.stock_quantity ?? product.stock ?? 0;
  const category = accessoryCategories.find(item => item.id === product.category_id);
  const cartProduct = {
    ...product,
    id: selectedVariant ? `${productId}-${selectedVariant.variant_id}` : product.id,
    product_id: productId,
    variant_id: selectedVariant?.variant_id || product.variant_id,
    color: selectedVariant?.name || product.color,
    price,
    image: product.image_url || product.image,
    kind: 'product'
  };
  const addToCart = () => add(cartProduct, quantity);

  return (
    <main className="container py-8">
      <p className="text-xs text-[#8d818e]">Cửa hàng / {category?.name || product.name}</p>
      <div className="grid md:grid-cols-2 gap-8 md:gap-14 mt-6">
        <div className="rounded-[24px] overflow-hidden bg-white aspect-square">
          <img src={product.image_url || product.image} alt={product.name} className="w-full h-full object-cover" />
        </div>
        <section className="py-3">
          <div className="text-xs text-[#bd789e] font-bold">{product.badge || 'IDOLCRAFT SELECT'}</div>
          <h1 className="heading text-4xl md:text-5xl font-bold mt-3">{product.name}</h1>
          <div className="flex gap-2 items-center mt-3 text-xs text-[#897e8f]">
            <Star size={15} fill="#e4b35f" color="#e4b35f" />{product.rating || '5.0'} · {product.reviews || 0} đánh giá
          </div>
          <div className="mt-6 text-2xl font-bold">{money(price)}</div>
          <p className="text-sm leading-7 text-[#827787] mt-5">{product.description}</p>

          {product.available_colors?.length > 0 && (
            <div className="mt-6">
              <b className="text-xs">Màu sắc</b>
              <div className="flex flex-wrap gap-2 mt-2">
                {product.available_colors.map(color => (
                  <button
                    key={color.value}
                    onClick={() => setSelectedColor(color.value)}
                    className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${selectedColor === color.value ? 'border-[#bd789e] bg-[#fbf3f7]' : ''}`}
                  >
                    <span className="w-3 h-3 rounded-full border" style={{ backgroundColor: color.value }} />
                    {color.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.compatible_size_cm && (
            <div className="mt-5 text-xs">
              <b>Kích thước tương thích:</b> Mascot {product.compatible_size_cm.join(', ')} cm
            </div>
          )}
          {product.compatible_mascot_ids && (
            <div className="mt-3 text-xs">
              <b>Tương thích:</b>{' '}
              {components
                .filter(component => component.type === 'body' && product.compatible_mascot_ids.includes(component.id))
                .map(component => component.name)
                .join(', ')}
            </div>
          )}
          <div className="mt-3 text-xs">
            <b>Tình trạng:</b>{' '}
            <span className={stock ? 'text-[#78a589]' : 'text-[#d96c75]'}>
              {stock ? `Còn hàng (${stock})` : 'Tạm hết hàng'}
            </span>
          </div>

          <div className="flex gap-3 mt-7">
            <div className="flex items-center gap-4 bg-white rounded-xl px-3">
              <button onClick={() => setQuantity(value => Math.max(1, value - 1))} aria-label="Giảm">
                <Minus size={15} />
              </button>
              {quantity}
              <button onClick={() => setQuantity(value => Math.min(stock || 1, value + 1))} aria-label="Tăng">
                <Plus size={15} />
              </button>
            </div>
            <button
              disabled={!stock || quantity > stock}
              onClick={addToCart}
              className="flex-1 rounded-xl bg-[#44364d] text-white py-3 font-semibold flex justify-center gap-2 items-center disabled:opacity-50"
            >
              <ShoppingBag size={17} />Thêm vào giỏ
            </button>
            <button
              onClick={() => toggleFavorite(productId)}
              className="bg-white rounded-xl p-3"
              aria-label="Yêu thích"
            >
              <Heart fill={favorites.includes(productId) ? '#d77ca9' : 'none'} color={favorites.includes(productId) ? '#d77ca9' : '#44364d'} />
            </button>
          </div>
          <button
            disabled={!stock || quantity > stock}
            onClick={() => {
              addToCart();
              navigate('/cart');
            }}
            className="w-full border border-[#44364d] rounded-xl py-3 mt-3 font-semibold disabled:opacity-50"
          >
            Mua ngay
          </button>
          {product.customizable && (
            <Link
              to={`/studio?accessory=${encodeURIComponent(productId)}`}
              className="block w-full text-center rounded-xl bg-[#f7eaf1] text-[#8d5272] py-3 mt-3 font-semibold"
            >
              Thử trên Mascot
            </Link>
          )}
          <div className="border-t mt-7 pt-5 text-xs text-[#847989] leading-6">
            ♡ Gói quà miễn phí theo yêu cầu<br />
            ↻ Đổi trả trong 7 ngày nếu sản phẩm lỗi<br />
            ⌂ Phụ kiện có thể tùy chỉnh trực tiếp trong Mascot Studio
          </div>
        </section>
      </div>

      <section className="mt-16">
        <h2 className="heading text-3xl font-bold">Có thể bạn cũng thích</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5 mt-6">
          {suggestions.map(item => <ProductCard key={item.id} product={item} />)}
        </div>
      </section>
    </main>
  );
}
