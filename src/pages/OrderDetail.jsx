import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  Clock3,
  PackageCheck,
  Truck,
  CircleCheck,
  Package,
  XCircle,
  Copy,
  MapPin,
  CreditCard,
  ReceiptText,
  History,
  ClipboardList
} from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { orderService } from '../services/orderService';
import { money } from '../components/common';
import { paymentService } from '../services/paymentService';
import { authService } from '../services/authService';
import { reviewService } from '../services/reviewService';

const stages = [
  ['Chờ xác nhận', Clock3],
  ['Đã xác nhận', Check],
  ['Đang chuẩn bị hàng', PackageCheck],
  ['Đang giao hàng', Truck],
  ['Đã giao hàng', CircleCheck]
];

function formatDate(value) {
  return value ? new Date(value).toLocaleString('vi-VN') : '';
}

function uniqueHistory(entries = []) {
  const seen = new Set();
  return entries.filter(entry => {
    const key = `${entry.status || entry.newStatusLabel || entry.newStatus}|${entry.at || entry.createdAt}|${entry.note || ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export default function OrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore(state => state.user);
  const [order, setOrder] = React.useState(null);
  const [error, setError] = React.useState('');
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [cancelling, setCancelling] = React.useState(false);
  const [paymentConfig, setPaymentConfig] = React.useState(null);
  const [paymentConfigError, setPaymentConfigError] = React.useState('');
  const [transactionCode, setTransactionCode] = React.useState('');
  const [transferredAmount, setTransferredAmount] = React.useState('');
  const [paymentBusy, setPaymentBusy] = React.useState(false);
  const [paymentMessage, setPaymentMessage] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [reviewedItemIds, setReviewedItemIds] = React.useState(new Set());
  const [reviewedItemsLoaded, setReviewedItemsLoaded] = React.useState(false);
  const [reviewLookupError, setReviewLookupError] = React.useState('');

  const load = React.useCallback(async () => {
    try {
      setOrder(await orderService.getOwned(id, user));
      if (authService.hasBackendSession() && user?.role === 'customer') {
        setReviewedItemsLoaded(false);
        try {
          const reviews = await reviewService.listMineAll();
          setReviewedItemIds(new Set(reviews.map(review => String(review.orderItem.id))));
          setReviewedItemsLoaded(true);
          setReviewLookupError('');
        } catch (reviewError) {
          setReviewLookupError(reviewError.message || 'Không thể kiểm tra trạng thái đánh giá.');
        }
      } else {
        setReviewedItemsLoaded(false);
      }
      setError('');
    } catch (loadError) {
      setError(loadError.message);
    }
  }, [id, user]);

  React.useEffect(() => { load(); }, [load]);
  React.useEffect(() => {
    if (order?.paymentMethod !== 'bank' || !authService.hasBackendSession()) return undefined;
    let active = true;
    paymentService.getConfig().then(config => {
      if (active) {
        setPaymentConfig(config.bankTransfer);
        setPaymentConfigError('');
      }
    }).catch(configError => {
      if (active) setPaymentConfigError(configError.message || 'Không thể tải hướng dẫn chuyển khoản.');
    });
    return () => { active = false; };
  }, [order?.paymentMethod]);
  React.useEffect(() => {
    if (order) setTransferredAmount(String(order.total));
  }, [order?.id, order?.total]);

  const cancel = async () => {
    if (!reason.trim()) return;
    setCancelling(true);
    try {
      await orderService.cancelByCustomer(order.id, user, reason);
      setCancelOpen(false);
      await load();
    } catch (cancelError) {
      setError(cancelError.message);
    } finally {
      setCancelling(false);
    }
  };

  const submitTransfer = async event => {
    event.preventDefault();
    setPaymentBusy(true);
    setPaymentMessage('');
    try {
      await paymentService.submitBankTransfer(order.id, {
        transactionCode: transactionCode.trim(),
        transferredAmount: transferredAmount.trim()
      });
      setTransactionCode('');
      setPaymentMessage('Đã gửi thông tin chuyển khoản. Đơn hàng đang chờ xác nhận.');
      await load();
    } catch (paymentError) {
      setPaymentMessage(paymentError.message || 'Không thể gửi thông tin chuyển khoản.');
    } finally {
      setPaymentBusy(false);
    }
  };

  const copyCode = async () => {
    const code = order?.orderCode || order?.id;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  if (error) {
    return (
      <main className="container py-20 text-center">
        <XCircle className="mx-auto text-[#c95f68]" size={38} />
        <h1 className="heading text-3xl mt-4">Không thể mở đơn hàng</h1>
        <p className="text-[#897e8f] mt-2">{error}</p>
        <Link to="/account/orders" className="inline-block mt-5 underline">Quay lại đơn hàng</Link>
      </main>
    );
  }
  if (!order) return <main className="container py-20 text-center">Đang tải đơn hàng...</main>;

  const currentIndex = stages.findIndex(([status]) => status === order.deliveryStatus);
  const cancelled = order.deliveryStatus === 'Đã hủy';
  const items = order.items || [];
  const code = order.orderCode || order.id;
  const canCancel = ['Chờ xác nhận', 'Đã xác nhận'].includes(order.deliveryStatus)
    && !['PAID', 'REFUNDED'].includes(order.paymentStatusCode);
  const processHistory = uniqueHistory(order.statusHistory || []);
  const shipmentHistory = uniqueHistory(order.shipment?.statusHistory || []);
  const paymentMethodLabel = order.paymentMethod === 'bank'
    ? 'Chuyển khoản ngân hàng'
    : order.paymentMethod === 'online'
      ? 'IDOLMATE Pay'
      : 'Thanh toán khi nhận hàng';
  const subtotal = order.subtotal ?? items.reduce((sum, item) => sum + item.price * item.qty, 0);

  return (
    <main className="container order-detail-page py-10">
      <Link to="/account/orders" className="order-back">← Đơn hàng của tôi</Link>

      <header className="order-detail-head">
        <div>
          <p className="order-detail-eyebrow">Theo dõi đơn hàng</p>
          <h1>Chi tiết đơn hàng</h1>
          <button type="button" className="order-code" onClick={copyCode} title="Sao chép mã đơn hàng">
            <span>{code}</span>
            <Copy size={13} />
            <small>{copied ? 'Đã sao chép' : 'Sao chép'}</small>
          </button>
          <span className="order-created">Đặt lúc {formatDate(order.createdAt || (order.date ? `${order.date}T00:00:00` : null))}</span>
        </div>
      </header>

      {cancelled ? (
        <section className="order-cancelled">
          <XCircle />
          <div>
            <b>Đơn hàng đã hủy</b>
            <p>{formatDate(order.cancelledAt)}</p>
            <small>Lý do: {order.cancelReason || 'Không có lý do'}</small>
          </div>
        </section>
      ) : (
        <section className="tracking-card" aria-label="Tiến trình đơn hàng">
          <div className="tracking-steps">
            {stages.map(([label, Icon], index) => {
              const done = index < currentIndex || (order.deliveryStatus === 'Đã giao hàng' && index === 4);
              const active = index === currentIndex;
              return (
                <div key={label} className={`tracking-step ${done ? 'done' : ''} ${active ? 'active' : ''}`}>
                  <div className="tracking-icon">{done ? <Check /> : <Icon />}</div>
                  <b>{label}</b>
                  {active && <small>Hiện tại</small>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="order-detail-grid">
        <div className="order-detail-left">
          <section className="order-panel order-products">
            <div className="order-panel-title">
              <Package size={18} />
              <h2>Sản phẩm đã đặt</h2>
              <span>{items.reduce((sum, item) => sum + item.qty, 0)} món</span>
            </div>
            <div className="order-product-list">
              {items.map((item, index) => (
                <article className="order-product-row" key={item.id || index}>
                  <img
                    src={item.preview_image || item.image_url || item.image || ''}
                    alt={item.name}
                    onError={event => { event.currentTarget.style.display = 'none'; }}
                  />
                  <div className="order-product-info">
                    <b>{item.name}</b>
                    {item.kind === 'blindbox' && item.blindBoxMode === 'random' && (
                      <small>Random Box · hộp còn niêm phong</small>
                    )}
                    {item.kind === 'blindbox' && item.blindBoxMode === 'select' && (
                      <small>Select Box</small>
                    )}
                    <span>Số lượng: {item.qty}</span>
                    {order.deliveryStatus === 'Đã giao hàng'
                      && (item.variant_id || item.series_id)
                      && user?.role === 'customer' && (
                        !authService.hasBackendSession()
                          ? <small>Đăng nhập tài khoản để đánh giá</small>
                          : reviewedItemIds.has(String(item.id))
                            ? <small className="order-reviewed-label">Đã đánh giá</small>
                            : reviewedItemsLoaded
                              ? <button
                                  type="button"
                                  className="order-review-button"
                                  onClick={() => navigate('/account/reviews', {
                                    state: { orderItemId: String(item.id) }
                                  })}
                                >
                                  Đánh giá
                                </button>
                              : <small role={reviewLookupError ? 'alert' : 'status'}>
                                  {reviewLookupError || 'Đang kiểm tra đánh giá...'}
                                </small>
                      )}
                    {item.kind === 'blindbox' && item.blindBoxMode === 'full-set' && (
                      item.fullSets?.length ? (
                        <div className="full-set-list">
                          {item.fullSets.map(fullSet => (
                            <details key={fullSet.id}>
                              <summary>Full Set {fullSet.setNumber} · {fullSet.containsSecret ? 'Có Secret' : 'Không có Secret'}</summary>
                              <div>
                                {fullSet.figures.map(figure => (
                                  <span key={figure.id}>{figure.position}. {figure.name}</span>
                                ))}
                              </div>
                            </details>
                          ))}
                        </div>
                      ) : <small>Đơn cũ không lưu chi tiết phân bổ Full Set.</small>
                    )}
                  </div>
                  <strong>{money(item.price * item.qty)}</strong>
                </article>
              ))}
            </div>
          </section>

          <section className="order-panel">
            <div className="order-panel-title">
              <History size={18} />
              <h2>Lịch sử xử lý</h2>
            </div>
            <div className="order-history-list">
              {processHistory.map((entry, index) => (
                <div className="order-history-entry" key={`${entry.at}-${index}`}>
                  <i />
                  <div>
                    <b>{entry.status}</b>
                    <span>{formatDate(entry.at)}</span>
                    {entry.note && !/^order created/i.test(entry.note) && <small>{entry.note}</small>}
                  </div>
                </div>
              ))}
              {!processHistory.length && <p className="order-empty-history">Chưa có lịch sử xử lý.</p>}
            </div>
          </section>

          {order.shipment && (
            <section className="order-panel">
              <div className="order-panel-title">
                <Truck size={18} />
                <h2>Lịch sử vận chuyển</h2>
              </div>
              <div className="shipment-summary">
                <span>{order.shipment.statusLabel || order.shipment.status}</span>
                <span>{order.shipment.provider || 'Chưa phân công đơn vị vận chuyển'}</span>
                {order.shipment.trackingCode && <b>{order.shipment.trackingCode}</b>}
              </div>
              <div className="order-history-list">
                {shipmentHistory.map(entry => (
                  <div className="order-history-entry" key={entry.id}>
                    <i />
                    <div>
                      <b>{entry.newStatusLabel || entry.newStatus}</b>
                      <span>{formatDate(entry.createdAt)}</span>
                      {entry.note && <small>{entry.note}</small>}
                    </div>
                  </div>
                ))}
                {!shipmentHistory.length && <p className="order-empty-history">Chưa có cập nhật vận chuyển.</p>}
              </div>
            </section>
          )}
        </div>

        <aside className="order-detail-right">
          <section className="order-panel">
            <div className="order-panel-title">
              <MapPin size={18} />
              <h2>Thông tin nhận hàng</h2>
            </div>
            <div className="order-detail-copy">
              <b>{order.customer}</b>
              <span>{order.phone}</span>
              <p>{[order.address, order.city].filter(Boolean).join(', ')}</p>
            </div>
          </section>

          {order.shipment && (
            <section className="order-panel">
              <div className="order-panel-title">
                <Truck size={18} />
                <h2>Thông tin vận chuyển</h2>
              </div>
              <dl className="order-definition-list">
                <div><dt>Trạng thái</dt><dd>{order.shipment.statusLabel || order.shipment.status}</dd></div>
                <div><dt>Đơn vị</dt><dd>{order.shipment.provider || 'Chưa được phân công'}</dd></div>
                <div><dt>Mã vận đơn</dt><dd>{order.shipment.trackingCode || 'Chưa có'}</dd></div>
                <div><dt>Phương thức</dt><dd>{order.shipment.method || 'Chưa xác định'}</dd></div>
              </dl>
            </section>
          )}

          <section className="order-panel">
            <div className="order-panel-title">
              <CreditCard size={18} />
              <h2>Thanh toán</h2>
            </div>
            <dl className="order-definition-list">
              <div><dt>Phương thức</dt><dd>{paymentMethodLabel}</dd></div>
              <div><dt>Trạng thái</dt><dd>{order.paymentStatus || 'Chưa thanh toán'}</dd></div>
            </dl>
            {(order.payments || []).map(payment => (
              <div key={payment.id} className="order-payment-entry">
                <div><span>Giao dịch · {payment.status}</span><b>{money(payment.amount)}</b></div>
                {payment.transactionCode && <p>Mã giao dịch: {payment.transactionCode}</p>}
                {payment.paidAt && <p>Thanh toán lúc {formatDate(payment.paidAt)}</p>}
              </div>
            ))}

            {order.paymentMethod === 'bank' && authService.hasBackendSession() && !['PAID', 'REFUNDED'].includes(order.paymentStatusCode) && order.deliveryStatus !== 'Đã hủy' && (
              <div className="bank-transfer">
                <h3>Hướng dẫn chuyển khoản</h3>
                {paymentConfig?.configured ? (
                  <>
                    <p>{paymentConfig.bankName} · {paymentConfig.accountName}</p>
                    <p>Số tài khoản: <b>{paymentConfig.accountNumber}</b>{paymentConfig.branch ? ` · ${paymentConfig.branch}` : ''}</p>
                    <p>Nội dung: <b>{paymentConfig.memoTemplate.replace('{orderCode}', code)}</b></p>
                    {!['PAID', 'REFUNDED'].includes((order.payments || []).slice(-1)[0]?.statusCode) && (
                      <form onSubmit={submitTransfer}>
                        <label>Mã giao dịch
                          <input required maxLength={100} value={transactionCode} onChange={event => setTransactionCode(event.target.value)} />
                        </label>
                        <label>Số tiền đã chuyển
                          <input required inputMode="decimal" value={transferredAmount} onChange={event => setTransferredAmount(event.target.value)} />
                        </label>
                        <button className="order-secondary-button" disabled={paymentBusy}>{paymentBusy ? 'Đang gửi...' : 'Gửi thông tin chuyển khoản'}</button>
                      </form>
                    )}
                  </>
                ) : <p role="alert" className="order-inline-error">{paymentConfigError || 'Chuyển khoản chưa được cấu hình.'}</p>}
              </div>
            )}
            {order.paymentMethod === 'online'
              && authService.hasBackendSession()
              && order.paymentStatusCode !== 'PAID'
              && order.deliveryStatus !== 'Đã hủy' && (
                <Link to={`/payment/${order.id}`} className="order-secondary-button block text-center mt-3">
                  {order.paymentStatusCode === 'FAILED' ? 'Thử lại thanh toán' : 'Tiếp tục thanh toán'}
                </Link>
              )}
            {paymentMessage && <p role="status" className="order-payment-message">{paymentMessage}</p>}
          </section>

          <section className="order-panel order-total-panel">
            <div className="order-panel-title">
              <ReceiptText size={18} />
              <h2>Tổng thanh toán</h2>
            </div>
            <div className="order-money-row"><span>Tạm tính</span><b>{money(subtotal)}</b></div>
            <div className="order-money-row"><span>Mã giảm giá</span><b>{order.voucher ? `${order.voucher.code} · -${money(order.voucher.discount || 0)}` : 'Không áp dụng'}</b></div>
            <div className="order-money-row"><span>Ưu đãi vận chuyển</span><b>{money(order.voucher?.shippingDiscount || 0)}</b></div>
            <div className="order-money-row"><span>Phí vận chuyển</span><b>{money(order.shippingFee || 0)}</b></div>
            <div className="order-grand-total"><span>Tổng thanh toán</span><b>{money(order.total)}</b></div>
          </section>

          {canCancel && (
            <button type="button" className="order-cancel-request" onClick={() => setCancelOpen(true)}>
              Yêu cầu hủy đơn
            </button>
          )}
        </aside>
      </div>

      {cancelOpen && (
        <div className="order-modal-backdrop" onMouseDown={() => setCancelOpen(false)}>
          <div className="order-modal" onMouseDown={event => event.stopPropagation()}>
            <h2>Yêu cầu hủy đơn</h2>
            <p>Chỉ đơn chờ xác nhận hoặc đã xác nhận mới có thể hủy.</p>
            <textarea value={reason} onChange={event => setReason(event.target.value)} placeholder="Lý do hủy đơn" />
            <div>
              <button type="button" onClick={() => setCancelOpen(false)}>Không hủy</button>
              <button type="button" disabled={!reason.trim() || cancelling} onClick={cancel}>{cancelling ? 'Đang hủy...' : 'Xác nhận hủy'}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
