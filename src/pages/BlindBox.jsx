import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Package, Sparkles } from 'lucide-react';
import { money } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { blindBoxService } from '../services/blindBoxService';
import SafeImage from '../components/SafeImage';
import { useAuthStore } from '../stores/useAuthStore';
import { authService } from '../services/authService';
import ProductReviews from '../components/reviews/ProductReviews';

const modes = [
  ['random', 'Random Box', 'Một hộp kín, nhân vật được biết khi bạn mở hàng.'],
  ['select', 'Select Box', 'Chọn một mascot thường yêu thích của bạn.'],
  ['full-set', 'Full Set', 'Trọn bộ theo danh sách Figure bắt buộc của bộ sưu tập.']
];

export default function BlindBox() {
  const { id } = useParams();
  const navigate = useNavigate();
  const addBlindBox = useShopStore(state => state.addBlindBox);
  const [collection, setCollection] = React.useState(null);
  const [mode, setMode] = React.useState('random');
  const [characterId, setCharacterId] = React.useState('');
  const [quantity, setQuantity] = React.useState(1);
  const [error, setError] = React.useState('');
  const [adding, setAdding] = React.useState(false);
  const [buying, setBuying] = React.useState(false);
  const buyingLockRef = React.useRef(false);

  React.useEffect(() => {
    let active = true;
    blindBoxService.getPublicBackend(id).then(result => {
      if (!active) return;
      setCollection(result.data);
      setCharacterId(result.data?.characters.find(character => !character.secret && character.stock > 0)?.id || '');
    }).catch(loadError => {
      if (active) setError(loadError.message || 'Không thể tải bộ sưu tập. Vui lòng thử lại.');
    });
    return () => { active = false; };
  }, [id]);

  if (!collection && !error) {
    return <main className="container py-24 text-center text-[#897e8f]">Đang tải bộ sưu tập...</main>;
  }
  if (error || !collection) {
    return (
      <main className="container py-24 text-center">
        <p role="alert" className="text-[#d96c75]">{error || 'Không tìm thấy bộ sưu tập.'}</p>
        <Link to="/shop?category=blind-box" className="inline-block mt-5 underline">Quay lại Blind Box</Link>
      </main>
    );
  }

  const character = collection.characters.find(item => item.id === characterId && !item.secret);
  const regularFigures = collection.characters.filter(item => !item.secret);
  const price = mode === 'random' ? collection.randomPrice
    : mode === 'full-set' ? collection.fullSetPrice : character?.price || 0;
  const stock = mode === 'random' ? collection.randomStock
    : mode === 'select' ? character?.stock || 0 : collection.fullSetAvailableStock;
  const canAllocateFullSet = collection.fullSetEnabled && collection.fullSetAvailableStock > 0;
  const canAdd = quantity > 0
    && stock > 0
    && quantity <= stock
    && (mode !== 'select' || Boolean(character))
    && !adding;

  const addToCart = async () => {
    if (!canAdd) return;
    setAdding(true);
    setError('');
    try {
      const result = await addBlindBox({
        seriesId: collection.seriesId || collection.id,
        figureId: mode === 'select' ? character.id : undefined,
        blindBoxMode: mode,
        quantity
      });
      if (!result?.success) {
        setError(result?.error || 'Không thể thêm Blind Box vào giỏ. Vui lòng kiểm tra đăng nhập và tồn kho.');
      }
    } finally {
      setAdding(false);
    }
  };

  const buyNow = () => {
    if (!canAdd || buyingLockRef.current) return;
    const user = useAuthStore.getState().user;
    if (!user || !authService.hasBackendSession()) {
      const buyNowState = {
        seriesId: collection.seriesId || collection.id,
        figureId: mode === 'select' ? character?.id : undefined,
        blindboxMode: mode,
        quantity,
        name: collection.name,
        characterName: mode === 'select' ? character?.name : '',
        price: Number(price)
      };
      navigate('/login', {
        state: {
          from: '/checkout',
          checkoutState: { buyNowBlindBox: buyNowState }
        }
      });
      return;
    }
    buyingLockRef.current = true;
    setBuying(true);
    navigate('/checkout', {
      state: {
        buyNowBlindBox: {
          seriesId: collection.seriesId || collection.id,
          figureId: mode === 'select' ? character?.id : undefined,
          blindboxMode: mode,
          quantity,
          name: collection.name,
          characterName: mode === 'select' ? character?.name : '',
          price: Number(price)
        }
      }
    });
  };

  return (
    <main className="container py-9 md:py-12">
      <Link to="/shop?category=blind-box" className="inline-flex items-center gap-2 text-sm text-[#847988]">
        <ArrowLeft size={16} /> Cửa hàng / Blind Box
      </Link>
      <section className="grid lg:grid-cols-[.95fr_1.05fr] gap-8 lg:gap-12 mt-6">
        <div className="relative overflow-hidden rounded-[28px] bg-white min-h-[330px] md:min-h-[470px]">
          <SafeImage src={collection.boxImage} alt={`Hộp ${collection.name}`} className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#44364d]/80 via-transparent to-transparent" />
          <div className="absolute bottom-6 left-6 right-6 text-white">
            <span className="rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur">Hộp mù đã niêm phong</span>
            <h2 className="heading text-2xl md:text-3xl font-bold mt-3">{collection.name}</h2>
          </div>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-[.22em] text-[#bd789e] font-bold">Blind Box Collection</p>
          <h1 className="heading text-3xl md:text-4xl font-bold mt-2">{collection.name}</h1>
          <p className="text-[#897e8f] mt-3 leading-6">{collection.subtitle}</p>
          <div className="flex flex-wrap gap-2 mt-4 text-xs">
            <span className="rounded-full bg-white px-3 py-2">{regularFigures.length} mascot thường</span>
            {collection.secretRate > 0 && <span className="rounded-full bg-white px-3 py-2">Có thể xuất hiện Secret Edition</span>}
            <span className="rounded-full bg-white px-3 py-2">Secret: {collection.secretRate}%</span>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 mt-7">
            {collection.characters.map(item => (
              <article key={item.id} className={`flex gap-3 rounded-2xl bg-white p-3 ${item.secret ? 'opacity-75' : ''}`}>
                <SafeImage src={item.image} alt={item.secret ? 'Ảnh bí ẩn Secret Edition' : item.name} className="w-16 h-16 rounded-xl object-cover bg-[#faf6f8]" />
                <div className="min-w-0">
                  <h3 className="font-bold text-sm truncate">{item.name}{item.secret && <span className="ml-1 text-[#b46e94]">✦ Secret</span>}</h3>
                  {!item.secret && <p className="text-[11px] text-[#897e8f] mt-1 line-clamp-2">{item.description}</p>}
                  {!item.secret && <p className="text-xs font-bold mt-1">{money(item.price)}</p>}
                  {!item.secret && item.stock <= 0 && <p className="text-[10px] text-[#bd5864] mt-1">Hết hàng</p>}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-10 rounded-[24px] bg-white p-5 md:p-7">
        <h2 className="heading text-2xl font-bold">Chọn cách sở hữu</h2>
        <div className="grid md:grid-cols-3 gap-3 mt-5">
          {modes.map(([value, title, description]) => (
          <button key={value} disabled={value === 'full-set' && !collection.fullSetEnabled}
            onClick={() => { setMode(value); setError(''); }}
            className={`text-left rounded-2xl border p-4 disabled:cursor-not-allowed disabled:opacity-50 ${mode === value ? 'border-[#bd789e] bg-[#fff9fc]' : 'border-[#eee6e8]'}`}>
              <span className="font-bold">{title}</span>
              <span className="block text-xs text-[#897e8f] mt-2 leading-5">{description}</span>
            </button>
          ))}
        </div>

        {mode === 'select' && (
          <div className="mt-5">
            <p className="text-sm font-semibold mb-3">Chọn mascot thường · Secret Edition không bán lẻ</p>
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
              {regularFigures.map(item => (
                <button key={item.id} onClick={() => setCharacterId(item.id)} disabled={!item.stock}
                  className={`text-left rounded-2xl border overflow-hidden disabled:opacity-40 ${item.id === characterId ? 'border-[#bd789e] ring-2 ring-[#f1d9e6]' : 'border-[#eee6e8]'}`}>
                  <SafeImage src={item.image} alt={item.name} className="w-full aspect-square object-cover" />
                  <span className="block p-2 text-xs font-semibold">{item.name}</span>
                  <span className="block px-2 pb-2 text-xs text-[#897e8f]">{money(item.price)}</span>
                  <span className="block px-2 pb-2 text-[10px] text-[#897e8f]">Còn {item.stock}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 rounded-2xl bg-[#faf6f8] p-4 md:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-bold">{modes.find(([value]) => value === mode)?.[1]}</p>
              {mode === 'select' && character && <p className="text-sm text-[#897e8f] mt-1">{character.name} · {money(character.price)}</p>}
              {mode === 'full-set' && (
                <div className="mt-2 text-xs leading-5 text-[#897e8f]">
                  {collection.fullSetEnabled ? (
                    <>
                      <p>Thành phần bắt buộc:</p>
                      <ul className="mt-1 list-inside list-disc">
                        {collection.fullSetFigures.map(figure => (
                          <li key={figure.id}>
                            {figure.name}{figure.isSecret ? ' · Secret' : ''}
                            {figure.quantity > 1 ? ` × ${figure.quantity}` : ''}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : <p>Full Set hiện chưa được mở bán.</p>}
                </div>
              )}
              {mode === 'random' && <p className="text-xs text-[#897e8f] mt-1">Hộp được giao niêm phong; kết quả không hiển thị trên trang này.</p>}
              <p className="text-xs text-[#897e8f] mt-2">
                {mode === 'full-set'
                  ? canAllocateFullSet
                    ? `Còn ${stock} bộ · tồn kho được xác nhận lại khi Checkout`
                    : collection.fullSetEnabled
                      ? 'Chưa đủ tồn kho theo cấu hình Full Set'
                      : 'Full Set hiện chưa được mở bán'
                  : `Còn ${stock} ${mode === 'random' ? 'hộp' : 'Figure'}`}
              </p>
            </div>
            <div className="text-right">
              <b className="heading text-2xl">{money(price)}</b>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 mt-5">
            <label className="flex items-center gap-3 text-sm">
              Số lượng
              <input aria-label="Số lượng" type="number" min="1" max={stock > 0 ? stock : undefined}
                disabled={stock <= 0} value={quantity}
                onChange={event => setQuantity(Math.max(1, Number(event.target.value) || 1))}
                className="w-20 rounded-xl border border-[#e8dfe5] bg-white px-3 py-2" />
            </label>
            <div className="blind-box-buy-actions grid grid-cols-2 gap-2 w-full sm:w-auto">
              <button onClick={addToCart} disabled={!canAdd}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#44364d] bg-white px-4 py-3 text-sm font-semibold text-[#44364d] disabled:cursor-not-allowed disabled:opacity-40">
                <Package size={16} /> {adding ? 'Đang thêm...' : 'Thêm vào giỏ'}
              </button>
              <button onClick={buyNow} disabled={!canAdd || buying}
                className="blind-box-buy-now inline-flex min-h-11 items-center justify-center rounded-xl bg-[#44364d] px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
                {buying ? 'Đang xử lý...' : 'Mua ngay'}
              </button>
            </div>
          </div>
          {error && <p role="alert" className="text-xs text-[#d96c75] mt-3">{error}</p>}
        </div>
        <p className="flex gap-2 text-xs text-[#897e8f] mt-4"><Sparkles size={15} className="shrink-0 text-[#bd789e]" />{mode === 'select' ? 'Select Box chỉ bán lẻ mascot thường còn hàng; Secret Edition không bán lẻ.' : 'Không có hiệu ứng mở hộp trực tuyến. Mọi hộp Random Box được giao trong tình trạng niêm phong.'}</p>
      </section>
      <ProductReviews seriesId={collection.seriesId || collection.id} />
    </main>
  );
}
