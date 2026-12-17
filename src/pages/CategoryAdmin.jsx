import React from 'react';
import {
  ArrowDown, ArrowUp, Eye, Image, Package, Pencil, Plus, Search, Tags,
  Trash2, EyeOff, CheckCircle2, X
} from 'lucide-react';
import { money } from '../components/common';
import { categoryService } from '../services/categoryService';
import { productService } from '../services/productService';
import { blindBoxService } from '../services/blindBoxService';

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
  const [products, setProducts] = React.useState([]);
  const [query, setQuery] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [draft, setDraft] = React.useState(null);
  const [draftErrors, setDraftErrors] = React.useState({});
  const [detail, setDetail] = React.useState(null);
  const [deleteTarget, setDeleteTarget] = React.useState(null);
  const [error, setError] = React.useState('');
  const [toast, setToast] = React.useState('');
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    try {
      const [categoryResult, productResult, blindBoxResult] = await Promise.all([
        categoryService.list(),
        productService.list({ includeHidden: true }),
        blindBoxService.listAdmin()
      ]);
      setCategories(categoryResult.data || categoryResult || []);
      const collections = (blindBoxResult.data || []).map(collection => ({
        id: collection.id,
        name: collection.name,
        category: 'blind-box',
        image: collection.boxImage,
        price: collection.randomPrice,
        collection: true
      }));
      setProducts([...(productResult.data || productResult || []), ...collections]);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải danh mục sản phẩm.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
    const refresh = () => load();
    window.addEventListener('idolmate-categories-updated', refresh);
    window.addEventListener('idolmate-products-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('idolmate-categories-updated', refresh);
      window.removeEventListener('idolmate-products-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [load]);

  const notify = message => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2600);
  };
  const ordered = [...categories].sort((a, b) => Number(a.displayOrder) - Number(b.displayOrder) || a.name.localeCompare(b.name, 'vi'));
  const visible = ordered.filter(category => (
    (!query || `${category.id} ${category.name} ${category.description || ''}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')))
    && (status === 'all' || (status === 'active' ? category.active !== false : category.active === false))
  ));
  const countFor = id => products.filter(product => categoryService.canonicalId(product.category) === id).length;
  const totalClassified = products.filter(product => categories.some(category => category.id === categoryService.canonicalId(product.category))).length;
  const stats = [
    ['Tổng danh mục', categories.length, Tags, 'purple'],
    ['Đang hoạt động', categories.filter(category => category.active !== false).length, CheckCircle2, 'pink'],
    ['Đang ẩn', categories.filter(category => category.active === false).length, EyeOff, 'blue'],
    ['Sản phẩm được phân loại', totalClassified, Package, 'cream']
  ];

  const save = async event => {
    event.preventDefault();
    const validation = categoryService.validate(draft, draft.id || null);
    setDraftErrors(validation);
    if (Object.keys(validation).length) return;
    try {
      await categoryService.save(draft);
      setDraft(null);
      setDraftErrors({});
      await load();
      notify(draft.id ? 'Đã cập nhật danh mục.' : 'Đã thêm danh mục.');
    } catch (saveError) {
      setDraftErrors(saveError.fieldErrors || {});
      setError(saveError.fieldErrors ? '' : saveError.message || 'Không thể lưu danh mục.');
    }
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
    setDraft({ ...category });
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
          <label><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Tìm mã, tên danh mục..."/></label>
          <select value={status} onChange={event => setStatus(event.target.value)} aria-label="Lọc trạng thái">
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="hidden">Đang ẩn</option>
          </select>
        </div>
        {visible.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table category-table">
              <thead><tr><th>Danh mục</th><th>Mã</th><th>Sản phẩm</th><th>Thứ tự</th><th>Trạng thái</th><th>Cập nhật</th><th>Thao tác</th></tr></thead>
              <tbody>{visible.map(category => {
                const index = ordered.findIndex(item => item.id === category.id);
                return (
                  <tr key={category.id}>
                    <td><div className="category-name-cell">
                      {category.image ? <img src={category.image} alt="" /> : <span style={{ background: category.tone || '#f4edf5' }}>{category.icon || '✨'}</span>}
                      <div><b>{category.name}</b><small>{category.description || 'Chưa có mô tả'}</small></div>
                    </div></td>
                    <td><code>{category.id}</code>{category.protected && <small className="category-system-note">Hệ thống</small>}</td>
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
      </div>

      {draft && <CategoryForm
        draft={draft}
        errors={draftErrors}
        onChange={(key, value) => setDraft(current => ({ ...current, [key]: value }))}
        onClose={() => setDraft(null)}
        onSubmit={save}
      />}
      {detail && <CategoryDetail category={detail} products={products.filter(product => categoryService.canonicalId(product.category) === detail.id)} onClose={() => setDetail(null)} />}
      {deleteTarget && <div className="admin-modal-backdrop" onMouseDown={() => setDeleteTarget(null)}>
        <div className="admin-confirm" onMouseDown={event => event.stopPropagation()}>
          <Trash2 size={28}/><h3>Xóa danh mục?</h3>
          <p>Danh mục “{deleteTarget.name}” chỉ được xóa khi không còn sản phẩm hoặc Voucher tham chiếu. Lịch sử đơn hàng sẽ không bị thay đổi.</p>
          <div><button onClick={() => setDeleteTarget(null)}>Quay lại</button><button onClick={remove}>Xác nhận xóa</button></div>
        </div>
      </div>}
    </div>
  );
}

function CategoryForm({ draft, errors, onChange, onClose, onSubmit }) {
  const imageInput = React.useRef(null);
  const [imageError, setImageError] = React.useState('');

  const chooseImage = async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) {
      setImageError('Chỉ hỗ trợ PNG, JPEG, WebP hoặc SVG.');
      return;
    }
    if (file.size > 512 * 1024) {
      setImageError('Dung lượng ảnh tối đa là 512 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onChange('image', String(reader.result));
      setImageError('');
    };
    reader.onerror = () => setImageError('Không thể đọc tệp ảnh này.');
    reader.readAsDataURL(file);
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
          <label>Biểu tượng
            <input value={draft.icon || ''} maxLength="8" onChange={event => onChange('icon', event.target.value)} placeholder="✨"/>
          </label>
          <label>Thứ tự hiển thị *
            <input type="number" min="0" step="1" value={draft.displayOrder ?? ''} onChange={event => onChange('displayOrder', event.target.value)} aria-invalid={Boolean(errors.displayOrder)}/>
            {errors.displayOrder && <small className="category-field-error">{errors.displayOrder}</small>}
          </label>
          <label className="category-form-wide">Ảnh đại diện (URL) hoặc tải ảnh
            <input value={draft.image || ''} onChange={event => { onChange('image', event.target.value); setImageError(''); }} placeholder="https://..."/>
            <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={chooseImage} className="category-file-input"/>
            <button type="button" className="category-upload-button" onClick={() => imageInput.current?.click()}><Image size={15}/> Chọn ảnh · tối đa 512 KB</button>
            {(errors.image || imageError) && <small className="category-field-error">{errors.image || imageError}</small>}
          </label>
          <div className="category-image-preview">
            {draft.image ? <img src={draft.image} alt="Xem trước ảnh danh mục"/> : <span>{draft.icon || '✨'}</span>}
            <small>Xem trước</small>
          </div>
          <label className="category-active-toggle"><input type="checkbox" checked={draft.active !== false} onChange={event => onChange('active', event.target.checked)}/> Hiển thị danh mục trên cửa hàng</label>
        </div>
        <div className="voucher-modal-actions"><button type="button" onClick={onClose}>Hủy</button><button type="submit">Lưu danh mục</button></div>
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
          {category.image ? <img src={category.image} alt=""/> : <span style={{ background: category.tone || '#f4edf5' }}>{category.icon || '✨'}</span>}
          <div><b>{category.id}</b><p>{category.description || 'Chưa có mô tả.'}</p><small>{products.length} sản phẩm · Thứ tự {category.displayOrder} · {category.active === false ? 'Đang ẩn' : 'Đang hoạt động'}</small></div>
        </div>
        <div className="category-dates"><span>Ngày tạo<b>{createdAt}</b></span><span>Cập nhật<b>{updatedAt}</b></span></div>
        <h4>Sản phẩm thuộc danh mục</h4>
        <div className="category-detail-products">
          {products.length ? products.map(product => <div key={product.id}><img src={product.image_url || product.image} alt=""/><span>{product.name}</span><b>{money(product.price)}</b></div>) : <p>Chưa có sản phẩm trong danh mục này.</p>}
        </div>
      </div>
    </div>
  );
}
