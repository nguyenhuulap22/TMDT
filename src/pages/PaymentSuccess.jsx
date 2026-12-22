import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { money } from '../components/common';
import { useAuthStore } from '../stores/useAuthStore';
import { orderService } from '../services/orderService';

export default function PaymentSuccess() {
  const { id } = useParams();
  const user = useAuthStore(state => state.user);
  const [order, setOrder] = React.useState(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    orderService.getOwned(id, user).then(result => {
      if (!active) return;
      if (result.paymentStatusCode !== 'PAID') {
        setError('Đơn hàng chưa được xác nhận thanh toán.');
        return;
      }
      setOrder(result);
    }).catch(loadError => {
      if (active) setError(loadError.message || 'Không thể tải kết quả thanh toán.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id, user]);

  const latestPayment = order?.payments?.[order.payments.length - 1];

  return (
    <main className="payment-page">
      <section className="payment-card payment-result-card">
        <Link to="/" className="payment-brand" aria-label="IDOLMATE - Trang chủ">
          <span>✿</span><b>IDOLMATE</b>
        </Link>
        {loading ? (
          <p className="payment-message">Đang xác nhận kết quả...</p>
        ) : error ? (
          <>
            <p role="alert" className="payment-alert">{error}</p>
            <Link to={`/orders/${id}`} className="payment-secondary-button">Xem đơn hàng</Link>
          </>
        ) : (
          <>
            <div className="payment-success-icon"><Check size={34} strokeWidth={3} /></div>
            <p className="payment-success-eyebrow">Thanh toán hoàn tất</p>
            <h1>Đặt hàng thành công</h1>
            <div className="payment-result-details">
              <div><span>Số tiền</span><b>{money(Number(order.total))}</b></div>
              <div><span>Mã đơn hàng</span><b>{order.orderCode}</b></div>
              <div><span>Thời gian thanh toán</span><b>{latestPayment?.paidAt ? new Date(latestPayment.paidAt).toLocaleString('vi-VN') : 'Vừa xong'}</b></div>
            </div>
            <div className="payment-result-actions">
              <Link to={`/orders/${order.id}`} className="payment-primary-button">Xem đơn hàng</Link>
              <Link to="/shop" className="payment-secondary-button">Tiếp tục mua sắm</Link>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
