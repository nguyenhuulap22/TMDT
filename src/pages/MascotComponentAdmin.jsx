import React from 'react';
import { Pencil, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { componentService } from '../services/componentService';

const pageSize = 20;
const imageFields = [
  ['imageUrl', 'Ảnh chính'],
  ['thumbnailUrl', 'Ảnh thumbnail'],
  ['recolorMaskUrl', 'Recolor mask']
];

function emptyForm() {
  return {
    componentCode: '',
    componentType: '',
    componentName: '',
    description: '',
    imageUrl: '',
    thumbnailUrl: '',
    recolorMaskUrl: '',
    supportsRecolor: false,
    defaultColor: '',
    additionalPrice: '0.00',
    layerOrder: 0,
    displayOrder: 0,
    status: 'ACTIVE'
  };
}

function formFromComponent(component) {
  return {
    componentCode: component.componentCode || '',
    componentType: component.componentType || '',
    componentName: component.componentName || '',
    description: component.description || '',
    imageUrl: component.imageUrl || '',
    thumbnailUrl: component.thumbnailUrl || '',
    recolorMaskUrl: component.recolorMaskUrl || '',
    supportsRecolor: Boolean(component.supportsRecolor),
    defaultColor: component.defaultColor || '',
    additionalPrice: component.additionalPrice || '0.00',
    layerOrder: component.layerOrder ?? 0,
    displayOrder: component.displayOrder ?? 0,
    status: component.status || 'ACTIVE'
  };
}

function toPayload(form) {
  return {
    componentCode: form.componentCode.trim(),
    componentType: form.componentType.trim(),
    componentName: form.componentName.trim(),
    description: form.description.trim() || null,
    imageUrl: form.imageUrl.trim(),
    thumbnailUrl: form.thumbnailUrl.trim() || null,
    recolorMaskUrl: form.recolorMaskUrl.trim() || null,
    supportsRecolor: form.supportsRecolor,
    defaultColor: form.defaultColor.trim() || null,
    additionalPrice: String(form.additionalPrice || '0'),
    layerOrder: Number(form.layerOrder),
    displayOrder: Number(form.displayOrder),
    status: form.status
  };
}

function ErrorMessage({ error }) {
  if (!error) return null;
  const details = Array.isArray(error.details) ? error.details : [];
  return (
    <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
      {error.status ? <b className="mr-1">HTTP {error.status}:</b> : null}
      {error.message || 'Không thể hoàn tất yêu cầu.'}
      {details.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-xs">
          {details.map((detail, index) => (
            <li key={`${index}-${typeof detail === 'string' ? detail : detail?.field || ''}`}>
              {typeof detail === 'string' ? detail : detail?.message || detail?.field || 'Dữ liệu không hợp lệ'}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function MascotComponentAdmin() {
  const [components, setComponents] = React.useState([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [appliedFilters, setAppliedFilters] = React.useState({ q: '', type: '', status: '' });
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [uploadingField, setUploadingField] = React.useState('');
  const [error, setError] = React.useState(null);
  const [notice, setNotice] = React.useState('');
  const [editing, setEditing] = React.useState(null);
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [form, setForm] = React.useState(emptyForm);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await componentService.listAdmin({
        page,
        limit: pageSize,
        ...(appliedFilters.q ? { q: appliedFilters.q } : {}),
        ...(appliedFilters.type ? { type: appliedFilters.type } : {}),
        ...(appliedFilters.status ? { status: appliedFilters.status } : {})
      });
      setComponents(response.data.components || []);
      setTotal(response.data.total || 0);
      setTotalPages(Math.max(response.data.totalPages || 0, 1));
    } catch (loadError) {
      setError(loadError);
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, page]);

  React.useEffect(() => {
    load();
  }, [load]);

  const applyFilters = event => {
    event.preventDefault();
    setPage(1);
    setAppliedFilters({
      q: search.trim(),
      type: typeFilter.trim(),
      status: statusFilter
    });
  };

  const openEditor = component => {
    setEditing(component || null);
    setEditorOpen(true);
    setForm(component ? formFromComponent(component) : emptyForm());
    setError(null);
    setNotice('');
  };

  const updateForm = (field, value) => {
    setForm(previous => ({ ...previous, [field]: value }));
  };

  const uploadImage = async (field, event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError(new Error('Chỉ hỗ trợ JPEG, PNG hoặc WebP.'));
      input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(new Error('Ảnh không được vượt quá 5 MiB.'));
      input.value = '';
      return;
    }

    setUploadingField(field);
    setError(null);
    setNotice('');
    try {
      const response = await componentService.upload(file);
      const secureUrl = response.data?.secure_url;
      if (typeof secureUrl !== 'string' || !secureUrl.startsWith('https://')) {
        throw new Error('Media API không trả về secure_url hợp lệ.');
      }
      updateForm(field, secureUrl);
      setNotice(`Đã tải ${file.name} lên Cloudinary.`);
    } catch (uploadError) {
      setError(uploadError);
    } finally {
      setUploadingField('');
      input.value = '';
    }
  };

  const save = async event => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice('');
    try {
      const payload = toPayload(form);
      if (!payload.componentCode || !payload.componentType || !payload.componentName || !payload.imageUrl) {
        throw new Error('Vui lòng nhập mã, loại, tên và ảnh chính của Component.');
      }
      if (editing) {
        await componentService.update(editing.id, payload);
        setNotice('Đã cập nhật Mascot Component.');
      } else {
        await componentService.create(payload);
        setNotice('Đã tạo Mascot Component.');
      }
      setEditing(null);
      setEditorOpen(false);
      await load();
    } catch (saveError) {
      setError(saveError);
    } finally {
      setSaving(false);
    }
  };

  const remove = async component => {
    if (!window.confirm(`Xóa Component “${component.componentName}”?`)) return;
    setError(null);
    setNotice('');
    try {
      await componentService.remove(component.id);
      setNotice('Đã xóa Mascot Component.');
      if (components.length === 1 && page > 1) setPage(value => value - 1);
      else await load();
    } catch (deleteError) {
      setError(deleteError);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#44364d]">Mascot Components · {total}</h2>
          <p className="mt-1 text-xs text-[#897e8f]">Quản lý thành phần Studio và ảnh được lưu trên Cloudinary.</p>
        </div>
        <button
          type="button"
          onClick={() => openEditor(null)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#44364d] px-4 py-2.5 text-xs font-semibold text-white"
        >
          <Plus size={15} /> Thêm Component
        </button>
      </div>

      <ErrorMessage error={error} />
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4">
        <label className="min-w-[220px] flex-1 text-xs font-semibold text-[#54495b]">
          Tìm Component
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Tên hoặc mã Component"
            className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal"
          />
        </label>
        <label className="w-40 text-xs font-semibold text-[#54495b]">
          Loại
          <input
            value={typeFilter}
            onChange={event => setTypeFilter(event.target.value)}
            placeholder="Ví dụ: BODY"
            className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal"
          />
        </label>
        <label className="w-40 text-xs font-semibold text-[#54495b]">
          Trạng thái
          <select
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value)}
            className="mt-1 block w-full rounded-lg border border-[#e8dde5] bg-white px-3 py-2 font-normal"
          >
            <option value="">Tất cả</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
            <option value="HIDDEN">HIDDEN</option>
          </select>
        </label>
        <button type="submit" className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs">
          <RefreshCw size={14} /> Lọc
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl bg-white p-4">
        {loading ? (
          <p className="py-12 text-center text-sm text-[#897e8f]">Đang tải Components...</p>
        ) : components.length === 0 ? (
          <p className="py-12 text-center text-sm text-[#897e8f]">Không tìm thấy Mascot Component.</p>
        ) : (
          <table className="w-full min-w-[850px] text-left text-xs">
            <thead>
              <tr className="border-b text-[#897e8f]">
                <th className="py-3">Component</th>
                <th>Mã</th>
                <th>Loại</th>
                <th>Giá thêm</th>
                <th>Thứ tự</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {components.map(component => (
                <tr key={component.id} className="border-b last:border-0">
                  <td className="py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={component.thumbnailUrl || component.imageUrl}
                        alt=""
                        className="h-12 w-12 rounded-lg border object-contain"
                      />
                      <div><b>{component.componentName}</b><small className="block text-[#897e8f]">ID {component.id}</small></div>
                    </div>
                  </td>
                  <td>{component.componentCode}</td>
                  <td>{component.componentType}</td>
                  <td>{component.additionalPrice}</td>
                  <td>{component.displayOrder} / {component.layerOrder}</td>
                  <td>{component.status}</td>
                  <td>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEditor(component)}
                        aria-label={`Sửa ${component.componentName}`}
                        className="rounded-lg border p-2"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(component)}
                        aria-label={`Xóa ${component.componentName}`}
                        className="rounded-lg border p-2 text-rose-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-[#897e8f]">
          <span>Trang {page} / {totalPages} · {total} kết quả</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Trước</button>
            <button type="button" disabled={page >= totalPages || loading} onClick={() => setPage(value => value + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Sau</button>
          </div>
        </div>
      </div>

      {editorOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#44364d]/40 p-4">
          <form onSubmit={save} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#44364d]">{editing ? 'Sửa Mascot Component' : 'Thêm Mascot Component'}</h2>
              <button type="button" onClick={() => setEditorOpen(false)} aria-label="Đóng" className="rounded-lg border p-2"><X size={16} /></button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {[
                ['componentCode', 'Mã Component', true],
                ['componentType', 'Loại Component', true],
                ['componentName', 'Tên Component', true],
                ['additionalPrice', 'Giá cộng thêm', true],
                ['layerOrder', 'Thứ tự layer', true],
                ['displayOrder', 'Thứ tự hiển thị', true]
              ].map(([field, label, required]) => (
                <label key={field} className="text-xs font-semibold text-[#54495b]">
                  {label}
                  <input
                    required={required}
                    type={field === 'additionalPrice' || field.endsWith('Order') ? 'number' : 'text'}
                    min={field === 'additionalPrice' || field === 'displayOrder' ? 0 : undefined}
                    step={field === 'additionalPrice' ? '0.01' : field.endsWith('Order') ? 1 : undefined}
                    value={form[field]}
                    onChange={event => updateForm(field, event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal"
                  />
                </label>
              ))}
              <label className="text-xs font-semibold text-[#54495b] sm:col-span-2">
                Mô tả
                <textarea value={form.description} onChange={event => updateForm('description', event.target.value)} rows={2} className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal" />
              </label>
              <label className="text-xs font-semibold text-[#54495b]">
                Màu mặc định (hex)
                <input value={form.defaultColor} onChange={event => updateForm('defaultColor', event.target.value)} placeholder="#F6DCE8" className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal" />
              </label>
              <label className="text-xs font-semibold text-[#54495b]">
                Trạng thái
                <select value={form.status} onChange={event => updateForm('status', event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e8dde5] bg-white px-3 py-2 font-normal">
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                  <option value="HIDDEN">HIDDEN</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#54495b] sm:col-span-2">
                <input type="checkbox" checked={form.supportsRecolor} onChange={event => updateForm('supportsRecolor', event.target.checked)} />
                Cho phép đổi màu (cần có Recolor mask)
              </label>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {imageFields.map(([field, label]) => (
                <label key={field} className="text-xs font-semibold text-[#54495b]">
                  {label}
                  <input
                    value={form[field]}
                    onChange={event => updateForm(field, event.target.value)}
                    placeholder="URL HTTPS hoặc đường dẫn ảnh cũ"
                    className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal"
                  />
                  <span className="mt-2 block text-[10px] font-normal text-[#897e8f]">Hoặc tải JPEG, PNG, WebP (tối đa 5 MiB)</span>
                  <span className="mt-1 inline-flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-2 font-normal">
                    <Upload size={14} />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={Boolean(uploadingField) || saving}
                      onChange={event => uploadImage(field, event)}
                      className="min-w-0 flex-1 text-[10px]"
                    />
                  </span>
                  {form[field] && <img src={form[field]} alt={`${label} preview`} className="mt-2 h-16 w-16 rounded-lg border bg-[linear-gradient(45deg,#f3f0f4_25%,transparent_25%,transparent_75%,#f3f0f4_75%),linear-gradient(45deg,#f3f0f4_25%,white_25%,white_75%,#f3f0f4_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px] object-contain" />}
                  {uploadingField === field && <span className="mt-1 block text-[10px] text-[#806a8c]">Đang tải lên...</span>}
                </label>
              ))}
            </div>

            <ErrorMessage error={error} />
            {notice && <p role="status" className="mt-3 text-xs text-emerald-700">{notice}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setEditorOpen(false)} disabled={saving || Boolean(uploadingField)} className="rounded-xl border px-4 py-2 text-sm disabled:opacity-50">Hủy</button>
              <button type="submit" disabled={saving || Boolean(uploadingField)} className="rounded-xl bg-[#44364d] px-4 py-2 text-sm text-white disabled:opacity-50">
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Tạo Component'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  );
}
