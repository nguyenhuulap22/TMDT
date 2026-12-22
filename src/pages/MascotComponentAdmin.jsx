import React from 'react';
import { Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { componentService } from '../services/componentService';
import ImageUploadField from '../components/admin/ImageUploadField';
import SafeImage from '../components/SafeImage';
import {
  defaultComponentLayerOrder,
  generateAdminCode,
  mascotComponentTypes,
  nextDisplayOrder
} from '../utils/adminFormValues';

const pageSize = 20;

function emptyForm(components, total) {
  return {
    componentCode: generateAdminCode('IDM-CMP'),
    componentType: 'body',
    componentName: '',
    description: '',
    imageUrl: '',
    thumbnailUrl: '',
    recolorMaskUrl: '',
    supportsRecolor: false,
    defaultColor: '',
    additionalPrice: '0.00',
    layerOrder: defaultComponentLayerOrder('body', components),
    displayOrder: Math.max(nextDisplayOrder(components), total),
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
  const imageUrl = form.imageUrl.trim();
  return {
    componentCode: form.componentCode.trim() || generateAdminCode('IDM-CMP'),
    componentType: form.componentType.trim(),
    componentName: form.componentName.trim(),
    description: form.description.trim() || null,
    imageUrl,
    thumbnailUrl: form.thumbnailUrl.trim() || imageUrl,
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
  const [pendingUploadFields, setPendingUploadFields] = React.useState(() => new Set());
  const [unlinkedAssets, setUnlinkedAssets] = React.useState({});
  const [error, setError] = React.useState(null);
  const [fieldErrors, setFieldErrors] = React.useState({});
  const [notice, setNotice] = React.useState('');
  const saveLockRef = React.useRef(false);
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
    setForm(component ? formFromComponent(component) : emptyForm(components, total));
    setError(null);
    setFieldErrors({});
    setNotice('');
    setUnlinkedAssets({});
    setPendingUploadFields(new Set());
  };

  const updateForm = (field, value) => {
    setForm(previous => ({ ...previous, [field]: value }));
    setFieldErrors(previous => ({ ...previous, [field]: '' }));
  };

  const save = async event => {
    event.preventDefault();
    if (saveLockRef.current || uploadingField || pendingUploadFields.size) return;
    saveLockRef.current = true;
    setSaving(true);
    setError(null);
    setFieldErrors({});
    setNotice('');
    try {
      const payload = toPayload(form);
      const nextErrors = {};
      if (!payload.componentName) nextErrors.componentName = 'Vui lòng nhập tên Component.';
      if (!mascotComponentTypes.some(type => type.value === payload.componentType.toLowerCase())) {
        nextErrors.componentType = 'Vui lòng chọn loại Component được hỗ trợ.';
      }
      if (!payload.imageUrl) nextErrors.imageUrl = 'Vui lòng tải ảnh chính lên.';
      if (payload.supportsRecolor && !payload.recolorMaskUrl) {
        nextErrors.recolorMaskUrl = 'Cần tải Recolor mask khi bật chức năng đổi màu.';
      }
      if (Object.keys(nextErrors).length) {
        setFieldErrors(nextErrors);
        setError(new Error('Vui lòng kiểm tra các trường được đánh dấu.'));
        return;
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
      setUnlinkedAssets({});
      setPendingUploadFields(new Set());
      await load();
    } catch (saveError) {
      setError(saveError);
      if (Array.isArray(saveError.details)) {
        setFieldErrors(Object.fromEntries(saveError.details
          .filter(detail => detail?.field)
          .map(detail => [detail.field, detail.message || 'Dữ liệu chưa hợp lệ.'])));
      }
    } finally {
      saveLockRef.current = false;
      setSaving(false);
    }
  };

  const closeEditor = () => {
    if (saving || uploadingField) return;
    if (Object.keys(unlinkedAssets).length && !window.confirm(
      'Ảnh đã tải lên nhưng chưa liên kết với Component. Các asset vẫn được lưu trong danh sách quản lý media. Bạn có chắc muốn đóng?'
    )) return;
    setEditorOpen(false);
    setPendingUploadFields(new Set());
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
                      <SafeImage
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

      {editorOpen && (
        <div className="admin-editor-backdrop">
          <form onSubmit={save} className="admin-editor-form admin-component-editor">
            <header className="admin-editor-header">
              <div><p>Thư viện Mascot Studio</p><h3>{editing ? 'Chỉnh sửa Component' : 'Thêm Component'}</h3></div>
              <button type="button" onClick={closeEditor} aria-label="Đóng" disabled={saving || Boolean(uploadingField)}><X size={16} /></button>
            </header>
            <div className="admin-editor-body">
              {error && <ErrorMessage error={error} />}
              <div className="admin-editor-grid">
                <label className="admin-editor-field">
                  Tên Component <span>*</span>
                  <input required maxLength={100} value={form.componentName} aria-invalid={Boolean(fieldErrors.componentName)} onChange={event => updateForm('componentName', event.target.value)} />
                  {fieldErrors.componentName && <small className="admin-editor-error">{fieldErrors.componentName}</small>}
                </label>
                <label className="admin-editor-field">
                  Loại Component <span>*</span>
                  <select required value={form.componentType} aria-invalid={Boolean(fieldErrors.componentType)} onChange={event => {
                    const componentType = event.target.value;
                    setForm(previous => ({
                      ...previous,
                      componentType,
                      layerOrder: defaultComponentLayerOrder(componentType, components)
                    }));
                    setFieldErrors(previous => ({ ...previous, componentType: '' }));
                  }}>
                    {form.componentType && !mascotComponentTypes.some(type => (
                      type.value === form.componentType.toLowerCase()
                    )) && (
                      <option value={form.componentType} disabled>{form.componentType} · Giá trị hiện tại</option>
                    )}
                    {mascotComponentTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
                  </select>
                  {fieldErrors.componentType && <small className="admin-editor-error">{fieldErrors.componentType}</small>}
                </label>
                <label className="admin-editor-field">
                  Giá cộng thêm (₫)
                  <input required type="number" min="0" step="0.01" value={form.additionalPrice} onChange={event => updateForm('additionalPrice', event.target.value)} />
                </label>
                <label className="admin-editor-field">
                  Trạng thái
                  <select value={form.status} onChange={event => updateForm('status', event.target.value)}>
                    <option value="ACTIVE">Đang hoạt động</option>
                    <option value="INACTIVE">Đã ẩn</option>
                    <option value="HIDDEN">Tạm ẩn</option>
                  </select>
                </label>
                <div className="admin-editor-field admin-editor-wide">
                  <span>Ảnh chính <span>*</span></span>
                  <ImageUploadField
                    label="Ảnh chính Component"
                    folder="components"
                    uploader={componentService.upload}
                    value={form.imageUrl}
                    onChange={value => updateForm('imageUrl', value)}
                    disabled={saving}
                    onAssetUploaded={asset => setUnlinkedAssets(current => ({
                      ...current,
                      imageUrl: [...(current.imageUrl || []), asset]
                    }))}
                    onUploadStateChange={active => setUploadingField(current => (
                      active ? 'imageUrl' : current === 'imageUrl' ? '' : current
                    ))}
                    onPendingChange={active => setPendingUploadFields(current => {
                      const next = new Set(current);
                      if (active) next.add('imageUrl');
                      else next.delete('imageUrl');
                      return next;
                    })}
                  />
                  {fieldErrors.imageUrl && <small className="admin-editor-error">{fieldErrors.imageUrl}</small>}
                </div>
                <label className="admin-editor-checkbox admin-editor-wide">
                  <input type="checkbox" checked={form.supportsRecolor} onChange={event => {
                    const supportsRecolor = event.target.checked;
                    setForm(previous => ({
                      ...previous,
                      supportsRecolor,
                      defaultColor: supportsRecolor && !previous.defaultColor ? '#F6DCE8' : previous.defaultColor
                    }));
                  }} />
                  Cho phép đổi màu Component
                </label>
                {form.supportsRecolor && (
                  <section className="admin-editor-section admin-editor-wide">
                    <label className="admin-editor-field">
                      Màu mặc định <span>*</span>
                      <input type="color" value={form.defaultColor || '#f6dce8'} onChange={event => updateForm('defaultColor', event.target.value)} />
                    </label>
                    <div className="admin-editor-field">
                      <span>Recolor mask <span>*</span></span>
                      <ImageUploadField
                        label="Recolor mask"
                        folder="components"
                        uploader={componentService.upload}
                        value={form.recolorMaskUrl}
                        onChange={value => updateForm('recolorMaskUrl', value)}
                        disabled={saving}
                        onAssetUploaded={asset => setUnlinkedAssets(current => ({
                          ...current,
                          recolorMaskUrl: [...(current.recolorMaskUrl || []), asset]
                        }))}
                        onUploadStateChange={active => setUploadingField(current => (
                          active ? 'recolorMaskUrl' : current === 'recolorMaskUrl' ? '' : current
                        ))}
                        onPendingChange={active => setPendingUploadFields(current => {
                          const next = new Set(current);
                          if (active) next.add('recolorMaskUrl');
                          else next.delete('recolorMaskUrl');
                          return next;
                        })}
                      />
                      {fieldErrors.recolorMaskUrl && <small className="admin-editor-error">{fieldErrors.recolorMaskUrl}</small>}
                    </div>
                  </section>
                )}
                <details className="admin-editor-advanced admin-editor-wide">
                  <summary>Cài đặt nâng cao · Mã, thumbnail và thứ tự lớp</summary>
                  <div className="admin-editor-advanced-content">
                    <label className="admin-editor-field">Mã Component tự tạo<input value={form.componentCode} readOnly /></label>
                    <label className="admin-editor-field">Mô tả<textarea rows="2" value={form.description} onChange={event => updateForm('description', event.target.value)} /></label>
                    <div className="admin-editor-field">
                      <span>Thumbnail riêng (mặc định dùng ảnh chính)</span>
                      <ImageUploadField
                        label="Thumbnail Component"
                        folder="components"
                        uploader={componentService.upload}
                        value={form.thumbnailUrl}
                        onChange={value => updateForm('thumbnailUrl', value)}
                        disabled={saving}
                        onAssetUploaded={asset => setUnlinkedAssets(current => ({
                          ...current,
                          thumbnailUrl: [...(current.thumbnailUrl || []), asset]
                        }))}
                        onUploadStateChange={active => setUploadingField(current => (
                          active ? 'thumbnailUrl' : current === 'thumbnailUrl' ? '' : current
                        ))}
                        onPendingChange={active => setPendingUploadFields(current => {
                          const next = new Set(current);
                          if (active) next.add('thumbnailUrl');
                          else next.delete('thumbnailUrl');
                          return next;
                        })}
                      />
                    </div>
                    <div className="admin-editor-grid">
                      <label className="admin-editor-field">Thứ tự layer<input type="number" step="1" value={form.layerOrder} onChange={event => updateForm('layerOrder', event.target.value)} /></label>
                      <label className="admin-editor-field">Thứ tự hiển thị<input type="number" min="0" step="1" value={form.displayOrder} onChange={event => updateForm('displayOrder', event.target.value)} /></label>
                    </div>
                  </div>
                </details>
              </div>
              {notice && <p role="status" className="admin-success">{notice}</p>}
            </div>
            <footer className="admin-editor-footer">
              <button type="button" className="admin-editor-secondary" onClick={closeEditor} disabled={saving || Boolean(uploadingField)}>Hủy</button>
              <button type="submit" className="admin-editor-primary" disabled={saving || Boolean(uploadingField) || pendingUploadFields.size > 0}>
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Tạo Component'}
              </button>
            </footer>
          </form>
        </div>
      )}
    </section>
  );
}
