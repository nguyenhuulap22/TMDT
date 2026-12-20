import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Clock3, PackageCheck, Truck, CircleCheck, Package, XCircle } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { orderService } from '../services/orderService';
import { money } from '../components/common';

const stages = [
  ['Chờ xác nhận', Clock3],
  ['Đã xác nhận', Check],
  ['Đang chuẩn bị hàng', PackageCheck],
  ['Đang giao hàng', Truck],
  ['Đã giao hàng', CircleCheck]
];

export default function OrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore(state => state.user);
  const [order,setOrder]=React.useState(null);
  const [error,setError]=React.useState('');
  const [cancelOpen,setCancelOpen]=React.useState(false);
  const [reason,setReason]=React.useState('');
  const [cancelling,setCancelling]=React.useState(false);

  const load=React.useCallback(async()=>{
    try { setOrder(await orderService.getOwned(id,user)); setError(''); }
    catch(loadError){ setError(loadError.message); }
  },[id,user]);
  React.useEffect(()=>{load()},[load]);
  React.useEffect(()=>{
    const refresh=()=>load();
    window.addEventListener('storage',refresh);
    window.addEventListener('idolmate-orders-updated',refresh);
    return()=>{window.removeEventListener('storage',refresh);window.removeEventListener('idolmate-orders-updated',refresh)};
  },[load]);

  const cancel=async()=>{
    if(!reason.trim())return;
    setCancelling(true);
    try { await orderService.cancelByCustomer(order.id,user,reason); setCancelOpen(false); await load(); }
    catch(cancelError){setError(cancelError.message)}
    finally{setCancelling(false)}
  };

  if(error)return <main className="container py-20 text-center"><XCircle className="mx-auto text-[#c95f68]" size={38}/><h1 className="heading text-3xl mt-4">Không thể mở đơn hàng</h1><p className="text-[#897e8f] mt-2">{error}</p><Link to="/account/orders" className="inline-block mt-5 underline">Quay lại đơn hàng</Link></main>;
  if(!order)return <main className="container py-20 text-center">Đang tải đơn hàng...</main>;
  const currentIndex=stages.findIndex(([status])=>status===order.deliveryStatus);
  const cancelled=order.deliveryStatus==='Đã hủy';
  const items=order.items||[];

  return <main className="container order-detail-page py-10">
    <Link to="/account/orders" className="order-back">← Đơn hàng của tôi</Link>
    <div className="order-detail-head"><div><p>Theo dõi đơn hàng</p><h1>{order.orderCode||order.id}</h1><span>Đặt lúc {order.createdAt?new Date(order.createdAt).toLocaleString('vi-VN'):(order.date||'—')}</span></div>{['Chờ xác nhận','Đã xác nhận'].includes(order.deliveryStatus)&&<button className="order-cancel-button" onClick={()=>setCancelOpen(true)}>Yêu cầu hủy đơn</button>}</div>
    {cancelled?<div className="order-cancelled"><XCircle/><div><b>Đơn hàng đã hủy</b><p>{order.cancelledAt?new Date(order.cancelledAt).toLocaleString('vi-VN'):''}</p><small>Lý do: {order.cancelReason||'Không có lý do'}</small></div></div>:
      <section className="tracking-card"><div className="tracking-line"><span style={{width:`${currentIndex<0?0:(currentIndex/(stages.length-1))*100}%`}}/></div><div className="tracking-steps">{stages.map(([label,Icon],index)=>{
        const done=index<currentIndex||(order.deliveryStatus==='Đã giao hàng'&&index===4);
        const active=index===currentIndex;
        return <div key={label} className={`tracking-step ${done?'done':''} ${active?'active':''}`}><div>{done?<Check/>:<Icon/>}</div><b>{label}</b></div>
      })}</div></section>}
    <p className="simulation-note">Trạng thái đơn được lưu trên hệ thống. Thông tin đơn vị vận chuyển và mã vận đơn sẽ xuất hiện khi Admin chuẩn bị giao hàng.</p>
    <div className="order-detail-grid">
      <section className="order-info-card"><h2>Trạng thái hiện tại</h2><b className="current-status">{order.deliveryStatus}</b><h3>Lịch sử xử lý</h3><div className="status-history">{(order.statusHistory||[]).map((entry,index)=><div key={`${entry.at}-${index}`}><i/><div><b>{entry.status}</b><span>{entry.at?new Date(entry.at).toLocaleString('vi-VN'):''}</span><small>{entry.note||''} · {entry.by||''}</small></div></div>)}</div></section>
      <section className="order-info-card"><h2>Thông tin nhận hàng</h2><b>{order.customer}</b><p>{order.phone}</p><p>{order.address}</p><p>{order.city}</p></section>
      {order.shipment&&<section className="order-info-card"><h2>Thông tin vận chuyển</h2><p>{order.shipment.provider||'Chưa có đơn vị vận chuyển'}</p><p>Mã vận đơn: {order.shipment.trackingCode||'Chưa có'}</p><p>Trạng thái: {order.shipment.status}</p></section>}
      <section className="order-info-card order-products"><h2>Sản phẩm</h2>{items.map((item,index)=>{const blindSecret=item.kind==='blindbox'?item.blindBoxMode==='random'||item.blindBoxMode==='full-set':'';return <div className="order-product-row" key={item.id||index}><img src={item.preview_image||item.image_url||item.image||''} alt="" onError={event=>event.currentTarget.style.display='none'}/><div><b>{item.name}</b>{blindSecret&&<small>Nội dung Random Box giữ bí mật cho đến khi mở hộp</small>}<span>Số lượng: {item.qty}</span></div><strong>{money(item.price*item.qty)}</strong></div>})}</section>
      <section className="order-info-card"><h2>Thanh toán</h2><div className="order-money-row"><span>Phương thức</span><b>{order.paymentMethod==='bank'?'Chuyển khoản ngân hàng':order.paymentMethod==='wallet'?'Ví điện tử':'COD'}</b></div><div className="order-money-row"><span>Trạng thái thanh toán</span><b>{order.paymentStatus||'Chưa thanh toán'}</b></div><div className="order-money-row"><span>Tạm tính</span><span>{money(order.subtotal||items.reduce((sum,item)=>sum+item.price*item.qty,0))}</span></div><div className="order-money-row"><span>Mã giảm giá</span><span>{order.voucher?`${order.voucher.code} · -${money(order.voucher.discount||0)}`:'Không áp dụng'}</span></div><div className="order-money-row"><span>Ưu đãi vận chuyển</span><span>{money(order.voucher?.shippingDiscount||0)}</span></div><div className="order-money-row"><span>Phí vận chuyển</span><span>{money(order.shippingFee||0)}</span></div><div className="order-money-row order-total"><span>Tổng thanh toán</span><b>{money(order.total)}</b></div></section>
    </div>
    {cancelOpen&&<div className="order-modal-backdrop" onMouseDown={()=>setCancelOpen(false)}><div className="order-modal" onMouseDown={event=>event.stopPropagation()}><h2>Hủy đơn hàng</h2><p>Chỉ đơn chờ xác nhận hoặc đã xác nhận mới có thể hủy.</p><textarea value={reason} onChange={e=>setReason(e.target.value)} placeholder="Lý do hủy đơn"/><div><button onClick={()=>setCancelOpen(false)}>Không hủy</button><button disabled={!reason.trim()||cancelling} onClick={cancel}>{cancelling?'Đang hủy...':'Xác nhận hủy'}</button></div></div></div>}
  </main>;
}
