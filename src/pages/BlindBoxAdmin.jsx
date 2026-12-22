import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { money } from '../components/common';
import { blindBoxService } from '../services/blindBoxService';
import { mediaService } from '../services/mediaService';
import { orderService } from '../services/orderService';
import ImageUploadField from '../components/admin/ImageUploadField';
import SafeImage from '../components/SafeImage';

let nextDraftFigureId = 0;

const blankFigure = (index = 0) => ({
  id: `draft-figure-${Date.now()}-${nextDraftFigureId += 1}`,
  backendId: null,
  name: `Mascot ${index + 1}`,
  description: '',
  image: '',
  price: '',
  stock: 0,
  secret: false,
  status: 'ACTIVE',
  displayOrder: index
});

const blankCollection = () => {
  return {
    id: null,
    categoryId: null,
    name: '',
    slug: '',
    subtitle: '',
    description: '',
    boxImage: '',
    randomPrice: '',
    fullSetPrice: '',
    randomStock: 0,
    fullSetStock: 0,
    secretRate: '0.00',
    status: 'ACTIVE',
    characters: [blankFigure()],
    initialFigureIds: []
  };
};

const modeName = mode => ({
  random: 'Random Box',
  select: 'Select Box',
  'full-set': 'Full Set'
}[mode] || 'Blind Box');

export default function BlindBoxAdmin() {
  const [tab, setTab] = React.useState('collections');
  const [collections, setCollections] = React.useState([]);
  const [orders, setOrders] = React.useState([]);
  const [editing, setEditing] = React.useState(null);
  const [error, setError] = React.useState('');
  const [success, setSuccess] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [editingId, setEditingId] = React.useState(null);
  const [removingId, setRemovingId] = React.useState(null);
  const [unlinkedAssets, setUnlinkedAssets] = React.useState({});
  const [uploadingImageFields, setUploadingImageFields] = React.useState(() => new Set());
  const [pendingImageFields, setPendingImageFields] = React.useState(() => new Set());
  const saveLockRef = React.useRef(false);
  const mediaUploading = uploadingImageFields.size > 0;
  const mediaPending = pendingImageFields.size > 0;

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [collectionResult, orderResult] = await Promise.all([blindBoxService.listAdmin(), orderService.list()]);
      setCollections(collectionResult.data);
      setOrders(orderResult.data.filter(order => Array.isArray(order.items) && order.items.some(item => item.kind === 'blindbox')));
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải dữ liệu quản trị Blind Box.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { refresh(); }, [refresh]);

  const editCollection = async id => {
    setUnlinkedAssets({});
    setPendingImageFields(new Set());
    setUploadingImageFields(new Set());
    setEditingId(id);
    setError('');
    setSuccess('');
    try {
      const result = await blindBoxService.getAdmin(id);
      setEditing({
        ...result.data,
        characters: result.data.characters.map(character => ({ ...character })),
        initialFigureIds: [...result.data.initialFigureIds]
      });
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải chi tiết bộ sưu tập.');
    } finally {
      setEditingId(null);
    }
  };

  const save = async event => {
    event.preventDefault();
    if (saveLockRef.current || mediaUploading || mediaPending) return;
    saveLockRef.current = true;
    setBusy(true);
    setError('');
    setSuccess('');
    const wasNew = !editing.id;
    try {
      const saved = await blindBoxService.save(editing);
      setEditing(null);
      setUnlinkedAssets({});
      setPendingImageFields(new Set());
      setUploadingImageFields(new Set());
      setSuccess(wasNew ? 'Đã tạo bộ sưu tập và các Figure trên Backend.' : 'Đã cập nhật bộ sưu tập và các Figure trên Backend.');
      await refresh();
    } catch (saveError) {
      if (saveError.seriesId) {
        try {
          const current = await blindBoxService.getAdmin(saveError.seriesId);
          setEditing({
            ...current.data,
            characters: current.data.characters.map(character => ({ ...character })),
            initialFigureIds: [...current.data.initialFigureIds]
          });
        } catch (reloadError) {
          setError(`${saveError.message || 'Không thể lưu bộ sưu tập.'} Không thể tải lại dữ liệu đã lưu một phần: ${reloadError.message || 'lỗi Backend'}`);
          return;
        }
      }
      setError(saveError.operation === 'delete-figure' && saveError.status === 409
        ? 'Không thể xóa Figure vì đang được giỏ hàng hoặc đơn hàng tham chiếu.'
        : saveError.message || 'Không thể lưu bộ sưu tập.');
    } finally {
      saveLockRef.current = false;
      setBusy(false);
    }
  };

  const updateCollection = (key, value) => setEditing(previous => ({ ...previous, [key]: value }));
  const updateCharacter = (id, key, value) => setEditing(previous => ({
    ...previous,
    characters: previous.characters.map((character, index) => {
      if (character.id !== id) return character;
      const updated = { ...character, [key]: value };
      if (key === 'secret') {
        if (value) {
          updated.price = 0;
          if (/^Mascot \d+$/.test(character.name)) updated.name = 'Secret Edition';
        } else if (character.name === 'Secret Edition') {
          updated.name = `Mascot ${index + 1}`;
        }
        if (!value) updated.price = '';
      }
      return updated;
    })
  }));
  const addFigure = () => setEditing(previous => ({
    ...previous,
    characters: [...previous.characters, blankFigure(previous.characters.length)]
  }));
  const removeFigure = id => setEditing(previous => ({
    ...previous,
    characters: previous.characters.filter(character => character.id !== id)
  }));
  const removeCollection = async collection => {
    if (removingId) return;
    if (!window.confirm(`Xóa bộ sưu tập "${collection.name}"?`)) return;
    setRemovingId(collection.id);
    setError('');
    setSuccess('');
    try {
      await blindBoxService.remove(collection.id);
      setCollections(previous => previous.filter(item => item.id !== collection.id));
      setSuccess(`Đã xóa bộ sưu tập "${collection.name}" trên Backend.`);
      await refresh();
    } catch (removeError) {
      setError(removeError.status === 409
        ? 'Không thể xóa bộ sưu tập vì đang được giỏ hàng hoặc đơn hàng tham chiếu.'
        : removeError.message || 'Không thể xóa bộ sưu tập.');
    } finally {
      setRemovingId(null);
    }
  };
  const closeEditor = () => {
    if (busy || mediaUploading) return;
    if (Object.keys(unlinkedAssets).length && !window.confirm(
      'Ảnh đã tải lên nhưng chưa liên kết với bộ sưu tập. Asset vẫn được giữ trong danh sách quản lý media. Bạn có chắc muốn đóng?'
    )) return;
    setEditing(null);
    setPendingImageFields(new Set());
    setUploadingImageFields(new Set());
  };
  const trackImageAsset = key => asset => {
    setUnlinkedAssets(current => ({
      ...current,
      [key]: [...(current[key] || []), asset]
    }));
  };
  const trackImageUpload = (key, active) => {
    setUploadingImageFields(current => {
      const next = new Set(current);
      if (active) next.add(key);
      else next.delete(key);
      return next;
    });
  };
  const trackPendingImage = (key, active) => {
    setPendingImageFields(current => {
      const next = new Set(current);
      if (active) next.add(key);
      else next.delete(key);
      return next;
    });
  };
  return (
    <div className="min-h-screen bg-[#f7f5f8]">
      <header className="bg-white border-b">
        <div className="container min-h-[74px] flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link to="/admin" className="inline-flex items-center gap-1 text-[11px] text-[#897e8f]"><ArrowLeft size={13} /> Admin</Link>
            <h1 className="heading text-2xl font-bold mt-1">Blind Box Management · IDOLMATE</h1>
          </div>
          <div className="flex gap-4">
            <Link to="/admin/inventory" className="text-xs underline">Quản lý tồn kho & Full Set</Link>
            <Link to="/shop?category=blind-box" className="text-xs underline">Xem cửa hàng</Link>
          </div>
        </div>
      </header>

      <main className="container py-7 md:py-10">
        <div className="flex flex-wrap justify-between items-end gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[.18em] text-[#bd789e] font-bold">Store management</p>
            <h2 className="heading text-3xl font-bold mt-1">{tab === 'collections' ? 'Bộ sưu tập & mascot' : 'Đơn hàng Blind Box'}</h2>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setTab('collections')} className={`rounded-xl px-4 py-2.5 text-xs font-semibold ${tab === 'collections' ? 'bg-[#44364d] text-white' : 'bg-white'}`}>Bộ sưu tập</button>
            <button onClick={() => setTab('orders')} className={`rounded-xl px-4 py-2.5 text-xs font-semibold ${tab === 'orders' ? 'bg-[#44364d] text-white' : 'bg-white'}`}>Đơn hàng ({orders.length})</button>
            {tab === 'collections' && <button onClick={() => { setError(''); setSuccess(''); setUnlinkedAssets({}); setEditing(blankCollection()); }} className="inline-flex items-center gap-2 rounded-xl bg-[#f1d9e6] px-4 py-2.5 text-xs font-semibold"><Plus size={15} /> Thêm bộ sưu tập</button>}
          </div>
        </div>

        {error && <p role="alert" className="mt-5 rounded-xl bg-[#fff0f1] p-3 text-sm text-[#bd5864]">{error}</p>}
        {success && <p role="status" className="mt-5 rounded-xl bg-[#e6f3ea] p-3 text-sm text-[#397653]">{success}</p>}

        {tab === 'collections' ? (
          loading ? (
            <div role="status" className="mt-6 rounded-2xl bg-white p-10 text-center text-sm text-[#897e8f]">Đang tải dữ liệu Blind Box từ Backend...</div>
          ) : <div className="mt-6 grid lg:grid-cols-2 gap-4">
            {collections.map(collection => (
              <article key={collection.id} className="overflow-hidden rounded-[20px] bg-white">
                <div className="flex gap-4 p-4 md:p-5">
                  {collection.boxImage
                    ? <SafeImage src={collection.boxImage} alt={`Hộp ${collection.name}`} className="h-24 w-24 rounded-2xl object-cover" />
                    : <div className="h-24 w-24 rounded-2xl bg-[#faf6f8]" aria-hidden="true" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-3">
                      <div>
                        <h3 className="font-bold">{collection.name}</h3>
                        <p className="mt-1 text-xs text-[#897e8f]">{collection.slug} · Secret {collection.secretRate}%</p>
                      </div>
                      <span className={`h-fit rounded-full px-2.5 py-1 text-[10px] ${collection.status === 'ACTIVE' ? 'bg-[#e6f3ea] text-[#5b9876]' : 'bg-gray-100 text-gray-500'}`}>
                        {collection.status === 'ACTIVE' ? 'Đang bán' : collection.status === 'HIDDEN' ? 'Đã ẩn' : 'Ngừng bán'}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-1 text-[11px] text-[#716678]">
                      <span>Random: {money(collection.randomPrice)} · khả dụng {collection.randomAvailableStock ?? 0}</span>
                      <span>Full Set: {money(collection.fullSetPrice)} · khả dụng {collection.fullSetAvailableStock ?? 0}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t px-4 py-3 md:px-5">
                  <p className="text-xs text-[#897e8f]"><Package size={13} className="mr-1 inline" />Series ID: {collection.id}</p>
                  <div className="flex gap-2">
                    <button disabled={editingId === collection.id || removingId === collection.id} onClick={() => editCollection(collection.id)} className="inline-flex items-center gap-1 rounded-lg bg-[#f8f2f6] px-3 py-2 text-xs disabled:opacity-50"><Pencil size={13} /> {editingId === collection.id ? 'Đang tải...' : 'Sửa'}</button>
                    <button disabled={removingId === collection.id} onClick={() => removeCollection(collection)} aria-label={`Xóa ${collection.name}`} className="rounded-lg bg-[#fff0f1] p-2 text-[#bd5864] disabled:opacity-50"><Trash2 size={14} /></button>
                  </div>
                </div>
              </article>
            ))}
            {!collections.length && <div className="rounded-2xl bg-white p-10 text-center text-sm text-[#897e8f]">Chưa có bộ sưu tập nào.</div>}
          </div>
        ) : (
          <section className="mt-6 overflow-x-auto rounded-2xl bg-white p-4 md:p-5">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead><tr className="border-b text-[#897e8f]"><th className="py-3">Mã đơn</th><th>Khách hàng</th><th>Nội dung</th><th>Ngày</th><th>Tổng</th><th>Trạng thái</th><th>Quản lý</th></tr></thead>
              <tbody>
                {orders.map(order => (
                  <tr key={order.id} className="border-b last:border-0">
                    <td className="py-3 font-semibold">{order.orderCode || order.id}</td>
                    <td>{order.customer}</td>
                    <td className="max-w-[260px]">
                      {order.items.filter(item => item.kind === 'blindbox').map(item => (
                        <p key={item.id}>{item.name} · {modeName(item.blindBoxMode)} × {item.qty}</p>
                      ))}
                    </td>
                    <td>{order.date}</td>
                    <td>{money(order.total)}</td>
                    <td>{order.status}</td>
                    <td><Link to="/admin/orders" className="underline">Mở quản lý đơn</Link></td>
                  </tr>
                ))}
                {!orders.length && <tr><td colSpan="7" className="py-10 text-center text-[#897e8f]">Chưa có đơn hàng Blind Box.</td></tr>}
              </tbody>
            </table>
          </section>
        )}
      </main>

      {editing && (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#44364d]/40 p-3 md:p-6">
          <form onSubmit={save} className="mx-auto my-2 max-w-4xl rounded-[24px] bg-white p-5 md:my-5 md:p-7">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-[10px] uppercase tracking-[.18em] text-[#bd789e] font-bold">Blind Box Management</p><h2 className="heading text-2xl font-bold mt-1">Thông tin bộ sưu tập</h2></div>
              <button type="button" onClick={closeEditor} disabled={busy || mediaUploading} className="rounded-xl border px-3 py-2 text-sm disabled:opacity-50">Đóng</button>
            </div>
            <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <Field label="Tên bộ sưu tập" value={editing.name} onChange={value => updateCollection('name', value)} />
              <Field label="Slug" value={editing.slug} onChange={value => updateCollection('slug', value)} />
              <ImageField label="Ảnh hộp" value={editing.boxImage} onChange={value => updateCollection('boxImage', value)} onAssetUploaded={trackImageAsset('box')} onUploadStateChange={active => trackImageUpload('box', active)} onPendingChange={active => trackPendingImage('box', active)} disabled={busy} />
              <Field label="Giá Random Box" type="number" value={editing.randomPrice} onChange={value => updateCollection('randomPrice', Number(value))} />
              <Field label="Giá Full Set" type="number" value={editing.fullSetPrice} onChange={value => updateCollection('fullSetPrice', Number(value))} />
              <Field label="Giới hạn số hộp Random của Series" type="number" value={editing.randomStock} onChange={value => updateCollection('randomStock', Number(value))} />
              <Field label="Tỷ lệ Secret Random (%)" type="number" value={editing.secretRate} onChange={value => updateCollection('secretRate', Number(value))} />
              <label className="block rounded-xl border p-3 text-xs font-semibold">Trạng thái
                <select value={editing.status} onChange={event => updateCollection('status', event.target.value)} className="mt-1 w-full rounded-lg border px-2.5 py-2 text-xs font-normal">
                  <option value="ACTIVE">Đang bán</option>
                  <option value="INACTIVE">Ngừng bán</option>
                  <option value="HIDDEN">Đã ẩn</option>
                </select>
              </label>
              <Field label="Phụ đề" value={editing.subtitle} required={false} onChange={value => updateCollection('subtitle', value)} />
              <label className="sm:col-span-2 lg:col-span-3 block text-xs font-semibold">Mô tả bộ sưu tập<textarea rows="2" value={editing.description} onChange={event => updateCollection('description', event.target.value)} className="mt-1 w-full rounded-xl border p-3 text-sm font-normal" /></label>
            </div>

            <div className="mt-7 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-bold">Mascot trong bộ sưu tập</h3>
                <p className="mt-1 text-xs text-[#897e8f]">
                  Secret rate chỉ áp dụng cho Random. Cấu hình Figure và phân bổ kho Full Set được quản lý trong mục Quản lý kho.
                </p>
              </div>
              <button type="button" onClick={addFigure} className="rounded-lg bg-[#f8f2f6] px-3 py-2 text-xs font-semibold"><Plus size={13} className="mr-1 inline" />Thêm Figure</button>
            </div>
            <p className="mt-2 text-xs text-[#897e8f]">
              Tồn Select ở đây độc lập với Random và Full Set. Tồn Full Set cũ cấp Series ({editing.fullSetStock ?? 0}) chỉ được giữ để tương thích đơn hàng trước đây.
            </p>
            <div className="mt-3 space-y-3">
              {editing.characters.map((character, index) => (
                <div key={character.id} className={`grid sm:grid-cols-2 lg:grid-cols-[1.2fr_1.4fr_1.3fr_.7fr_.7fr_.8fr_auto_auto] gap-2 rounded-2xl border p-3 ${character.secret ? 'border-[#e5c4d7] bg-[#fff9fc]' : ''}`}>
                  <Field label={`Tên ${character.secret ? 'Secret' : `mascot ${index + 1}`}`} value={character.name} onChange={value => updateCharacter(character.id, 'name', value)} />
                  <ImageField label="Ảnh nhân vật" value={character.image} onChange={value => updateCharacter(character.id, 'image', value)} onAssetUploaded={trackImageAsset(character.id)} onUploadStateChange={active => trackImageUpload(character.id, active)} onPendingChange={active => trackPendingImage(character.id, active)} disabled={busy} />
                  <Field label="Mô tả" value={character.description} required={false} onChange={value => updateCharacter(character.id, 'description', value)} />
                  <div className={character.secret ? 'hidden' : ''}>
                    <Field label="Giá lẻ" type="number" value={character.price} disabled={character.secret} required={!character.secret} onChange={value => updateCharacter(character.id, 'price', Number(value))} />
                  </div>
                  <Field label="Tồn Select" type="number" value={character.stock} onChange={value => updateCharacter(character.id, 'stock', Number(value))} />
                  <label className="flex items-center gap-1 self-end pb-2 text-xs"><input type="checkbox" checked={Boolean(character.secret)} onChange={event => updateCharacter(character.id, 'secret', event.target.checked)} /> Secret</label>
                  <label className="block text-[11px] font-semibold">Trạng thái
                    <select value={character.status} onChange={event => updateCharacter(character.id, 'status', event.target.value)} className="mt-1 w-full rounded-lg border px-2.5 py-2 text-xs font-normal">
                      <option value="ACTIVE">Đang bán</option>
                      <option value="INACTIVE">Ngừng bán</option>
                      <option value="HIDDEN">Đã ẩn</option>
                    </select>
                  </label>
                  <button type="button" onClick={() => removeFigure(character.id)} aria-label={`Gỡ ${character.name || 'Figure'}`} className="self-end rounded-lg bg-[#fff0f1] px-3 py-2 text-xs text-[#bd5864]">Gỡ</button>
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={closeEditor} disabled={busy || mediaUploading} className="rounded-xl border px-4 py-2.5 text-sm disabled:opacity-50">Hủy</button>
              <button disabled={busy || mediaUploading || mediaPending} className="rounded-xl bg-[#44364d] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Đang lưu...' : editing.id ? 'Lưu thay đổi' : 'Tạo bộ sưu tập'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', required = true, disabled = false }) {
  return (
    <label className="block min-w-0 text-[11px] font-semibold">
      {label}
      <input type={type} min={type === 'number' ? '0' : undefined} step={type === 'number' ? '0.01' : undefined} value={value ?? ''} required={required}
        disabled={disabled} onChange={event => onChange(event.target.value)} className="mt-1 w-full min-w-0 rounded-lg border px-2.5 py-2 text-xs font-normal" />
    </label>
  );
}

function ImageField({
  label,
  value,
  onChange,
  onAssetUploaded,
  onUploadStateChange,
  onPendingChange,
  disabled
}) {
  return (
    <div className="block min-w-0 text-[11px] font-semibold">
      <label>{label}</label>
      <input aria-label={`${label} URL`} type="url" value={value ?? ''} onChange={event => onChange(event.target.value)}
        className="mt-1 w-full min-w-0 rounded-lg border px-2.5 py-2 text-xs font-normal" />
      <ImageUploadField
        label={label}
        folder="blind-box"
        uploader={mediaService.upload}
        value={value}
        onChange={onChange}
        onAssetUploaded={onAssetUploaded}
        onUploadStateChange={onUploadStateChange}
        onPendingChange={onPendingChange}
        disabled={disabled}
      />
    </div>
  );
}
