import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { money } from '../components/common';

const methodNames={cod:'Thanh toán khi nhận hàng',online:'IDOLMATE Pay',bank:'Chuyển khoản ngân hàng'};

export default function Success(){
  const order=useLocation().state?.order;
  const navigate=useNavigate();
  return <main className="container success-page py-16 text-center">
    <div className="w-20 h-20 mx-auto rounded-full bg-[#e4f2e9] text-[#78b89a] grid place-items-center"><Check size={36}/></div>
    <p className="text-[10px] uppercase tracking-[.22em] text-[#bd789e] font-bold mt-7">Thank you, lovely</p>
    <h1 className="heading text-4xl md:text-5xl font-bold mt-3">Đơn hàng đã được ghi nhận!</h1>
    <p className="text-[#827787] mt-4">Cảm ơn bạn đã chọn một điều dễ thương từ IdolCraft.</p>
    {order && <div className="success-card">
      <div className="flex justify-between"><span>Mã đơn</span><b>{order.orderCode||order.id}</b></div>
      <div className="flex justify-between mt-3"><span>Ngày giờ đặt</span><b>{order.createdAt?new Date(order.createdAt).toLocaleString('vi-VN'):order.date}</b></div>
      <div className="success-items">{(order.items||[]).map(item=><div key={item.id}><img src={item.preview_image||item.image_url||item.image||''} alt="" onError={e=>e.currentTarget.style.display='none'} /><span>{item.name} × {item.qty}</span><b>{money(item.price*item.qty)}</b></div>)}</div>
      <div className="success-info"><b>{order.customer}</b><span>{order.phone}</span><span>{order.address}, {order.city}</span></div>
      <div className="flex justify-between mt-3"><span>Thanh toán</span><b>{methodNames[order.paymentMethod]||'COD'}</b></div>
      <div className="flex justify-between mt-3"><span>Trạng thái thanh toán</span><span>{order.paymentStatus||'Chưa thanh toán'}</span></div>
      {order.paymentMethod==='bank'&&<p className="mt-3 text-sm text-[#827787]">Xem hướng dẫn chuyển khoản và gửi mã giao dịch trong chi tiết đơn hàng.</p>}
      {order.voucher&&<div className="flex justify-between mt-3"><span>Voucher</span><b>{order.voucher.code} · -{money(order.voucher.discount)}</b></div>}
      <div className="flex justify-between mt-3"><span>Tổng đơn hàng</span><b>{money(order.total)}</b></div>
    </div>}
    {order&&<button onClick={()=>navigate(`/orders/${order.id}`)} className="success-track">Theo dõi đơn hàng</button>}
    {order&&<Link to="/account/reviews" className="success-track">Đánh giá sau khi nhận hàng</Link>}
    <Link to="/shop" className="success-shop">Tiếp tục mua sắm</Link>
  </main>
}
