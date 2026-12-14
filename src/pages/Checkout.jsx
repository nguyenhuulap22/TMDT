import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { money } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { orderService } from '../services/orderService';

const initialForm = {
  name: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  note: '',
  ship: 'standard',
  payment: 'cod'
};

export default function Checkout() {
  const { cart, clear, notify } = useShopStore();
  const navigate = useNavigate();
  const location = useLocation();
  const discount = location.state?.discount || 0;
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const shipping = subtotal >= 499000 || !subtotal ? 0 : 25000;
  const [form, setForm] = React.useState(initialForm);
  const [errors, setErrors] = React.useState({});
  const [busy, setBusy] = React.useState(false);

  const updateField = (key, value) => setForm(previous => ({ ...previous, [key]: value }));

  const submit = async event => {
    event.preventDefault();
    const nextErrors = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Vui lòng nhập họ tên hợp lệ.';
    if (!/^(0|\+84)[0-9]{8,10}$/.test(form.phone.replace(/\s/g, ''))) nextErrors.phone = 'Số điện thoại chưa đúng định dạng.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) nextErrors.email = 'Email chưa đúng định dạng.';
    if (form.address.trim().length < 8) nextErrors.address = 'Vui lòng nhập địa chỉ chi tiết.';
    if (!form.city) nextErrors.city = 'Vui lòng nhập tỉnh/thành phố.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    try {
      const order = await orderService.create({
        customer: form.name,
        phone: form.phone,
        email: form.email,
        address: form.address,
        city: form.city,
        note: form.note,
        items: cart,
        total: Math.max(0, subtotal + shipping - discount),
        payment: form.payment
      });
      clear();
      navigate('/success', { state: { order } });
    } catch (error) {
      notify(error.message || 'Có lỗi khi tạo đơn hàng.');
    } finally {
      setBusy(false);
    }
  };

  const field = (key, label, type = 'text', placeholder = '') => (
    <label className="block text-xs font-semibold">
      {label}
      <input
        required
        value={form[key]}
        onChange={event => updateField(key, event.target.value)}
        type={type}
        placeholder={placeholder}
        className={`block w-full mt-2 border rounded-xl px-3 py-3 outline-none font-normal text-sm ${errors[key] ? 'border-[#d96c75]' : 'border-[#e8dfe5]'}`}
      />
      {errors[key] && <span className="text-[#d96c75] font-normal mt-1 block">{errors[key]}</span>}
    </label>
  );

  if (!cart.length) {
    return (
      <main className="container py-20 text-center">
        <h1 className="heading text-3xl">Chưa có sản phẩm để thanh toán</h1>
        <Link to="/shop" className="inline-block mt-5 underline">Quay lại cửa hàng</Link>
      </main>
    );
  }

  return (
    <main className="container py-9">
      <p className="text-xs text-[#8d818e]">Giỏ hàng / Thanh toán</p>
      <h1 className="heading text-4xl font-bold mt-3">Thông tin giao hàng</h1>
      <form onSubmit={submit} className="grid lg:grid-cols-[1fr_380px] gap-8 mt-8">
        <section className="bg-white rounded-[22px] p-5 md:p-8">
          <h2 className="font-bold mb-5">Thông tin người nhận</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {field('name', 'Họ và tên')}
            {field('phone', 'Số điện thoại', 'tel', '0901234567')}
            {field('email', 'Email', 'email', 'ban@email.com')}
            {field('city', 'Tỉnh / thành phố')}
          </div>
          <div className="mt-4">{field('address', 'Địa chỉ nhận hàng')}</div>
          <label className="block text-xs font-semibold mt-4">
            Ghi chú
            <textarea
              value={form.note}
              onChange={event => updateField('note', event.target.value)}
              rows="3"
              placeholder="Lời nhắn cho IdolCraft"
              className="block w-full mt-2 border rounded-xl px-3 py-3 outline-none font-normal"
            />
          </label>
          <h2 className="font-bold mt-8">Phương thức vận chuyển</h2>
          <div className="mt-3 space-y-2">
            {[
              ['standard', 'Giao hàng tiêu chuẩn · 3–5 ngày'],
              ['express', 'Giao nhanh · 1–2 ngày']
            ].map(([value, label]) => (
              <label key={value} className="flex items-center gap-3 border rounded-xl p-3 text-sm">
                <input type="radio" checked={form.ship === value} onChange={() => updateField('ship', value)} />
                {label}
              </label>
            ))}
          </div>
          <h2 className="font-bold mt-7">Phương thức thanh toán</h2>
          <div className="mt-3 space-y-2">
            {[
              ['cod', 'Thanh toán khi nhận hàng (COD)'],
              ['bank', 'Chuyển khoản mô phỏng'],
              ['sandbox', 'Thẻ Sandbox mô phỏng']
            ].map(([value, label]) => (
              <label key={value} className="flex items-center gap-3 border rounded-xl p-3 text-sm">
                <input type="radio" checked={form.payment === value} onChange={() => updateField('payment', value)} />
                {label}
              </label>
            ))}
          </div>
          <p className="text-[11px] text-[#8c808d] mt-3">Đây là giao dịch mô phỏng, không phát sinh thanh toán tiền thật.</p>
        </section>

        <aside className="bg-white rounded-[22px] p-6 h-fit">
          <h2 className="font-bold">Đơn hàng ({cart.reduce((count, item) => count + item.qty, 0)} sản phẩm)</h2>
          <div className="mt-4 space-y-3 max-h-56 overflow-auto">
            {cart.map(item => (
              <div className="flex justify-between gap-3 text-xs" key={item.id}>
                <span>{item.name} × {item.qty}</span>
                <span className="font-semibold">{money(item.price * item.qty)}</span>
              </div>
            ))}
          </div>
          <div className="border-t mt-4 pt-4 space-y-3 text-sm">
            <div className="flex justify-between"><span>Tạm tính</span><span>{money(subtotal)}</span></div>
            <div className="flex justify-between"><span>Vận chuyển</span><span>{shipping ? money(shipping) : 'Miễn phí'}</span></div>
            <div className="flex justify-between"><span>Ưu đãi</span><span>-{money(discount)}</span></div>
            <div className="flex justify-between border-t pt-4 font-bold text-base">
              <span>Tổng thanh toán</span><span>{money(subtotal + shipping - discount)}</span>
            </div>
          </div>
          <button disabled={busy} className="w-full bg-[#44364d] text-white rounded-xl py-3.5 font-semibold mt-5 disabled:opacity-50">
            {busy ? 'Đang xử lý...' : 'Xác nhận đặt hàng'}
          </button>
        </aside>
      </form>
    </main>
  );
}
