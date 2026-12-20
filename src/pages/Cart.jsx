import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, TicketCheck, Trash2 } from 'lucide-react';
import { Empty, money } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { voucherService } from '../services/voucherService';
import MascotPreview from '../components/MascotPreview';
import { useAuthStore } from '../stores/useAuthStore';
import { authService } from '../services/authService';

export default function Cart() {
  const { cart, cartSubtotal, cartLoading, cartError, syncBackendCart, updateQty, remove, notify } = useShopStore();
  const [code, setCode] = React.useState('');
  const [discount, setDiscount] = React.useState(0);
  const [error, setError] = React.useState('');
  const [voucherModal,setVoucherModal]=React.useState(false);
  const [selectedVoucher,setSelectedVoucher]=React.useState(null);
  const [publicVouchers,setPublicVouchers]=React.useState([]);
  const user=useAuthStore(state=>state.user);
  const navigate = useNavigate();
  const hasBackendItems = cart.some(item => item.backendCart);
  const subtotal = hasBackendItems && cartSubtotal !== null
    ? cartSubtotal
    : cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const hasUnavailableItems = cart.some(item => item.backendCart && !item.availability?.available);
  const baseShipping = hasBackendItems ? 0 : subtotal >= 499000 || subtotal === 0 ? 0 : 25000;
  const totals = hasBackendItems
    ? {
        subtotal,
        shipping: 0,
        shippingDiscount: 0,
        discount: selectedVoucher?.totalAfterDiscount != null
          ? Math.max(0, subtotal - selectedVoucher.totalAfterDiscount)
          : 0,
        total: selectedVoucher?.totalAfterDiscount ?? subtotal
      }
    : voucherService.calculateCart(
      cart,
      baseShipping,
      selectedVoucher?.snapshot
        ? { discount: selectedVoucher.discount, shippingDiscount: selectedVoucher.shippingDiscount }
        : null
    );
  const shipping=totals.shipping;
  React.useEffect(()=>{
    voucherService.listPublic()
      .then(result=>setPublicVouchers(result.data||result||[]))
      .catch(loadError=>setError(loadError.message||'Không thể tải voucher.'));
  },[hasBackendItems,user?.id]);
  React.useEffect(()=>{if(selectedVoucher)voucherService.validate(selectedVoucher.voucher.code,cart,baseShipping,user).then(result=>{if(result.valid){setSelectedVoucher(result);setDiscount(result.discount)}else{setSelectedVoucher(null);setDiscount(0);setError(result.message)}})},[cart,baseShipping,user]);

  const applyResult=async code=>{
    const result=await voucherService.validate(code,cart,shipping,user);
    if(!result.valid){setError(result.message);setSelectedVoucher(null);setDiscount(0);return false}
    setSelectedVoucher(result);
    setCode(result.voucher.code);
    setDiscount(result.discount);
    setError('');
    notify('Áp dụng mã thành công 🎉');
    return true;
  };

  const applyVoucher = async () => {
    await applyResult(code);
  };

  if (cartLoading && !cart.length) {
    return <main className="container py-24 text-center text-[#897e8f]">Đang đồng bộ giỏ hàng...</main>;
  }

  if (cartError && !cart.length) {
    return (
      <main className="container py-24 text-center">
        <p role="alert" className="text-sm text-[#bd5864]">{cartError}</p>
        <button className="mt-4 underline" onClick={() => syncBackendCart().catch(error => notify(error.message))}>Thử tải lại giỏ hàng</button>
      </main>
    );
  }

  if (!cart.length) {
    return (
      <main className="container">
        <Empty icon="🛍️" title="Giỏ hàng đang chờ điều dễ thương" body="Khám phá một món quà nhỏ dành cho bạn nhé." action="Tiếp tục mua sắm" />
      </main>
    );
  }

  return (
    <>
    <main className="container py-10">
      <p className="text-xs text-[#8d818e]">Trang chủ / Giỏ hàng</p>
      <h1 className="heading text-4xl font-bold mt-3">Giỏ hàng của bạn</h1>
      {cartError && <p role="alert" className="mt-4 rounded-xl bg-[#fff0f1] p-3 text-sm text-[#bd5864]">{cartError}</p>}
      <div className="grid lg:grid-cols-[1fr_340px] gap-7 mt-8">
        <section className="space-y-3">
          {cart.map(item => (
            <article key={item.id} className="bg-white rounded-[20px] p-4 md:p-5 flex gap-4">
              <div className="w-24 h-24 md:w-32 md:h-32 rounded-2xl overflow-hidden bg-[#faf6f8] shrink-0">
                {item.kind === 'design'
                  ? item.design
                    ? <MascotPreview design={item.design} />
                    : <img src={item.image_url || item.image} alt={item.name} className="w-full h-full object-cover" />
                  : <img src={item.image_url || item.image} alt={item.name} className="w-full h-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between gap-3">
                  <div>
                    <h3 className="font-bold">{item.name}</h3>
                    <p className="text-xs text-[#8e8291] mt-1">
                      {item.kind === 'design'
                        ? `Mascot thiết kế · ${item.size}`
                        : item.kind === 'blindbox'
                          ? item.blindBoxMode === 'random'
                            ? 'Random Box · hộp mù niêm phong'
                            : item.blindBoxMode === 'full-set'
                              ? 'Full Set · 6 hộp, mascot không trùng lặp'
                              : `Select Box · ${item.characterName}`
                          : `${item.color || 'Màu mặc định'} · ${item.size || 'Phụ kiện'}`}
                    </p>
                    {item.backendCart && item.availability?.available === false && (
                      <p role="alert" className="mt-2 text-xs text-[#bd5864]">{item.availability.message || 'Mặt hàng này hiện không còn khả dụng.'}</p>
                    )}
                    {item.kind === 'blindbox' && item.blindBoxMode === 'random' && (
                      <p className="text-[10px] text-[#8e8291] mt-1">Nhân vật chỉ được biết khi bạn mở hộp đã giao.</p>
                    )}
                  </div>
                  <button onClick={() => remove(item.id)} aria-label="Xóa sản phẩm" className="text-[#aa9eaa]">
                    <Trash2 size={17} />
                  </button>
                </div>
                {item.kind === 'design' && (
                  <div className="text-[10px] text-[#8e8291] mt-1">
                    <p>Mascot, trang phục và {item.design?.items?.length || 0} phụ kiện trong cùng một thiết kế.</p>
                    {!!item.design?.items?.length && (
                      <p className="line-clamp-2 mt-1">{item.design.items.map(layer => layer.name).join(' · ')}</p>
                    )}
                  </div>
                )}
                <div className="flex justify-between items-end mt-4">
                  <div className="flex items-center gap-3 border rounded-xl px-2 py-1">
                    <button onClick={() => updateQty(item.id, item.qty - 1)} aria-label="Giảm số lượng"><Minus size={13} /></button>
                    <span className="text-xs w-4 text-center">{item.qty}</span>
                    <button disabled={item.backendCart && item.availability?.available === false} onClick={() => updateQty(item.id, item.qty + 1)} aria-label="Tăng số lượng"><Plus size={13} /></button>
                  </div>
                  <b>{money(item.price * item.qty)}</b>
                </div>
              </div>
            </article>
          ))}
          <Link to="/shop" className="inline-block text-sm underline mt-3">← Tiếp tục mua sắm</Link>
        </section>

        <aside className="bg-white rounded-[20px] p-6 h-fit">
          <h2 className="heading text-xl font-bold">Tóm tắt đơn hàng</h2>
          <div className="flex justify-between mt-6 text-sm"><span>Tạm tính</span><span>{money(subtotal)}</span></div>
          <div className="flex justify-between mt-3 text-sm">
            <span>Vận chuyển</span>
            <span>{shipping ? money(shipping) : <span className="text-[#78b89a]">Miễn phí</span>}</span>
          </div>
          <div className="mt-5">
            <label className="text-xs font-semibold">Mã ưu đãi</label>
            <div className="flex gap-2 mt-2">
              <input value={code} onChange={event => setCode(event.target.value)} placeholder="Ví dụ: IDOL10" className="border rounded-xl px-3 py-2 min-w-0 w-full outline-none text-xs" />
              <button onClick={applyVoucher} className="bg-[#f1e2eb] rounded-xl px-3" aria-label="Áp dụng mã giảm giá">
                <TicketCheck size={17} />
              </button>
            </div>
            <button type="button" onClick={()=>setVoucherModal(true)} className="voucher-choose-button">Chọn Voucher</button>
            {error && <p className="text-xs text-[#d96c75] mt-2">{error}</p>}
          </div>
          {discount > 0 && <div className="flex justify-between mt-3 text-sm text-[#78a589]"><span>Ưu đãi</span><span>-{money(discount)}</span></div>}
          {totals.shippingDiscount>0&&<div className="flex justify-between mt-2 text-sm text-[#78a589]"><span>Ưu đãi vận chuyển</span><span>-{money(totals.shippingDiscount)}</span></div>}
          {selectedVoucher&&<button type="button" className="voucher-remove" onClick={()=>{setSelectedVoucher(null);setCode('');setDiscount(0);setError('')}}>Gỡ mã {selectedVoucher.voucher.code}</button>}
          <div className="border-t mt-5 pt-4 flex justify-between font-bold">
            <span>Tổng cộng</span><span>{money(totals.total)}</span>
          </div>
          <button
            disabled={hasUnavailableItems || cart.some(item => !item.backendCart)}
            onClick={() => {
              if (!user || !authService.hasBackendSession()) {
                navigate('/login', { state: { from: '/cart' } });
                return;
              }
              navigate('/checkout', { state: { discount, code, voucher: selectedVoucher?.snapshot ? {...selectedVoucher.snapshot,discount:selectedVoucher.discount,shippingDiscount:selectedVoucher.shippingDiscount} : null } });
            }}
            className="w-full bg-[#44364d] text-white rounded-xl py-3.5 font-semibold mt-5 disabled:opacity-50"
          >
            Tiến hành thanh toán
          </button>
          {hasUnavailableItems && <p className="text-xs text-[#bd5864] mt-2">Hãy xóa hoặc cập nhật các mặt hàng không còn khả dụng trước khi tiếp tục.</p>}
          <p className="text-[10px] text-center text-[#958995] mt-3">Thanh toán mô phỏng an toàn · Không thu tiền thật</p>
        </aside>
      </div>
    </main>
    <VoucherModal
      open={voucherModal}
      vouchers={publicVouchers}
      cart={cart}
      shipping={baseShipping}
      user={user}
      onClose={()=>setVoucherModal(false)}
      onApply={async voucher=>{const ok=await applyResult(voucher.code);if(ok)setVoucherModal(false)}}
    />
    </>
  );
}

function VoucherModal({open,vouchers,cart,shipping,user,onClose,onApply}) {
  if(!open)return null;
  return <div className="voucher-modal-backdrop" onMouseDown={onClose}><div className="voucher-selector" onMouseDown={event=>event.stopPropagation()}><div className="voucher-modal-head"><div><p>Ưu đãi dành cho bạn</p><h3>Chọn Voucher</h3></div><button onClick={onClose}>×</button></div><div className="voucher-selector-list">{vouchers.map(voucher=><VoucherOption key={voucher.id} voucher={voucher} cart={cart} shipping={shipping} user={user} onApply={()=>onApply(voucher)}/>)}</div></div></div>;
}

function VoucherOption({voucher,cart,shipping,user,onApply}) {
  const [check,setCheck]=React.useState(null);
  React.useEffect(()=>{voucherService.validate(voucher.code,cart,shipping,user).then(setCheck)},[voucher,cart,shipping,user]);
  const eligible=check?.valid;
  return <div className={`voucher-option ${eligible?'':'disabled'}`}><div className="voucher-ticket-mark"/><div><b>{voucher.code}</b><p>{voucher.name}</p><small>{voucher.description||''}</small><small>Đơn tối thiểu {money(voucher.minSubtotal||0)} · đến {voucher.endDate}</small>{check&&!eligible&&<em>{check.message}</em>}</div><button disabled={!eligible} onClick={onApply}>Áp dụng</button></div>;
}
