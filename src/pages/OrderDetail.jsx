import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Clock3, PackageCheck, Truck, CircleCheck, Package, XCircle } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { orderService } from '../services/orderService';
import { money } from '../components/common';
import { paymentService } from '../services/paymentService';
import { authService } from '../services/authService';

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
  const [paymentConfig,setPaymentConfig]=React.useState(null);
  const [paymentConfigError,setPaymentConfigError]=React.useState('');
  const [transactionCode,setTransactionCode]=React.useState('');
  const [transferredAmount,setTransferredAmount]=React.useState('');
  const [paymentBusy,setPaymentBusy]=React.useState(false);
  const [paymentMessage,setPaymentMessage]=React.useState('');

  const load=React.useCallback(async()=>{
    try { setOrder(await orderService.getOwned(id,user)); setError(''); }
    catch(loadError){ setError(loadError.message); }
  },[id,user]);
  React.useEffect(()=>{load()},[load]);
  React.useEffect(()=>{
    if(order?.paymentMethod!=='bank'||!authService.hasBackendSession())return;
    let active=true;
    paymentService.getConfig().then(config=>{
      if(active){setPaymentConfig(config);setPaymentConfigError('')}
    }).catch(configError=>{
      if(active)setPaymentConfigError(configError.message||'Không thể tải hướng dẫn chuyển khoản.');
    });
    return()=>{active=false};
  },[order?.paymentMethod]);
  React.useEffect(()=>{
    if(order)setTransferredAmount(String(order.total));
  },[order?.id,order?.total]);

  const cancel=async()=>{
    if(!reason.trim())return;
    setCancelling(true);
    try { await orderService.cancelByCustomer(order.id,user,reason); setCancelOpen(false); await load(); }
    catch(cancelError){setError(cancelError.message)}
    finally{setCancelling(false)}
  };
  const submitTransfer=async event=>{
    event.preventDefault();
    setPaymentBusy(true);
    setPaymentMessage('');
    try{
      await paymentService.submitBankTransfer(order.id,{
        transactionCode:transactionCode.trim(),
        transferredAmount:transferredAmount.trim()
      });
      setTransactionCode('');
      setPaymentMessage('Đã gửi thông tin chuyển khoản. Đơn hàng đang chờ Admin xác nhận.');
      await load();
    }catch(paymentError){setPaymentMessage(paymentError.message||'Không thể gửi thông tin chuyển khoản.')}
    finally{setPaymentBusy(false)}
  };

  if(error)return <main className="container py-20 text-center"><XCircle className="mx-auto text-[#c95f68]" size={38}/><h1 className="heading text-3xl mt-4">Không thể mở đơn hàng</h1><p className="text-[#897e8f] mt-2">{error}</p><Link to="/account/orders" className="inline-block mt-5 underline">Quay lại đơn hàng</Link></main>;
  if(!order)return <main className="container py-20 text-center">Đang tải đơn hàng...</main>;
  const currentIndex=stages.findIndex(([status])=>status===order.deliveryStatus);
  const cancelled=order.deliveryStatus==='Đã hủy';
  const items=order.items||[];

  return <main className="container order-detail-page py-10">
    <Link to="/account/orders" className="order-back">← Đơn hàng của tôi</Link>
    <div className="order-detail-head"><div><p>Theo dõi đơn hàng</p><h1>{order.orderCode||order.id}</h1><span>Đặt lúc {order.createdAt?new Date(order.createdAt).toLocaleString('vi-VN'):(order.date||'—')}</span></div>{['Chờ xác nhận','Đã xác nhận'].includes(order.deliveryStatus)&&!['PAID','REFUNDED'].includes(order.paymentStatusCode)&&<button className="order-cancel-button" onClick={()=>setCancelOpen(true)}>Yêu cầu hủy đơn</button>}</div>
    {cancelled?<div className="order-cancelled"><XCircle/><div><b>Đơn hàng đã hủy</b><p>{order.cancelledAt?new Date(order.cancelledAt).toLocaleString('vi-VN'):''}</p><small>Lý do: {order.cancelReason||'Không có lý do'}</small></div></div>:
      <section className="tracking-card"><div className="tracking-line"><span style={{width:`${currentIndex<0?0:(currentIndex/(stages.length-1))*100}%`}}/></div><div className="tracking-steps">{stages.map(([label,Icon],index)=>{
        const done=index<currentIndex||(order.deliveryStatus==='Đã giao hàng'&&index===4);
        const active=index===currentIndex;
        return <div key={label} className={`tracking-step ${done?'done':''} ${active?'active':''}`}><div>{done?<Check/>:<Icon/>}</div><b>{label}</b></div>
      })}</div></section>}
    <p className="simulation-note">Trạng thái đơn và cập nhật vận chuyển được đồng bộ từ Backend.</p>
    <div className="order-detail-grid">
      <section className="order-info-card"><h2>Trạng thái hiện tại</h2><b className="current-status">{order.deliveryStatus}</b><h3>Lịch sử xử lý</h3><div className="status-history">{(order.statusHistory||[]).map((entry,index)=><div key={`${entry.at}-${index}`}><i/><div><b>{entry.status}</b><span>{entry.at?new Date(entry.at).toLocaleString('vi-VN'):''}</span><small>{entry.note||''} · {entry.by||''}</small></div></div>)}</div></section>
      <section className="order-info-card"><h2>Thông tin nhận hàng</h2><b>{order.customer}</b><p>{order.phone}</p><p>{order.address}</p><p>{order.city}</p></section>
      {order.shipment&&<section className="order-info-card">
        <h2>Thông tin vận chuyển</h2>
        <p>Trạng thái: <b>{order.shipment.statusLabel||order.shipment.status}</b></p>
        <p>Đơn vị vận chuyển: {order.shipment.provider||'Chưa được phân công'}</p>
        <p>Mã vận đơn: {order.shipment.trackingCode||'Chưa có'}</p>
        <p>Phương thức: {order.shipment.method||'Chưa xác định'}</p>
        {(order.shipment.statusHistory||[]).length>0&&<div className="status-history mt-3">
          <h3>Lịch sử vận chuyển</h3>
          {order.shipment.statusHistory.map(entry=><div key={entry.id}><i/><div>
            <b>{entry.newStatusLabel||entry.newStatus}</b>
            <span>{entry.createdAt?new Date(entry.createdAt).toLocaleString('vi-VN'):''}</span>
            {entry.note&&<small>{entry.note}</small>}
          </div></div>)}
        </div>}
      </section>}
      <section className="order-info-card order-products">
        <h2>Sản phẩm</h2>
        {items.map((item, index) => (
          <div className="border-b py-4 last:border-0" key={item.id || index}>
            <div className="order-product-row">
              <img src={item.preview_image || item.image_url || item.image || ''} alt=""
                onError={event => { event.currentTarget.style.display = 'none'; }} />
              <div>
                <b>{item.name}</b>
                {item.kind === 'blindbox' && item.blindBoxMode === 'random' && (
                  <small>Random Box còn niêm phong; không có kết quả Figure được lưu.</small>
                )}
                {item.kind === 'blindbox' && item.blindBoxMode === 'select' && (
                  <small>Select Box · Figure đã chọn: {item.name}</small>
                )}
                <span>Số lượng: {item.qty}</span>
              </div>
              <strong>{money(item.price * item.qty)}</strong>
            </div>
            {item.kind === 'blindbox' && item.blindBoxMode === 'full-set' && (
              item.fullSets?.length ? (
                <div className="mt-4 space-y-3">
                  {item.fullSets.map(fullSet => (
                    <section key={fullSet.id} className="rounded-xl bg-[#faf6f8] p-3">
                      <div className="flex flex-wrap justify-between gap-2">
                        <b>Full Set {fullSet.setNumber}</b>
                        <span className="text-xs">{fullSet.containsSecret ? 'Có Secret' : 'Không có Secret'}</span>
                      </div>
                      <div className="mt-3 grid sm:grid-cols-2 gap-2">
                        {fullSet.figures.map(figure => (
                          <div key={figure.id} className="flex items-center gap-2 rounded-lg bg-white p-2">
                            {figure.imageUrl && (
                              <img src={figure.imageUrl} alt="" className="h-12 w-12 rounded-lg object-cover"
                                onError={event => { event.currentTarget.style.display = 'none'; }} />
                            )}
                            <span className="min-w-0 text-xs">
                              <b className="block truncate">{figure.position}. {figure.name}</b>
                              <small>{figure.isSecret ? 'Secret' : 'Figure thường'}</small>
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-[#897e8f]">
                  Đơn cũ không lưu chi tiết phân bổ Full Set.
                </p>
              )
            )}
          </div>
        ))}
      </section>
      <section className="order-info-card">
        <h2>Thanh toán</h2>
        <div className="order-money-row"><span>Phương thức</span><b>{order.paymentMethod==='bank'?'Chuyển khoản ngân hàng':order.paymentMethod==='wallet'?'Online (chưa hỗ trợ)':'COD'}</b></div>
        <div className="order-money-row"><span>Trạng thái thanh toán</span><b>{order.paymentStatus||'Chưa thanh toán'}</b></div>
        {(order.payments||[]).map(payment=><div key={payment.id} className="mt-3 rounded-xl bg-[#faf6f8] p-3 text-xs">
          <div className="flex justify-between gap-2"><span>Giao dịch · {payment.status}</span><b>{money(payment.amount)}</b></div>
          {payment.transactionCode&&<p className="mt-1">Mã giao dịch: {payment.transactionCode}</p>}
          {payment.paidAt&&<p className="mt-1">Đã thanh toán lúc {new Date(payment.paidAt).toLocaleString('vi-VN')}</p>}
        </div>)}
        {order.paymentMethod==='bank'&&authService.hasBackendSession()&&!['PAID','REFUNDED'].includes(order.paymentStatusCode)&&order.deliveryStatus!=='Đã hủy'&&(
          <div className="mt-4 border-t pt-4">
            <h3 className="font-semibold">Hướng dẫn chuyển khoản</h3>
            {paymentConfig?.configured?<>
              <p>{paymentConfig.bankName} · {paymentConfig.accountName}</p>
              <p>Số tài khoản: <b>{paymentConfig.accountNumber}</b>{paymentConfig.branch?` · ${paymentConfig.branch}`:''}</p>
              <p>Nội dung: <b>{paymentConfig.memoTemplate.replace('{orderCode}',order.orderCode||order.id)}</b></p>
              {!['PAID','REFUNDED'].includes((order.payments||[]).slice(-1)[0]?.statusCode)&&<form className="mt-3 grid gap-2" onSubmit={submitTransfer}>
                <label className="text-xs">Mã giao dịch<input required maxLength={100} value={transactionCode} onChange={event=>setTransactionCode(event.target.value)} className="mt-1 block w-full rounded-lg border p-2"/></label>
                <label className="text-xs">Số tiền đã chuyển<input required inputMode="decimal" value={transferredAmount} onChange={event=>setTransferredAmount(event.target.value)} className="mt-1 block w-full rounded-lg border p-2"/></label>
                <button className="order-cancel-button" disabled={paymentBusy}>{paymentBusy?'Đang gửi...':'Gửi thông tin chuyển khoản'}</button>
              </form>}
            </>:<p role="alert" className="text-sm text-[#bd5864]">{paymentConfigError||'Chuyển khoản chưa được cấu hình.'}</p>}
          </div>
        )}
        {paymentMessage&&<p role="status" className="mt-3 text-sm">{paymentMessage}</p>}
        <div className="order-money-row mt-4"><span>Tạm tính</span><span>{money(order.subtotal||items.reduce((sum,item)=>sum+item.price*item.qty,0))}</span></div>
        <div className="order-money-row"><span>Mã giảm giá</span><span>{order.voucher?`${order.voucher.code} · -${money(order.voucher.discount||0)}`:'Không áp dụng'}</span></div>
        <div className="order-money-row"><span>Ưu đãi vận chuyển</span><span>{money(order.voucher?.shippingDiscount||0)}</span></div>
        <div className="order-money-row"><span>Phí vận chuyển</span><span>{money(order.shippingFee||0)}</span></div>
        <div className="order-money-row order-total"><span>Tổng thanh toán</span><b>{money(order.total)}</b></div>
      </section>
    </div>
    {cancelOpen&&<div className="order-modal-backdrop" onMouseDown={()=>setCancelOpen(false)}><div className="order-modal" onMouseDown={event=>event.stopPropagation()}><h2>Hủy đơn hàng</h2><p>Chỉ đơn chờ xác nhận hoặc đã xác nhận mới có thể hủy.</p><textarea value={reason} onChange={e=>setReason(e.target.value)} placeholder="Lý do hủy đơn"/><div><button onClick={()=>setCancelOpen(false)}>Không hủy</button><button disabled={!reason.trim()||cancelling} onClick={cancel}>{cancelling?'Đang hủy...':'Xác nhận hủy'}</button></div></div></div>}
  </main>;
}
