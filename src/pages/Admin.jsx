import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, CreditCard, Image, Package, ShoppingCart, Users,
  Eye, Search, Pencil, Trash2, Plus, CheckCircle2
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import { mockUsers, vouchers } from '../data/mockData';
import { money } from '../components/common';
import { orderService } from '../services/orderService';
import { productService } from '../services/productService';
import { categoryService } from '../services/categoryService';
import { designService } from '../services/designService';
import { shipmentService } from '../services/shipmentService';
import { readJSON } from '../utils/storage';
import { authService } from '../services/authService';

const methodNames = { cod: 'COD', wallet: 'Ví điện tử', bank: 'Chuyển khoản' };
const normalize = order => ({
  ...order,
  paymentMethod: order.paymentMethod || (order.payment === 'bank' ? 'bank' : order.payment === 'wallet' || order.payment === 'sandbox' ? 'wallet' : 'cod'),
  paymentStatus: order.paymentStatus || 'Chưa thanh toán',
  deliveryStatus: order.deliveryStatus || (order.status === 'Hoàn thành' ? 'Đã giao hàng' : order.status === 'Đang sản xuất mascot' ? 'Đang chuẩn bị hàng' : order.status || 'Chờ xác nhận')
});

export default function Admin() {
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;
  const [orders, setOrders] = React.useState([]);
  const [products, setProducts] = React.useState([]);
  const [categories, setCategories] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [toast, setToast] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [orderResult, productResult, categoryResult] = await Promise.all([
        orderService.list(),
        productService.listAllCatalog({ includeHidden: true }),
        categoryService.listAll({ includeHidden: true })
      ]);
      setOrders((orderResult.data || orderResult || []).map(normalize));
      setProducts(productResult.data || []);
      setCategories(categoryResult);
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

function OrdersPage({ reload, notify, toast }) {
  const [search, setSearch] = React.useState('');
  const [method, setMethod] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [orders, setOrders] = React.useState([]);
  const [pages, setPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [detail, setDetail] = React.useState(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const pageSize = 8;
  const load = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await orderService.listAdmin({
        q: search.trim(),
        status,
        paymentMethod: method ? method.toUpperCase() === 'WALLET' ? 'ONLINE' : method.toUpperCase() : undefined,
        page,
        limit: pageSize
      });
      setOrders(result.data);
      setPages(Math.max(1, result.totalPages || 1));
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải đơn hàng.');
    } finally {
      setLoading(false);
    }
  }, [method, page, search, status]);
  React.useEffect(() => {
    const timer = window.setTimeout(load, search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search]);

  const openDetail = async order => {
    setDetailLoading(true);
    setDetail(null);
    try {
      setDetail(await orderService.getAdmin(order.id));
    } catch (detailError) {
      notify(detailError.message || 'Không thể tải chi tiết đơn hàng.');
    } finally {
      setDetailLoading(false);
    }
  };
  const refresh = async orderId => {
    await load();
    await reload();
    if (orderId) setDetail(await orderService.getAdmin(orderId));
  };
  const update = async (order, field, value) => {
    try {
      if (value === 'Đã hủy') {
        const reason = window.prompt('Lý do hủy đơn:', 'Quản trị viên hủy đơn');
        if (!reason) return;
        await orderService.cancelByAdmin(order.id, reason, 'Quản trị viên');
      }
      else await orderService.updateStatus(order.id, value);
      await refresh(order.id);
      notify('Cập nhật trạng thái thành công.');
    } catch (error) { notify(error.message || 'Cập nhật thất bại.'); }
  };
  const prepareAndShip = async (order, shipment) => {
    try {
      if (authService.hasBackendSession() && order.shipment?.status !== 'PREPARING') {
        await shipmentService.prepare(order.id, shipment);
      }
      await orderService.updateStatus(order.id, 'Đang giao hàng');
      await refresh(order.id);
      notify('Đơn hàng đã chuyển sang đang giao hàng.');
    } catch (shipmentError) {
      notify(shipmentError.message || 'Không thể tạo vận đơn.');
    }
  };
  return <div className="admin-page">
    {toast && <div className="admin-toast">{toast}</div>}
    <div className="admin-page-toolbar"><div><p>Quản lý và theo dõi đơn hàng</p><h2>Đơn hàng</h2></div></div>
    <div className="admin-table-card">
      <div className="admin-table-tools">
        <label><Search size={16}/><input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Tìm mã đơn, khách hàng..."/></label>
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}>
          <option value="">Tất cả trạng thái</option>
          {['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPING', 'DELIVERED', 'CANCELLED'].map(value => <option key={value} value={value}>{backendStatusLabels[value]}</option>)}
        </select>
        <select value={method} onChange={event => { setMethod(event.target.value); setPage(1); }}>
          <option value="">Tất cả thanh toán</option><option value="COD">COD</option><option value="ONLINE">Ví điện tử</option><option value="BANK_TRANSFER">Chuyển khoản</option>
        </select>
      </div>
      {error && <p role="alert" className="admin-error">{error}</p>}
      {loading ? <AdminLoading /> : orders.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Ngày đặt</th><th>Tổng tiền</th><th>Thanh toán</th><th>Trạng thái thanh toán</th><th>Đơn hàng</th><th /></tr></thead><tbody>{orders.map(order => <tr key={order.id}><td><b>{order.orderCode || order.id}</b></td><td>{order.customer}</td><td>{order.date || '—'}</td><td>{money(order.total)}</td><td>{methodNames[order.paymentMethod || 'cod']}</td><td><StatusBadge value={order.paymentStatus || 'Chưa thanh toán'}/></td><td><StatusBadge value={order.deliveryStatus || order.status}/></td><td><button className="admin-icon-button" onClick={() => openDetail(order)} title="Xem chi tiết"><Eye size={16}/></button></td></tr>)}</tbody></table></div> : <EmptyState title="Không tìm thấy đơn hàng" text="Thử thay đổi từ khóa hoặc bộ lọc." />}
      <Pagination page={page} pages={pages} setPage={setPage}/>
    </div>
    {detailLoading && <div className="admin-modal-backdrop"><div className="admin-modal">Đang tải chi tiết đơn hàng...</div></div>}
    {detail && <OrderDetail order={detail} close={() => setDetail(null)} update={update} prepareAndShip={prepareAndShip}/>}
  </div>;
}

const backendStatusLabels = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang chuẩn bị hàng',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao hàng',
  CANCELLED: 'Đã hủy'
};

function StatusBadge({ value }) {
  const type = String(value).includes('Đã') || String(value).includes('Hoàn thành') ? 'success'
    : String(value).includes('hủy') || String(value).includes('thất bại') ? 'danger'
      : String(value).includes('Chưa') ? 'muted' : 'info';
  return <span className={`admin-status ${type}`}>{value}</span>;
}

function Pagination({ page, pages, setPage }) {
  return <div className="admin-pagination"><span>Trang {page} / {pages}</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><button disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau</button></div></div>;
}

function OrderDetail({ order, close, update, prepareAndShip }) {
  const [shippingProvider, setShippingProvider] = React.useState(order.shipment?.provider || '');
  const [trackingCode, setTrackingCode] = React.useState(order.shipment?.trackingCode || '');
  const [shippingMethod, setShippingMethod] = React.useState(order.shipment?.method || 'STANDARD');
  const [busy, setBusy] = React.useState(false);
  const backendSession = authService.hasBackendSession();
  const needsShipment = backendSession && order.deliveryStatus === 'Đang chuẩn bị hàng'
    && order.shipment?.status !== 'PREPARING';
  const canShip = backendSession && order.deliveryStatus === 'Đang chuẩn bị hàng';
  const nextStatus = {
    'Chờ xác nhận': 'Đã xác nhận',
    'Đã xác nhận': 'Đang chuẩn bị hàng',
    'Đang chuẩn bị hàng': backendSession ? null : 'Đang giao hàng',
    'Đang giao hàng': 'Đã giao hàng'
  }[order.deliveryStatus];
  const submitShipment = async event => {
    event.preventDefault();
    setBusy(true);
    try {
      await prepareAndShip(order, { shippingProvider, trackingCode, shippingMethod });
    } finally {
      setBusy(false);
    }
  };
  return <div className="admin-modal-backdrop" onMouseDown={close}><div className="admin-modal" onMouseDown={event => event.stopPropagation()}>
    <div className="admin-modal-head"><div><p>Chi tiết đơn hàng</p><h3>{order.orderCode || order.id}</h3></div><button onClick={close}>×</button></div>
    <div className="admin-detail-grid">
      <div><small>Khách hàng</small><b>{order.customer}</b><span>{order.email}</span><span>{order.phone}</span></div>
      <div><small>Địa chỉ giao hàng</small><b>{order.address}</b><span>{order.city}</span></div>
      <div><small>Tổng tiền</small><b>{money(order.total)}</b></div>
      <div><small>Phương thức</small><b>{methodNames[order.paymentMethod || 'cod']}</b></div>
      <div><small>Thanh toán</small><b>{order.paymentStatus || 'Chưa thanh toán'}</b></div>
      {order.voucher&&<div><small>Voucher</small><b>{order.voucher.code} · -{money(order.voucher.discount||0)}</b></div>}
    </div>
    <h4>Sản phẩm đặt hàng</h4>
    {(order.items || []).map(item => <p key={item.id}>{item.name} × {item.qty} · {money(item.price * item.qty)}</p>)}
    <h4>Lịch sử trạng thái</h4>
    <div className="status-history">{(order.statusHistory || []).map((entry,index) => <p key={`${entry.at}-${index}`}><b>{entry.status}</b> · {entry.at ? new Date(entry.at).toLocaleString('vi-VN') : ''} {entry.note && `· ${entry.note}`}</p>)}</div>
    {order.shipment && <p>Vận chuyển: {order.shipment.provider || '—'} · {order.shipment.trackingCode || 'Chưa có mã'} · {order.shipment.status}</p>}
    {needsShipment && <form onSubmit={submitShipment} className="admin-shipment-form">
      <h4>Chuẩn bị vận đơn trước khi giao</h4>
      <label className="admin-field">Đơn vị vận chuyển<input required maxLength={100} value={shippingProvider} onChange={event => setShippingProvider(event.target.value)} /></label>
      <label className="admin-field">Mã vận đơn<input required maxLength={100} value={trackingCode} onChange={event => setTrackingCode(event.target.value)} /></label>
      <label className="admin-field">Phương thức vận chuyển<input required maxLength={30} value={shippingMethod} onChange={event => setShippingMethod(event.target.value)} /></label>
      <button className="admin-primary-button" disabled={busy}>{busy ? 'Đang cập nhật...' : 'Tạo vận đơn và chuyển sang đang giao'}</button>
    </form>}
    {canShip && order.shipment?.status === 'PREPARING' && <button className="admin-primary-button" onClick={() => update(order, 'delivery', 'Đang giao hàng')}>Chuyển sang đang giao hàng</button>}
    {nextStatus && <button className="admin-primary-button" onClick={() => update(order, 'delivery', nextStatus)}>Chuyển trạng thái: {nextStatus}</button>}
    {['Chờ xác nhận', 'Đã xác nhận'].includes(order.deliveryStatus) && <button className="admin-danger-button" onClick={() => update(order, 'delivery', 'Đã hủy')}>Hủy đơn</button>}
  </div></div>;
}

function ProductsPage({ products, categories, loading, reload, notify, toast }) {
  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState('');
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

  const toggleProduct = async product => {
    try {
      if (product.active !== false && !product.hidden) {
        await productService.archiveCatalog(product.id);
      } else {
        await productService.updateCatalog(product.id, {
          id: product.id,
          categoryId: product.category,
          productCode: product.productCode,
          productName: product.name,
          slug: product.slug,
          description: product.description || null,
          price: String(product.price),
          isCustomizable: product.isCustomizable,
          isHidden: false,
          status: 'ACTIVE'
        });
      }
      await reload();
      notify(product.active === false || product.hidden ? 'Đã hiển thị sản phẩm.' : 'Đã ẩn sản phẩm khỏi cửa hàng.');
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
    if (draft.customizable && !draft.studioImageUrl && !draft.pendingStudioImage) {
      return setFormError('Sản phẩm dùng trong Mascot Studio cần có ảnh PNG riêng cho Studio.');
    }
    const activeVariants = (draft.variants || []).filter(variant => !variant._remove && variant.active !== false);
    if (!activeVariants.length) return setFormError('Cần ít nhất một biến thể đang kinh doanh.');
    for (const variant of activeVariants) {
      if (!String(variant.sku || '').trim() || !String(variant.name || '').trim()) {
        return setFormError('Mỗi biến thể cần có SKU và tên.');
      }
      if (!Number.isInteger(Number(variant.stockQuantity)) || Number(variant.stockQuantity) < 0) {
        return setFormError('Tồn kho biến thể phải là số nguyên không âm.');
      }
      if (variant.price !== '' && (!Number.isFinite(Number(variant.price)) || Number(variant.price) <= 0)) {
        return setFormError('Giá riêng của biến thể phải lớn hơn 0 hoặc để trống.');
      }
    }

    const product = {
      id: draft.id,
      categoryId: draft.category,
      productCode: draft.productCode.trim(),
      productName: draft.name.trim(),
      slug: draft.slug || undefined,
      description: draft.description || null,
      price: String(draft.price),
      isCustomizable: Boolean(draft.customizable),
      isHidden: draft.active === false,
      status: draft.active === false ? 'INACTIVE' : 'ACTIVE'
    };
    try {
      const saved = draft.id
        ? await productService.updateCatalog(draft.id, product)
        : await productService.createCatalog(product);
      const productId = saved.data.id;
      if (!draft.id) {
        setDraft(current => ({ ...current, id: productId, images: saved.data.images || [] }));
      }

      for (const [variantIndex, variant] of (draft.variants || []).entries()) {
        if (variant._remove) {
          if (variant.id) await productService.deactivateVariant(productId, variant.id);
          continue;
        }
        const payload = {
          sku: String(variant.sku).trim(),
          variantName: String(variant.name).trim(),
          colorName: String(variant.colorName || '').trim() || null,
          colorHex: String(variant.colorHex || '').trim() || null,
          price: String(variant.price || '').trim() || null,
          stockQuantity: Number(variant.stockQuantity),
          status: variant.active === false ? 'INACTIVE' : 'ACTIVE'
        };
        if (variant.id) await productService.updateVariant(productId, variant.id, payload);
        else {
          const createdVariant = await productService.createVariant(productId, payload);
          setDraft(current => ({
            ...current,
            variants: current.variants.map((item, index) => (
              index === variantIndex ? { ...item, id: createdVariant.id } : item
            ))
          }));
        }
      }

      for (const imageId of draft.removedImageIds || []) {
        await productService.removeCatalogImage(productId, imageId);
      }
      for (const file of draft.pendingImages || []) {
        const uploaded = await productService.uploadCatalogImage(file);
        const image = await productService.addCatalogImage(
          productId,
          uploaded.secure_url,
          !(draft.images || []).length
        );
        setDraft(current => ({
          ...current,
          images: [...(current.images || []), image],
          pendingImages: (current.pendingImages || []).filter(item => item !== file)
        }));
      }
      if (draft.customizable) {
        let studioImageUrl = draft.studioImageUrl;
        if (draft.pendingStudioImage) {
          const uploaded = await productService.uploadCatalogImage(draft.pendingStudioImage);
          studioImageUrl = uploaded.secure_url;
          setDraft(current => ({
            ...current,
            studioImageUrl,
            pendingStudioImage: null
          }));
        }
        await productService.saveStudioAccessory(productId, {
          studioImageUrl,
          defaultPositionX: Number(draft.defaultPositionX ?? 125),
          defaultPositionY: Number(draft.defaultPositionY ?? 150),
          defaultScale: Number(draft.defaultScale ?? 0.5),
          defaultRotation: Number(draft.defaultRotation ?? 0),
          defaultLayerOrder: Number(draft.defaultLayerOrder ?? 100),
          isActive: true
        });
      } else if (draft.id && draft.mascotAccessory?.isActive) {
        await productService.deactivateStudioAccessory(productId);
      }
      setDraft(null);
      await reload();
      notify(draft.id ? 'Đã cập nhật sản phẩm.' : 'Đã thêm sản phẩm.');
    } catch (error) {
      await reload();
      setFormError(error.message || 'Không thể lưu sản phẩm.');
    }
  };

  const openDraft = product => {
    setFormError('');
    setDraft(product ? {
      ...product,
      category: categoryService.canonicalId(product.category),
      productCode: product.productCode || '',
      slug: product.slug || '',
      variants: (product.variants || []).map(variant => ({ ...variant, _remove: false })),
      images: product.images || [],
      pendingImages: [],
      removedImageIds: [],
      studioImageUrl: product.mascotAccessory?.studioImageUrl || '',
      pendingStudioImage: null,
      defaultPositionX: product.mascotAccessory?.defaultPositionX ?? 125,
      defaultPositionY: product.mascotAccessory?.defaultPositionY ?? 150,
      defaultScale: product.mascotAccessory?.defaultScale ?? 0.5,
      defaultRotation: product.mascotAccessory?.defaultRotation ?? 0,
      defaultLayerOrder: product.mascotAccessory?.defaultLayerOrder ?? 100,
      active: product.active !== false && !product.hidden
    } : {
      name: '',
      category: categories.find(item => item.active !== false && item.slug !== 'blind-box')?.id
        || categories.find(item => item.slug !== 'blind-box')?.id || '',
      productCode: '',
      price: '',
      description: '',
      active: true,
      customizable: false,
      images: [],
      pendingImages: [],
      removedImageIds: [],
      studioImageUrl: '',
      pendingStudioImage: null,
      defaultPositionX: 125,
      defaultPositionY: 150,
      defaultScale: 0.5,
      defaultRotation: 0,
      defaultLayerOrder: 100,
      variants: [{
        sku: '',
        name: 'Tiêu chuẩn',
        colorName: '',
        colorHex: '#d77ca9',
        price: '',
        stockQuantity: 0,
        active: true
      }]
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
          <td><div className="admin-row-actions"><button title="Chỉnh sửa / chuyển danh mục" onClick={() => openDraft(product)}><Pencil size={15}/></button><button title={product.active === false || product.hidden ? 'Hiện sản phẩm' : 'Ẩn sản phẩm'} onClick={() => toggleProduct(product)}><Eye size={15}/></button></div></td>
        </tr>;
      })}</tbody></table></div> : <EmptyState title="Không có sản phẩm" text="Không có sản phẩm phù hợp bộ lọc."/>}
      <Pagination page={page} pages={pages} setPage={setPage}/>
    </div>
    {draft && <ProductEditor
      draft={draft}
      categories={categories}
      error={formError}
      onChange={(key, value) => setDraft(current => ({ ...current, [key]: value }))}
      onClose={() => setDraft(null)}
      onSubmit={save}
      onRemoveImage={imageId => setDraft(current => ({
        ...current,
        images: current.images.filter(image => image.id !== imageId),
        removedImageIds: [...(current.removedImageIds || []), imageId]
      }))}
    />}
  </div>;
}

function ProductEditor({ draft, categories, error, onChange, onClose, onSubmit, onRemoveImage }) {
  const imageInput = React.useRef(null);
  const variants = (draft.variants || []).filter(variant => !variant._remove);
  const updateVariant = (index, key, value) => {
    const next = [...(draft.variants || [])];
    next[index] = { ...next[index], [key]: value };
    onChange('variants', next);
  };
  const addVariant = () => onChange('variants', [
    ...(draft.variants || []),
    {
      sku: '',
      name: '',
      colorName: '',
      colorHex: '#d77ca9',
      price: '',
      stockQuantity: 0,
      active: true
    }
  ]);
  const removeVariant = index => {
    const next = [...(draft.variants || [])];
    if (next[index].id) next[index] = { ...next[index], _remove: true };
    else next.splice(index, 1);
    onChange('variants', next);
  };
  const chooseImages = event => {
    const files = Array.from(event.target.files || []);
    onChange('pendingImages', [...(draft.pendingImages || []), ...files]);
    event.target.value = '';
  };

  return <div className="admin-modal-backdrop" onMouseDown={onClose}><form className="category-form-modal" onSubmit={onSubmit} onMouseDown={event => event.stopPropagation()}>
    <div className="admin-modal-head"><div><p>{draft.id ? 'Cập nhật catalog' : 'Tạo catalog'}</p><h3>{draft.id ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm'}</h3></div><button type="button" onClick={onClose}>×</button></div>
    {error && <p className="voucher-error">{error}</p>}
    <div className="category-form-grid">
      <label className="category-form-wide">Tên sản phẩm *<input autoFocus value={draft.name} onChange={event => onChange('name', event.target.value)}/></label>
      <label className="category-form-wide">Danh mục *<select value={draft.category} onChange={event => onChange('category', event.target.value)}>{categories.map(item => <option key={item.id} value={item.id} disabled={item.slug === 'blind-box'}>{item.name}{item.slug === 'blind-box' ? ' · Quản lý riêng' : item.active === false ? ' · Đang ẩn' : ''}</option>)}</select>{categories.find(item => item.id === draft.category)?.slug === 'blind-box' && <small className="category-field-error">Hãy tạo bộ sưu tập trong mục Blind Box.</small>}</label>
      <label>Mã sản phẩm *<input value={draft.productCode || ''} onChange={event => onChange('productCode', event.target.value)} placeholder="Ví dụ: IDM-KEYCHAIN-01"/></label>
      <label>Giá gốc *<input type="number" min="1" step="0.01" value={draft.price} onChange={event => onChange('price', event.target.value)}/></label>
      <label className="category-form-wide">Mô tả<textarea rows="3" value={draft.description || ''} onChange={event => onChange('description', event.target.value)}/></label>
      <div className="category-form-wide">
        <b className="text-sm">Hình ảnh sản phẩm</b>
        <div className="flex flex-wrap gap-2 mt-2">
          {(draft.images || []).map(image => <div key={image.id} className="relative w-20 h-20 rounded-lg overflow-hidden bg-[#faf6f8]">
            <img src={image.url || image.imageUrl} alt="" className="w-full h-full object-cover"/>
            <button type="button" className="absolute top-0 right-0 bg-white/90 rounded-bl-lg px-1 text-xs" onClick={() => onRemoveImage(image.id)} aria-label="Xóa ảnh">×</button>
            {image.isPrimary && <small className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-center text-[9px]">Ảnh chính</small>}
          </div>)}
          {(draft.pendingImages || []).map((file, index) => <div key={`${file.name}-${index}`} className="w-20 h-20 rounded-lg bg-[#f7f1f5] p-2 text-[9px] break-all grid place-items-center">{file.name}</div>)}
        </div>
        <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={chooseImages} className="category-file-input"/>
        <button type="button" className="category-upload-button mt-2" onClick={() => imageInput.current?.click()}><Image size={15}/> Tải nhiều ảnh lên Cloudinary</button>
      </div>
      <div className="category-form-wide">
        <div className="flex justify-between items-center"><b className="text-sm">Biến thể và tồn kho</b><button type="button" className="category-upload-button" onClick={addVariant}><Plus size={14}/> Thêm biến thể</button></div>
        <div className="space-y-3 mt-3">{(draft.variants || []).map((variant, index) => variant._remove ? null : <div key={variant.id || `new-${index}`} className="border rounded-xl p-3 grid sm:grid-cols-2 gap-3">
          <label>SKU<input value={variant.sku || ''} onChange={event => updateVariant(index, 'sku', event.target.value)}/></label>
          <label>Tên biến thể<input value={variant.name || ''} onChange={event => updateVariant(index, 'name', event.target.value)}/></label>
          <label>Màu sắc<input value={variant.colorName || ''} onChange={event => updateVariant(index, 'colorName', event.target.value)} placeholder="Hồng"/></label>
          <label>Mã màu<input type="color" value={variant.colorHex || '#d77ca9'} onChange={event => updateVariant(index, 'colorHex', event.target.value)}/></label>
          <label>Giá riêng (để trống dùng giá gốc)<input type="number" min="0" step="0.01" value={variant.price ?? ''} onChange={event => updateVariant(index, 'price', event.target.value)}/></label>
          <label>Tồn kho<input type="number" min="0" step="1" value={variant.stockQuantity ?? 0} onChange={event => updateVariant(index, 'stockQuantity', event.target.value)}/></label>
          <label className="category-active-toggle"><input type="checkbox" checked={variant.active !== false} onChange={event => updateVariant(index, 'active', event.target.checked)}/> Đang kinh doanh</label>
          <button type="button" className="text-xs text-[#c95f68] justify-self-end" onClick={() => removeVariant(index)}><Trash2 size={14}/> Xóa biến thể</button>
        </div>)}</div>
        {!variants.length && <small className="category-field-error">Sản phẩm cần ít nhất một biến thể đang kinh doanh.</small>}
      </div>
      <label className="category-active-toggle"><input type="checkbox" checked={draft.customizable === true} onChange={event => onChange('customizable', event.target.checked)}/> Cho phép tùy chỉnh Mascot</label>
      {draft.customizable && <div className="category-form-wide border rounded-xl p-3">
        <b className="text-sm">Ảnh và vị trí mặc định trong Mascot Studio</b>
        <label className="block mt-2">Ảnh PNG nền trong suốt (URL)
          <input value={draft.studioImageUrl || ''} onChange={event => onChange('studioImageUrl', event.target.value)} placeholder="https://..."/>
        </label>
        <input type="file" accept="image/png" onChange={event => onChange('pendingStudioImage', event.target.files?.[0] || null)} className="mt-2 text-xs"/>
        {draft.pendingStudioImage && <small className="block mt-1">{draft.pendingStudioImage.name}</small>}
        <div className="grid sm:grid-cols-2 gap-3 mt-3">
          <label>Vị trí X<input type="number" step="0.01" value={draft.defaultPositionX} onChange={event => onChange('defaultPositionX', event.target.value)}/></label>
          <label>Vị trí Y<input type="number" step="0.01" value={draft.defaultPositionY} onChange={event => onChange('defaultPositionY', event.target.value)}/></label>
          <label>Tỷ lệ<input type="number" min="0.01" max="10" step="0.01" value={draft.defaultScale} onChange={event => onChange('defaultScale', event.target.value)}/></label>
          <label>Góc xoay<input type="number" step="0.01" value={draft.defaultRotation} onChange={event => onChange('defaultRotation', event.target.value)}/></label>
        </div>
      </div>}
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
  const [items,setItems]=React.useState([]);
  const [loading,setLoading]=React.useState(true);
  const [error,setError]=React.useState('');
  React.useEffect(()=>{
    let active=true;
    if(!authService.hasBackendSession()){
      setError('Cần đăng nhập Admin Backend để xem dữ liệu thiết kế.');
      setLoading(false);
      return()=>{active=false};
    }
    designService.listAdminBackend({page:1,limit:100}).then(result=>{
      if(active)setItems(result.data.designs||[]);
    }).catch(loadError=>{
      if(active)setError(loadError.message||'Không thể tải thiết kế từ Backend.');
    }).finally(()=>{
      if(active)setLoading(false);
    });
    return()=>{active=false};
  },[]);
  return <div className="admin-page"><div className="admin-page-toolbar"><div><p>Thiết kế mascot từ khách hàng</p><h2>Thiết kế Mascot</h2></div><button className="admin-primary-button" onClick={()=>navigate('/studio')}><Plus size={16}/>Mở Mascot Studio</button></div>{loading?<AdminLoading/>:error?<p role="alert" className="admin-error">{error}</p>:items.length?<div className="admin-design-grid">{items.map(design=><div key={design.id} className="admin-design-card"><div>{design.previewImageUrl?<img src={design.previewImageUrl} alt="" className="w-full aspect-square object-contain"/>:'✿'}</div><b>{design.designName||'Thiết kế chưa đặt tên'}</b><small>{design.createdAt?new Date(design.createdAt).toLocaleDateString('vi-VN'):'Không rõ ngày'} · {design.status}</small></div>)}</div>:<EmptyState title="Chưa có thiết kế Mascot" text="Thiết kế mới sẽ xuất hiện sau khi khách hàng lưu trong Studio."/>}</div>;
}
