import React from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { Footer, Header, Toast } from './components/common.jsx';
import Account from './pages/Account.jsx';
import AdminLayout from './components/admin/AdminLayout.jsx';
import BlindBox from './pages/BlindBox.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import Designs from './pages/Designs.jsx';
import Home from './pages/Home.jsx';
import Product from './pages/Product.jsx';
import Shop from './pages/Shop.jsx';
import Studio from './pages/Studio.jsx';
import Success from './pages/Success.jsx';
import Wishlist from './pages/Wishlist.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import { AdminRoute, ProtectedRoute } from './components/ProtectedRoute.jsx';
import OrderDetail from './pages/OrderDetail.jsx';
import Collections from './pages/Collections.jsx';
import Payment from './pages/Payment.jsx';
import PaymentSuccess from './pages/PaymentSuccess.jsx';

function NotFound() {
  return (
    <main className="container py-28 text-center">
      <div className="text-6xl">🪄</div>
      <h1 className="heading mt-5 text-4xl font-bold">Oops, lạc khỏi thế giới nhỏ rồi!</h1>
      <a href="/" className="mt-6 inline-block rounded-full bg-[#44364d] px-6 py-3 text-white">Về trang chủ</a>
    </main>
  );
}

function Forbidden() {
  return <main className="container py-28 text-center"><div className="text-5xl">403</div><h1 className="heading mt-4 text-3xl font-bold">Không có quyền truy cập</h1><p className="mt-3 text-[#897e8f]">Tài khoản customer không thể truy cập khu vực quản trị.</p><Link to="/" className="inline-block mt-6 rounded-full bg-[#44364d] px-6 py-3 text-white">Về trang chủ</Link></main>;
}

export default function App() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  React.useEffect(() => {
    const titles = {
      '/': 'IdolCraft — Your Idol, Your Style',
      '/shop': 'Cửa hàng — IdolCraft',
      '/collections': 'Bộ sưu tập — IdolCraft',
      '/admin/blind-box': 'Blind Box Management — IDOLMATE',
      '/blind-box': 'Blind Box — IdolCraft',
      '/studio': 'Mascot Studio — IdolCraft',
      '/cart': 'Giỏ hàng — IdolCraft',
      '/checkout': 'Thanh toán — IdolCraft',
      '/payment': 'IDOLMATE Pay',
      '/designs': 'Thiết kế của tôi — IdolCraft',
      '/account': 'Tài khoản — IdolCraft',
    };
    document.title = location.pathname.startsWith('/admin')
      ? `Quản trị ${location.pathname === '/admin' ? 'Tổng quan' : ''} — IDOLMATE`
      : location.pathname.startsWith('/blind-box/')
      ? 'Blind Box — IdolCraft'
      : location.pathname.startsWith('/payment/success/')
      ? 'Thanh toán thành công — IDOLMATE'
      : location.pathname.startsWith('/payment/')
      ? 'IDOLMATE Pay'
      : titles[location.pathname] || 'IdolCraft — Your Idol, Your Style';
  }, [location.pathname]);

  return (
    <>
      {!isAdmin && <Header />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/collections" element={<Collections />} />
        <Route path="/blind-box/:id" element={<BlindBox />} />
        <Route path="/product/:id" element={<Product />} />
        <Route path="/studio" element={<Studio />} />
        <Route path="/designs" element={<Designs />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
        <Route path="/payment/success/:id" element={<ProtectedRoute><PaymentSuccess /></ProtectedRoute>} />
        <Route path="/payment/:id" element={<ProtectedRoute><Payment /></ProtectedRoute>} />
        <Route path="/success" element={<Success />} />
        <Route path="/orders/:id" element={<ProtectedRoute><OrderDetail /></ProtectedRoute>} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/403" element={<Forbidden />} />
        <Route path="/account/*" element={<ProtectedRoute><Account /></ProtectedRoute>} />
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/admin/*" element={<AdminRoute><AdminLayout /></AdminRoute>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      {!isAdmin && <Footer />}
      <Toast />
    </>
  );
}
