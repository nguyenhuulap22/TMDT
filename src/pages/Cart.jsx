import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, TicketCheck, Trash2 } from 'lucide-react';
import { Empty, money } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { voucherService } from '../services/voucherService';
import MascotPreview from '../components/MascotPreview';

export default function Cart() {
  const { cart, updateQty, remove, notify } = useShopStore();
  const [code, setCode] = React.useState('');
  const [discount, setDiscount] = React.useState(0);
  const [error, setError] = React.useState('');
  const navigate = useNavigate();
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const shipping = subtotal >= 499000 || subtotal === 0 ? 0 : 25000;

  const applyVoucher = async () => {
    const voucher = await voucherService.validate(code, subtotal);
    if (!voucher) {
      setError('Mã không hợp lệ hoặc đơn chưa đủ điều kiện.');
      setDiscount(0);
      return;
    }
    setDiscount(voucher.type === 'percent' ? Math.round(subtotal * voucher.discount / 100) : voucher.discount);
    setError('');
    notify('Áp dụng mã thành công 🎉');
  };

  if (!cart.length) {
    return (
      <main className="container">
        <Empty icon="🛍️" title="Giỏ hàng đang chờ điều dễ thương" body="Khám phá một món quà nhỏ dành cho bạn nhé." action="Tiếp tục mua sắm" />
      </main>
    );
  }

  return (
    <main className="container py-10">
      <p className="text-xs text-[#8d818e]">Trang chủ / Giỏ hàng</p>
      <h1 className="heading text-4xl font-bold mt-3">Giỏ hàng của bạn</h1>
      <div className="grid lg:grid-cols-[1fr_340px] gap-7 mt-8">
        <section className="space-y-3">
          {cart.map(item => (
            <article key={item.id} className="bg-white rounded-[20px] p-4 md:p-5 flex gap-4">
              <div className="w-24 h-24 md:w-32 md:h-32 rounded-2xl overflow-hidden bg-[#faf6f8] shrink-0">
                {item.kind === 'design'
                  ? <MascotPreview design={item.design} />
                  : <img src={item.image_url || item.image} alt={item.name} className="w-full h-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between gap-3">
                  <div>
                    <h3 className="font-bold">{item.name}</h3>
                    <p className="text-xs text-[#8e8291] mt-1">
                      {item.kind === 'design' ? `Mascot thiết kế · ${item.size}` : `${item.color || 'Màu mặc định'} · ${item.size || 'Phụ kiện'}`}
                    </p>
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
                    <button onClick={() => updateQty(item.id, item.qty + 1)} aria-label="Tăng số lượng"><Plus size={13} /></button>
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
            {error && <p className="text-xs text-[#d96c75] mt-2">{error}</p>}
          </div>
          {discount > 0 && <div className="flex justify-between mt-3 text-sm text-[#78a589]"><span>Ưu đãi</span><span>-{money(discount)}</span></div>}
          <div className="border-t mt-5 pt-4 flex justify-between font-bold">
            <span>Tổng cộng</span><span>{money(Math.max(0, subtotal + shipping - discount))}</span>
          </div>
          <button onClick={() => navigate('/checkout', { state: { discount, code } })} className="w-full bg-[#44364d] text-white rounded-xl py-3.5 font-semibold mt-5">
            Tiến hành thanh toán
          </button>
          <p className="text-[10px] text-center text-[#958995] mt-3">Thanh toán mô phỏng an toàn · Không thu tiền thật</p>
        </aside>
      </div>
    </main>
  );
}
