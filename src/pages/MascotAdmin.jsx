import React from 'react';
import { ImagePlus, Pencil, Plus, Save } from 'lucide-react';
import { money } from '../components/common';
import {
  mascot3dAdminService,
  validateGLBFile,
  validateMascotImage
} from '../services/mascot3dAdminService';

const blankMascot = {
  name: '',
  description: '',
  price: 0,
  stock_quantity: 0,
  available_in: 'both',
  active: true
};

const usageLabels = {
  store: 'Cửa hàng',
  studio: 'Mascot Studio',
  both: 'Cửa hàng & Studio'
};

export default function MascotAdmin() {
  const [mascots, setMascots] = React.useState([]);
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
      setMascots(await mascot3dAdminService.listMascots({ includeHidden: true }));
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải mascot từ Backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { load(); }, [load]);
  React.useEffect(() => () => {
    if (imagePreview.startsWith('blob:')) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const openDraft = mascot => {
    setDraft(mascot ? { ...mascot } : { ...blankMascot });
    setModelFile(null);
    setImageFile(null);
    setImagePreview(mascot?.thumbnailUrl || '');
    setError('');
  };

  const updateDraft = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));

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
    setSaving(true);
    setError('');
    try {
      if (!draft.id && !modelFile) throw new Error('Vui lòng chọn mô hình GLB cho mascot.');
      if (!draft.id && !imageFile) throw new Error('Vui lòng chọn ảnh đại diện cho mascot.');
      if (modelFile) await validateGLBFile(modelFile);
      validateMascotImage(imageFile);
      const price = Number(draft.price);
      const stock = Number(draft.stock_quantity);
      if (!draft.name.trim()) throw new Error('Vui lòng nhập tên mascot.');
      if (!draft.description.trim()) throw new Error('Vui lòng nhập mô tả mascot.');
      if (!Number.isFinite(price) || price < 0) throw new Error('Giá bán không hợp lệ.');
      if (!Number.isInteger(stock) || stock < 0) throw new Error('Tồn kho phải là số nguyên không âm.');
      if (!Object.hasOwn(usageLabels, draft.available_in)) throw new Error('Vui lòng chọn mục đích sử dụng.');

      await mascot3dAdminService.saveMascot({
        ...draft,
        name: draft.name.trim(),
        description: draft.description.trim(),
        price,
        stock_quantity: stock,
        active: draft.active !== false
      }, { modelFile, imageFile });
      setDraft(null);
      await load();
    } catch (saveError) {
      setError(saveError.message || 'Không thể lưu mascot.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async mascot => {
    try {
      await mascot3dAdminService.setMascotActive(mascot.id, mascot.active === false);
      await load();
    } catch (toggleError) {
      setError(toggleError.message || 'Không thể cập nhật trạng thái mascot.');
    }
  };

  return (
    <main className="min-h-screen bg-[#f7f5f8] p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap justify-between items-end gap-4">
          <div>
            <p className="text-xs uppercase tracking-[.18em] text-[#bd789e] font-bold">IDOLMATE · ADMIN</p>
            <h1 className="heading text-3xl font-bold mt-2">Quản lý Mascot 3D</h1>
            <p className="text-sm text-[#897e8f] mt-2">Mascot được tải và lưu trực tiếp qua Backend.</p>
          </div>
          <button type="button" onClick={() => openDraft(null)} className="bg-[#44364d] text-white rounded-xl px-4 py-2.5 text-sm flex items-center gap-2">
            <Plus size={16} /> Thêm mascot
          </button>
        </div>

        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {loading ? (
          <p className="py-12 text-center text-sm text-[#897e8f]">Đang tải dữ liệu mascot...</p>
        ) : mascots.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-white p-8 text-center text-sm text-[#897e8f]">
            Backend chưa có mascot nào. Dữ liệu demo không được dùng thay cho dữ liệu thật.
          </div>
        ) : (
          <div className="mt-6 overflow-x-auto rounded-2xl bg-white p-4">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr className="border-b text-xs text-[#897e8f]">
                <th className="py-3">Mascot</th><th>Mô hình GLB</th><th>Mục đích</th><th>Giá</th><th>Tồn kho</th><th>Trạng thái</th><th />
              </tr></thead>
              <tbody>
                {mascots.map(mascot => (
                  <tr key={mascot.id} className="border-b last:border-0">
                    <td className="py-3">
                      <div className="flex items-center gap-3">
                        {mascot.thumbnailUrl
                          ? <img src={mascot.thumbnailUrl} alt="" className="h-12 w-12 rounded-lg object-cover bg-[#faf3f7]" />
                          : <span className="grid h-12 w-12 place-items-center rounded-lg bg-[#faf3f7]"><ImagePlus size={18} /></span>}
                        <div><b>{mascot.name}</b><small className="block text-[#897e8f]">{mascot.description}</small></div>
                      </div>
                    </td>
                    <td>{String(mascot.modelUrl).split('/').pop()}</td>
                    <td>{usageLabels[mascot.available_in] || mascot.available_in}</td>
                    <td>{money(mascot.price)}</td>
                    <td>{mascot.stock_quantity}</td>
                    <td>{mascot.active === false ? 'Đã ẩn' : 'Đang kinh doanh'}</td>
                    <td>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => openDraft(mascot)} className="rounded-lg border p-2" aria-label={`Sửa ${mascot.name}`}><Pencil size={14} /></button>
                        <button type="button" onClick={() => toggleActive(mascot)} className="rounded-lg border px-3 py-2 text-xs">
                          {mascot.active === false ? 'Hiện' : 'Ẩn'}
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
          <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#44364d]/40 p-4">
            <form onSubmit={save} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6">
              <h2 className="heading text-2xl font-bold">{draft.id ? 'Cập nhật mascot' : 'Thêm mascot'}</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold">Tên mascot
                  <input required maxLength={100} value={draft.name} onChange={event => updateDraft('name', event.target.value)} className="mt-1 block w-full rounded-lg border p-2.5" />
                </label>
                <label className="text-xs font-semibold">Mục đích sử dụng
                  <select value={draft.available_in || 'both'} onChange={event => updateDraft('available_in', event.target.value)} className="mt-1 block w-full rounded-lg border p-2.5">
                    <option value="store">Cửa hàng</option><option value="studio">Mascot Studio</option><option value="both">Cửa hàng & Studio</option>
                  </select>
                </label>
                <label className="text-xs font-semibold">Giá bán
                  <input type="number" min="0" step="1" required value={draft.price ?? 0} onChange={event => updateDraft('price', event.target.value)} className="mt-1 block w-full rounded-lg border p-2.5" />
                </label>
                <label className="text-xs font-semibold">Số lượng tồn kho
                  <input type="number" min="0" step="1" required value={draft.stock_quantity ?? 0} onChange={event => updateDraft('stock_quantity', event.target.value)} className="mt-1 block w-full rounded-lg border p-2.5" />
                </label>
                <label className="text-xs font-semibold sm:col-span-2">Mô tả
                  <textarea required maxLength={2000} rows="3" value={draft.description || ''} onChange={event => updateDraft('description', event.target.value)} className="mt-1 block w-full rounded-lg border p-2.5" />
                </label>
                <label className="text-xs font-semibold">Mô hình GLB · tối đa 50 MB
                  <input required={!draft.id} type="file" accept=".glb,model/gltf-binary" onChange={event => setModelFile(event.target.files?.[0] || null)} className="mt-1 block w-full rounded-lg border p-2.5" />
                  <small className="mt-1 block font-normal text-[#897e8f]">{modelFile?.name || (draft.modelUrl ? `Hiện tại: ${String(draft.modelUrl).split('/').pop()}` : 'Chỉ chấp nhận GLB 2.0')}</small>
                </label>
                <label className="text-xs font-semibold">Ảnh đại diện · tối đa 5 MB
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseImage} className="mt-1 block w-full rounded-lg border p-2.5" />
                </label>
                {imagePreview && <img src={imagePreview} alt="Xem trước ảnh đại diện" className="h-32 w-32 rounded-xl object-cover sm:col-span-2" />}
                <label className="flex items-center gap-2 text-xs sm:col-span-2">
                  <input type="checkbox" checked={draft.active !== false} onChange={event => updateDraft('active', event.target.checked)} />
                  Đang kinh doanh
                </label>
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button type="button" onClick={() => setDraft(null)} className="rounded-xl border px-4 py-2 text-sm">Hủy</button>
                <button type="submit" disabled={saving} className="flex items-center gap-2 rounded-xl bg-[#44364d] px-4 py-2 text-sm text-white disabled:opacity-50">
                  <Save size={15} />{saving ? 'Đang lưu...' : 'Lưu mascot'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
