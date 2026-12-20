import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Heart, Minus, Plus, ShoppingBag, Star } from 'lucide-react';
import { accessoryCategories } from '../data/mockData';
import {
  getAccessoryCompatibleMascots,
  getAccessoryModelGroup
} from '../data/mascot3dCatalog';
import { money, ProductCard } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { productService } from '../services/productService';
import { mascot3dAdminService } from '../services/mascot3dAdminService';

const ReadyMadeViewer = React.lazy(() => import('../components/ReadyMadeMascotViewer'));

class ViewerErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function Product() {
  const { id } = useParams();
  const [product, setProduct] = React.useState(null);
  const [suggestions, setSuggestions] = React.useState([]);
  const [mascots, setMascots] = React.useState([]);
  const [mascotError, setMascotError] = React.useState('');
  const [quantity, setQuantity] = React.useState(1);
  const [selectedColor, setSelectedColor] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [galleryIndex, setGalleryIndex] = React.useState(0);
  const [show3D, setShow3D] = React.useState(false);
  const [viewerError, setViewerError] = React.useState('');
  const add = useShopStore(state => state.add);
  const favorites = useShopStore(state => state.favorites);
  const toggleFavorite = useShopStore(state => state.toggleFavorite);
  const navigate = useNavigate();

  React.useEffect(() => {
    if (!product?.compatible_mascot_ids_3d?.length) {
      setMascots([]);
      setMascotError('');
      return undefined;
    }
    let active = true;
    mascot3dAdminService.listMascots()
      .then(result => { if (active) setMascots(result); })
      .catch(error => {
        if (active) setMascotError(error.message || 'Không thể tải mascot tương thích từ Backend.');
      });
    return () => { active = false; };
  }, [product?.compatible_mascot_ids_3d]);

  React.useEffect(() => {
    setGalleryIndex(0);
    setShow3D(false);
    setViewerError('');
    let active = true;
    const load = async () => {
      const productRequest = productService.get(id).catch(error => {
        if (error.response?.status === 404) return { data: null };
        throw error;
      });
      const [result, list] = await Promise.all([productRequest, productService.list()]);
      let found = result.data;
      if (!found) {
        try {
          const mascot = await mascot3dAdminService.getMascot(id);
          if (mascot.active !== false && ['store', 'both'].includes(mascot.available_in)) {
            found = {
              ...mascot,
              product_id: mascot.id,
              category: 'mascot',
              image: mascot.thumbnailUrl,
              image_url: mascot.thumbnailUrl,
              stock: mascot.stock_quantity,
              stock_quantity: mascot.stock_quantity,
              badge: 'Mascot 3D'
            };
          }
        } catch (error) {
          if (error.response?.status !== 404) throw error;
        }
      }
      return { found, products: list.data || [] };
    };
    load()
      .then(({ found, products }) => {
        if (!active) return;
        setProduct(found);
        setSelectedColor(found?.default_color || found?.available_colors?.[0]?.value || '');
        setSuggestions(products.filter(item => item.id !== id).slice(0, 4));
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
  const readyMade = product.productType === 'ready-made' || product.readyMade === true;
  const gallery = readyMade && product.gallery?.length
    ? product.gallery
    : [product.image_url || product.image];
  const selectedVariant = product.available_colors?.find(color => color.value === selectedColor);
  const compatible3DMascots = getAccessoryCompatibleMascots(product, mascots);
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
        <div>
          <div className="relative aspect-square overflow-hidden rounded-[24px] bg-white">
            {readyMade && show3D && !viewerError ? (
              <ViewerErrorBoundary
                key={`${product.id}-${show3D}`}
                onError={error => setViewerError(error.message || 'Không thể tải mô hình 3D.')}
              >
                <React.Suspense fallback={<div className="grid h-full place-items-center text-sm text-[#897e8f]">Đang mở mô hình 3D...</div>}>
                  <ReadyMadeViewer
                    modelUrl={product.model_url_3d}
                    onError={error => setViewerError(error.message || 'Không thể tải mô hình 3D.')}
                  />
                </React.Suspense>
              </ViewerErrorBoundary>
            ) : (
              <img src={gallery[galleryIndex] || product.image_url || product.image} alt={`${product.name} · ${galleryIndex === 1 ? 'mặt trước' : galleryIndex === 2 ? 'mặt sau' : 'phối cảnh'}`} className={`h-full w-full ${readyMade ? 'object-contain p-3' : 'object-cover'}`} />
            )}
            {readyMade && (
              <button
                onClick={() => {
                  setViewerError('');
                  setShow3D(value => !value);
                }}
                className="absolute bottom-4 right-4 rounded-full bg-[#44364d] px-5 py-3 text-sm font-semibold text-white shadow-lg"
              >
                {show3D && !viewerError ? 'Xem ảnh' : 'Xem 3D'}
              </button>
            )}
          </div>
          {readyMade && (
            <>
              {viewerError && <p role="status" className="mt-2 text-xs text-[#897e8f]">Không tải được mô hình 3D; đang hiển thị ảnh sản phẩm.</p>}
              <div className="mt-3 grid grid-cols-3 gap-3">
                {gallery.slice(0, 3).map((image, index) => (
                  <div key={`${image}-${index}`}>
                    <button
                      onClick={() => {
                        setGalleryIndex(index);
                        setShow3D(false);
                        setViewerError('');
                      }}
                      aria-label={['Xem phối cảnh', 'Xem mặt trước', 'Xem mặt sau'][index]}
                      aria-pressed={!show3D && galleryIndex === index}
                      className={`aspect-square w-full overflow-hidden rounded-xl border-2 bg-white ${!show3D && galleryIndex === index ? 'border-[#bd789e]' : 'border-transparent'}`}
                    >
                      <img src={image} alt="" className="h-full w-full object-contain p-1" />
                    </button>
                    <span className="mt-1 block text-center text-[11px] text-[#897e8f]">{['Phối cảnh', 'Mặt trước', 'Mặt sau'][index]}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <section className="py-3">
          <div className="text-xs text-[#bd789e] font-bold">{product.badge || 'IDOLCRAFT SELECT'}</div>
          <h1 className="heading text-4xl md:text-5xl font-bold mt-3">{product.name}</h1>
          <div className="flex gap-2 items-center mt-3 text-xs text-[#897e8f]">
            <Star size={15} fill="#e4b35f" color="#e4b35f" />{product.rating || '5.0'} · {product.reviews || 0} đánh giá
          </div>
          <div className="mt-6 text-2xl font-bold">{money(price)}</div>
          <p className="text-sm leading-7 text-[#827787] mt-5">{product.description}</p>
          {readyMade && <p className="mt-3 rounded-xl bg-[#faf3f7] px-4 py-3 text-xs text-[#765b72]">Mascot bán nguyên bộ với trang phục và phụ kiện hoàn chỉnh; không thể tháo rời hoặc chỉnh sửa trong Studio.</p>}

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
                    <span className="w-3 h-3 rounded-full border" style={{ backgroundColor: color.hex || color.value }} />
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
          {product.compatible_mascot_ids_3d && (
            <div className="mt-3 text-xs">
              <b>Tương thích:</b>{' '}
              {mascots
                .filter(character => product.compatible_mascot_ids_3d.includes(character.id))
                .map(character => character.name)
                .join(', ')}
            </div>
          )}
          {mascotError && <p role="status" className="mt-2 text-xs text-[#d96c75]">{mascotError}</p>}
          {compatible3DMascots.length > 0 && (
            <div className="mt-3 text-xs">
              <b>Tương thích thử 3D:</b> {compatible3DMascots.map(character => character.name).join(', ')}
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
          {readyMade ? (
            <p className="mt-3 rounded-xl bg-[#f7f4f6] px-4 py-3 text-center text-xs text-[#817484]">Sản phẩm nguyên bộ · Không tùy chỉnh trong Mascot Studio</p>
          ) : product.customizable && getAccessoryModelGroup(product) && compatible3DMascots.length > 0 ? (
            <Link
              to={`/studio-3d?accessory=${encodeURIComponent(productId)}&color=${encodeURIComponent(selectedColor)}`}
              className="block w-full text-center rounded-xl bg-[#f7eaf1] text-[#8d5272] py-3 mt-3 font-semibold"
            >
              Thử trên Mascot 3D
            </Link>
          ) : (
            <p className="text-center rounded-xl bg-[#f7f4f6] text-[#817484] py-3 mt-3 text-xs">
              Sản phẩm chưa hỗ trợ thử 3D
            </p>
          )}
          <div className="border-t mt-7 pt-5 text-xs text-[#847989] leading-6">
            ♡ Gói quà miễn phí theo yêu cầu<br />
            ↻ Đổi trả trong 7 ngày nếu sản phẩm lỗi<br />
            {readyMade ? '⌂ Mascot bán sẵn được bán nguyên bộ' : '⌂ Phụ kiện có thể tùy chỉnh trực tiếp trong Mascot Studio'}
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
