import React from 'react';
import { Image, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { componentService } from '../services/componentService';
import { mascotTemplateService } from '../services/mascotTemplateService';
import ImageUploadField from '../components/admin/ImageUploadField';
import SafeImage from '../components/SafeImage';
import { generateAdminCode, nextDisplayOrder } from '../utils/adminFormValues';

const pageSize = 20;

function emptyTemplate(displayOrder = 0) {
  return {
    templateCode: generateAdminCode('IDM-TPL'),
    templateName: '',
    description: '',
    previewImageUrl: '',
    rendererType: 'SVG',
    canvasWidth: 500,
    canvasHeight: 500,
    version: 1,
    status: 'ACTIVE',
    displayOrder,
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
  const [fieldErrors, setFieldErrors] = React.useState({});
  const [componentError, setComponentError] = React.useState(null);
  const [notice, setNotice] = React.useState('');
  const [componentSearch, setComponentSearch] = React.useState('');
  const [componentPickerOpen, setComponentPickerOpen] = React.useState(false);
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
    setForm(emptyTemplate(Math.max(nextDisplayOrder(templates), total)));
    setLinksDirty(true);
    setSelectedComponentId('');
    setComponentSearch('');
    setComponentPickerOpen(false);
    setError(null);
    setFieldErrors({});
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
      setComponentSearch('');
      setComponentPickerOpen(false);
      setFieldErrors({});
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
    setFieldErrors(previous => ({ ...previous, [field]: '' }));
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
        isRequired: component.componentType.toLowerCase() === 'body',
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
    setFieldErrors(previous => ({ ...previous, components: '' }));
    setSelectedComponentId('');
    setComponentSearch('');
    setComponentPickerOpen(false);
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
    setFieldErrors(previous => ({ ...previous, components: '' }));
  };

  const removeComponent = componentId => {
    setForm(previous => ({
      ...previous,
      components: previous.components.filter(link => link.componentId !== componentId)
    }));
    setLinksDirty(true);
    setFieldErrors(previous => ({ ...previous, components: '' }));
  };

  const save = async event => {
    event.preventDefault();
    if (saveLockRef.current || uploading || pendingUpload || componentsLoading) return;
    setError(null);
    setFieldErrors({});
    setNotice('');
    const errors = {};
    if (!form.templateName.trim()) errors.templateName = 'Vui lòng nhập tên Template.';
    const componentById = new Map(components.map(item => [String(item.id), item]));
    const bodyLink = form.components.find(link => (
      (componentById.get(link.componentId) || link.component)?.componentType?.toLowerCase() === 'body'
    ));
    if (!bodyLink) errors.components = 'Cần liên kết một Component loại Thân mascot.';
    if ((!editing || linksDirty) && form.components.some(link => (
      (componentById.get(link.componentId) || link.component)?.status !== 'ACTIVE'
    ))) errors.components = 'Gỡ hoặc thay thế Component đã ngừng hoạt động trước khi lưu.';
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      setError(new Error('Vui lòng kiểm tra các trường được đánh dấu.'));
      return;
    }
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
        templateCode: form.templateCode.trim() || generateAdminCode('IDM-TPL'),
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
        payload.components = form.components.map((link, index) => {
          const component = componentById.get(link.componentId) || link.component;
          const isBody = component?.componentType?.toLowerCase() === 'body';
          return {
          componentId: link.componentId,
          isRequired: isBody || Boolean(link.isRequired),
          isDefault: Boolean(link.isDefault),
          positionX: Number(link.positionX),
          positionY: Number(link.positionY),
          scale: Number(link.scale),
          rotation: Number(link.rotation),
          layerOrder: Number(link.layerOrder),
          displayOrder: Number(link.displayOrder ?? index)
          };
        });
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
  const matchingComponents = availableToAdd.filter(component => (
    `${component.componentName} ${component.componentCode} ${component.componentType}`
      .toLowerCase()
      .includes(componentSearch.trim().toLowerCase())
  ));
  const selectedComponent = components.find(item => String(item.id) === selectedComponentId);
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
        <div className="admin-editor-backdrop">
          <form onSubmit={save} className="admin-editor-form admin-template-editor">
            <header className="admin-editor-header">
              <div><p>Mẫu ghép Mascot Studio</p><h3>{editing ? 'Chỉnh sửa Template' : 'Thêm Template'}</h3></div>
              <button type="button" onClick={closeEditor} aria-label="Đóng" disabled={saving || uploading}><X size={16} /></button>
            </header>
            <div className="admin-editor-body">
              {error && <ErrorMessage error={error} />}
              <div className="admin-editor-grid">
                <label className="admin-editor-field">
                  Tên mẫu <span>*</span>
                  <input required maxLength={100} value={form.templateName} aria-invalid={Boolean(fieldErrors.templateName)} onChange={event => updateForm('templateName', event.target.value)} />
                  {fieldErrors.templateName && <small className="admin-editor-error">{fieldErrors.templateName}</small>}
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
                  <span>Ảnh xem trước</span>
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
                <section className="admin-editor-section admin-editor-wide">
                  <div className="admin-editor-section-heading">
                    <div>
                      <b>Liên kết Component <span>*</span></b>
                      <small>Cần có Thân mascot đang hoạt động. Chỉ các Component đang hoạt động mới được thêm.</small>
                    </div>
                    <button
                      type="button"
                      className="admin-editor-secondary"
                      onClick={() => setComponentPickerOpen(value => !value)}
                      disabled={componentsLoading || availableToAdd.length === 0}
                    >
                      <Plus size={14} /> Chọn Component
                    </button>
                  </div>
                  {componentPickerOpen && (
                    <div className="admin-component-picker">
                      <input
                        type="search"
                        value={componentSearch}
                        onFocus={() => setComponentPickerOpen(true)}
                        onChange={event => {
                          setComponentSearch(event.target.value);
                          setSelectedComponentId('');
                        }}
                        placeholder="Tìm theo tên, mã hoặc loại Component"
                        aria-label="Tìm Component"
                      />
                      <div className="admin-component-picker-list">
                        {matchingComponents.slice(0, 8).map(component => (
                          <button
                            type="button"
                            key={component.id}
                            onClick={() => {
                              setSelectedComponentId(String(component.id));
                              setComponentSearch(`${component.componentName} · ${component.componentType}`);
                              setComponentPickerOpen(true);
                            }}
                          >
                            <SafeImage src={component.thumbnailUrl || component.imageUrl} alt="" />
                            <span><b>{component.componentName}</b><small>{component.componentType} · {component.componentCode}</small></span>
                          </button>
                        ))}
                        {!matchingComponents.length && (
                          <p>{componentsLoading ? 'Đang tải Component...' : 'Không tìm thấy Component đang hoạt động.'}</p>
                        )}
                      </div>
                      {selectedComponent && (
                        <div className="admin-component-picker-selected">
                          <SafeImage src={selectedComponent.thumbnailUrl || selectedComponent.imageUrl} alt="" />
                          <span>{selectedComponent.componentName} · {selectedComponent.componentType}</span>
                          <button type="button" onClick={addComponent}>Thêm vào mẫu</button>
                        </div>
                      )}
                      {componentError && <p role="alert" className="admin-editor-error">Không tải được danh sách Component. Vui lòng tải lại trang.</p>}
                    </div>
                  )}
                  {fieldErrors.components && <small className="admin-editor-error">{fieldErrors.components}</small>}
                  {!form.components.length ? (
                    <p className="admin-editor-empty">Chưa có liên kết. Hãy thêm Thân mascot và các Component cần thiết.</p>
                  ) : (
                    <div className="admin-template-links">
                      {form.components.map((link, index) => {
                        const component = componentMap.get(link.componentId) || link.component;
                        const inactive = component?.status !== 'ACTIVE';
                        const isBody = component?.componentType?.toLowerCase() === 'body';
                        return (
                          <article key={link.componentId} className="admin-template-link">
                            <div className="admin-template-link-main">
                              <SafeImage src={component?.thumbnailUrl || component?.imageUrl} alt="" />
                              <div><b>{component?.componentName || `Component ${link.componentId}`}</b><small>{component?.componentType} · {component?.componentCode}{inactive ? ' · Đã ngừng hoạt động' : ''}</small></div>
                              <label><input type="checkbox" checked={isBody || link.isRequired} disabled={isBody} onChange={event => updateLink(link.componentId, 'isRequired', event.target.checked)} /> Bắt buộc</label>
                              <label><input type="checkbox" checked={isBody || link.isDefault} disabled={isBody} onChange={event => updateLink(link.componentId, 'isDefault', event.target.checked)} /> Mặc định</label>
                              <button type="button" className="admin-editor-remove" onClick={() => removeComponent(link.componentId)} aria-label={`Bỏ liên kết ${component?.componentName || link.componentId}`}><Trash2 size={14} /></button>
                            </div>
                            <details className="admin-editor-advanced">
                              <summary>Cài đặt vị trí và thứ tự</summary>
                              <div className="admin-editor-grid">
                                {[
                                  ['positionX', 'Vị trí X', 'any', '0.01'],
                                  ['positionY', 'Vị trí Y', 'any', '0.01'],
                                  ['scale', 'Tỷ lệ', '0.01', '0.01'],
                                  ['rotation', 'Góc xoay', 'any', '0.01'],
                                  ['layerOrder', 'Thứ tự layer', '-2147483648', '1'],
                                  ['displayOrder', 'Thứ tự hiển thị', '0', '1']
                                ].map(([field, label, min, step]) => (
                                  <label key={field} className="admin-editor-field">
                                    {label}
                                    <input
                                      type="number"
                                      min={min === 'any' ? undefined : min}
                                      step={step}
                                      value={link[field]}
                                      onChange={event => updateLink(link.componentId, field, field === 'layerOrder' || field === 'displayOrder' ? Number(event.target.value) : event.target.value)}
                                    />
                                  </label>
                                ))}
                              </div>
                            </details>
                            {inactive && <p className="admin-editor-error">Thay Component này bằng một Component đang hoạt động trước khi lưu.</p>}
                            {index > 0 && <span className="sr-only">Liên kết thứ {index + 1}</span>}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
                <details className="admin-editor-advanced admin-editor-wide">
                  <summary>Cài đặt nâng cao · Mã và thông số hệ thống</summary>
                  <div className="admin-editor-grid">
                    <label className="admin-editor-field">Mã Template tự tạo<input value={form.templateCode} readOnly /></label>
                    <label className="admin-editor-field">Renderer<input value={form.rendererType} readOnly /></label>
                    <label className="admin-editor-field">Kích thước Canvas<input value={`${form.canvasWidth} × ${form.canvasHeight}`} readOnly /></label>
                    <label className="admin-editor-field">Version<input value={form.version} readOnly /></label>
                    <label className="admin-editor-field">Thứ tự hiển thị<input value={form.displayOrder} readOnly /></label>
                    <label className="admin-editor-field admin-editor-wide">Mô tả<textarea rows={2} value={form.description} onChange={event => updateForm('description', event.target.value)} /></label>
                  </div>
                </details>
              </div>
              {notice && <p role="status" className="admin-success">{notice}</p>}
            </div>
            <footer className="admin-editor-footer">
              <button type="button" className="admin-editor-secondary" onClick={closeEditor} disabled={saving || uploading}>Hủy</button>
              <button type="submit" className="admin-editor-primary" disabled={saving || uploading || pendingUpload || componentsLoading}>
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Tạo Template'}
              </button>
            </footer>
          </form>
        </div>
      )}
    </section>
  );
}
