import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Package, Sparkles } from 'lucide-react';
import { money } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { blindBoxService } from '../services/blindBoxService';
import SafeImage from '../components/SafeImage';

const modes = [
  ['random', 'Random Box', 'Một hộp kín, nhân vật được biết khi bạn mở hàng.'],
  ['select', 'Select Box', 'Chọn một mascot thường yêu thích của bạn.'],
  ['full-set', 'Full Set', 'Trọn bộ theo số mascot thường đang được cấu hình; Secret có thể thay một mascot thường.']
];

export default function BlindBox() {
  const { id } = useParams();
  const addBlindBox = useShopStore(state => state.addBlindBox);
  const [collection, setCollection] = React.useState(null);
  const [mode, setMode] = React.useState('random');
  const [characterId, setCharacterId] = React.useState('');
  const [quantity, setQuantity] = React.useState(1);
  const [error, setError] = React.useState('');
  const [adding, setAdding] = React.useState(false);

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
  const regularFigureCount = regularFigures.length;
  const price = mode === 'random' ? collection.randomPrice
    : mode === 'full-set' ? collection.fullSetPrice : character?.price || 0;
  const stock = mode === 'random' ? collection.randomStock
    : mode === 'select' ? character?.stock || 0 : null;
  const availableRegularFigures = regularFigures.filter(item => item.stock > 0);
  const availableSecretFigures = collection.characters.filter(item => item.secret && item.inStock);
  const canAllocateFullSet = regularFigureCount > 0
    && availableRegularFigures.length >= (collection.secretRate === 100
      ? regularFigureCount - 1
      : regularFigureCount)
    && (collection.secretRate === 0 || availableSecretFigures.length > 0);
  const savings = regularFigureCount > 0 && availableRegularFigures.length === regularFigureCount
    ? availableRegularFigures.reduce((sum, item) => sum + item.price, 0) - collection.fullSetPrice
    : 0;
  const canAdd = quantity > 0
    && (mode === 'full-set'
      ? canAllocateFullSet
      : stock > 0 && quantity <= stock)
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
            <span className="rounded-full bg-white px-3 py-2">{regularFigureCount} mascot thường</span>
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
            <button key={value} onClick={() => { setMode(value); setError(''); }}
              className={`text-left rounded-2xl border p-4 ${mode === value ? 'border-[#bd789e] bg-[#fff9fc]' : 'border-[#eee6e8]'}`}>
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
                <p className="text-xs text-[#897e8f] mt-2 leading-5">
                  Gồm {regularFigureCount} mascot thường khác nhau. Mỗi set độc lập có tỷ lệ {collection.secretRate}% để một Secret Edition thay một mascot thường; tồn kho được Backend xác nhận khi Checkout.
                </p>
              )}
              {mode === 'random' && <p className="text-xs text-[#897e8f] mt-1">Hộp được giữ kín; website không rút thăm hoặc lưu kết quả nhân vật.</p>}
              <p className="text-xs text-[#897e8f] mt-2">
                {mode === 'full-set'
                  ? canAllocateFullSet
                    ? 'Tồn kho được xác nhận lại tại Checkout'
                    : 'Chưa đủ Figure đang bán và còn hàng để tạo Full Set'
                  : `Còn ${stock} ${mode === 'random' ? 'hộp' : 'Figure'}`}
              </p>
            </div>
            <div className="text-right">
              <b className="heading text-2xl">{money(price)}</b>
              {mode === 'full-set' && savings > 0 && <p className="text-xs text-[#78a589] mt-1">Tiết kiệm {money(savings)}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 mt-5">
            <label className="flex items-center gap-3 text-sm">
              Số lượng
              <input aria-label="Số lượng" type="number" min="1" max={stock ?? undefined} value={quantity}
                onChange={event => setQuantity(Math.max(1, Number(event.target.value) || 1))}
                className="w-20 rounded-xl border border-[#e8dfe5] bg-white px-3 py-2" />
            </label>
            <button onClick={addToCart} disabled={!canAdd}
              className="inline-flex items-center gap-2 rounded-xl bg-[#44364d] px-5 py-3 text-sm font-semibold text-white disabled:opacity-40">
              <Package size={16} /> {adding ? 'Đang thêm...' : (mode === 'full-set' ? 'Thêm vào giỏ hàng' : stock ? 'Thêm vào giỏ hàng' : 'Hết hàng')}
            </button>
          </div>
          {error && <p role="alert" className="text-xs text-[#d96c75] mt-3">{error}</p>}
        </div>
        <p className="flex gap-2 text-xs text-[#897e8f] mt-4"><Sparkles size={15} className="shrink-0 text-[#bd789e]" />{mode === 'select' ? 'Select Box chỉ bán lẻ mascot thường còn hàng; Secret Edition không bán lẻ.' : 'Không có hiệu ứng mở hộp trực tuyến. Mọi hộp Random Box được giao trong tình trạng niêm phong.'}</p>
      </section>
    </main>
  );
}
