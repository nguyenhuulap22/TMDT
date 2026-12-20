import React from 'react';
import { Pencil, Plus, Save } from 'lucide-react';
import { money } from '../components/common';
import { readyMadeMascotService } from '../services/readyMadeMascotService';
import { validateGLBFile, validateMascotImage } from '../utils/mascotAssetValidation';

const blankProduct = {
  name: '',
  description: '',
  price: 329000,
  stock_quantity: 10,
  active: true,
  readyMade: true,
  productType: 'ready-made',
  customizable: false,
  isCustomizable: false
};

export default function ReadyMadeMascotAdmin() {
  const [products, setProducts] = React.useState([]);
  const [draft, setDraft] = React.useState(null);
  const [modelFile, setModelFile] = React.useState(null);
  const [imageFile, setImageFile] = React.useState(null);
  const [imagePreview, setImagePreview] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      setProducts(await readyMadeMascotService.list({ includeHidden: true }));
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải sản phẩm Mascot bán sẵn.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { load(); }, [load]);
  React.useEffect(() => () => {
    if (imagePreview.startsWith('blob:')) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const openDraft = product => {
    setDraft(product ? { ...product } : { ...blankProduct });
    setModelFile(null);
    setImageFile(null);
    setImagePreview(product?.image_url || '');
    setError('');
  };

  const chooseModel = async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      await validateGLBFile(file);
      setModelFile(file);
      setError('');
    } catch (validationError) {
      event.target.value = '';
      setError(validationError.message);
    }
  };

  const chooseImage = event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      validateMascotImage(file);
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setError('');
    } catch (validationError) {
      event.target.value = '';
      setError(validationError.message);
    }
  };

  const save = async event => {
    event.preventDefault();
    if (!draft) return;
    if (!draft.name.trim()) return setError('Vui lòng nhập tên sản phẩm.');
    if (!Number.isFinite(Number(draft.price)) || Number(draft.price) <= 0) {
      return setError('Giá bán phải lớn hơn 0.');
    }
    if (!Number.isInteger(Number(draft.stock_quantity)) || Number(draft.stock_quantity) < 0) {
      return setError('Tồn kho phải là số nguyên không âm.');
    }
    setSaving(true);
    setError('');
    try {
      await readyMadeMascotService.save({
        ...draft,
        name: draft.name.trim(),
        description: String(draft.description || '').trim(),
        price: Number(draft.price),
        stock_quantity: Number(draft.stock_quantity),
        active: draft.active !== false
      }, { modelFile, imageFile });
      setDraft(null);
      await load();
    } catch (saveError) {
      setError(saveError.message || 'Không thể lưu sản phẩm Mascot bán sẵn.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async product => {
    try {
      await readyMadeMascotService.save({
        ...product,
        active: product.active === false
      });
      await load();
    } catch (saveError) {
      setError(saveError.message || 'Không thể cập nhật trạng thái sản phẩm.');
    }
  };

  return (
    <main className="min-h-screen bg-[#f7f5f8] p-4 md:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#bd789e]">IDOLMATE · ADMIN</p>
            <h2 className="heading mt-2 text-3xl font-bold">Mascot bán sẵn</h2>
            <p className="mt-2 text-sm text-[#897e8f]">Quản lý nguyên bộ mascot; không đưa sản phẩm vào Mascot Studio.</p>
          </div>
          <button onClick={() => openDraft(null)} className="flex items-center gap-2 rounded-xl bg-[#44364d] px-4 py-2.5 text-sm text-white">
            <Plus size={16} /> Thêm sản phẩm
          </button>
        </div>

        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {loading ? (
          <p className="py-12 text-center text-sm text-[#897e8f]">Đang tải sản phẩm...</p>
        ) : (
          <div className="mt-6 overflow-x-auto rounded-2xl bg-white p-4">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead><tr className="border-b text-xs text-[#897e8f]">
                <th className="py-3">Sản phẩm</th><th>GLB</th><th>Giá</th><th>Tồn kho</th><th>Trạng thái</th><th />
              </tr></thead>
              <tbody>
                {products.map(product => (
                  <tr key={product.id} className="border-b last:border-0">
                    <td className="py-3">
                      <div className="flex items-center gap-3">
                        <img src={product.image_url} alt="" className="h-14 w-14 rounded-lg bg-[#faf7f8] object-contain" />
                        <b>{product.name}</b>
                      </div>
                    </td>
                    <td>{product.model_url_3d ? 'Đã có mô hình' : 'Chưa có mô hình'}</td>
                    <td>{money(product.price)}</td>
                    <td>{product.stock_quantity}</td>
                    <td>{product.active === false || product.hidden ? 'Đang ẩn' : product.stock_quantity ? 'Đang bán' : 'Hết hàng'}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <button title="Chỉnh sửa" onClick={() => openDraft(product)} className="rounded-lg border p-2"><Pencil size={15} /></button>
                        <button onClick={() => toggleActive(product)} className="rounded-lg border px-3 py-2 text-xs">
                          {product.active === false ? 'Hiện' : 'Ẩn'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {draft && (
          <div className="admin-modal-backdrop" onMouseDown={() => setDraft(null)}>
            <form className="category-form-modal" onSubmit={save} onMouseDown={event => event.stopPropagation()}>
              <div className="admin-modal-head">
                <div><p>{draft.id ? 'Cập nhật Mascot bán sẵn' : 'Thêm Mascot bán sẵn'}</p><h3>{draft.id ? 'Chỉnh sửa sản phẩm' : 'Sản phẩm mới'}</h3></div>
                <button type="button" onClick={() => setDraft(null)}>×</button>
              </div>
              {error && <p role="alert" className="voucher-error">{error}</p>}
              <div className="category-form-grid">
                <label className="category-form-wide">Tên sản phẩm *<input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
                <label className="category-form-wide">Mô tả<textarea rows="3" value={draft.description || ''} onChange={event => setDraft({ ...draft, description: event.target.value })} /></label>
                <label>Giá bán *<input type="number" min="1" value={draft.price} onChange={event => setDraft({ ...draft, price: event.target.value })} /></label>
                <label>Tồn kho *<input type="number" min="0" step="1" value={draft.stock_quantity} onChange={event => setDraft({ ...draft, stock_quantity: event.target.value })} /></label>
                <label className="category-form-wide">Mô hình 3D GLB {draft.id && '(bỏ trống để giữ mô hình hiện tại)'}<input type="file" accept=".glb,model/gltf-binary" onChange={chooseModel} /></label>
                <label className="category-form-wide">Ảnh sản phẩm {draft.id && '(bỏ trống để giữ ảnh hiện tại)'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseImage} /></label>
                {imagePreview && <img src={imagePreview} alt="Xem trước sản phẩm" className="category-form-wide max-h-48 rounded-xl bg-[#faf7f8] object-contain" />}
                <label className="category-active-toggle"><input type="checkbox" checked={draft.active !== false} onChange={event => setDraft({ ...draft, active: event.target.checked })} /> Đang kinh doanh</label>
              </div>
              <div className="voucher-modal-actions">
                <button type="button" onClick={() => setDraft(null)}>Hủy</button>
                <button type="submit" disabled={saving}><Save size={15} />{saving ? 'Đang lưu...' : 'Lưu sản phẩm'}</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
