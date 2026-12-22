import React from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { mascotSizeService } from '../services/mascotSizeService';

const emptySize = {
  sizeName: '',
  sizeCm: '',
  basePrice: '',
  status: 'ACTIVE',
  displayOrder: 0
};

export default function MascotSizeAdmin() {
  const [sizes, setSizes] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [draft, setDraft] = React.useState(emptySize);
  const [editingId, setEditingId] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await mascotSizeService.listAdmin({ page: 1, limit: 100, sortBy: 'displayOrder', sortOrder: 'asc' });
      setSizes(response.data.sizes || []);
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải kích thước mascot.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const edit = size => {
    setEditingId(size.id);
    setDraft({
      sizeName: size.sizeName,
      sizeCm: String(size.sizeCm),
      basePrice: String(size.basePrice),
      status: size.status,
      displayOrder: size.displayOrder
    });
  };

  const save = async event => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...draft,
        sizeCm: Number(draft.sizeCm),
        basePrice: String(draft.basePrice),
        displayOrder: Number(draft.displayOrder)
      };
      if (editingId) await mascotSizeService.update(editingId, payload);
      else await mascotSizeService.create(payload);
      setDraft(emptySize);
      setEditingId('');
      await load();
    } catch (saveError) {
      setError(saveError.message || 'Không thể lưu kích thước mascot.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async size => {
    if (!window.confirm(`Xóa kích thước ${size.sizeName}?`)) return;
    try {
      await mascotSizeService.remove(size.id);
      await load();
    } catch (removeError) {
      setError(removeError.message || 'Không thể xóa kích thước mascot.');
    }
  };

  return (
    <div className="admin-category-grid">
      <section className="admin-table-card">
        <div className="admin-table-toolbar">
          <h2>Kích thước Mascot</h2>
          <button type="button" className="admin-primary" onClick={() => { setEditingId(''); setDraft(emptySize); }}>
            <Plus size={15} /> Thêm kích thước
          </button>
        </div>
        {error && <div role="alert" className="admin-error mb-3">{error}</div>}
        {loading ? <p className="p-5">Đang tải...</p> : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Tên</th><th>Kích thước</th><th>Giá gốc</th><th>Trạng thái</th><th /></tr></thead>
              <tbody>
                {sizes.map(size => (
                  <tr key={size.id}>
                    <td>{size.sizeName}</td>
                    <td>{size.sizeCm} cm</td>
                    <td>{Number(size.basePrice).toLocaleString('vi-VN')}đ</td>
                    <td>{size.status}</td>
                    <td>
                      <div className="admin-row-actions">
                        <button type="button" onClick={() => edit(size)} title="Sửa"><Pencil size={15} /></button>
                        <button type="button" onClick={() => remove(size)} title="Xóa"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <form className="admin-table-card admin-editor-form" onSubmit={save}>
        <h2>{editingId ? 'Sửa kích thước' : 'Thêm kích thước'}</h2>
        <label>Tên kích thước<input required value={draft.sizeName} onChange={event => setDraft({ ...draft, sizeName: event.target.value })} /></label>
        <label>Số cm<input required type="number" min="1" value={draft.sizeCm} onChange={event => setDraft({ ...draft, sizeCm: event.target.value })} /></label>
        <label>Giá gốc (VND)<input required type="number" min="0" step="0.01" value={draft.basePrice} onChange={event => setDraft({ ...draft, basePrice: event.target.value })} /></label>
        <label>Thứ tự hiển thị<input type="number" min="0" value={draft.displayOrder} onChange={event => setDraft({ ...draft, displayOrder: event.target.value })} /></label>
        <label>Trạng thái
          <select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value })}>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="INACTIVE">Ngưng hoạt động</option>
            <option value="HIDDEN">Ẩn</option>
          </select>
        </label>
        <div className="admin-editor-actions">
          {editingId && <button type="button" onClick={() => { setEditingId(''); setDraft(emptySize); }}>Hủy</button>}
          <button type="submit" className="admin-primary" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu kích thước'}</button>
        </div>
      </form>
    </div>
  );
}
