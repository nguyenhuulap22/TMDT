import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { money } from '../components/common';
import { blindBoxService } from '../services/blindBoxService';
import { orderService } from '../services/orderService';
import { initialBlindBoxCollections } from '../data/blindBoxData';

const blankCollection = () => {
  const template = initialBlindBoxCollections[0];
  const id = `blind-box-${Date.now()}`;
  return {
    ...template,
    id,
    name: 'Bộ sưu tập Blind Box mới',
    subtitle: '',
    randomPrice: 129000,
    fullSetPrice: 699000,
    randomStock: 0,
    fullSetStock: 0,
    secretRate: 1.39,
    characters: template.characters.map((character, index) => ({
      ...character,
      id: `${id}-${index + 1}`,
      name: index === 6 ? 'Secret Edition' : `Mascot ${index + 1}`,
      description: '',
      price: 159000,
      stock: 0
    }))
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
  const [busy, setBusy] = React.useState(false);

  const refresh = React.useCallback(async () => {
    try {
      const [collectionResult, orderResult] = await Promise.all([blindBoxService.listAdmin(), orderService.list()]);
      setCollections(collectionResult.data);
      setOrders(orderResult.data.filter(order => Array.isArray(order.items) && order.items.some(item => item.kind === 'blindbox')));
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải dữ liệu quản trị Blind Box.');
    }
  }, []);

  React.useEffect(() => { refresh(); }, [refresh]);

  const save = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      await blindBoxService.save(editing);
      setEditing(null);
      await refresh();
    } catch (saveError) {
      setError(saveError.message || 'Không thể lưu bộ sưu tập.');
    } finally {
      setBusy(false);
    }
  };

  const updateCollection = (key, value) => setEditing(previous => ({ ...previous, [key]: value }));
  const updateCharacter = (id, key, value) => setEditing(previous => ({
    ...previous,
    characters: previous.characters.map(character => character.id === id ? { ...character, [key]: value } : character)
  }));
  const removeCollection = async collection => {
    if (!window.confirm(`Xóa bộ sưu tập "${collection.name}"?`)) return;
    try {
      await blindBoxService.remove(collection.id);
      await refresh();
    } catch (removeError) {
      setError(removeError.message || 'Không thể xóa bộ sưu tập.');
    }
  };
  const updateOrder = async (id, status) => {
    try {
      await orderService.updateStatus(id, status);
      await refresh();
    } catch (updateError) {
      setError(updateError.message || 'Không thể cập nhật đơn hàng.');
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f5f8]">
      <header className="bg-white border-b">
        <div className="container min-h-[74px] flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link to="/admin" className="inline-flex items-center gap-1 text-[11px] text-[#897e8f]"><ArrowLeft size={13} /> Admin</Link>
            <h1 className="heading text-2xl font-bold mt-1">Blind Box Management · IDOLMATE</h1>
          </div>
          <Link to="/shop?category=blind-box" className="text-xs underline">Xem cửa hàng</Link>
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
            {tab === 'collections' && <button onClick={() => { setError(''); setEditing(blankCollection()); }} className="inline-flex items-center gap-2 rounded-xl bg-[#f1d9e6] px-4 py-2.5 text-xs font-semibold"><Plus size={15} /> Thêm bộ sưu tập</button>}
          </div>
        </div>

        {error && <p role="alert" className="mt-5 rounded-xl bg-[#fff0f1] p-3 text-sm text-[#bd5864]">{error}</p>}

        {tab === 'collections' ? (
          <div className="mt-6 grid lg:grid-cols-2 gap-4">
            {collections.map(collection => (
              <article key={collection.id} className="overflow-hidden rounded-[20px] bg-white">
                <div className="flex gap-4 p-4 md:p-5">
                  <img src={collection.boxImage} alt={`Hộp ${collection.name}`} className="h-24 w-24 rounded-2xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-3">
                      <div>
                        <h3 className="font-bold">{collection.name}</h3>
                        <p className="mt-1 text-xs text-[#897e8f]">6 mascot + 1 Secret Edition · Secret {collection.secretRate}%</p>
                      </div>
                      <span className={`h-fit rounded-full px-2.5 py-1 text-[10px] ${collection.active !== false ? 'bg-[#e6f3ea] text-[#5b9876]' : 'bg-gray-100 text-gray-500'}`}>
                        {collection.active !== false ? 'Đang bán' : 'Đã ẩn'}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-1 text-[11px] text-[#716678]">
                      <span>Random: {money(collection.randomPrice)} · {collection.randomStock} hộp</span>
                      <span>Full Set: {money(collection.fullSetPrice)} · {collection.fullSetStock} bộ</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t px-4 py-3 md:px-5">
                  <p className="text-xs text-[#897e8f]"><Package size={13} className="mr-1 inline" />{collection.characters.filter(character => !character.secret).reduce((sum, character) => sum + character.stock, 0)} mascot lẻ tồn kho</p>
                  <div className="flex gap-2">
                    <button onClick={() => { setError(''); setEditing({ ...collection, characters: collection.characters.map(character => ({ ...character })) }); }} className="inline-flex items-center gap-1 rounded-lg bg-[#f8f2f6] px-3 py-2 text-xs"><Pencil size={13} /> Sửa</button>
                    <button onClick={() => removeCollection(collection)} aria-label={`Xóa ${collection.name}`} className="rounded-lg bg-[#fff0f1] p-2 text-[#bd5864]"><Trash2 size={14} /></button>
                  </div>
                </div>
              </article>
            ))}
            {!collections.length && <div className="rounded-2xl bg-white p-10 text-center text-sm text-[#897e8f]">Chưa có bộ sưu tập nào.</div>}
          </div>
        ) : (
          <section className="mt-6 overflow-x-auto rounded-2xl bg-white p-4 md:p-5">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead><tr className="border-b text-[#897e8f]"><th className="py-3">Mã đơn</th><th>Khách hàng</th><th>Nội dung</th><th>Ngày</th><th>Tổng</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {orders.map(order => (
                  <tr key={order.id} className="border-b last:border-0">
                    <td className="py-3 font-semibold">{order.id}</td>
                    <td>{order.customer}</td>
                    <td className="max-w-[260px]">
                      {order.items.filter(item => item.kind === 'blindbox').map(item => (
                        <p key={item.id}>{item.name} · {modeName(item.blindBoxMode)} × {item.qty}</p>
                      ))}
                    </td>
                    <td>{order.date}</td>
                    <td>{money(order.total)}</td>
                    <td>
                      <select value={order.status} onChange={event => updateOrder(order.id, event.target.value)} className="rounded-lg border p-1.5">
                        {['Chờ xác nhận', 'Đã xác nhận', 'Đang giao hàng', 'Hoàn thành', 'Đã hủy'].map(status => <option key={status}>{status}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
                {!orders.length && <tr><td colSpan="6" className="py-10 text-center text-[#897e8f]">Chưa có đơn hàng Blind Box.</td></tr>}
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
              <button type="button" onClick={() => setEditing(null)} className="rounded-xl border px-3 py-2 text-sm">Đóng</button>
            </div>
            <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <Field label="Tên bộ sưu tập" value={editing.name} onChange={value => updateCollection('name', value)} />
              <Field label="Ảnh hộp (URL)" value={editing.boxImage} onChange={value => updateCollection('boxImage', value)} />
              <Field label="Giá Random Box" type="number" value={editing.randomPrice} onChange={value => updateCollection('randomPrice', Number(value))} />
              <Field label="Giá Full Set" type="number" value={editing.fullSetPrice} onChange={value => updateCollection('fullSetPrice', Number(value))} />
              <Field label="Tồn kho Random Box" type="number" value={editing.randomStock} onChange={value => updateCollection('randomStock', Number(value))} />
              <Field label="Tồn kho Full Set" type="number" value={editing.fullSetStock} onChange={value => updateCollection('fullSetStock', Number(value))} />
              <Field label="Tỷ lệ Secret Edition (%)" type="number" value={editing.secretRate} onChange={value => updateCollection('secretRate', Number(value))} />
              <label className="flex items-center gap-2 rounded-xl border p-3 text-sm"><input type="checkbox" checked={editing.active !== false} onChange={event => updateCollection('active', event.target.checked)} /> Đang mở bán</label>
              <label className="sm:col-span-2 lg:col-span-3 block text-xs font-semibold">Mô tả bộ sưu tập<textarea rows="2" value={editing.subtitle} onChange={event => updateCollection('subtitle', event.target.value)} className="mt-1 w-full rounded-xl border p-3 text-sm font-normal" /></label>
            </div>

            <div className="mt-7 flex flex-wrap items-end justify-between gap-3">
              <div><h3 className="font-bold">Mascot trong bộ sưu tập</h3><p className="mt-1 text-xs text-[#897e8f]">Cần đúng 6 mẫu thường và 1 Secret Edition; Secret không thể chọn mua lẻ.</p></div>
            </div>
            <div className="mt-3 space-y-3">
              {editing.characters.map((character, index) => (
                <div key={character.id} className={`grid sm:grid-cols-2 lg:grid-cols-[1.2fr_1.4fr_1.3fr_.7fr_.7fr_auto] gap-2 rounded-2xl border p-3 ${character.secret ? 'border-[#e5c4d7] bg-[#fff9fc]' : ''}`}>
                  <Field label={`Tên ${character.secret ? 'Secret' : `mascot ${index + 1}`}`} value={character.name} onChange={value => updateCharacter(character.id, 'name', value)} />
                  <Field label="Ảnh nhân vật (URL)" value={character.image} onChange={value => updateCharacter(character.id, 'image', value)} />
                  <Field label="Mô tả" value={character.description} onChange={value => updateCharacter(character.id, 'description', value)} />
                  <Field label="Giá lẻ" type="number" value={character.price} onChange={value => updateCharacter(character.id, 'price', Number(value))} />
                  <Field label="Tồn kho lẻ" type="number" value={character.stock} onChange={value => updateCharacter(character.id, 'stock', Number(value))} />
                  <label className="flex items-center gap-1 self-end pb-2 text-xs"><input type="checkbox" checked={Boolean(character.secret)} onChange={event => updateCharacter(character.id, 'secret', event.target.checked)} /> Secret</label>
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="rounded-xl border px-4 py-2.5 text-sm">Hủy</button>
              <button disabled={busy} className="rounded-xl bg-[#44364d] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Đang lưu...' : 'Lưu bộ sưu tập'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange, type = 'text' }) {
  return (
    <label className="block min-w-0 text-[11px] font-semibold">
      {label}
      <input type={type} min={type === 'number' ? '0' : undefined} step={type === 'number' ? 'any' : undefined} value={value ?? ''} required
        onChange={event => onChange(event.target.value)} className="mt-1 w-full min-w-0 rounded-lg border px-2.5 py-2 text-xs font-normal" />
    </label>
  );
}
