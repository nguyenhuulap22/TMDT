import React from 'react';
import {
  ArrowDown, ArrowUp, Eye, Image, Package, Pencil, Plus, Search, Tags,
  Trash2, EyeOff, CheckCircle2, X
} from 'lucide-react';
import { money } from '../components/common';
import { categoryService } from '../services/categoryService';
import { productService } from '../services/productService';
import { blindBoxService } from '../services/blindBoxService';
import { mediaService } from '../services/mediaService';
import {
  createImageAssetId,
  getImageUploadError,
  uploadImageIfNeeded
} from '../services/imageUpload';
import { useObjectUrl } from '../hooks/useObjectUrl';
import SafeImage from '../components/SafeImage';

const emptyDraft = order => ({
  name: '',
  description: '',
  icon: '✨',
  image: '',
  displayOrder: order,
  active: true
});

export default function CategoryAdmin() {
  const [categories, setCategories] = React.useState([]);
  const [parentCategories, setParentCategories] = React.useState([]);
  const [categoryTotals, setCategoryTotals] = React.useState({ total: 0, active: 0, hidden: 0 });
  const [products, setProducts] = React.useState([]);
  const [query, setQuery] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const pageSize = 10;
  const [draft, setDraft] = React.useState(null);
  const [draftErrors, setDraftErrors] = React.useState({});
  const [detail, setDetail] = React.useState(null);
  const [deleteTarget, setDeleteTarget] = React.useState(null);
  const [error, setError] = React.useState('');
  const [toast, setToast] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [uploadingImage, setUploadingImage] = React.useState(false);
  const saveLockRef = React.useRef(false);

  const load = React.useCallback(async () => {
    try {
      const [categoryResult, productResult, allCategories, blindBoxResult] = await Promise.all([
        categoryService.list({
          includeHidden: true,
          q: query.trim() || undefined,
          status,
          page,
          limit: pageSize
        }),
        productService.listAllCatalog({ includeHidden: true }),
        categoryService.listAll({ includeHidden: true }),
        blindBoxService.listAdmin()
      ]);
      setCategories(categoryResult.data || []);
      setParentCategories(allCategories);
      setCategoryTotals({
        total: categoryResult.total || 0,
        active: categoryResult.activeCount || 0,
        hidden: categoryResult.inactiveCount || 0
      });
      setTotalPages(categoryResult.totalPages || 1);
      const collections = (blindBoxResult.data || []).map(collection => ({
        id: collection.id,
        name: collection.name,
        category: 'blind-box',
        image: collection.boxImage,
        price: collection.randomPrice,
        collection: true
      }));
      setProducts([...(productResult.data || []), ...collections]);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải danh mục sản phẩm.');
    } finally {
      setLoading(false);
    }
  }, [page, query, status]);

  React.useEffect(() => {
    load();
  }, [load]);

  const notify = message => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2600);
  };
  const ordered = [...categories].sort((a, b) => Number(a.displayOrder) - Number(b.displayOrder) || a.name.localeCompare(b.name, 'vi'));
  const visible = ordered;
  const countFor = id => products.filter(product => categoryService.canonicalId(product.category) === id).length;
  const totalClassified = products.filter(product => parentCategories.some(category => category.id === categoryService.canonicalId(product.category))).length;
  const stats = [
    ['Tổng danh mục', categoryTotals.total, Tags, 'purple'],
    ['Đang hoạt động', categoryTotals.active, CheckCircle2, 'pink'],
    ['Đang ẩn', categoryTotals.hidden, EyeOff, 'blue'],
    ['Sản phẩm được phân loại', totalClassified, Package, 'cream']
  ];

  const save = async event => {
    event.preventDefault();
    if (saveLockRef.current) return;
    const validation = categoryService.validate(draft, draft.id || null);
    setDraftErrors(validation);
    if (Object.keys(validation).length) return;
    saveLockRef.current = true;
    setSaving(true);
    let uploadedAsset = draft.imageAsset;
    try {
      let payload = draft;
      if (draft.imageFile) {
        const reusable = draft.imageAsset?.secure_url === draft.image;
        if (!reusable) setUploadingImage(true);
        try {
          uploadedAsset = await uploadImageIfNeeded({
            file: draft.imageFile,
            folder: 'categories',
            asset: draft.imageAsset,
            currentUrl: draft.image,
            assetId: draft.imageAssetId,
            uploader: mediaService.upload
          });
        } finally {
          setUploadingImage(false);
        }
        payload = { ...draft, image: uploadedAsset.secure_url };
        setDraft(current => ({
          ...current,
          image: uploadedAsset.secure_url,
          imageAsset: uploadedAsset,
          imageAssetId: uploadedAsset.asset_id
        }));
      }
      await categoryService.save({ ...payload, imageFile: null, imageAsset: undefined });
      setDraft(null);
      setDraftErrors({});
      await load();
      notify(draft.id ? 'Đã cập nhật danh mục.' : 'Đã thêm danh mục.');
    } catch (saveError) {
      if (uploadedAsset) {
        setDraft(current => ({
          ...current,
          image: uploadedAsset.secure_url,
          imageAsset: uploadedAsset,
          imageAssetId: uploadedAsset.asset_id
        }));
      }
      setDraftErrors(saveError.fieldErrors || {});
      setError(saveError.fieldErrors ? '' : saveError.message || 'Không thể lưu danh mục.');
    } finally {
      saveLockRef.current = false;
      setSaving(false);
      setUploadingImage(false);
    }
  };

  const closeDraft = () => {
    if (saving) return;
    if (draft?.imageAsset && !window.confirm(
      'Ảnh đã tải lên Cloudinary nhưng chưa liên kết thành công. Nếu đóng, ảnh vẫn còn trên Cloudinary và có thể cần được quản lý thủ công. Bạn có chắc muốn đóng?'
    )) return;
    setDraft(null);
  };

  const toggle = async category => {
    try {
      await categoryService.setActive(category.id, category.active === false);
      await load();
      notify(category.active === false ? 'Đã hiện danh mục.' : 'Đã ẩn danh mục khỏi cửa hàng.');
    } catch (toggleError) {
      setError(toggleError.message || 'Không thể cập nhật danh mục.');
    }
  };

  const remove = async () => {
    try {
      await categoryService.remove(deleteTarget.id);
      setDeleteTarget(null);
      await load();
      notify('Đã xóa danh mục.');
    } catch (removeError) {
      setDeleteTarget(null);
      setError(removeError.message || 'Không thể xóa danh mục.');
    }
  };

  const move = async (category, direction) => {
    const currentIndex = ordered.findIndex(item => item.id === category.id);
    const nextIndex = currentIndex + direction;
    if (nextIndex < 0 || nextIndex >= ordered.length) return;
    const current = ordered[currentIndex];
    const neighbor = ordered[nextIndex];
    try {
      await categoryService.save({ ...current, displayOrder: Number(neighbor.displayOrder) });
      await categoryService.save({ ...neighbor, displayOrder: Number(current.displayOrder) });
      await load();
      notify('Đã thay đổi thứ tự hiển thị.');
    } catch (moveError) {
      setError(moveError.message || 'Không thể thay đổi thứ tự.');
    }
  };

  const openEdit = category => {
    setDraft({ ...category, imageFile: null, imagePreview: category.image });
    setDraftErrors({});
    setError('');
  };

  if (loading) return <div className="admin-loading">Đang tải dữ liệu danh mục...</div>;

  return (
    <div className="admin-page">
      {toast && <div className="admin-toast" role="status">{toast}</div>}
      {error && <div className="category-error-banner" role="alert">{error}<button onClick={() => setError('')} aria-label="Đóng thông báo"><X size={15}/></button></div>}
      <div className="admin-page-toolbar">
        <div><p>Quản lý danh mục cửa hàng</p><h2>Danh mục sản phẩm</h2></div>
        <button className="admin-primary-button" onClick={() => { setError(''); setDraft(emptyDraft(ordered.length + 1)); setDraftErrors({}); }}>
          <Plus size={16}/>Thêm danh mục
        </button>
      </div>

      <div className="admin-stat-grid category-stat-grid">
        {stats.map(([label, value, Icon, tone]) => (
          <div className="admin-stat-card" key={label}>
            <div className={`admin-stat-icon ${tone}`}><Icon size={20}/></div>
            <div><span>{label}</span><b>{value}</b></div>
          </div>
        ))}
      </div>

      <div className="admin-table-card category-table-card">
        <div className="admin-table-tools">
          <label><Search size={16}/><input value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder="Tìm mã, tên danh mục..."/></label>
          <select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} aria-label="Lọc trạng thái">
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="hidden">Đang ẩn</option>
          </select>
        </div>
        {visible.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table category-table">
              <thead><tr><th>Danh mục</th><th>Mã</th><th>Sản phẩm</th><th>Thứ tự</th><th>Trạng thái</th><th>Cập nhật</th><th>Thao tác</th></tr></thead>
              <tbody>{visible.map((category, index) => {
                return (
                  <tr key={category.id}>
                    <td><div className="category-name-cell">
                      {category.image ? <SafeImage src={category.image} alt={category.name} className="h-[42px] w-[42px] flex-none rounded-[13px] object-cover" /> : <span style={{ background: category.tone || '#f4edf5' }}>{category.icon || '✨'}</span>}
                      <div><b>{category.name}</b><small>{category.description || 'Chưa có mô tả'}</small></div>
                    </div></td>
                    <td><code>{category.slug || category.id}</code>{category.protected && <small className="category-system-note">Hệ thống</small>}</td>
                    <td>{countFor(category.id)}</td>
                    <td>{category.displayOrder}</td>
                    <td><span className={`admin-status ${category.active === false ? 'muted' : 'success'}`}>{category.active === false ? 'Đang ẩn' : 'Hoạt động'}</span></td>
                    <td>{category.updatedAt ? new Date(category.updatedAt).toLocaleDateString('vi-VN') : '—'}</td>
                    <td><div className="admin-row-actions">
                      <button title="Xem chi tiết" onClick={() => setDetail(category)}><Eye size={15}/></button>
                      <button title="Chỉnh sửa" onClick={() => openEdit(category)}><Pencil size={15}/></button>
                      <button title={category.active === false ? 'Hiện danh mục' : 'Ẩn danh mục'} onClick={() => toggle(category)}>{category.active === false ? <Eye size={15}/> : <EyeOff size={15}/>}</button>
                      <button title="Lên thứ tự" disabled={index === 0} onClick={() => move(category, -1)}><ArrowUp size={15}/></button>
                      <button title="Xuống thứ tự" disabled={index === ordered.length - 1} onClick={() => move(category, 1)}><ArrowDown size={15}/></button>
                      <button title={category.protected ? 'Danh mục hệ thống không thể xóa' : 'Xóa'} disabled={category.protected} onClick={() => setDeleteTarget(category)}><Trash2 size={15}/></button>
                    </div></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ) : <div className="admin-empty"><Tags size={28}/><b>Không tìm thấy danh mục</b><p>Hãy thay đổi từ khóa hoặc bộ lọc trạng thái.</p></div>}
        <div className="admin-pagination"><span>Trang {page} / {totalPages}</span><div>
          <button disabled={page <= 1} onClick={() => setPage(current => current - 1)}>Trước</button>
          <button disabled={page >= totalPages} onClick={() => setPage(current => current + 1)}>Sau</button>
        </div></div>
      </div>

      {draft && <CategoryForm
        draft={draft}
        categories={parentCategories}
        errors={draftErrors}
        onChange={(key, value) => setDraft(current => ({ ...current, [key]: value }))}
        onClose={closeDraft}
        onSubmit={save}
        saving={saving}
        uploadingImage={uploadingImage}
      />}
      {detail && <CategoryDetail category={detail} products={products.filter(product => categoryService.canonicalId(product.category) === detail.id)} onClose={() => setDetail(null)} />}
      {deleteTarget && <div className="admin-modal-backdrop" onMouseDown={() => setDeleteTarget(null)}>
        <div className="admin-confirm" onMouseDown={event => event.stopPropagation()}>
          <Trash2 size={28}/><h3>Xóa danh mục?</h3>
          <p>Danh mục “{deleteTarget.name}” chỉ được xóa khi không còn sản phẩm, danh mục con hoặc dữ liệu khác tham chiếu.</p>
          <div><button onClick={() => setDeleteTarget(null)}>Quay lại</button><button onClick={remove}>Xác nhận xóa</button></div>
        </div>
      </div>}
    </div>
  );
}

function CategoryForm({
  draft,
  categories,
  errors,
  onChange,
  onClose,
  onSubmit,
  saving,
  uploadingImage
}) {
  const imageInput = React.useRef(null);
  const [imageError, setImageError] = React.useState('');
  const previewUrl = useObjectUrl(draft.imageFile);

  const chooseImage = event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const validationError = getImageUploadError(file);
    if (validationError) {
      onChange('imageFile', null);
      onChange('imageAsset', null);
      onChange('imageAssetId', '');
      setImageError(validationError);
      return;
    }
    onChange('imageFile', file);
    onChange('imageAsset', null);
    onChange('imageAssetId', createImageAssetId());
    setImageError('');
  };

  return (
    <div className="admin-modal-backdrop" onMouseDown={onClose}>
      <form className="category-form-modal" onSubmit={onSubmit} onMouseDown={event => event.stopPropagation()}>
        <div className="admin-modal-head"><div><p>{draft.id ? 'Cập nhật thông tin' : 'Tạo mới'}</p><h3>{draft.id ? 'Chỉnh sửa danh mục' : 'Thêm danh mục'}</h3></div><button type="button" onClick={onClose} aria-label="Đóng"><X size={17}/></button></div>
        <div className="category-form-grid">
          <label className="category-form-wide">Tên danh mục *
            <input autoFocus value={draft.name} onChange={event => onChange('name', event.target.value)} aria-invalid={Boolean(errors.name)}/>
            {errors.name && <small className="category-field-error">{errors.name}</small>}
          </label>
          <label className="category-form-wide">Mô tả
            <textarea rows="3" value={draft.description || ''} onChange={event => onChange('description', event.target.value)}/>
          </label>
          <label className="category-form-wide">Danh mục cha
            <select value={draft.parentId || ''} onChange={event => onChange('parentId', event.target.value || null)}>
              <option value="">Không có (danh mục gốc)</option>
              {categories.filter(category => category.id !== draft.id).map(category => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
          <label>Biểu tượng
            <input value={draft.icon || ''} maxLength="8" onChange={event => onChange('icon', event.target.value)} placeholder="✨"/>
          </label>
          <label>Thứ tự hiển thị *
            <input type="number" min="0" step="1" value={draft.displayOrder ?? ''} onChange={event => onChange('displayOrder', event.target.value)} aria-invalid={Boolean(errors.displayOrder)}/>
            {errors.displayOrder && <small className="category-field-error">{errors.displayOrder}</small>}
          </label>
          <label className="category-form-wide">Ảnh đại diện (URL) hoặc tải ảnh
            <input value={draft.image || ''} onChange={event => { onChange('image', event.target.value); setImageError(''); }} placeholder="https://..."/>
            <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseImage} className="category-file-input" disabled={saving}/>
            <button type="button" className="category-upload-button" disabled={saving} onClick={() => imageInput.current?.click()}><Image size={15}/> Chọn ảnh · tối đa 5 MiB</button>
            {draft.imageFile && <small className="block text-xs">{draft.imageFile.name} · Chờ tải lên</small>}
            {uploadingImage && <small role="status" className="block text-xs text-[#806a8c]">Đang tải ảnh lên Cloudinary...</small>}
            {(errors.image || imageError) && <small className="category-field-error">{errors.image || imageError}</small>}
          </label>
          <div className="category-image-preview">
            {previewUrl || draft.image ? <SafeImage src={previewUrl || draft.image} alt="Xem trước ảnh danh mục" className="h-[42px] w-[42px] rounded-[9px] object-cover" /> : <span>{draft.icon || '✨'}</span>}
            <small>Xem trước</small>
          </div>
          <label className="category-active-toggle"><input type="checkbox" checked={draft.active !== false} onChange={event => onChange('active', event.target.checked)}/> Hiển thị danh mục trên cửa hàng</label>
        </div>
        <div className="voucher-modal-actions"><button type="button" onClick={onClose} disabled={saving}>Hủy</button><button type="submit" disabled={saving}>{uploadingImage ? 'Đang tải ảnh lên...' : saving ? 'Đang lưu...' : 'Lưu danh mục'}</button></div>
      </form>
    </div>
  );
}

function CategoryDetail({ category, products, onClose }) {
  const createdAt = category.createdAt ? new Date(category.createdAt).toLocaleString('vi-VN') : '—';
  const updatedAt = category.updatedAt ? new Date(category.updatedAt).toLocaleString('vi-VN') : '—';
  return (
    <div className="admin-modal-backdrop" onMouseDown={onClose}>
      <div className="category-detail-modal" onMouseDown={event => event.stopPropagation()}>
        <div className="admin-modal-head"><div><p>Chi tiết danh mục</p><h3>{category.name}</h3></div><button onClick={onClose} aria-label="Đóng"><X size={17}/></button></div>
        <div className="category-detail-overview">
          {category.image ? <SafeImage src={category.image} alt={category.name} className="h-14 w-14 flex-none rounded-[13px] object-cover" /> : <span style={{ background: category.tone || '#f4edf5' }}>{category.icon || '✨'}</span>}
          <div><b>{category.id}</b><p>{category.description || 'Chưa có mô tả.'}</p><small>{products.length} sản phẩm · Thứ tự {category.displayOrder} · {category.active === false ? 'Đang ẩn' : 'Đang hoạt động'}</small></div>
        </div>
        <div className="category-dates"><span>Ngày tạo<b>{createdAt}</b></span><span>Cập nhật<b>{updatedAt}</b></span></div>
        <h4>Sản phẩm thuộc danh mục</h4>
        <div className="category-detail-products">
          {products.length ? products.map(product => <div key={product.id}><SafeImage src={product.image_url || product.image} alt={product.name} className="h-[38px] w-[38px] rounded-lg object-cover" /><span>{product.name}</span><b>{money(product.price)}</b></div>) : <p>Chưa có sản phẩm trong danh mục này.</p>}
        </div>
      </div>
    </div>
  );
}
