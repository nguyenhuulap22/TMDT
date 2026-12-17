import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Banknote, Building2, CheckCircle2, Copy, Smartphone, WalletCards, XCircle } from 'lucide-react';
import { money } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { orderService } from '../services/orderService';
import { useAuthStore } from '../stores/useAuthStore';
import { readJSON } from '../utils/storage';
import { voucherService } from '../services/voucherService';

const initialForm = { name: '', phone: '', email: '', address: '', city: '', note: '', ship: 'standard', payment: 'cod' };

export default function Checkout() {
  const { cart, clear, notify } = useShopStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [voucher,setVoucher]=React.useState(location.state?.voucher||null);
  const [voucherError,setVoucherError]=React.useState('');
  const [voucherCode,setVoucherCode]=React.useState(location.state?.voucher?.code||'');
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const [form, setForm] = React.useState(initialForm);
  const [errors, setErrors] = React.useState({});
  const [busy, setBusy] = React.useState(false);
  const [walletProvider, setWalletProvider] = React.useState('MoMo');
  const [walletStatus, setWalletStatus] = React.useState('idle');
  const [bankStatus, setBankStatus] = React.useState('idle');
  const authUser = useAuthStore(state=>state.user);
  React.useEffect(()=>{
    if(!authUser)return;
    const addresses=readJSON(`idolmate-addresses:${authUser.id}`,[]);
    const defaultAddress=addresses.find(address=>address.default)||addresses[0];
    setForm(previous=>({...previous,name:previous.name||authUser.name||'',phone:previous.phone||authUser.phone||'',email:previous.email||authUser.email||'',address:previous.address||defaultAddress?.address||'',city:previous.city||''}));
  },[authUser]);
  const submitting = React.useRef(false);
  const orderCode = React.useRef(`IC${Date.now().toString().slice(-8)}${Math.random().toString(36).slice(2, 5).toUpperCase()}`);
  const transactionCode = React.useRef(`IDOL${orderCode.current}`);
  const baseShipping = subtotal >= 499000 || !subtotal ? 0 : (form.ship === 'express' ? 40000 : 25000);
  const totals=voucherService.calculateCart(cart,baseShipping,voucher);
  const shipping=totals.shipping;
  const discount=totals.discount;
  const total=totals.total;

  const updateField = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  const copy = async value => {
    try { await navigator.clipboard.writeText(String(value)); notify('Đã sao chép.'); }
    catch { notify('Không thể sao chép trên trình duyệt này.'); }
  };
  const applyCheckoutVoucher=async()=>{
    const result=await voucherService.validate(voucherCode,cart,baseShipping,authUser);
    if(!result.valid){setVoucher(null);setVoucherError(result.message);notify(result.message);return}
    setVoucher({...result.snapshot,discount:result.discount,shippingDiscount:result.shippingDiscount});
    setVoucherError('');
    setBankStatus('idle');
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
    if (!form.city.trim()) nextErrors.city = 'Vui lòng nhập tỉnh/thành phố.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    if (!cart.length) return;
    if (cart.some(item => !Number.isInteger(item.qty) || item.qty < 1)) {
      notify('Giỏ hàng có số lượng không hợp lệ.');
      return;
    }
    let activeVoucher=voucher;
    if(voucher){
      const check=await voucherService.validate(voucher.code,cart,baseShipping,authUser);
      if(!check.valid){setVoucher(null);setVoucherError(check.message);notify(check.message);return}
      activeVoucher={...check.snapshot,discount:check.discount,shippingDiscount:check.shippingDiscount};
      setVoucher(activeVoucher);
    }
    const finalTotals=voucherService.calculateCart(cart,baseShipping,activeVoucher);
    if (form.payment === 'wallet' && walletStatus !== 'success') {
      notify('Vui lòng hoàn tất mô phỏng thanh toán ví.');
      return;
    }
    if (form.payment === 'bank' && bankStatus !== 'success') {
      notify('Vui lòng mô phỏng thanh toán chuyển khoản thành công.');
      return;
    }

    submitting.current = true;
    setBusy(true);
    try {
      const result = await orderService.create({
        id: orderCode.current,
        idempotencyKey: orderCode.current,
        userId: authUser?.id,
        customer: form.name,
        phone: form.phone,
        email: form.email,
        address: form.address,
        city: form.city,
        note: form.note,
        items: cart,
        subtotal,
        shippingFee: shipping,
        discount,
        total: finalTotals.total,
        voucher: activeVoucher ? {
          voucherId: activeVoucher.voucherId,
          code: activeVoucher.code,
          name: activeVoucher.name,
          type: activeVoucher.type,
          discount: finalTotals.discount,
          shippingDiscount: finalTotals.shippingDiscount,
          snapshot: activeVoucher
        } : null,
        paymentMethod: form.payment,
        walletProvider: form.payment === 'wallet' ? walletProvider : null,
        transactionCode: form.payment === 'cod' ? null : transactionCode.current
      });
      const order = result.data || result;
      clear();
      navigate('/success', { state: { order } });
    } catch (error) {
      notify(error.message || 'Có lỗi khi tạo đơn hàng.');
      submitting.current = false;
    } finally {
      setBusy(false);
    }
  };

  const field = (key, label, type = 'text', placeholder = '') => (
    <label className="block text-xs font-semibold">
      {label}
      <input value={form[key]} onChange={event => updateField(key, event.target.value)} type={type} placeholder={placeholder}
        className={`block w-full mt-2 border rounded-xl px-3 py-3 outline-none font-normal text-sm ${errors[key] ? 'border-[#d96c75]' : 'border-[#e8dfe5]'}`} />
      {errors[key] && <span className="text-[#d96c75] font-normal mt-1 block">{errors[key]}</span>}
    </label>
  );

  const qrPayload = `IDOLMATE-DEMO|${orderCode.current}|${total}|VCB 0123456789|IDOLMATE`;

  if (!cart.length) return (
    <main className="container py-20 text-center">
      <h1 className="heading text-3xl">Chưa có sản phẩm để thanh toán</h1>
      <Link to="/shop" className="inline-block mt-5 underline">Quay lại cửa hàng</Link>
    </main>
  );

  return (
    <main className="container py-9 checkout-page">
      <p className="text-xs text-[#8d818e]">Giỏ hàng / Thanh toán</p>
      <h1 className="heading text-4xl font-bold mt-3">Thanh toán</h1>
      <form onSubmit={submit} className="grid lg:grid-cols-[1fr_420px] gap-8 mt-8">
        <section className="bg-white rounded-[22px] p-5 md:p-8 min-w-0">
          <h2 className="font-bold mb-5">Thông tin người nhận</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {field('name', 'Họ và tên')}
            {field('phone', 'Số điện thoại', 'tel', '0901234567')}
            {field('email', 'Email', 'email', 'ban@email.com')}
            {field('city', 'Tỉnh / thành phố')}
          </div>
          <div className="mt-4">{field('address', 'Địa chỉ nhận hàng')}</div>
          <label className="block text-xs font-semibold mt-4">Ghi chú
            <textarea value={form.note} onChange={event => updateField('note', event.target.value)} rows="3" placeholder="Lời nhắn cho IdolCraft"
              className="block w-full mt-2 border rounded-xl px-3 py-3 outline-none font-normal" />
          </label>

          <h2 className="font-bold mt-8">Phương thức vận chuyển</h2>
          <div className="mt-3 grid sm:grid-cols-2 gap-2">
            {[['standard', 'Tiêu chuẩn · 3–5 ngày'], ['express', 'Giao nhanh · 1–2 ngày']].map(([value,label]) =>
              <label key={value} className={`checkout-choice ${form.ship === value ? 'active' : ''}`}>
                <input type="radio" checked={form.ship === value} onChange={() => { updateField('ship', value); }} />
                <span>{label}</span>
              </label>)}
          </div>

          <h2 className="font-bold mt-8">Phương thức thanh toán</h2>
          <div className="mt-3 grid sm:grid-cols-3 gap-2">
            {[['cod', 'COD', Banknote], ['wallet', 'Ví điện tử', WalletCards], ['bank', 'Chuyển khoản QR', Building2]].map(([value,label,Icon]) =>
              <label key={value} className={`payment-choice ${form.payment === value ? 'active' : ''}`}>
                <input type="radio" checked={form.payment === value} onChange={() => updateField('payment', value)} />
                <Icon size={22} /><span>{label}</span>
              </label>)}
          </div>

          {form.payment === 'cod' && <div className="payment-panel"><Banknote size={28} /><div><b>Thanh toán khi nhận hàng</b><p>Đơn hàng bắt đầu ở trạng thái “Chưa thanh toán”. Quản trị viên cập nhật sau khi xác nhận thu tiền.</p></div></div>}

          {form.payment === 'wallet' && <div className="payment-panel wallet-panel">
            <div className="flex gap-2 mb-4">
              {['MoMo','ZaloPay'].map(provider => <button type="button" key={provider} onClick={() => { setWalletProvider(provider); setWalletStatus('idle'); }} className={`wallet-provider ${walletProvider === provider ? 'active' : ''}`}><Smartphone size={18}/>{provider}</button>)}
            </div>
            <div className="wallet-confirm">
              <b>{walletProvider} sandbox</b>
              <p>Số tiền: {money(total)}</p>
              <p>Mã giao dịch: {transactionCode.current}</p>
              <p className="demo-note">Giao dịch mô phỏng, không phát sinh tiền thật.</p>
              {walletStatus === 'idle' && <div className="flex gap-2 mt-3">
                <button type="button" className="demo-success" onClick={() => setWalletStatus('success')}>Xác nhận thành công</button>
                <button type="button" className="demo-danger" onClick={() => setWalletStatus('failed')}>Thất bại</button>
                <button type="button" className="demo-muted" onClick={() => setWalletStatus('cancelled')}>Hủy</button>
              </div>}
              {walletStatus === 'success' && <p className="status-success"><CheckCircle2 size={17}/> Thanh toán mô phỏng thành công</p>}
              {walletStatus === 'failed' && <p className="status-danger"><XCircle size={17}/> Thanh toán thất bại</p>}
              {walletStatus === 'cancelled' && <p className="status-danger"><XCircle size={17}/> Đã hủy thanh toán</p>}
            </div>
          </div>}

          {form.payment === 'bank' && <div className="payment-panel bank-panel">
            <div className="bank-grid">
              <div className="qr-box"><QRCodeSVG value={qrPayload} size={170} level="M" /><small>Mã QR chỉ dùng minh họa demo</small></div>
              <div className="bank-details">
                <b>Ngân hàng demo: Vietcombank</b>
                <CopyRow label="Số tài khoản" value="0123456789" copy={copy} />
                <CopyRow label="Chủ tài khoản" value="IDOLMATE" copy={copy} />
                <CopyRow label="Số tiền" value={total} copy={copy} />
                <CopyRow label="Nội dung" value={`Thanh toan ${orderCode.current}`} copy={copy} />
                <CopyRow label="Mã đơn" value={orderCode.current} copy={copy} />
              </div>
            </div>
            <p className="demo-note mt-3">QR động demo tự cập nhật theo tổng đơn. Không chuyển tiền thật. Mở hoặc quét QR không tự động đánh dấu đã thanh toán.</p>
            {bankStatus !== 'success' ? <button type="button" className="demo-success mt-3" onClick={() => setBankStatus('success')}>Mô phỏng thanh toán thành công</button> :
              <p className="status-success mt-3"><CheckCircle2 size={17}/> Đã mô phỏng thanh toán thành công</p>}
          </div>}
        </section>

        <aside className="checkout-summary">
          <h2 className="font-bold">Đơn hàng ({cart.reduce((count,item) => count + item.qty * (item.unitCount || 1), 0)} sản phẩm)</h2>
          <div className="mt-4 space-y-3 max-h-56 overflow-auto">
            {cart.map(item => <div className="flex justify-between gap-3 text-xs" key={item.id}>
              <span>{item.name} × {item.qty}{item.kind === 'blindbox' && <small className="block mt-1 text-[#897e8f]">{item.modeLabel}{item.blindBoxMode === 'full-set' ? ' · 6 hộp/bộ' : ''}</small>}</span>
              <span className="font-semibold">{money(item.price * item.qty)}</span>
            </div>)}
          </div>
          <div className="voucher-row"><input value={voucherCode} onChange={event=>setVoucherCode(event.target.value)} placeholder="Mã giảm giá" /><button type="button" onClick={applyCheckoutVoucher}>Áp dụng</button></div>
          {voucherError&&<p className="text-xs text-[#d96c75] mt-2">{voucherError}</p>}
          {voucher&&<button type="button" className="voucher-remove" onClick={()=>{setVoucher(null);setVoucherCode('');setVoucherError('');setBankStatus('idle')}}>Gỡ Voucher {voucher.code}</button>}
          <div className="border-t mt-4 pt-4 space-y-3 text-sm">
            <div className="flex justify-between"><span>Tạm tính</span><span>{money(subtotal)}</span></div>
            <div className="flex justify-between"><span>Vận chuyển</span><span>{shipping ? money(shipping) : 'Miễn phí'}</span></div>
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

function CopyRow({ label, value, copy }) {
  return <div className="copy-row"><div><small>{label}</small><b>{typeof value === 'number' ? money(value) : value}</b></div><button type="button" onClick={() => copy(value)} aria-label={`Sao chép ${label}`}><Copy size={15}/></button></div>;
}
