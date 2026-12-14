import React from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { Footer, Header, Toast } from './components/common.jsx';
import Account from './pages/Account.jsx';
import AccessoryAdmin from './pages/AccessoryAdmin.jsx';
import Admin from './pages/Admin.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import Designs from './pages/Designs.jsx';
import Home from './pages/Home.jsx';
import Product from './pages/Product.jsx';
import Shop from './pages/Shop.jsx';
import Studio from './pages/Studio.jsx';
import Success from './pages/Success.jsx';
import Wishlist from './pages/Wishlist.jsx';

function NotFound() {
  return (
    <main className="container py-28 text-center">
      <div className="text-6xl">🪄</div>
      <h1 className="heading mt-5 text-4xl font-bold">Oops, lạc khỏi thế giới nhỏ rồi!</h1>
      <a href="/" className="mt-6 inline-block rounded-full bg-[#44364d] px-6 py-3 text-white">Về trang chủ</a>
    </main>
  );
}

export default function App() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  React.useEffect(() => {
    const titles = {
      '/': 'IdolCraft — Your Idol, Your Style',
      '/shop': 'Cửa hàng — IdolCraft',
      '/studio': 'Mascot Studio — IdolCraft',
      '/cart': 'Giỏ hàng — IdolCraft',
      '/checkout': 'Thanh toán — IdolCraft',
      '/designs': 'Thiết kế của tôi — IdolCraft',
      '/account': 'Tài khoản — IdolCraft',
    };
    document.title = titles[location.pathname] || 'IdolCraft — Your Idol, Your Style';
  }, [location.pathname]);

  return (
    <>
      {!isAdmin && <Header />}
      {isAdmin && location.pathname !== '/admin/accessories' && (
        <Link
          to="/admin/accessories"
          className="fixed top-4 right-28 z-50 rounded-full bg-[#f1d9e6] px-4 py-2 text-xs font-semibold text-[#44364d] shadow"
        >
          Quản lý phụ kiện
        </Link>
      )}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/product/:id" element={<Product />} />
        <Route path="/studio" element={<Studio />} />
        <Route path="/designs" element={<Designs />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/success" element={<Success />} />
        <Route path="/account" element={<Account />} />
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/admin/accessories" element={<AccessoryAdmin />} />
        <Route path="/admin/*" element={<Admin />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      {!isAdmin && <Footer />}
      <Toast />
    </>
  );
}
