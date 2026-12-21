import React from 'react';
import { Image, Layers, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { componentService } from '../services/componentService';
import { mascotTemplateService } from '../services/mascotTemplateService';
import ImageUploadField from '../components/admin/ImageUploadField';
import SafeImage from '../components/SafeImage';

const pageSize = 20;

function emptyTemplate() {
  return {
    templateCode: '',
    templateName: '',
    description: '',
    previewImageUrl: '',
    rendererType: 'SVG',
    canvasWidth: 500,
    canvasHeight: 500,
    version: 1,
    status: 'ACTIVE',
    displayOrder: 0,
    components: []
  };
}

function linkFromResponse(link) {
  return {
    componentId: String(link.componentId),
    component: link.component,
    isRequired: Boolean(link.isRequired),
    isDefault: Boolean(link.isDefault),
    positionX: String(link.positionX ?? '0.00'),
    positionY: String(link.positionY ?? '0.00'),
    scale: String(link.scale ?? '1.00'),
    rotation: String(link.rotation ?? '0.00'),
    layerOrder: Number(link.layerOrder ?? 0),
    displayOrder: Number(link.displayOrder ?? 0)
  };
}

function templateForm(template) {
  return {
    templateCode: template.templateCode || '',
    templateName: template.templateName || '',
    description: template.description || '',
    previewImageUrl: template.previewImageUrl || '',
    rendererType: template.rendererType || 'SVG',
    canvasWidth: template.canvasWidth ?? 500,
    canvasHeight: template.canvasHeight ?? 500,
    version: template.version ?? 1,
    status: template.status || 'ACTIVE',
    displayOrder: template.displayOrder ?? 0,
    components: (template.components || []).map(linkFromResponse)
  };
}

function ErrorMessage({ error }) {
  if (!error) return null;
  const details = Array.isArray(error.details) ? error.details : [];
  return (
    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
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

export default function MascotTemplateAdmin() {
  const [templates, setTemplates] = React.useState([]);
  const [components, setComponents] = React.useState([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [filters, setFilters] = React.useState({ q: '', status: '' });
  const [loading, setLoading] = React.useState(true);
  const [componentsLoading, setComponentsLoading] = React.useState(true);
  const [editing, setEditing] = React.useState(null);
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editorLoading, setEditorLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [pendingUpload, setPendingUpload] = React.useState(false);
  const [unlinkedAssets, setUnlinkedAssets] = React.useState([]);
  const [selectedComponentId, setSelectedComponentId] = React.useState('');
  const [linksDirty, setLinksDirty] = React.useState(false);
  const [form, setForm] = React.useState(emptyTemplate);
  const [error, setError] = React.useState(null);
  const [componentError, setComponentError] = React.useState(null);
  const [notice, setNotice] = React.useState('');
  const saveLockRef = React.useRef(false);

  const loadTemplates = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await mascotTemplateService.listAdmin({
        page,
        limit: pageSize,
        ...(filters.q ? { q: filters.q } : {}),
        ...(filters.status ? { status: filters.status } : {})
      });
      setTemplates(response.data.templates || []);
      setTotal(response.data.total || 0);
      setTotalPages(Math.max(response.data.totalPages || 0, 1));
    } catch (loadError) {
      setError(loadError);
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  const loadComponents = React.useCallback(async () => {
    setComponentsLoading(true);
    setComponentError(null);
    try {
      const firstResponse = await componentService.listAdmin({ page: 1, limit: 100 });
      const data = firstResponse.data;
      const allComponents = [...(data.components || [])];
      const pages = Math.max(data.totalPages || 1, 1);
      for (let nextPage = 2; nextPage <= pages; nextPage += 1) {
        const response = await componentService.listAdmin({ page: nextPage, limit: 100 });
        allComponents.push(...(response.data.components || []));
      }
      setComponents(allComponents);
    } catch (loadError) {
      setComponentError(loadError);
    } finally {
      setComponentsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  React.useEffect(() => {
    loadComponents();
  }, [loadComponents]);

  const openNew = () => {
    setEditing(null);
    setForm(emptyTemplate());
    setLinksDirty(true);
    setSelectedComponentId('');
    setError(null);
    setNotice('');
    setPendingUpload(false);
    setUnlinkedAssets([]);
    setEditorOpen(true);
  };

  const openEdit = async template => {
    setEditorLoading(true);
    setError(null);
    setNotice('');
    try {
      const response = await mascotTemplateService.getAdmin(template.id);
      const detail = response.data.template;
      setEditing(detail);
      setForm(templateForm(detail));
      setLinksDirty(false);
      setSelectedComponentId('');
      setPendingUpload(false);
      setUnlinkedAssets([]);
      setEditorOpen(true);
    } catch (loadError) {
      setError(loadError);
    } finally {
      setEditorLoading(false);
    }
  };

  const updateForm = (field, value) => {
    setForm(previous => ({ ...previous, [field]: value }));
  };

  const addComponent = () => {
    const component = components.find(item => String(item.id) === selectedComponentId);
    if (!component || component.status !== 'ACTIVE'
      || form.components.some(link => link.componentId === String(component.id))) return;
    setForm(previous => ({
      ...previous,
      components: [...previous.components, {
        componentId: String(component.id),
        component,
        isRequired: false,
        isDefault: false,
        positionX: '0',
        positionY: '0',
        scale: '1',
        rotation: '0',
        layerOrder: Number(component.layerOrder || 0),
        displayOrder: previous.components.length
      }]
    }));
    setLinksDirty(true);
    setSelectedComponentId('');
  };

  const updateLink = (componentId, field, value) => {
    setForm(previous => {
      const selected = previous.components.find(link => link.componentId === componentId);
      const component = components.find(item => String(item.id) === componentId) || selected?.component;
      const componentType = component?.componentType?.toLowerCase();
      return {
        ...previous,
        components: previous.components.map(link => {
          if (field === 'isDefault' && value && componentType
            && (components.find(item => String(item.id) === link.componentId) || link.component)
              ?.componentType?.toLowerCase() === componentType) {
            return { ...link, isDefault: link.componentId === componentId };
          }
          return link.componentId === componentId ? { ...link, [field]: value } : link;
        })
      };
    });
    setLinksDirty(true);
  };

  const removeComponent = componentId => {
    setForm(previous => ({
      ...previous,
      components: previous.components.filter(link => link.componentId !== componentId)
    }));
    setLinksDirty(true);
  };

  const save = async event => {
    event.preventDefault();
    if (saveLockRef.current || uploading || pendingUpload) return;
    setError(null);
    setNotice('');
    const hasComponents = form.components.length > 0;
    if (!form.templateCode.trim() || !form.templateName.trim()) {
      setError(new Error('Vui lòng nhập mã và tên Template.'));
      return;
    }
    if ((!editing || linksDirty) && !hasComponents) {
      setError(new Error('Template cần liên kết ít nhất một Mascot Component.'));
      return;
    }
    const componentById = new Map(components.map(item => [String(item.id), item]));
    const defaultTypes = new Set();
    for (const link of form.components) {
      if (!link.isDefault) continue;
      const type = (componentById.get(link.componentId) || link.component)?.componentType?.toLowerCase();
      if (type && defaultTypes.has(type)) {
        setError(new Error(`Chỉ được chọn một Component mặc định cho mỗi loại (${type}).`));
        return;
      }
      if (type) defaultTypes.add(type);
    }

    saveLockRef.current = true;
    setSaving(true);
    try {
      const payload = {
        templateCode: form.templateCode.trim(),
        templateName: form.templateName.trim(),
        description: form.description.trim() || null,
        previewImageUrl: form.previewImageUrl.trim() || null,
        rendererType: form.rendererType.trim(),
        canvasWidth: Number(form.canvasWidth),
        canvasHeight: Number(form.canvasHeight),
        version: Number(form.version),
        status: form.status,
        displayOrder: Number(form.displayOrder)
      };
      if (!editing || linksDirty) {
        payload.components = form.components.map((link, index) => ({
          componentId: link.componentId,
          isRequired: Boolean(link.isRequired),
          isDefault: Boolean(link.isDefault),
          positionX: Number(link.positionX),
          positionY: Number(link.positionY),
          scale: Number(link.scale),
          rotation: Number(link.rotation),
          layerOrder: Number(link.layerOrder),
          displayOrder: Number(link.displayOrder ?? index)
        }));
      }

      if (editing) {
        await mascotTemplateService.update(editing.id, payload);
        setNotice('Đã cập nhật Mascot Template.');
      } else {
        await mascotTemplateService.create(payload);
        setNotice('Đã tạo Mascot Template.');
      }
      setEditorOpen(false);
      setUnlinkedAssets([]);
      setPendingUpload(false);
      await loadTemplates();
    } catch (saveError) {
      setError(saveError);
    } finally {
      saveLockRef.current = false;
      setSaving(false);
    }
  };

  const closeEditor = () => {
    if (saving || uploading) return;
    if (unlinkedAssets.length && !window.confirm(
      'Ảnh đã tải lên nhưng chưa liên kết với Template. Asset vẫn được giữ trong danh sách quản lý media. Bạn có chắc muốn đóng?'
    )) return;
    setEditorOpen(false);
    setPendingUpload(false);
  };

  const remove = async template => {
    if (!window.confirm(`Xóa Mascot Template “${template.templateName}”?`)) return;
    setError(null);
    setNotice('');
    try {
      await mascotTemplateService.remove(template.id);
      setNotice('Đã xóa Mascot Template.');
      if (templates.length === 1 && page > 1) setPage(value => value - 1);
      else await loadTemplates();
    } catch (deleteError) {
      setError(deleteError);
    }
  };

  const applyFilters = event => {
    event.preventDefault();
    setPage(1);
    setFilters({ q: search.trim(), status: statusFilter });
  };

  const availableToAdd = components.filter(component => (
    component.status === 'ACTIVE'
    && !form.components.some(link => link.componentId === String(component.id))
  ));
  const componentMap = new Map(components.map(component => [String(component.id), component]));

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#44364d]">Mascot Templates · {total}</h2>
          <p className="mt-1 text-xs text-[#897e8f]">Quản lý mẫu mascot, ảnh xem trước và các Component liên kết.</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-xl bg-[#44364d] px-4 py-2.5 text-xs font-semibold text-white"
        >
          <Plus size={15} /> Thêm Template
        </button>
      </div>

      <ErrorMessage error={error} />
      {componentError && <ErrorMessage error={componentError} />}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4">
        <label className="min-w-[220px] flex-1 text-xs font-semibold text-[#54495b]">
          Tìm Template
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Tên hoặc mã Template"
            className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal"
          />
        </label>
        <label className="w-44 text-xs font-semibold text-[#54495b]">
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
          <Search size={14} /> Lọc
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl bg-white p-4">
        {loading ? (
          <p className="py-12 text-center text-sm text-[#897e8f]">Đang tải Mascot Templates...</p>
        ) : templates.length === 0 ? (
          <p className="py-12 text-center text-sm text-[#897e8f]">Không tìm thấy Mascot Template.</p>
        ) : (
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead>
              <tr className="border-b text-[#897e8f]">
                <th className="py-3">Template</th>
                <th>Mã</th>
                <th>Renderer / Canvas</th>
                <th>Components</th>
                <th>Version</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {templates.map(template => (
                <tr key={template.id} className="border-b last:border-0">
                  <td className="py-3">
                    <div className="flex items-center gap-3">
                      {template.previewImageUrl
                        ? <SafeImage src={template.previewImageUrl} alt="" className="h-12 w-12 rounded-lg border object-contain" />
                        : <span className="grid h-12 w-12 place-items-center rounded-lg border bg-[#faf7f9] text-[#927b9c]"><Image size={18} /></span>}
                      <div>
                        <b>{template.templateName}</b>
                        <small className="block text-[#897e8f]">ID {template.id}</small>
                      </div>
                    </div>
                  </td>
                  <td>{template.templateCode}</td>
                  <td>{template.rendererType} · {template.canvasWidth} × {template.canvasHeight}</td>
                  <td>
                    <span>{template.components?.length || 0} liên kết</span>
                    <small className="block max-w-[190px] truncate text-[#897e8f]">
                      {(template.components || []).map(link => link.component?.componentName).filter(Boolean).join(', ') || '—'}
                    </small>
                  </td>
                  <td>{template.version}</td>
                  <td>{template.status}</td>
                  <td>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(template)}
                        disabled={editorLoading}
                        aria-label={`Sửa ${template.templateName}`}
                        className="rounded-lg border p-2 disabled:opacity-40"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(template)}
                        aria-label={`Xóa ${template.templateName}`}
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
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#44364d]/40 p-4">
          <form onSubmit={save} className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#44364d]">{editing ? 'Sửa Mascot Template' : 'Thêm Mascot Template'}</h2>
              <button type="button" onClick={closeEditor} aria-label="Đóng" disabled={saving || uploading} className="rounded-lg border p-2 disabled:opacity-50"><X size={16} /></button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-semibold text-[#54495b]">
                Mã Template
                <input required maxLength={50} value={form.templateCode} onChange={event => updateForm('templateCode', event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal" />
              </label>
              <label className="text-xs font-semibold text-[#54495b]">
                Tên Template
                <input required maxLength={100} value={form.templateName} onChange={event => updateForm('templateName', event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal" />
              </label>
              <label className="text-xs font-semibold text-[#54495b]">
                Renderer
                <input required maxLength={20} value={form.rendererType} onChange={event => updateForm('rendererType', event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal" />
              </label>
              {[
                ['canvasWidth', 'Canvas width', 1],
                ['canvasHeight', 'Canvas height', 1],
                ['version', 'Version', 1],
                ['displayOrder', 'Thứ tự hiển thị', 0]
              ].map(([field, label, min]) => (
                <label key={field} className="text-xs font-semibold text-[#54495b]">
                  {label}
                  <input required type="number" min={min} step={1} value={form[field]} onChange={event => updateForm(field, event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal" />
                </label>
              ))}
              <label className="text-xs font-semibold text-[#54495b]">
                Trạng thái
                <select value={form.status} onChange={event => updateForm('status', event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e8dde5] bg-white px-3 py-2 font-normal">
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                  <option value="HIDDEN">HIDDEN</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[#54495b] sm:col-span-2 lg:col-span-3">
                Mô tả
                <textarea rows={2} value={form.description} onChange={event => updateForm('description', event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal" />
              </label>
              <div className="text-xs font-semibold text-[#54495b] sm:col-span-2 lg:col-span-3">
                <label>Ảnh tổng thể / ảnh xem trước
                  <input value={form.previewImageUrl} onChange={event => updateForm('previewImageUrl', event.target.value)} placeholder="URL HTTPS hoặc đường dẫn ảnh cũ" className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-3 py-2 font-normal" />
                </label>
                <span className="mt-2 flex items-center gap-2 text-[10px] font-normal text-[#897e8f]">
                  <Upload size={13} /> Tải JPEG, PNG hoặc WebP lên Cloudinary · tối đa 5 MiB
                </span>
                <ImageUploadField
                  label="Ảnh xem trước Template"
                  folder="templates"
                  uploader={mascotTemplateService.upload}
                  value={form.previewImageUrl}
                  onChange={value => updateForm('previewImageUrl', value)}
                  disabled={saving}
                  onAssetUploaded={asset => setUnlinkedAssets(current => [...current, asset])}
                  onUploadStateChange={setUploading}
                  onPendingChange={setPendingUpload}
                />
              </div>
            </div>

            <section className="mt-6 border-t pt-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h3 className="font-bold text-[#44364d]">Liên kết Mascot Components</h3>
                  <p className="mt-1 text-[11px] text-[#897e8f]">Chỉ Component đang ACTIVE có thể được liên kết mới.</p>
                </div>
                <div className="flex min-w-[280px] flex-1 gap-2 sm:max-w-xl">
                  <select
                    value={selectedComponentId}
                    onChange={event => setSelectedComponentId(event.target.value)}
                    disabled={componentsLoading || availableToAdd.length === 0}
                    className="min-w-0 flex-1 rounded-lg border border-[#e8dde5] bg-white px-3 py-2 text-xs"
                  >
                    <option value="">{componentsLoading ? 'Đang tải Components...' : 'Chọn Component để liên kết'}</option>
                    {availableToAdd.map(component => (
                      <option key={component.id} value={component.id}>
                        {component.componentName} · {component.componentType} · {component.componentCode}
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={addComponent} disabled={!selectedComponentId} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs disabled:opacity-40">
                    <Plus size={13} /> Thêm
                  </button>
                </div>
              </div>

              {componentError && <p className="mt-3 text-xs text-rose-700">Không tải được danh sách Component; vui lòng thử tải lại trang.</p>}
              {form.components.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed p-5 text-center text-xs text-[#897e8f]">Chưa liên kết Component nào. Cần ít nhất một liên kết để tạo Template.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {form.components.map((link, index) => {
                    const component = componentMap.get(link.componentId) || link.component;
                    const inactive = component?.status !== 'ACTIVE';
                    return (
                      <div key={link.componentId} className="rounded-xl border border-[#eee5eb] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            {component?.thumbnailUrl || component?.imageUrl
                              ? <SafeImage src={component.thumbnailUrl || component.imageUrl} alt="" className="h-11 w-11 rounded-lg border object-contain" />
                              : <span className="grid h-11 w-11 place-items-center rounded-lg border bg-[#faf7f9]"><Layers size={16} /></span>}
                            <div>
                              <b className="text-xs">{component?.componentName || `Component ${link.componentId}`}</b>
                              <small className="block text-[10px] text-[#897e8f]">{component?.componentCode} · {component?.componentType} · ID {link.componentId}{inactive ? ' · INACTIVE' : ''}</small>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[11px]">
                            <label className="flex items-center gap-1.5"><input type="checkbox" checked={link.isRequired} onChange={event => updateLink(link.componentId, 'isRequired', event.target.checked)} /> Bắt buộc</label>
                            <label className="flex items-center gap-1.5"><input type="checkbox" checked={link.isDefault} onChange={event => updateLink(link.componentId, 'isDefault', event.target.checked)} /> Mặc định</label>
                            <button type="button" onClick={() => removeComponent(link.componentId)} aria-label={`Bỏ liên kết ${component?.componentName || link.componentId}`} className="rounded-lg border p-2 text-rose-600"><Trash2 size={13} /></button>
                          </div>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                          {[
                            ['positionX', 'Vị trí X', 'any', '0.01'],
                            ['positionY', 'Vị trí Y', 'any', '0.01'],
                            ['scale', 'Scale', '0.01', '0.01'],
                            ['rotation', 'Góc xoay', 'any', '0.01'],
                            ['layerOrder', 'Layer', '-2147483648', '1'],
                            ['displayOrder', 'Thứ tự', '0', '1']
                          ].map(([field, label, min, step]) => (
                            <label key={field} className="text-[10px] font-semibold text-[#746b78]">
                              {label}
                              <input
                                type="number"
                                min={min === 'any' ? undefined : min}
                                step={step}
                                value={link[field]}
                                onChange={event => updateLink(link.componentId, field, field === 'layerOrder' || field === 'displayOrder' ? Number(event.target.value) : event.target.value)}
                                className="mt-1 block w-full rounded-lg border border-[#e8dde5] px-2 py-1.5 font-normal"
                              />
                            </label>
                          ))}
                        </div>
                        {inactive && <p className="mt-2 text-[10px] text-amber-700">Component này không còn ACTIVE; Backend sẽ từ chối cập nhật liên kết cho đến khi Component được kích hoạt hoặc gỡ khỏi Template.</p>}
                        {index > 0 && <span className="sr-only">Liên kết thứ {index + 1}</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <ErrorMessage error={error} />
            {notice && <p role="status" className="mt-3 text-xs text-emerald-700">{notice}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={closeEditor} disabled={saving || uploading} className="rounded-xl border px-4 py-2 text-sm disabled:opacity-50">Hủy</button>
              <button type="submit" disabled={saving || uploading || pendingUpload || componentsLoading} className="rounded-xl bg-[#44364d] px-4 py-2 text-sm text-white disabled:opacity-50">
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Tạo Template'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
