import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Clipboard, Clock3, Copy, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { money } from '../components/common';
import { useAuthStore } from '../stores/useAuthStore';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';

function formatRemaining(milliseconds) {
  const totalSeconds = Math.ceil(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function Payment() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore(state => state.user);
  const [order, setOrder] = React.useState(null);
  const [payment, setPayment] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [now, setNow] = React.useState(Date.now());

  const load = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const currentOrder = await orderService.getOwned(id, user);
      if (currentOrder.paymentStatusCode === 'PAID') {
        navigate(`/payment/success/${id}`, { replace: true });
        return;
      }
      const currentPayment = await paymentService.initializeOnlinePayment(id);
      setOrder(currentOrder);
      setPayment(currentPayment);
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải thông tin thanh toán.');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, user]);

  React.useEffect(() => { load(); }, [load]);
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const paymentExpiresAt = payment
    ? new Date(payment.expiresAt).getTime()
    : Number.NaN;
  const remaining = Number.isFinite(paymentExpiresAt)
    ? Math.max(0, paymentExpiresAt - now)
    : 0;
  const expired = remaining === 0;
  const retryAvailable = payment && ['PENDING', 'FAILED'].includes(payment.status)
    && (payment.status === 'FAILED' || expired);
  const memo = order ? `IDOLMATE ${order.orderCode}` : '';
  const qrValue = order && payment
    ? `IDOLMATE-PAY|${order.orderCode}|${payment.amount}|${payment.updatedAt}`
    : '';

  const copyMemo = async () => {
    try {
      await navigator.clipboard.writeText(memo);
      setCopied(true);
      setMessage('Đã sao chép nội dung chuyển khoản.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setMessage('Không thể sao chép. Vui lòng chọn và sao chép nội dung thủ công.');
    }
  };

  const confirm = async () => {
    if (!payment || busy || expired || payment.status !== 'PENDING') return;
    setBusy(true);
    setError('');
    try {
      await paymentService.confirmOnlinePayment(id);
      navigate(`/payment/success/${id}`, { state: { paidAt: new Date().toISOString() } });
    } catch (confirmError) {
      setError(confirmError.message || 'Không thể xác nhận thanh toán.');
      if (confirmError.status === 410) {
        try {
          setPayment(await paymentService.initializeOnlinePayment(id));
        } catch (reloadError) {
          setError(reloadError.message || confirmError.message);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const retry = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      setPayment(await paymentService.retryOnlinePayment(id));
    } catch (retryError) {
      setError(retryError.message || 'Không thể tạo lại phiên thanh toán.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <main className="container payment-page"><p className="payment-message">Đang tải thông tin thanh toán...</p></main>;
  }

  if (!order || !payment) {
    return (
      <main className="container payment-page">
        <section className="payment-card payment-error-card">
          <p role="alert">{error || 'Không tìm thấy thông tin thanh toán.'}</p>
          <Link to={`/orders/${id}`} className="payment-secondary-button">Quay lại đơn hàng</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="payment-page">
      <section className="payment-card">
        <Link to="/" className="payment-brand" aria-label="IDOLMATE - Trang chủ">
          <span>✿</span><b>IDOLMATE</b>
        </Link>
        <div className="payment-heading">
          <div className="payment-icon"><QrCode size={20} /></div>
          <p>IDOLMATE Pay</p>
          <h1>{money(Number(payment.amount))}</h1>
          <span>Tổng số tiền thanh toán</span>
        </div>

        {error && <p role="alert" className="payment-alert">{error}</p>}
        {message && <p role="status" className="payment-notice">{message}</p>}

        {retryAvailable ? (
          <div className="payment-expired">
            <Clock3 size={22} />
            <b>{payment.status === 'FAILED' ? 'Thanh toán chưa hoàn tất' : 'Phiên thanh toán đã hết hạn'}</b>
            <span>Bạn có thể tạo lại mã QR cho đơn hàng này.</span>
            <button type="button" className="payment-primary-button" disabled={busy} onClick={retry}>
              {busy ? 'Đang tạo lại...' : 'Thử lại thanh toán'}
            </button>
          </div>
        ) : (
          <>
            <div className="payment-qr">
              <QRCodeSVG value={qrValue} size={240} level="H" includeMargin />
            </div>
            <div className="payment-countdown">
              <Clock3 size={16} />
              <span>Thời gian thanh toán còn</span>
              <b>{formatRemaining(remaining)}</b>
            </div>
            <dl className="payment-details">
              <div><dt>Mã đơn hàng</dt><dd>{order.orderCode}</dd></div>
              <div><dt>Đơn vị thụ hưởng</dt><dd>IDOLMATE</dd></div>
              <div className="payment-memo-row">
                <dt>Nội dung chuyển khoản</dt>
                <dd>
                  <span>{memo}</span>
                  <button type="button" onClick={copyMemo} aria-label="Sao chép nội dung chuyển khoản">
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                  </button>
                </dd>
              </div>
              <div><dt>Phí giao dịch</dt><dd>0 đồng</dd></div>
            </dl>
            <button
              type="button"
              className="payment-primary-button"
              disabled={busy || expired || payment.status !== 'PENDING'}
              onClick={confirm}
            >
              {busy ? 'Đang xác nhận...' : 'Xác nhận thanh toán'}
            </button>
          </>
        )}

        <Link to={`/orders/${id}`} className="payment-secondary-button">
          <Clipboard size={16} /> Quay lại đơn hàng
        </Link>
      </section>
    </main>
  );
}
