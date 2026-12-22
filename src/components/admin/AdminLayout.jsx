import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3, Box, ChevronLeft, ChevronRight, CreditCard, LayoutDashboard,
  Layers, LogOut, Menu, Package, Palette, Settings, ShoppingCart, Store, Tags, Ticket,
  Star, Users, X
} from 'lucide-react';
import BlindBoxAdmin from '../../pages/BlindBoxAdmin';
import Admin from '../../pages/Admin';
import VoucherAdmin from '../../pages/VoucherAdmin';
import CategoryAdmin from '../../pages/CategoryAdmin';
import MascotComponentAdmin from '../../pages/MascotComponentAdmin';
import MascotTemplateAdmin from '../../pages/MascotTemplateAdmin';
import MascotSizeAdmin from '../../pages/MascotSizeAdmin';
import InventoryAdmin from '../../pages/InventoryAdmin';
import PaymentAdmin from '../../pages/PaymentAdmin';
import ReviewAdminPanel from './ReviewAdminPanel';
import { useAuthStore } from '../../stores/useAuthStore';
import { useShopStore } from '../../stores/useShopStore';
import './admin.css';

const navGroups = [
  { label: 'Tổng quan', items: [{ label: 'Tổng quan', path: '/admin', icon: LayoutDashboard }] },
  {
    label: 'Kinh doanh',
    items: [
      { label: 'Đơn hàng', path: '/admin/orders', icon: ShoppingCart },
      { label: 'Thanh toán', path: '/admin/payments', icon: CreditCard },
      { label: 'Sản phẩm', path: '/admin/products', icon: Package },
      { label: 'Quản lý kho', path: '/admin/inventory', icon: Box },
      { label: 'Danh mục', path: '/admin/categories', icon: Tags },
      { label: 'Trang phục & phụ kiện', path: '/admin/accessories', icon: Palette },
      { label: 'Mascot Components', path: '/admin/components', icon: Layers },
      { label: 'Mascot Templates', path: '/admin/mascot-templates', icon: Layers },
      { label: 'Kích thước Mascot', path: '/admin/mascot-sizes', icon: Settings },
      { label: 'Blind Box', path: '/admin/blind-box', icon: Box }
    ]
  },
  {
    label: 'Quản lý',
    items: [
      { label: 'Khách hàng', path: '/admin/customers', icon: Users },
      { label: 'Đánh giá', path: '/admin/reviews', icon: Star },
      { label: 'Khuyến mãi', path: '/admin/promotions', icon: Ticket },
      { label: 'Thống kê & báo cáo', path: '/admin/reports', icon: BarChart3 }
    ]
  },
  { label: 'Hệ thống', items: [{ label: 'Cài đặt', path: '/admin/settings', icon: Settings }] }
];

const titles = {
  '/admin': 'Tổng quan',
  '/admin/orders': 'Đơn hàng',
  '/admin/payments': 'Thanh toán',
  '/admin/products': 'Sản phẩm',
  '/admin/inventory': 'Quản lý kho',
  '/admin/categories': 'Danh mục',
  '/admin/accessories': 'Trang phục & phụ kiện',
  '/admin/components': 'Mascot Components',
  '/admin/mascot-templates': 'Mascot Templates',
  '/admin/mascot-sizes': 'Kích thước Mascot',
  '/admin/blind-box': 'Blind Box',
  '/admin/customers': 'Khách hàng',
  '/admin/reviews': 'Đánh giá',
  '/admin/promotions': 'Khuyến mãi',
  '/admin/reports': 'Thống kê & báo cáo',
  '/admin/settings': 'Cài đặt'
};

export default function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const logout = useAuthStore(state=>state.logout);
  const user = useAuthStore(state=>state.user);
  const switchUser = useShopStore(state=>state.switchUser);
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const pathname = location.pathname;
  const title = titles[pathname] || 'Quản trị';
  const date = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());

  const content = pathname === '/admin/inventory'
    ? <InventoryAdmin />
    : pathname === '/admin/blind-box'
    ? <BlindBoxAdmin />
    : pathname === '/admin/components'
      ? <MascotComponentAdmin />
      : pathname === '/admin/mascot-templates'
        ? <MascotTemplateAdmin />
        : pathname === '/admin/mascot-sizes'
          ? <MascotSizeAdmin />
        : pathname === '/admin/categories'
          ? <CategoryAdmin />
          : pathname === '/admin/promotions'
            ? <VoucherAdmin />
            : pathname === '/admin/reviews'
              ? <ReviewAdminPanel />
              : pathname === '/admin/payments'
                ? <PaymentAdmin />
            : <Admin />;

  return (
    <div className={`admin-shell ${collapsed ? 'is-collapsed' : ''}`}>
      <aside className={`admin-sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <div className="admin-brand">
          <Link to="/admin" className="admin-brand-mark">IM</Link>
          <div className="admin-brand-text"><b>IDOLMATE</b><small>ADMIN STUDIO</small></div>
          <button className="admin-mobile-close" onClick={() => setMobileOpen(false)} aria-label="Đóng menu"><X size={18}/></button>
        </div>
        <nav className="admin-nav">
          {navGroups.map(group => (
            <div className="admin-nav-group" key={group.label}>
              <p>{group.label}</p>
              {group.items.map(item => {
                const Icon = item.icon;
                const active = pathname === item.path || (item.path !== '/admin' && pathname.startsWith(item.path));
                return (
                  <Link key={item.path} to={item.path} onClick={() => setMobileOpen(false)} className={active ? 'active' : ''} title={collapsed ? item.label : undefined}>
                    <Icon size={18}/><span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="admin-sidebar-footer">
          <a href="/" className="admin-sidebar-link"><Store size={18}/><span>Quay về cửa hàng</span></a>
          <button onClick={() => { logout(); switchUser(null); navigate('/'); }} className="admin-sidebar-link"><LogOut size={18}/><span>Đăng xuất</span></button>
        </div>
        <button className="admin-collapse" onClick={() => setCollapsed(value => !value)} aria-label={collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}>
          {collapsed ? <ChevronRight size={17}/> : <ChevronLeft size={17}/>}
        </button>
      </aside>
      {mobileOpen && <button className="admin-mobile-backdrop" onClick={() => setMobileOpen(false)} aria-label="Đóng menu"/>}
      <div className="admin-main">
        <header className="admin-header">
          <div className="admin-header-title">
            <button className="admin-menu-button" onClick={() => setMobileOpen(true)} aria-label="Mở menu"><Menu size={20}/></button>
            <div><p>Admin / {title}</p><h1>{title}</h1></div>
          </div>
          <div className="admin-header-actions">
            <label className="admin-global-search"><SearchIcon/><input placeholder="Tìm kiếm quản trị..."/></label>
            <span className="admin-date">{date}</span>
            <div className="admin-user"><span>{user?.name?.[0]||'A'}</span><div><b>{user?.name||'Admin'}</b><small>{user?.email||'Administrator'}</small></div></div>
          </div>
        </header>
        <main className="admin-content">{content}</main>
      </div>
    </div>
  );
}

function SearchIcon() {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>;
}
