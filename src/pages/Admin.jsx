import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, CreditCard, Package, ShoppingCart, Users, WalletCards,
  Eye, Search, Pencil, Trash2, Plus, CheckCircle2
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import { products as initialProducts, mockUsers, vouchers } from '../data/mockData';
import { mascot3dCharacters } from '../data/mascot3dCatalog';
import { money } from '../components/common';
import { orderService } from '../services/orderService';
import { productService } from '../services/productService';
import { categoryService } from '../services/categoryService';
import { createCatalogProductImage } from '../data/accessoryArtwork';
import { designService } from '../services/designService';
import { getMascot3DCharacter, mascot3dDesignService } from '../services/mascot3dService';
import { readJSON } from '../utils/storage';
import { authService } from '../services/authService';
import { mascot3dAdminService } from '../services/mascot3dAdminService';

const methodNames = { cod: 'COD', wallet: 'Ví điện tử', bank: 'Chuyển khoản' };
const deliveryStatuses = ['Chờ xác nhận', 'Đã xác nhận', 'Đang chuẩn bị hàng', 'Đang giao hàng', 'Đã giao hàng', 'Đã hủy'];
const normalize = order => ({
  ...order,
  paymentMethod: order.paymentMethod || (order.payment === 'bank' ? 'bank' : order.payment === 'wallet' || order.payment === 'sandbox' ? 'wallet' : 'cod'),
  paymentStatus: order.paymentStatus || (order.paymentMethod === 'cod' || order.payment === 'cod' || (!order.paymentMethod && !order.payment) ? 'Chưa thanh toán' : 'Đã thanh toán'),
  deliveryStatus: order.deliveryStatus || (order.status === 'Hoàn thành' ? 'Đã giao hàng' : order.status === 'Đang sản xuất mascot' ? 'Đang chuẩn bị hàng' : order.status || 'Chờ xác nhận')
});

export default function Admin() {
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;
  const [orders, setOrders] = React.useState([]);
  const [products, setProducts] = React.useState(initialProducts);
  const [categories, setCategories] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [toast, setToast] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [orderResult, productResult, categoryResult] = await Promise.all([
        orderService.list(),
        productService.list({ includeHidden: true }),
        categoryService.list()
      ]);
      setOrders((orderResult.data || orderResult || []).map(normalize));
      if (productResult?.data?.length) setProducts(productResult.data);
      setCategories(categoryResult.data || categoryResult || []);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
    window.addEventListener('idolmate-categories-updated', load);
    window.addEventListener('idolmate-products-updated', load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener('idolmate-categories-updated', load);
      window.removeEventListener('idolmate-products-updated', load);
      window.removeEventListener('storage', load);
    };
  }, [load]);

  const notify = message => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2600);
  };

  if (pathname === '/admin/orders') return <OrdersPage orders={orders} loading={loading} reload={load} notify={notify} toast={toast}/>;
  if (pathname === '/admin/products') return <ProductsPage products={products} categories={categories} loading={loading} reload={load} notify={notify} toast={toast}/>;
  if (pathname === '/admin/customers') return <CustomersPage orders={orders}/>;
  if (pathname === '/admin/promotions') return <PromotionsPage/>;
  if (pathname === '/admin/reports') return <OverviewPage orders={orders} products={products} categories={categories} loading={loading}/>;
  if (pathname === '/admin/settings') return <SettingsPage/>;
  if (pathname === '/admin/designs') return <DesignsPage navigate={navigate}/>;
  return <OverviewPage orders={orders} products={products} categories={categories} loading={loading}/>;
}

function OverviewPage({ orders, products, categories, loading }) {
  const [range, setRange] = React.useState('30');
  const paid = orders.filter(order => order.paymentStatus === 'Đã thanh toán' && order.deliveryStatus !== 'Đã hủy');
  const revenue = paid.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const pending = orders.filter(order => (order.deliveryStatus || order.status) === 'Chờ xác nhận').length;
  const lowStock = products.filter(product => Number(product.stock_quantity ?? product.stock ?? 0) <= 5).length;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - Number(range));
  const ranged = orders.filter(order => {
    const date = new Date(order.date || order.createdAt || 0);
    return Number.isNaN(date.getTime()) || date >= cutoff;
  });
  const revenueByDay = {};
  ranged.filter(order => order.paymentStatus === 'Đã thanh toán').forEach(order => {
    const key = (order.date || '').slice(5) || 'Không rõ';
    revenueByDay[key] = (revenueByDay[key] || 0) + Number(order.total || 0);
  });
  const revenueData = Object.entries(revenueByDay).map(([name, value]) => ({ name, value })).slice(-14);
  const orderData = Object.entries(ranged.reduce((acc, order) => {
    const key = (order.date || '').slice(5) || 'Không rõ';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {})).map(([name, value]) => ({ name, value })).slice(-14);
  const paymentData = [
    { name: 'COD', value: paid.filter(order => (order.paymentMethod || 'cod') === 'cod').length, color: '#8b6fa8' },
    { name: 'Ví điện tử', value: paid.filter(order => order.paymentMethod === 'wallet').length, color: '#dfa4c4' },
    { name: 'Chuyển khoản', value: paid.filter(order => order.paymentMethod === 'bank').length, color: '#82b8ca' }
  ].filter(item => item.value > 0);

  const categoryData = categories.map(category => {
    const ids = new Set(products.filter(product => product.category === category.id).map(product => product.id));
    const sales = ranged.reduce((total, order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      return total + items.reduce((subtotal, item) => {
        const itemCategory = item.category || item.product?.category
          || (item.kind === 'blindbox' ? 'blind-box' : item.kind === 'design' ? 'custom' : null);
        const matches = ids.has(item.id || item.product_id)
          || (itemCategory && categoryService.canonicalId(itemCategory) === category.id);
        if (!matches) return subtotal;
        return subtotal + Number(item.price || item.unitPrice || 0) * Number(item.qty || item.quantity || 1);
      }, 0);
    }, 0);
    return { name: category.name, value: sales };
  });

  const stats = [
    ['Doanh thu đã thu', money(revenue), CreditCard, 'purple'],
    ['Tổng đơn hàng', orders.length, ShoppingCart, 'pink'],
    ['Khách hàng', new Set(orders.map(order => order.email || order.customer).filter(Boolean)).size, Users, 'blue'],
    ['Sản phẩm', products.length, Package, 'cream'],
    ['Chờ xác nhận', pending, AlertTriangle, 'orange'],
    ['Sắp hết hàng', lowStock, AlertTriangle, 'rose']
  ];

  if (loading) return <AdminLoading />;
  return (
    <div className="admin-page">
      <div className="admin-page-toolbar">
        <div><p>Phân tích dữ liệu cửa hàng</p><h2>Tổng quan</h2></div>
        <div className="admin-range">
          {[['7','7 ngày'],['30','30 ngày'],['90','Khoảng thời gian']].map(([value,label]) => <button key={value} onClick={() => setRange(value)} className={range === value ? 'active' : ''}>{label}</button>)}
        </div>
      </div>
      <div className="admin-stat-grid">
        {stats.map(([label, value, Icon, tone]) => <StatCard key={label} label={label} value={value} Icon={Icon} tone={tone}/>)}
      </div>
      {!orders.length && <EmptyState title="Chưa có dữ liệu đơn hàng" text="Khi đơn hàng được tạo, số liệu tổng quan sẽ xuất hiện tại đây." />}
      <div className="admin-chart-grid">
        <ChartCard title="Doanh thu" subtitle="Đơn hàng đã thanh toán">
          {revenueData.length ? <ResponsiveContainer width="100%" height="260"><AreaChart data={revenueData}><defs><linearGradient id="adminRevenue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a77ab8" stopOpacity=".35"/><stop offset="100%" stopColor="#a77ab8" stopOpacity=".02"/></linearGradient></defs><CartesianGrid stroke="#eeeaf1" vertical={false}/><XAxis dataKey="name" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip formatter={value => money(value)}/><Area dataKey="value" stroke="#826095" fill="url(#adminRevenue)" strokeWidth={2}/></AreaChart></ResponsiveContainer> : <ChartEmpty/>}
        </ChartCard>
        <ChartCard title="Số lượng đơn hàng">
          {orderData.length ? <ResponsiveContainer width="100%" height="260"><BarChart data={orderData}><CartesianGrid stroke="#eeeaf1" vertical={false}/><XAxis dataKey="name" tick={{fontSize:11}}/><YAxis allowDecimals={false} tick={{fontSize:11}}/><Tooltip/><Bar dataKey="value" fill="#dfa4c4" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer> : <ChartEmpty/>}
        </ChartCard>
        <ChartCard title="Phương thức thanh toán">
          {paymentData.length ? <ResponsiveContainer width="100%" height="260"><PieChart><Pie data={paymentData} dataKey="value" innerRadius={58} outerRadius={92} paddingAngle={3}>{paymentData.map(item => <Cell key={item.name} fill={item.color}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer> : <ChartEmpty/>}
        </ChartCard>
        <ChartCard title="Doanh số theo danh mục">
          {categoryData.some(item => item.value > 0) ? <ResponsiveContainer width="100%" height="260"><BarChart data={categoryData}><CartesianGrid stroke="#eeeaf1" vertical={false}/><XAxis dataKey="name" tick={{fontSize:10}}/><YAxis tickFormatter={value => money(value)}/><Tooltip formatter={value => money(value)}/><Bar dataKey="value" fill="#b89bc7" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer> : <ChartEmpty/>}
        </ChartCard>
      </div>
    </div>
  );
}

function StatCard({ label, value, Icon, tone }) {
  return <div className="admin-stat-card"><div className={`admin-stat-icon ${tone}`}><Icon size={20}/></div><div><span>{label}</span><b>{value}</b></div></div>;
}
function ChartCard({ title, subtitle, children }) { return <section className="admin-chart-card"><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>{children}</section>; }
function ChartEmpty() { return <div className="admin-chart-empty">Chưa có dữ liệu trong khoảng thời gian này.</div>; }
function AdminLoading() { return <div className="admin-loading">Đang tải dữ liệu...</div>; }
function EmptyState({ title, text }) { return <div className="admin-empty"><Package size={28}/><b>{title}</b><p>{text}</p></div>; }

function OrdersPage({ orders, loading, reload, notify, toast }) {
  const [search, setSearch] = React.useState('');
  const [method, setMethod] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [detail, setDetail] = React.useState(null);
  const pageSize = 8;
  const filtered = orders.filter(order =>
    (!search || `${order.id}${order.customer}${order.email || ''}`.toLowerCase().includes(search.toLowerCase()))
    && (!method || (order.paymentMethod || 'cod') === method));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const update = async (order, field, value) => {
    try {
      if (field === 'payment') await orderService.updatePaymentStatus(order.id, value);
      else if (value === 'Đã hủy') {
        const reason = window.prompt('Lý do hủy đơn:', 'Quản trị viên hủy đơn');
        if (!reason) return;
        await orderService.cancelByAdmin(order.id, reason, 'Quản trị viên');
      }
      else await orderService.updateStatus(order.id, value, { actor: 'Quản trị viên' });
      await reload(); notify('Cập nhật trạng thái thành công.');
    } catch (error) { notify(error.message || 'Cập nhật thất bại.'); }
  };
  if (loading) return <AdminLoading />;
  return <div className="admin-page">
    {toast && <div className="admin-toast">{toast}</div>}
    <div className="admin-page-toolbar"><div><p>Quản lý và theo dõi đơn hàng</p><h2>Đơn hàng</h2></div></div>
    <div className="admin-table-card">
      <div className="admin-table-tools"><label><Search size={16}/><input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Tìm mã đơn, khách hàng..."/></label><select value={method} onChange={event => { setMethod(event.target.value); setPage(1); }}><option value="">Tất cả thanh toán</option><option value="cod">COD</option><option value="wallet">Ví điện tử</option><option value="bank">Chuyển khoản</option></select></div>
      {visible.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Ngày đặt</th><th>Tổng tiền</th><th>Thanh toán</th><th>Trạng thái thanh toán</th><th>Đơn hàng</th><th /></tr></thead><tbody>{visible.map(order => <tr key={order.id}><td><b>{order.id}</b></td><td>{order.customer}</td><td>{order.date || '—'}</td><td>{money(order.total)}</td><td>{methodNames[order.paymentMethod || 'cod']}</td><td><StatusBadge value={order.paymentStatus || 'Chưa thanh toán'}/></td><td><StatusBadge value={order.deliveryStatus || order.status}/></td><td><button className="admin-icon-button" onClick={() => setDetail(order)} title="Xem chi tiết"><Eye size={16}/></button></td></tr>)}</tbody></table></div> : <EmptyState title="Không tìm thấy đơn hàng" text="Thử thay đổi từ khóa hoặc bộ lọc." />}
      <Pagination page={page} pages={pages} setPage={setPage}/>
    </div>
    {detail && <OrderDetail order={detail} close={() => setDetail(null)} update={update}/>}
  </div>;
}

function StatusBadge({ value }) {
  const type = String(value).includes('Đã') || String(value).includes('Hoàn thành') ? 'success'
    : String(value).includes('hủy') || String(value).includes('thất bại') ? 'danger'
      : String(value).includes('Chưa') ? 'muted' : 'info';
  return <span className={`admin-status ${type}`}>{value}</span>;
}

function Pagination({ page, pages, setPage }) {
  return <div className="admin-pagination"><span>Trang {page} / {pages}</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><button disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau</button></div></div>;
}

function OrderDetail({ order, close, update }) {
  return <div className="admin-modal-backdrop" onMouseDown={close}><div className="admin-modal" onMouseDown={event => event.stopPropagation()}>
    <div className="admin-modal-head"><div><p>Chi tiết đơn hàng</p><h3>{order.id}</h3></div><button onClick={close}>×</button></div>
    <div className="admin-detail-grid"><div><small>Khách hàng</small><b>{order.customer}</b></div><div><small>Tổng tiền</small><b>{money(order.total)}</b></div><div><small>Phương thức</small><b>{methodNames[order.paymentMethod || 'cod']}</b></div><div><small>Thanh toán</small><b>{order.paymentStatus}</b></div>{order.voucher&&<div><small>Voucher</small><b>{order.voucher.code} · -{money(order.voucher.discount||0)}</b></div>}</div>
    {(order.items || []).filter(item => item.kind === 'design' && item.design).map(item => {
      const design = item.design;
      const character = mascot3dCharacters.find(value => value.id === design.mascot_id);
      return (
        <section key={item.id} className="mt-5 border rounded-xl p-4">
          <h4 className="font-bold">Cấu hình thiết kế Mascot 3D</h4>
          <div className="flex items-center gap-3 mt-3">
            {item.preview_image && <img src={item.preview_image} alt="" className="w-20 h-20 rounded-lg object-contain bg-[#fbf8fb]"/>}
            <div><b>{design.name || item.name}</b><small className="block text-[#897e8f]">{character?.name || design.mascot_id} · {design.model_asset || 'GLB'}</small></div>
          </div>
          <div className="mt-3 space-y-3">
            {(design.items || []).map(accessory => (
              <div key={accessory.design_item_id || accessory.product_id} className="rounded-lg bg-[#fbf8fb] p-3 text-xs">
                <b>{accessory.name} · {accessory.product_id}</b>
                <p className="mt-1">Màu: {accessory.selected_color === 'native' ? 'Màu gốc' : accessory.selected_color}</p>
                <p>Vị trí: {(accessory.position || []).map(value => Number(value).toFixed(3)).join(', ') || '—'}</p>
                <p>Góc xoay: {(accessory.rotation || []).map(value => Number(value).toFixed(3)).join(', ') || '—'} · Tỷ lệ: {accessory.scale ?? '—'}</p>
                <p>Model: {accessory.model_url_3d || accessory.model_group || 'Chưa có GLB'}</p>
              </div>
            ))}
          </div>
        </section>
      );
    })}
    <label className="admin-field">Cập nhật thanh toán<select value={order.paymentStatus || 'Chưa thanh toán'} onChange={event => update(order, 'payment', event.target.value)}><option>Chưa thanh toán</option><option>Đã thanh toán</option><option>Thanh toán thất bại</option></select></label>
    <label className="admin-field">Cập nhật xử lý đơn<select value={order.deliveryStatus || order.status} onChange={event => update(order, 'delivery', event.target.value)}>{deliveryStatuses.map(status => <option key={status}>{status}</option>)}</select></label>
  </div></div>;
}

function ProductsPage({ products, categories, loading, reload, notify, toast }) {
  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState('');
  const [deleteTarget, setDeleteTarget] = React.useState(null);
  const [draft, setDraft] = React.useState(null);
  const [formError, setFormError] = React.useState('');
  const [page, setPage] = React.useState(1);
  const pageSize = 8;
  const filtered = products.filter(product =>
    (!search || product.name?.toLowerCase().includes(search.toLowerCase()))
    && (!category || categoryService.canonicalId(product.category) === category)
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  const remove = async () => {
    try {
      await productService.update(deleteTarget.id, { active: false, hidden: true });
      setDeleteTarget(null);
      await reload();
      notify('Đã ẩn sản phẩm khỏi cửa hàng.');
    } catch (error) {
      notify(error.message || 'Không thể cập nhật sản phẩm.');
    }
  };

  const save = async event => {
    event.preventDefault();
    setFormError('');
    if (!draft.name.trim()) return setFormError('Vui lòng nhập tên sản phẩm.');
    if (!categories.some(item => item.id === draft.category)) return setFormError('Vui lòng chọn danh mục hiện có.');
    if (!Number.isFinite(Number(draft.price)) || Number(draft.price) <= 0) return setFormError('Giá bán phải lớn hơn 0.');
    if (!Number.isInteger(Number(draft.stock_quantity)) || Number(draft.stock_quantity) < 0) return setFormError('Tồn kho phải là số nguyên không âm.');
    const categoryImage = createCatalogProductImage(draft.category, products.length);
    const product = {
      ...draft,
      id: draft.id || `PM${Date.now()}`,
      name: draft.name.trim(),
      price: Number(draft.price),
      stock: Number(draft.stock_quantity),
      stock_quantity: Number(draft.stock_quantity),
      image: draft.image_url || categoryImage,
      image_url: draft.image_url || categoryImage,
      active: draft.active !== false,
      hidden: draft.active === false
    };
    try {
      if (draft.id) await productService.update(draft.id, product);
      else await productService.create(product);
      setDraft(null);
      await reload();
      notify(draft.id ? 'Đã cập nhật sản phẩm.' : 'Đã thêm sản phẩm.');
    } catch (error) {
      setFormError(error.message || 'Không thể lưu sản phẩm.');
    }
  };

  const openDraft = product => {
    setFormError('');
    setDraft(product ? {
      ...product,
      category: categoryService.canonicalId(product.category),
      image_url: product.image_url || product.image || '',
      stock_quantity: product.stock_quantity ?? product.stock ?? 0,
      active: product.active !== false && !product.hidden
    } : {
      name: '',
      category: categories.find(item => item.active !== false && item.id !== 'blind-box')?.id
        || categories.find(item => item.id !== 'blind-box')?.id || '',
      price: '',
      stock_quantity: 0,
      image_url: '',
      description: '',
      active: true
    });
  };

  if (loading) return <AdminLoading/>;
  return <div className="admin-page">
    {toast && <div className="admin-toast">{toast}</div>}
    <div className="admin-page-toolbar"><div><p>Quản lý catalog</p><h2>Sản phẩm</h2></div><button className="admin-primary-button" onClick={() => openDraft(null)}><Plus size={16}/>Thêm sản phẩm</button></div>
    <div className="admin-table-card">
      <div className="admin-table-tools"><label><Search size={16}/><input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Tìm sản phẩm..."/></label><select value={category} onChange={event => { setCategory(event.target.value); setPage(1); }}><option value="">Tất cả danh mục</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}{item.active === false ? ' · Đang ẩn' : ''}</option>)}</select></div>
      {visible.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Sản phẩm</th><th>Danh mục</th><th>Giá</th><th>Tồn kho</th><th>Trạng thái</th><th /></tr></thead><tbody>{visible.map(product => {
        const stock = Number(product.stock_quantity ?? product.stock ?? 0);
        const productCategory = categories.find(item => item.id === categoryService.canonicalId(product.category));
        return <tr key={product.id}>
          <td><div className="admin-product-name"><img src={product.image_url || product.image} alt="" /><b>{product.name}</b></div></td>
          <td>{productCategory?.name || product.category || '—'}{productCategory?.active === false && <small className="category-system-note">Danh mục đang ẩn</small>}</td>
          <td>{money(product.price)}</td>
          <td><span className={stock <= 5 ? 'admin-stock-low' : ''}>{stock}</span></td>
          <td>{product.active === false || product.hidden ? <StatusBadge value="Đã ẩn"/> : stock === 0 ? <StatusBadge value="Hết hàng"/> : stock <= 5 ? <StatusBadge value="Sắp hết hàng"/> : <StatusBadge value="Đang bán"/>}</td>
          <td><div className="admin-row-actions"><button title="Chỉnh sửa / chuyển danh mục" onClick={() => openDraft(product)}><Pencil size={15}/></button><button title="Ẩn sản phẩm" onClick={() => setDeleteTarget(product)}><Trash2 size={15}/></button></div></td>
        </tr>;
      })}</tbody></table></div> : <EmptyState title="Không có sản phẩm" text="Không có sản phẩm phù hợp bộ lọc."/>}
      <Pagination page={page} pages={pages} setPage={setPage}/>
    </div>
    {draft && <ProductEditor draft={draft} categories={categories} error={formError} onChange={(key, value) => setDraft(current => ({ ...current, [key]: value }))} onClose={() => setDraft(null)} onSubmit={save}/>}
    {deleteTarget && <div className="admin-modal-backdrop" onMouseDown={() => setDeleteTarget(null)}><div className="admin-confirm" onMouseDown={event => event.stopPropagation()}><AlertTriangle size={28}/><h3>Ẩn sản phẩm?</h3><p>{deleteTarget.name} sẽ không còn hiển thị trong cửa hàng. Đơn hàng cũ không bị thay đổi.</p><div><button onClick={() => setDeleteTarget(null)}>Hủy</button><button onClick={remove}>Xác nhận</button></div></div></div>}
  </div>;
}

function ProductEditor({ draft, categories, error, onChange, onClose, onSubmit }) {
  return <div className="admin-modal-backdrop" onMouseDown={onClose}><form className="category-form-modal" onSubmit={onSubmit} onMouseDown={event => event.stopPropagation()}>
    <div className="admin-modal-head"><div><p>{draft.id ? 'Cập nhật catalog' : 'Tạo catalog'}</p><h3>{draft.id ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm'}</h3></div><button type="button" onClick={onClose}>×</button></div>
    {error && <p className="voucher-error">{error}</p>}
    <div className="category-form-grid">
      <label className="category-form-wide">Tên sản phẩm *<input autoFocus value={draft.name} onChange={event => onChange('name', event.target.value)}/></label>
      <label className="category-form-wide">Danh mục *<select value={draft.category} onChange={event => onChange('category', event.target.value)}>{categories.map(item => <option key={item.id} value={item.id} disabled={item.id === 'blind-box'}>{item.name}{item.id === 'blind-box' ? ' · Quản lý riêng' : item.active === false ? ' · Đang ẩn' : ''}</option>)}</select>{draft.category === 'blind-box' && <small className="category-field-error">Hãy tạo bộ sưu tập trong mục Blind Box.</small>}</label>
      <label>Giá bán *<input type="number" min="1" value={draft.price} onChange={event => onChange('price', event.target.value)}/></label>
      <label>Tồn kho *<input type="number" min="0" step="1" value={draft.stock_quantity} onChange={event => onChange('stock_quantity', event.target.value)}/></label>
      <label className="category-form-wide">Ảnh sản phẩm (URL, bỏ trống để dùng minh họa theo danh mục)<input value={draft.image_url || ''} onChange={event => onChange('image_url', event.target.value)} placeholder="https://..."/></label>
      <label className="category-form-wide">Mô tả<textarea rows="3" value={draft.description || ''} onChange={event => onChange('description', event.target.value)}/></label>
      <label className="category-active-toggle"><input type="checkbox" checked={draft.active !== false} onChange={event => onChange('active', event.target.checked)}/> Đang kinh doanh</label>
    </div>
    <div className="voucher-modal-actions"><button type="button" onClick={onClose}>Hủy</button><button type="submit">Lưu sản phẩm</button></div>
  </form></div>;
}

function CustomersPage({ orders }) {
  const [search,setSearch]=React.useState('');
  const [detail,setDetail]=React.useState(null);
  const [,setRefresh]=React.useState(0);
  const authCustomers=authService.getUsers().filter(user=>user.role==='customer');
  const customers=(authCustomers.length?authCustomers:mockUsers).map(user=>{
    const userOrders=orders.filter(order=>order.email===user.email||order.customer===user.name);
    return {...user,orderCount:userOrders.length,total:userOrders.reduce((sum,order)=>sum+Number(order.total||0),0),orders:userOrders};
  }).filter(user=>!search||`${user.name}${user.email}${user.phone||''}`.toLowerCase().includes(search.toLowerCase()));
  const toggle=async customer=>{await authService.setActive(customer.id,customer.active===false);setRefresh(value=>value+1)};
  return <div className="admin-page"><div className="admin-page-toolbar"><div><p>Dữ liệu khách hàng demo và đơn hàng thực</p><h2>Khách hàng</h2></div></div><div className="admin-table-card"><div className="admin-table-tools"><label><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Tìm khách hàng..."/></label></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Khách hàng</th><th>Email</th><th>Số điện thoại</th><th>Số đơn</th><th>Tổng mua</th><th>Trạng thái</th><th /></tr></thead><tbody>{customers.map(customer=><tr key={customer.id}><td><b>{customer.name}</b></td><td>{customer.email}</td><td>{customer.phone||'—'}</td><td>{customer.orderCount}</td><td>{money(customer.total)}</td><td>{customer.active===false?'Đã khóa':'Hoạt động'}</td><td><button className="admin-icon-button" onClick={()=>setDetail(customer)}><Eye size={16}/></button>{customer.id&&<button className="admin-icon-button" onClick={()=>toggle(customer)}>{customer.active===false?'Mở khóa':'Khóa'}</button>}</td></tr>)}</tbody></table></div></div>
    {detail&&<div className="admin-modal-backdrop" onMouseDown={()=>setDetail(null)}><div className="admin-modal" onMouseDown={e=>e.stopPropagation()}><div className="admin-modal-head"><div><p>Chi tiết khách hàng</p><h3>{detail.name}</h3></div><button onClick={()=>setDetail(null)}>×</button></div><p className="admin-muted">{detail.email}</p><h4>Lịch sử mua hàng</h4>{detail.orders.length?<div className="admin-history">{detail.orders.map(order=><div key={order.id}><b>{order.id}</b><span>{money(order.total)}</span></div>)}</div>:<p className="admin-muted">Chưa có đơn hàng.</p>}</div></div>}
  </div>;
}

function PromotionsPage() {
  return <div className="admin-page"><div className="admin-page-toolbar"><div><p>Khuyến mãi đang cấu hình trong catalog</p><h2>Khuyến mãi</h2></div></div><div className="admin-voucher-grid">{vouchers.map(voucher=><div key={voucher.code} className="admin-voucher-card"><span>Voucher</span><b>{voucher.code}</b><p>{voucher.type==='percent'?`Giảm ${voucher.discount}%`:`Giảm ${money(voucher.discount)}`}</p><small>Đơn tối thiểu {money(voucher.min)}</small></div>)}</div></div>;
}

function SettingsPage() {
  return <div className="admin-page"><div className="admin-page-toolbar"><div><p>Cấu hình hệ thống hiện có</p><h2>Cài đặt</h2></div></div><div className="admin-settings-card"><h3>Thông tin cửa hàng</h3><label>Tên thương hiệu<input value="IDOLMATE" readOnly/></label><label>Chế độ môi trường<input value="Demo / LocalStorage" readOnly/></label><p>Các thiết lập thanh toán thật không được kích hoạt trong phiên bản demo.</p></div></div>;
}

function DesignsPage({ navigate }) {
  const [items, setItems] = React.useState([]);
  const [mascots, setMascots] = React.useState([]);
  const [legacyItems, setLegacyItems] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    Promise.all([
      designService.list(),
      mascot3dDesignService.listRemote(),
      mascot3dAdminService.listMascots({ includeHidden: true })
    ])
      .then(([legacyResult, savedDesigns, availableMascots]) => {
        setLegacyItems(legacyResult.data || legacyResult || []);
        setItems(savedDesigns);
        setMascots(availableMascots);
      })
      .catch(loadError => setError(loadError.message || 'Không thể tải dữ liệu thiết kế từ Backend.'))
      .finally(() => setLoading(false));
  }, []);
  return (
    <div className="admin-page">
      <div className="admin-page-toolbar">
        <div><p>Thiết kế mascot được lưu trong Backend</p><h2>Thiết kế Mascot 3D</h2></div>
        <button className="admin-primary-button" onClick={() => navigate('/studio-3d')}><Plus size={16}/>Mở Mascot Studio 3D</button>
      </div>
      {error && <p role="alert" className="text-sm text-[#d96c75] mb-4">{error}</p>}
      {loading ? <AdminLoading/> : items.length ? (
        <div className="admin-design-grid">
          {items.map(design => {
            const mascot = mascots.find(item => item.id === design.mascot_id);
            return (
              <div key={design.id} className="admin-design-card">
                {design.preview_image
                  ? <img src={design.preview_image} alt="" className="w-full aspect-square object-contain rounded-xl"/>
                  : mascot?.thumbnailUrl
                    ? <img src={mascot.thumbnailUrl} alt="" className="w-full aspect-square object-contain rounded-xl"/>
                    : <div className="grid aspect-square place-items-center rounded-xl bg-[#faf3f7] text-sm text-[#897e8f]">Chưa có ảnh xem trước</div>}
                <b>{design.name || 'Thiết kế chưa đặt tên'}</b>
                <small>{mascot?.name || design.mascot_id} · {design.createdAt ? new Date(design.createdAt).toLocaleDateString('vi-VN') : 'Không rõ ngày'}</small>
              </div>
            );
          })}
        </div>
      ) : <EmptyState title="Chưa có thiết kế 3D" text="Thiết kế mới sẽ xuất hiện sau khi khách hàng lưu trong Studio 3D."/>}
      {legacyItems.length > 0 && (
        <section className="mt-8">
          <h3 className="font-bold">Thiết kế 2D cũ · chỉ lưu trữ</h3>
          <p className="text-sm text-[#897e8f] mt-1">Dữ liệu thiết kế trước đây vẫn được giữ nguyên và không được chuyển đổi tự động.</p>
          <div className="admin-design-grid mt-4">
            {legacyItems.map(design => <div key={design.id} className="admin-design-card"><b>{design.name || 'Thiết kế cũ'}</b><small>{design.createdAt ? new Date(design.createdAt).toLocaleDateString('vi-VN') : 'Không rõ ngày'}</small></div>)}
          </div>
        </section>
      )}
    </div>
  );
}
