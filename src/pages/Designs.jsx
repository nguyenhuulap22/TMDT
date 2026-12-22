import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Edit3, ShoppingBag, Trash2 } from 'lucide-react';
import { designService } from '../services/designService';
import { money } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { authService } from '../services/authService';

function normalizeDesign(design) {
  return {
    ...design,
    name: design.designName || design.name || 'Thiết kế Mascot',
    size: design.sizeCmSnapshot ?? design.sizeCm ?? design.size ?? '—',
    total: Number(design.totalPrice ?? design.total ?? 0),
    createdAt: design.updatedAt || design.createdAt,
    previewImageUrl: design.previewImageUrl || ''
  };
}

export default function Designs() {
  const [items, setItems] = React.useState([]);
  const [busy, setBusy] = React.useState(true);
  const [error, setError] = React.useState('');
  const [brokenPreviewIds, setBrokenPreviewIds] = React.useState(() => new Set());
  const { addDesign, notify } = useShopStore();
  const navigate = useNavigate();
  const user = authService.getSession();
  const canUseCart = user?.role === 'customer' && authService.hasBackendSession();

  const load = React.useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const result = await designService.list({ page: 1, limit: 100 });
      setItems((result.data || []).map(normalizeDesign));
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải thiết kế từ Backend.');
    } finally {
      setBusy(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const remove = async design => {
    if (!window.confirm('Xóa thiết kế này?')) return;
    try {
      await designService.remove(design.id);
      await load();
      notify('Đã xóa thiết kế.');
    } catch (removeError) {
      notify(removeError.message || 'Không thể xóa thiết kế.');
    }
  };

  const duplicate = async design => {
    try {
      await designService.duplicateBackend(design.id, `${design.name} bản sao`);
      await load();
      notify('Đã nhân bản thiết kế.');
    } catch (duplicateError) {
      notify(duplicateError.message || 'Không thể nhân bản thiết kế.');
    }
  };

  const addToCart = async design => {
    if (!canUseCart) {
      notify('Vui lòng đăng nhập tài khoản khách hàng Backend để thêm thiết kế vào giỏ.');
      navigate('/login', { state: { from: '/designs' } });
      return;
    }
    if (!design.previewImageUrl || design.status && design.status !== 'DRAFT') {
      notify('Thiết kế cần có Preview đã lưu và còn ở trạng thái có thể mua.');
      return;
    }
    await addDesign(design.id, design.name);
  };

  return (
    <main className="container py-12">
      <p className="text-[10px] uppercase tracking-[.2em] text-[#bd789e] font-bold">Your creations</p>
      <div className="flex justify-between items-end mt-2">
        <h1 className="heading text-4xl font-bold">Thiết kế của tôi</h1>
        <Link to="/studio" className="bg-[#44364d] text-white px-5 py-3 rounded-full text-xs">
          + Tạo mascot mới
        </Link>
      </div>

      {busy && <p className="py-20 text-center">Đang tải thiết kế...</p>}
      {!busy && error && (
        <div className="py-16 text-center">
          <p role="alert" className="text-[#b42318]">{error}</p>
          <button onClick={load} className="mt-4 underline">Thử tải lại</button>
        </div>
      )}
      {!busy && !error && !items.length && (
        <div className="text-center py-24">
          <div className="text-5xl">🐰</div>
          <h2 className="heading text-2xl font-bold mt-4">Chưa có thiết kế nào</h2>
          <p className="text-[#897e8f] mt-2">Ý tưởng mascot đầu tiên đang chờ bạn đó.</p>
          <Link to="/studio" className="inline-block mt-5 bg-[#44364d] text-white px-5 py-3 rounded-full">
            Bắt đầu thiết kế
          </Link>
        </div>
      )}
      {!busy && !error && Boolean(items.length) && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-8">
          {items.map(design => {
            const canModify = !design.status || design.status === 'DRAFT';
            return (
              <article key={design.id} className="bg-white rounded-[22px] p-4">
                <div className="studio-board rounded-2xl h-56 flex items-center justify-center overflow-hidden">
                  {design.previewImageUrl ? (
                    brokenPreviewIds.has(design.id) ? (
                      <div className="px-5 text-center">
                        <p className="text-xs text-[#b42318]">Không tải được ảnh Preview đã lưu.</p>
                        <Link to={`/studio?id=${design.id}`} className="inline-block mt-3 text-xs underline">
                          Mở thiết kế để lưu lại ảnh
                        </Link>
                      </div>
                    ) : (
                      <img
                        src={design.previewImageUrl}
                        alt={`Preview ${design.name}`}
                        className="max-w-full max-h-full object-contain"
                        onError={() => setBrokenPreviewIds(previous => new Set([...previous, design.id]))}
                      />
                    )
                  ) : (
                    <div className="px-5 text-center">
                      <p className="text-xs text-[#b42318]">Thiết kế chưa có ảnh Preview hợp lệ.</p>
                      <Link to={`/studio?id=${design.id}`} className="inline-block mt-3 text-xs underline">
                        Mở thiết kế để khôi phục ảnh
                      </Link>
                    </div>
                  )}
                </div>
                <div className="flex justify-between gap-3 mt-4">
                  <div className="min-w-0">
                    <h3 className="font-bold truncate">{design.name}</h3>
                    <p className="text-xs text-[#897e8f] mt-1">
                      {design.size === '—' ? '—' : `${design.size} cm`}
                      {design.createdAt && ` · ${new Date(design.createdAt).toLocaleDateString('vi-VN')}`}
                    </p>
                  </div>
                  <b className="whitespace-nowrap">{money(design.total)}</b>
                </div>
                <div className="grid grid-cols-4 gap-2 mt-4">
                  <button
                    onClick={() => navigate(`/studio?id=${design.id}`)}
                    disabled={!canModify}
                    className="border rounded-xl py-2 grid place-items-center disabled:opacity-40"
                    aria-label="Chỉnh sửa"
                    title={canModify ? 'Chỉnh sửa' : 'Đơn hàng đã sử dụng thiết kế này'}
                  >
                    <Edit3 size={15} />
                  </button>
                  <button
                    onClick={() => duplicate(design)}
                    className="border rounded-xl py-2 grid place-items-center"
                    aria-label="Nhân bản"
                  >
                    <Copy size={15} />
                  </button>
                  <button
                    onClick={() => remove(design)}
                    disabled={!canModify}
                    className="border rounded-xl py-2 grid place-items-center text-[#d96c75] disabled:opacity-40"
                    aria-label="Xóa"
                    title={canModify ? 'Xóa' : 'Đơn hàng đã sử dụng thiết kế này'}
                  >
                    <Trash2 size={15} />
                  </button>
                  <button
                    onClick={() => addToCart(design)}
                    disabled={!canUseCart || !canModify || !design.previewImageUrl}
                    className="border rounded-xl py-2 grid place-items-center disabled:opacity-40"
                    aria-label="Thêm vào giỏ"
                    title="Thêm Mascot đã lưu vào giỏ Backend"
                  >
                    <ShoppingBag size={15} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
