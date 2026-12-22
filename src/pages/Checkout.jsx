import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { money } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { orderService } from '../services/orderService';
import { useAuthStore } from '../stores/useAuthStore';
import { voucherService } from '../services/voucherService';
import { authService } from '../services/authService';
import { addressService } from '../services/addressService';
import { paymentService } from '../services/paymentService';
import { Banknote, QrCode } from 'lucide-react';

const initialForm = { name: '', phone: '', email: '', address: '', ward: '', district: '', city: '', note: '', ship: 'standard', payment: 'cod' };

export default function Checkout() {
  const { cart, cartSubtotal, cartLoading, cartError, syncBackendCart, clear, notify } = useShopStore();
  const navigate = useNavigate();
  const location = useLocation();
  const buyNowBlindBox = location.state?.buyNowBlindBox || null;
  const [voucher,setVoucher]=React.useState(location.state?.voucher||null);
  const [voucherError,setVoucherError]=React.useState('');
  const [voucherCode,setVoucherCode]=React.useState(location.state?.voucher?.code||'');
  const checkoutItems = buyNowBlindBox
    ? [{
        id: `buy-now:${buyNowBlindBox.seriesId}:${buyNowBlindBox.blindboxMode}:${buyNowBlindBox.figureId || ''}`,
        backendCart: true,
        kind: 'blindbox',
        name: buyNowBlindBox.characterName
          ? `${buyNowBlindBox.name} · ${buyNowBlindBox.characterName}`
          : buyNowBlindBox.name,
        price: Number(buyNowBlindBox.price) || 0,
        qty: buyNowBlindBox.quantity,
        blindBoxMode: buyNowBlindBox.blindboxMode,
        modeLabel: buyNowBlindBox.blindboxMode === 'random'
          ? 'Random Box'
          : buyNowBlindBox.blindboxMode === 'select'
            ? 'Select Box'
            : 'Full Set'
      }]
    : cart;
  const hasBackendItems = checkoutItems.length > 0 && checkoutItems.every(item => item.backendCart);
  const calculatedSubtotal = checkoutItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const subtotal = !buyNowBlindBox && hasBackendItems && cartSubtotal !== null
    ? cartSubtotal
    : calculatedSubtotal;
  const [form, setForm] = React.useState(initialForm);
  const [errors, setErrors] = React.useState({});
  const [busy, setBusy] = React.useState(false);
  const authUser = useAuthStore(state=>state.user);
  const [addresses, setAddresses] = React.useState([]);
  const [selectedAddressId, setSelectedAddressId] = React.useState('');
  const [addressError, setAddressError] = React.useState('');
  const [onlinePaymentEnabled, setOnlinePaymentEnabled] = React.useState(false);
  const [paymentConfigError, setPaymentConfigError] = React.useState('');
  React.useEffect(()=>{
    if(!authUser)return;
    setForm(previous=>({...previous,name:previous.name||authUser.name||'',phone:previous.phone||authUser.phone||'',email:previous.email||authUser.email||''}));
    if (!authService.hasBackendSession()) return;
    let active = true;
    paymentService.getConfig().then(result=>{
      if(active)setOnlinePaymentEnabled(Boolean(result.onlinePaymentEnabled));
    }).catch(error=>{
      if(active)setPaymentConfigError(error.message||'Không thể tải cấu hình chuyển khoản.');
    });
    addressService.listBackend().then(result=>{
      if (!active) return;
      setAddresses(result);
      const defaultAddress=result.find(address=>address.isDefault)||result[0];
      if(defaultAddress){
        setSelectedAddressId(defaultAddress.id);
        setForm(previous=>({
          ...previous,
          name:previous.name||defaultAddress.recipientName,
          phone:previous.phone||defaultAddress.phone,
          address:previous.address||defaultAddress.streetAddress,
          ward:previous.ward||defaultAddress.ward,
          district:previous.district||defaultAddress.district||'',
          city:previous.city||defaultAddress.province
        }));
      }
    }).catch(error=>{
      if(active)setAddressError(error.message||'Không thể tải địa chỉ giao hàng.');
    });
    return ()=>{active=false};
  },[authUser]);
  const submitting = React.useRef(false);
  const orderCode = React.useRef(`IC${Date.now().toString().slice(-8)}${Math.random().toString(36).slice(2, 5).toUpperCase()}`);
  const baseShipping = hasBackendItems ? 0 : subtotal >= 499000 || !subtotal ? 0 : (form.ship === 'express' ? 40000 : 25000);
  const calculatedTotals=voucherService.calculateCart(checkoutItems,baseShipping,voucher);
  const totals=hasBackendItems
    ? {
        subtotal,
        shipping: 0,
        discount: voucher?.discount || 0,
        shippingDiscount: 0,
        total: voucher?.totalAfterDiscount ?? Math.max(0, subtotal - (voucher?.discount || 0))
      }
    : calculatedTotals;
  const shipping=totals.shipping;
  const discount=totals.discount;
  const total=totals.total;

  const updateField = (key, value) => {
    if (['name','phone','address','ward','district','city'].includes(key)) setSelectedAddressId('');
    setForm(previous => ({ ...previous, [key]: value }));
  };
  const selectAddress = id => {
    const address = addresses.find(item => String(item.id) === String(id));
    setSelectedAddressId(id);
    if (!address) return;
    setForm(previous => ({
      ...previous,
      name: address.recipientName,
      phone: address.phone,
      address: address.streetAddress,
      ward: address.ward,
      district: address.district || '',
      city: address.province
    }));
  };
  const applyCheckoutVoucher=async()=>{
    const result=await voucherService.validate(voucherCode,checkoutItems,baseShipping,authUser);
    if(!result.valid){setVoucher(null);setVoucherError(result.message);notify(result.message);return}
    setVoucher({...result.snapshot,discount:result.discount,shippingDiscount:result.shippingDiscount,totalAfterDiscount:result.totalAfterDiscount});
    setVoucherError('');
    notify('Áp dụng mã thành công 🎉');
  };

  const submit = async event => {
    event.preventEvent?.();
    event.preventDefault();
    if (submitting.current) return;
    const nextErrors = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Vui lòng nhập họ tên hợp lệ.';
    if (!/^(0|\+84)[0-9]{8,10}$/.test(form.phone.replace(/\s/g, ''))) nextErrors.phone = 'Số điện thoại chưa đúng định dạng.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) nextErrors.email = 'Email chưa đúng định dạng.';
    if (form.address.trim().length < 8) nextErrors.address = 'Vui lòng nhập địa chỉ chi tiết.';
    if (!form.ward.trim()) nextErrors.ward = 'Vui lòng nhập phường/xã.';
    if (!form.city.trim()) nextErrors.city = 'Vui lòng nhập tỉnh/thành phố.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    if ((!checkoutItems.length) || (!buyNowBlindBox && cartLoading)) return;
    if (!authService.hasBackendSession() || !authUser || authUser.role !== 'customer') {
      notify('Vui lòng đăng nhập tài khoản khách hàng Backend để đặt hàng.');
      navigate('/login', { state: { from: '/checkout' } });
      return;
    }
    if (!hasBackendItems || checkoutItems.some(item => item.availability?.available === false)) {
      notify('Giỏ hàng có mặt hàng chưa được xác nhận khả dụng từ Backend.');
      return;
    }
    if (checkoutItems.some(item => !Number.isInteger(item.qty) || item.qty < 1)) {
      notify('Giỏ hàng có số lượng không hợp lệ.');
      return;
    }
    if(form.payment === 'online' && !onlinePaymentEnabled){
      notify('Thanh toán online hiện không khả dụng. Vui lòng chọn COD.');
      return;
    }
    let activeVoucher=voucher;
    if(voucher){
      const check=await voucherService.validate(voucher.code,checkoutItems,baseShipping,authUser);
      if(!check.valid){setVoucher(null);setVoucherError(check.message);notify(check.message);return}
      activeVoucher={...check.snapshot,discount:check.discount,shippingDiscount:check.shippingDiscount,totalAfterDiscount:check.totalAfterDiscount};
      setVoucher(activeVoucher);
    }
    submitting.current = true;
    setBusy(true);
    try {
      const addressId = await addressService.getOrCreateCheckoutAddress(form, selectedAddressId);
      const orderInput = {
        addressId,
        idempotencyKey: orderCode.current,
        paymentMethod: form.payment === 'online' ? 'ONLINE' : 'COD',
        ...(activeVoucher?.code ? { couponCode: activeVoucher.code } : {}),
        ...(form.note.trim() ? { customerNote: form.note.trim() } : {})
      };
      const result = buyNowBlindBox
        ? await orderService.createBlindBoxBuyNow({
            ...orderInput,
            buyNowBlindBox: {
              seriesId: buyNowBlindBox.seriesId,
              blindboxMode: buyNowBlindBox.blindboxMode === 'select'
                ? 'SELECT'
                : buyNowBlindBox.blindboxMode === 'full-set'
                  ? 'FULL_SET'
                  : 'RANDOM',
              ...(buyNowBlindBox.blindboxMode === 'select'
                ? { figureId: buyNowBlindBox.figureId }
                : {}),
              quantity: buyNowBlindBox.quantity
            }
          })
        : await orderService.createFromCart(orderInput);
      const order = result.data || result;
      if (!buyNowBlindBox) await clear();
      if (form.payment === 'online') {
        navigate(`/payment/${order.id}`, { state: { order } });
      } else {
        navigate('/success', { state: { order } });
      }
    } catch (error) {
      notify(error.message || 'Có lỗi khi tạo đơn hàng.');
      submitting.current = false;
    } finally {
      setBusy(false);
    }
  };

  const field = (key, label, type = 'text', placeholder = '', required = type !== 'date') => (
    <label className="block text-xs font-semibold">
      {label}
      <input value={form[key]} onChange={event => updateField(key, event.target.value)} type={type} placeholder={placeholder}
        required={required}
        className={`block w-full mt-2 border rounded-xl px-3 py-3 outline-none font-normal text-sm ${errors[key] ? 'border-[#d96c75]' : 'border-[#e8dfe5]'}`} />
      {errors[key] && <span className="text-[#d96c75] font-normal mt-1 block">{errors[key]}</span>}
    </label>
  );

  if (!buyNowBlindBox && !cart.length && cartLoading) return (
    <main className="container py-20 text-center text-[#897e8f]">Đang đồng bộ giỏ hàng từ Backend...</main>
  );

  if (!buyNowBlindBox && !cart.length && cartError) return (
    <main className="container py-20 text-center">
      <p role="alert" className="text-sm text-[#bd5864]">{cartError}</p>
      <button className="mt-4 underline" onClick={() => syncBackendCart().catch(error => notify(error.message))}>Thử tải lại giỏ hàng</button>
    </main>
  );

  if (!buyNowBlindBox && !cart.length) return (
    <main className="container py-20 text-center">
      <h1 className="heading text-3xl">Chưa có sản phẩm để thanh toán</h1>
      <Link to="/shop" className="inline-block mt-5 underline">Quay lại cửa hàng</Link>
    </main>
  );

  return (
    <main className="container py-9 checkout-page">
      <p className="text-xs text-[#8d818e]">Giỏ hàng / Thanh toán</p>
      <h1 className="heading text-4xl font-bold mt-3">Thanh toán</h1>
      {addressError&&<p role="alert" className="mb-4 rounded-xl bg-[#fff0f1] p-3 text-sm text-[#bd5864]">{addressError}</p>}
      <form onSubmit={submit} className="grid lg:grid-cols-[1fr_420px] gap-8 mt-8">
        <section className="bg-white rounded-[22px] p-5 md:p-8 min-w-0">
          <h2 className="font-bold mb-5">Thông tin người nhận</h2>
          {addresses.length>0&&<label className="block text-xs font-semibold mb-4">Địa chỉ đã lưu
            <select value={selectedAddressId} onChange={event=>selectAddress(event.target.value)} className="block w-full mt-2 border rounded-xl px-3 py-3">
              <option value="">Nhập địa chỉ khác</option>
              {addresses.map(address=><option key={address.id} value={address.id}>{address.recipientName} · {address.streetAddress}, {address.ward}, {address.province}</option>)}
            </select>
          </label>}
          <div className="grid sm:grid-cols-2 gap-4">
            {field('name', 'Họ và tên')}
            {field('phone', 'Số điện thoại', 'tel', '0901234567')}
            {field('email', 'Email', 'email', 'ban@email.com')}
            {field('city', 'Tỉnh / thành phố')}
            {field('district', 'Quận / huyện', 'text', '', false)}
            {field('ward', 'Phường / xã')}
          </div>
          <div className="mt-4">{field('address', 'Địa chỉ nhận hàng')}</div>
          <label className="block text-xs font-semibold mt-4">Ghi chú
            <textarea value={form.note} onChange={event => updateField('note', event.target.value)} rows="3" placeholder="Lời nhắn cho IdolCraft"
              className="block w-full mt-2 border rounded-xl px-3 py-3 outline-none font-normal" />
          </label>

          <h2 className="font-bold mt-8">Phương thức vận chuyển</h2>
          {hasBackendItems
            ? <p className="mt-3 rounded-xl bg-[#faf6f8] p-4 text-sm text-[#897e8f]">Miễn phí vận chuyển</p>
            : <div className="mt-3 grid sm:grid-cols-2 gap-2">
              {[['standard', 'Tiêu chuẩn · 3–5 ngày'], ['express', 'Giao nhanh · 1–2 ngày']].map(([value,label]) =>
                <label key={value} className={`checkout-choice ${form.ship === value ? 'active' : ''}`}>
                  <input type="radio" checked={form.ship === value} onChange={() => { updateField('ship', value); }} />
                  <span>{label}</span>
                </label>)}
            </div>}

          <h2 className="font-bold mt-6">Phương thức thanh toán</h2>
          <div className="mt-3 grid gap-2">
            <label className={`checkout-choice ${form.payment === 'cod' ? 'active' : ''}`}>
              <input type="radio" name="payment" checked={form.payment === 'cod'} onChange={() => updateField('payment', 'cod')} />
              <span className="flex items-start gap-2">
                <Banknote size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span><b>Thanh toán khi nhận hàng (COD)</b><small className="block">Thanh toán tiền mặt sau khi nhận hàng.</small></span>
              </span>
            </label>
            {onlinePaymentEnabled && (
              <label className={`checkout-choice ${form.payment === 'online' ? 'active' : ''}`}>
                <input type="radio" name="payment" checked={form.payment === 'online'} onChange={() => updateField('payment', 'online')} />
                <span className="flex items-start gap-2">
                  <QrCode size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
                  <span><b>Chuyển khoản ngân hàng (QR)</b><small className="block">Thanh toán bằng mã QR</small></span>
                </span>
              </label>
            )}
          </div>
          {paymentConfigError && (
            <p role="alert" className="mt-3 text-xs text-[#bd5864]">
              Không thể tải lựa chọn thanh toán online. Bạn vẫn có thể đặt hàng bằng COD.
            </p>
          )}
        </section>

        <aside className="checkout-summary">
          <h2 className="font-bold">Đơn hàng ({checkoutItems.reduce((count,item) => count + item.qty * (item.unitCount || 1), 0)} sản phẩm)</h2>
          <div className="mt-4 space-y-3 max-h-56 overflow-auto">
            {checkoutItems.map(item => <div className="flex justify-between gap-3 text-xs" key={item.id}>
              <span>{item.name} × {item.qty}{item.kind === 'blindbox' && <small className="block mt-1 text-[#897e8f]">{item.modeLabel}{item.blindBoxMode === 'full-set' ? ' · 6 hộp/bộ' : ''}</small>}</span>
              <span className="font-semibold">{money(item.price * item.qty)}</span>
            </div>)}
          </div>
          <div className="voucher-row"><input value={voucherCode} onChange={event=>setVoucherCode(event.target.value)} placeholder="Mã giảm giá" /><button type="button" onClick={applyCheckoutVoucher}>Áp dụng</button></div>
          {voucherError&&<p className="text-xs text-[#d96c75] mt-2">{voucherError}</p>}
          {voucher&&<button type="button" className="voucher-remove" onClick={()=>{setVoucher(null);setVoucherCode('');setVoucherError('')}}>Gỡ Voucher {voucher.code}</button>}
          <div className="border-t mt-4 pt-4 space-y-3 text-sm">
            <div className="flex justify-between"><span>Tạm tính</span><span>{money(subtotal)}</span></div>
            <div className="flex justify-between"><span>Vận chuyển</span><span>{shipping === 0 ? 'Miễn phí vận chuyển' : money(shipping)}</span></div>
            <div className="flex justify-between"><span>Ưu đãi</span><span>-{money(discount)}</span></div>
            {voucher?.shippingDiscount>0&&<div className="flex justify-between text-[#78a589]"><span>Ưu đãi vận chuyển</span><span>-{money(voucher.shippingDiscount)}</span></div>}
            <div className="flex justify-between border-t pt-4 font-bold text-base"><span>Tổng thanh toán</span><span>{money(total)}</span></div>
          </div>
          <button disabled={busy} className="checkout-submit">{busy ? 'Đang xử lý...' : 'Xác nhận đặt hàng'}</button>
        </aside>
      </form>
    </main>
  );
}
