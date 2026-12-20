import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Heart, UserRound, Search, Menu, X, ArrowRight, Star, Bell } from 'lucide-react';
import { useShopStore } from '../stores/useShopStore';
import { useAuthStore } from '../stores/useAuthStore';
import { orderService } from '../services/orderService';
import { authService } from '../services/authService';

export function Header() {
  const cart = useShopStore(state => state.cart);
  const user = useAuthStore(state => state.user);
  const logout = useAuthStore(state => state.logout);
  const switchUser = useShopStore(state => state.switchUser);
  const [menu,setMenu]=React.useState(false);
  const [accountMenu,setAccountMenu]=React.useState(false);
  const [search,setSearch]=React.useState('');
  const navigate=useNavigate();
  const signOut=()=>{logout();switchUser(null);setAccountMenu(false);navigate('/')};
  const syncBackendCart=useShopStore(state=>state.syncBackendCart);
  React.useEffect(()=>{
    if(user?.role==='customer'&&authService.hasBackendSession()){
      syncBackendCart().catch(error=>useShopStore.getState().notify(error.message||'Không thể tải giỏ hàng từ Backend.'));
    }
  },[user?.id,user?.role,syncBackendCart]);
  return <>
    <div className="bg-[var(--color-text)] text-white text-center text-[11px] py-2 tracking-wide">Một món quà thật riêng — Freeship cho đơn từ 499.000đ ✦</div>
    <header className="sticky top-0 z-40 bg-[var(--color-bg)]/95 backdrop-blur border-b border-[#eee6e8]">
      <div className="container h-[76px] flex items-center justify-between gap-5">
        <button className="md:hidden p-2" onClick={()=>setMenu(!menu)} aria-label="Mở menu">{menu?<X size={22}/>:<Menu size={22}/>}</button>
        <Link to="/" className="flex items-center gap-2"><span className="w-10 h-10 rounded-2xl bg-[#f1d9e6] grid place-items-center text-xl">✿</span><span><b className="heading text-[23px] font-extrabold">IDOLMATE</b><small className="block -mt-1 text-[9px] tracking-[.17em] text-[#988a99]">YOUR IDOL, YOUR STYLE</small></span></Link>
        <nav className={`${menu?'flex':'hidden'} absolute md:static top-[76px] left-0 right-0 md:flex flex-col md:flex-row bg-[var(--color-bg)] md:bg-transparent p-5 md:p-0 gap-5 items-start md:items-center text-[13px] font-semibold`}>
          <Link onClick={()=>setMenu(false)} to="/">Trang chủ</Link><Link onClick={()=>setMenu(false)} to="/shop">Cửa hàng</Link><Link className="text-[#bd789e]" onClick={()=>setMenu(false)} to="/studio">Mascot Studio ✨</Link><a href="/#collection">Bộ sưu tập</a><a href="/#about">Về IDOLMATE</a>
        </nav>
        <div className="flex items-center gap-2 md:gap-4">
          <form onSubmit={event=>{event.preventDefault();navigate(`/shop?q=${encodeURIComponent(search)}`)}} className="hidden lg:flex items-center border-b border-[#d9cbd5] w-40"><Search size={15}/><input value={search} onChange={event=>setSearch(event.target.value)} className="bg-transparent outline-none px-2 py-1 w-full text-xs" placeholder="Tìm sản phẩm"/></form>
          {user&&<OrderNotificationBell user={user}/>}
          {user?<div className="relative"><button onClick={()=>setAccountMenu(!accountMenu)} className="flex items-center gap-2 text-xs font-semibold"><span className="w-8 h-8 rounded-xl bg-[#f1d9e6] grid place-items-center">{user.name?.[0]||'U'}</span><span className="hidden lg:block max-w-24 truncate">{user.name}</span></button>{accountMenu&&<div className="absolute right-0 top-11 w-52 rounded-2xl bg-white p-2 soft-shadow border"><Link onClick={()=>setAccountMenu(false)} className="block rounded-xl px-3 py-2 text-xs hover:bg-[#f8f1f5]" to="/account">Quản lý tài khoản</Link>{user.role==='customer'&&<><Link onClick={()=>setAccountMenu(false)} className="block rounded-xl px-3 py-2 text-xs hover:bg-[#f8f1f5]" to="/account/orders">Đơn hàng của tôi</Link><Link onClick={()=>setAccountMenu(false)} className="block rounded-xl px-3 py-2 text-xs hover:bg-[#f8f1f5]" to="/designs">Mascot của tôi</Link></>}{user.role==='admin'&&<Link onClick={()=>setAccountMenu(false)} className="block rounded-xl px-3 py-2 text-xs hover:bg-[#f8f1f5]" to="/admin">Trang quản trị</Link>}<button onClick={signOut} className="w-full text-left rounded-xl px-3 py-2 text-xs text-[#c95f68]">Đăng xuất</button></div>}</div>:<div className="flex items-center gap-2"><Link to="/login" aria-label="Đăng nhập"><UserRound size={19}/></Link><Link to="/register" className="hidden md:block text-xs font-semibold">Đăng ký</Link></div>}
          <Link className="hidden sm:block" to="/wishlist" aria-label="Yêu thích"><Heart size={19}/></Link>
          <Link to="/cart" aria-label="Giỏ hàng" className="relative"><ShoppingBag size={20}/><span className="absolute -top-2 -right-2 rounded-full bg-[#dfa4c4] text-[10px] w-[17px] h-[17px] grid place-items-center">{cart.reduce((sum,item)=>sum+item.qty,0)}</span></Link>
        </div>
      </div>
    </header>
  </>;
}

export function OrderNotificationBell({user}) {
  const [open,setOpen]=React.useState(false);
  const [items,setItems]=React.useState([]);
  const navigate=useNavigate();
  const load=React.useCallback(()=>{orderService.notifications(user.id).then(result=>setItems(result.data||result||[]))},[user.id]);
  React.useEffect(()=>{load();window.addEventListener('idolmate-orders-updated',load);return()=>window.removeEventListener('idolmate-orders-updated',load)},[load]);
  const unread=items.filter(item=>!item.read).length;
  const openItem=async item=>{await orderService.markNotificationRead(item.id);setOpen(false);load();if(item.orderId)navigate(`/orders/${item.orderId}`)};
  return <div className="order-notification"><button onClick={()=>setOpen(!open)} aria-label="Thông báo đơn hàng"><Bell size={19}/>{unread>0&&<i>{unread}</i>}</button>{open&&<div className="order-notification-menu"><b>Thông báo</b>{items.length?items.map(item=><button key={item.id} onClick={()=>openItem(item)} className={item.read?'read':''}><strong>{item.title}</strong><span>{item.message}</span></button>):<small>Chưa có thông báo.</small>}</div>}</div>;
}

export function Footer(){return <footer className="mt-20 bg-[#44364d] text-white"><div className="container py-14 grid md:grid-cols-4 gap-9"><div><b className="heading text-2xl">✿ idolmate</b><p className="text-white/65 mt-4 leading-7 text-sm">Your Idol, Your Style.<br/>Một thế giới nhỏ để bạn tạo nên người bạn thật riêng.</p></div><div><b>Khám phá</b><div className="mt-4 space-y-3 text-white/65 text-sm"><Link className="block" to="/shop">Cửa hàng</Link><Link className="block" to="/studio">Mascot Studio</Link><Link className="block" to="/designs">Thiết kế của tôi</Link></div></div><div><b>Hỗ trợ khách hàng</b><div className="mt-4 space-y-3 text-white/65 text-sm"><a className="block" href="#policy">Chính sách đổi trả</a><a className="block" href="#policy">Vận chuyển & thanh toán</a><a className="block" href="#policy">Câu hỏi thường gặp</a></div></div><div><b>Luôn giữ kết nối</b><p className="text-white/65 text-sm mt-4">Đăng ký để nhận tin mới và ưu đãi xinh xắn.</p><Newsletter/></div></div><div className="container border-t border-white/15 py-5 text-xs text-white/50 flex justify-between"><span>© 2025 IdolCraft. Made with love for your fandom.</span><span>Hà Nội · TP. Hồ Chí Minh</span></div></footer>}
export function Newsletter(){const [ok,setOk]=React.useState(false);return <form className="flex mt-3" onSubmit={event=>{event.preventDefault();setOk(true)}}><input type="email" required placeholder="Email của bạn" className="min-w-0 px-3 py-2 rounded-l-xl text-[#44364d] outline-none w-full"/><button className="bg-[#dfa4c4] text-[#44364d] rounded-r-xl px-3" aria-label="Đăng ký"><ArrowRight size={17}/></button>{ok&&<span className="sr-only">Đã đăng ký</span>}</form>}

export function ProductCard({product}) {
  const addProduct=useShopStore(state=>state.addProduct);
  const favorites=useShopStore(state=>state.favorites);
  const toggle=useShopStore(state=>state.toggleFavorite);
  const id=product.product_id||product.id;
  const variant=product.variants?.find(item=>item.active!==false&&item.stockQuantity>0);
  const available=Boolean(variant);
  const quickAdd=()=>variant&&addProduct(product,variant.id,1);
  return <article className="group"><div className="relative overflow-hidden rounded-[20px] bg-white aspect-[.91]"><Link to={`/product/${id}`}><img loading="lazy" alt={product.name} src={product.image_url||product.image} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"/></Link>{product.badge&&<span className="absolute top-3 left-3 bg-white/90 px-3 py-1 rounded-full text-[10px] font-bold">{product.badge}</span>}<button onClick={()=>toggle(id)} className="absolute top-3 right-3 bg-white/90 rounded-full p-2" aria-label="Thêm yêu thích"><Heart size={16} fill={favorites.includes(id)?'#d77ca9':'none'} color={favorites.includes(id)?'#d77ca9':'#44364d'}/></button><button disabled={!available} onClick={quickAdd} className="absolute bottom-3 left-3 right-3 bg-white text-[#44364d] rounded-xl py-2.5 font-semibold text-xs opacity-0 translate-y-2 transition-all group-hover:opacity-100 group-hover:translate-y-0 disabled:opacity-50">{available?'Thêm nhanh vào giỏ':product.variants?.length?'Tạm hết hàng':'Chọn phân loại'}</button></div><div className="pt-3"><Link to={`/product/${id}`} className="font-semibold text-sm">{product.name}</Link><div className="flex items-center justify-between mt-1.5"><div className="font-bold">{money(product.price)}{product.originalPrice&&<del className="text-[11px] text-[#a49aa6] ml-2 font-normal">{money(product.originalPrice)}</del>}</div>{product.rating&&<span className="text-[11px] text-[#8a7d8d] flex items-center gap-1"><Star size={12} fill="#e4b35f" color="#e4b35f"/>{product.rating} ({product.reviews||0})</span>}</div></div></article>;
}
export const money=n=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(n||0);
export function SectionTitle({eyebrow,title,link,to='/shop'}){return <div className="flex items-end justify-between mb-7"><div><p className="text-[10px] uppercase tracking-[.22em] text-[#bd789e] font-bold mb-2">{eyebrow}</p><h2 className="heading text-3xl md:text-[38px] font-bold">{title}</h2></div>{link&&<Link to={to} className="text-xs font-semibold flex items-center gap-2 border-b border-[#c9b8c5] pb-1">{link}<ArrowRight size={15}/></Link>}</div>}
export function Toast(){const toast=useShopStore(state=>state.toast);return toast?<div role="status" className="toast fixed bottom-5 right-5 z-[100] bg-[#44364d] text-white px-5 py-3 rounded-2xl soft-shadow">{toast}</div>:null}
export function Empty({icon='✿',title,body,action,to='/shop'}){return <div className="text-center py-20"><div className="text-5xl mb-4">{icon}</div><h2 className="heading text-2xl font-bold">{title}</h2><p className="text-[#897e8f] mt-2">{body}</p>{action&&<Link to={to} className="inline-block mt-5 rounded-full bg-[#44364d] text-white px-6 py-3 text-sm">{action}</Link>}</div>}
