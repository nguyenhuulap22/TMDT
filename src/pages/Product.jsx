import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Heart, Minus, Plus, ShoppingBag, Star } from 'lucide-react';
import { money, ProductCard } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { productService } from '../services/productService';
import ProductReviews from '../components/reviews/ProductReviews';
import CategoryProductImage, { isCompactProductCategory } from '../components/CategoryProductImage';

export default function Product() {
  const { id } = useParams();
  const [product, setProduct] = React.useState(null);
  const [suggestions, setSuggestions] = React.useState([]);
  const [quantity, setQuantity] = React.useState(1);
  const [selectedVariantId, setSelectedVariantId] = React.useState('');
  const [selectedImage, setSelectedImage] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [reviewSummary, setReviewSummary] = React.useState(null);
  const addProduct = useShopStore(state => state.addProduct);
  const favorites = useShopStore(state => state.favorites);
  const toggleFavorite = useShopStore(state => state.toggleFavorite);
  const notify = useShopStore(state => state.notify);
  const navigate = useNavigate();

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setQuantity(1);
    Promise.all([
      productService.getCatalog(id),
      productService.listCatalog({ page: 1, limit: 50 })
    ])
      .then(([result, list]) => {
        if (!active) return;
        const found = result.data;
        setReviewSummary(null);
        setProduct(found);
        const available = found?.variants?.find(variant => variant.active && variant.stockQuantity > 0)
          || found?.variants?.find(variant => variant.active);
        setSelectedVariantId(available?.id || '');
        setSelectedImage(found?.image_url || '');
        setSuggestions((list.data || []).filter(item => item.id !== String(id)).slice(0, 4));
      })
      .catch(loadError => {
        if (active) {
          setProduct(null);
          setError(loadError.message || 'Không thể tải sản phẩm.');
        }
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
        {error || 'Không tìm thấy sản phẩm.'} <Link className="underline" to="/shop">Quay lại cửa hàng</Link>
      </main>
    );
  }

  const productId = product.id;
  const selectedVariant = product.variants.find(variant => variant.id === selectedVariantId);
  const price = selectedVariant?.price ?? product.price;
  const stock = selectedVariant?.stockQuantity ?? 0;
  const compactCategory = isCompactProductCategory(product.categorySlug, product.categoryName);
  const images = product.images.length
    ? product.images
    : product.image_url ? [{ id: 'primary', url: product.image_url, isPrimary: true }] : [];
  const currentImage = selectedVariant?.imageUrl
    || images.find(image => image.url === selectedImage)?.url
    || images[0]?.url
    || '';

  const addToCart = async () => {
    if (!selectedVariant || !selectedVariant.active) {
      notify('Vui lòng chọn biến thể còn kinh doanh.');
      return false;
    }
    return addProduct(product, selectedVariant.id, quantity);
  };

  return (
    <main className="container py-8">
      <p className="text-xs text-[#8d818e]">Cửa hàng / {product.categoryName || product.name}</p>
      <div className="grid md:grid-cols-2 gap-8 md:gap-14 mt-6">
        <div>
          <div className={`rounded-[24px] overflow-hidden bg-white aspect-square ${compactCategory ? 'grid place-items-center' : ''}`}>
            <CategoryProductImage
              src={currentImage}
              alt={product.name}
              product={product}
            />
          </div>
          {images.length > 1 && <div className="flex gap-2 mt-3 overflow-x-auto">
            {images.map(image => <button key={image.id} onClick={() => setSelectedImage(image.url)} className={`w-16 h-16 shrink-0 rounded-xl overflow-hidden border ${compactCategory ? 'grid place-items-center' : ''} ${currentImage === image.url ? 'border-[#bd789e]' : 'border-transparent'}`}>
              <CategoryProductImage src={image.url} alt="" product={product}/>
            </button>)}
          </div>}
        </div>
        <section className="py-3">
          <div className="text-xs text-[#bd789e] font-bold">{product.productCode || 'IDOLMATE SELECT'}</div>
          <h1 className="heading text-4xl md:text-5xl font-bold mt-3">{product.name}</h1>
          <div className="flex gap-2 items-center mt-3 text-xs text-[#897e8f]">
            <Star size={15} fill="#e4b35f" color="#e4b35f" />
            {reviewSummary?.count ? Number(reviewSummary.averageRating).toFixed(1) : 'Chưa có điểm'}
            {' · '}{reviewSummary?.count ?? 0} đánh giá đã duyệt
          </div>
          <div className="mt-6 text-2xl font-bold">{money(price)}</div>
          <p className="text-sm leading-7 text-[#827787] mt-5">{product.description}</p>

          {product.variants.length > 0 && (
            <div className="mt-6">
              <b className="text-xs">Biến thể</b>
              <div className="flex flex-wrap gap-2 mt-2">
                {product.variants.map(variant => (
                  <button
                    key={variant.id}
                    disabled={!variant.active}
                    onClick={() => {
                      setSelectedVariantId(variant.id);
                      setQuantity(1);
                      if (variant.imageUrl) setSelectedImage(variant.imageUrl);
                    }}
                    className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs disabled:opacity-40 ${selectedVariantId === variant.id ? 'border-[#bd789e] bg-[#fbf3f7]' : ''}`}
                  >
                    {variant.colorHex && <span className="w-3 h-3 rounded-full border" style={{ backgroundColor: variant.colorHex }} />}
                    {variant.colorName || variant.name}
                    {variant.stockQuantity <= 0 && <span className="text-[#d96c75]">· Hết hàng</span>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.isCustomizable && (
            <div className="mt-5 text-xs">Sản phẩm hỗ trợ tùy chỉnh trong Mascot Studio.</div>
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
            onClick={async () => {
              if (await addToCart()) navigate('/cart');
            }}
            className="w-full border border-[#44364d] rounded-xl py-3 mt-3 font-semibold disabled:opacity-50"
          >
            Mua ngay
          </button>
          {product.isCustomizable && (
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
            ⌂ Tồn kho và giá biến thể được kiểm tra bởi Backend
          </div>
        </section>
      </div>

      <ProductReviews productId={productId} onSummaryChange={setReviewSummary} />

      <section className="mt-16">
        <h2 className="heading text-3xl font-bold">Có thể bạn cũng thích</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5 mt-6">
          {suggestions.map(item => <ProductCard key={item.id} product={item} />)}
        </div>
      </section>
    </main>
  );
}
