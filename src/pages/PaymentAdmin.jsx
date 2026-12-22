import React from 'react';
import { ChevronLeft, ChevronRight, Eye, Search } from 'lucide-react';
import { money } from '../components/common';
import { paymentService } from '../services/paymentService';
import { paymentStatusLabel } from '../services/paymentStatus';

const pageSize = 10;

const methodLabel = method => ({
  COD: 'COD',
  BANK_TRANSFER: 'Chuyển khoản',
  ONLINE: 'IDOLMATE Pay'
}[method] || method || '—');

const providerLabel = provider => provider === 'IDOLMATE_QR_LOCAL'
  ? 'IDOLMATE Pay'
  : provider || '—';

function PaymentStatus({ status }) {
  const label = paymentStatusLabel(status);
  const type = status === 'PAID' ? 'success'
    : status === 'FAILED' || status === 'REFUNDED' ? 'danger'
      : 'info';
  return <span className={`admin-status ${type}`}>{label}</span>;
}

function Pagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  return (
    <div className="admin-pagination">
      <span>Trang {page} / {totalPages}</span>
      <div>
        <button disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước">
          <ChevronLeft size={15} />
        </button>
        <button disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="Trang sau">
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

export default function PaymentAdmin() {
  const [queryInput, setQueryInput] = React.useState('');
  const [query, setQuery] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [method, setMethod] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [payments, setPayments] = React.useState([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [detail, setDetail] = React.useState(null);
  const [receivedAmount, setReceivedAmount] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await paymentService.listAdmin({
        ...(query ? { q: query } : {}),
        ...(status ? { status } : {}),
        ...(method ? { method } : {}),
        page,
        limit: pageSize
      });
      setPayments(result.payments || []);
      setTotal(Number(result.total || 0));
      setTotalPages(Math.max(Number(result.totalPages || 0), 1));
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải danh sách thanh toán.');
    } finally {
      setLoading(false);
    }
  }, [method, page, query, status]);

  React.useEffect(() => {
    const timer = window.setTimeout(load, query ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [load, query]);

  const openDetail = async payment => {
    setError('');
    setMessage('');
    setReceivedAmount('');
    setBusy(true);
    try {
      setDetail(await paymentService.getAdmin(payment.id));
    } catch (detailError) {
      setError(detailError.message || 'Không thể tải chi tiết thanh toán.');
    } finally {
      setBusy(false);
    }
  };

  const closeDetail = () => {
    if (busy) return;
    setDetail(null);
    setError('');
    setMessage('');
  };

  const updatePayment = async action => {
    if (!detail || busy) return;
    if (action !== 'FAILED' && !receivedAmount.trim()) {
      setError('Nhập số tiền thực nhận để xác nhận thanh toán.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (detail.method === 'BANK_TRANSFER') {
        await paymentService.reviewBankTransfer(detail.id, {
          result: action,
          ...(action === 'PAID' ? { receivedAmount: receivedAmount.trim() } : {})
        });
      } else {
        await paymentService.collectCod(detail.id, receivedAmount.trim());
      }
      const updatedPayment = await paymentService.getAdmin(detail.id);
      setDetail(updatedPayment);
      setReceivedAmount('');
      setMessage(action === 'FAILED' ? 'Đã từ chối thông tin chuyển khoản.' : 'Đã cập nhật trạng thái thanh toán.');
      await load();
    } catch (actionError) {
      setError(actionError.message || 'Không thể cập nhật thanh toán.');
    } finally {
      setBusy(false);
    }
  };

  const applySearch = event => {
    event.preventDefault();
    setPage(1);
    setQuery(queryInput.trim());
  };

  return (
    <section className="admin-page">
      <div className="admin-page-toolbar">
        <div><p>Tra cứu và kiểm tra giao dịch</p><h2>Thanh toán · {total}</h2></div>
      </div>
      {error && <p role="alert" className="admin-error">{error}</p>}
      {message && <p role="status" className="admin-success">{message}</p>}
      <div className="admin-table-card">
        <div className="admin-table-tools">
          <form onSubmit={applySearch} className="flex items-center gap-2 rounded-[10px] border border-[#e8e2e9] px-2.5 py-1.5">
            <Search size={16} />
            <input
              value={queryInput}
              onChange={event => setQueryInput(event.target.value)}
              placeholder="Tìm mã đơn hoặc mã giao dịch"
              maxLength={100}
            />
            <button type="submit" className="admin-primary-button">Tìm</button>
          </form>
          <select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}>
            <option value="">Mọi trạng thái</option>
            <option value="PENDING">Chờ xác nhận</option>
            <option value="PAID">Đã thanh toán</option>
            <option value="FAILED">Thất bại</option>
            <option value="REFUNDED">Đã hoàn tiền</option>
            <option value="CANCELLED">Đã hủy thanh toán</option>
          </select>
          <select value={method} onChange={event => { setMethod(event.target.value); setPage(1); }}>
            <option value="">Mọi phương thức</option>
            <option value="COD">COD</option>
            <option value="BANK_TRANSFER">Chuyển khoản</option>
            <option value="ONLINE">Online</option>
          </select>
        </div>

        {loading ? <div className="admin-loading">Đang tải thanh toán...</div> : payments.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Mã đơn</th><th>Phương thức</th><th>Mã giao dịch</th><th>Số tiền</th><th>Trạng thái</th><th>Thời gian</th><th /></tr></thead>
              <tbody>{payments.map(payment => (
                <tr key={payment.id}>
                  <td><b>{payment.orderCode}</b></td>
                  <td>{methodLabel(payment.method)}</td>
                  <td>{payment.transactionCode || '—'}</td>
                  <td>{money(Number(payment.amount))}</td>
                  <td><PaymentStatus status={payment.status}/></td>
                  <td>{new Date(payment.createdAt).toLocaleString('vi-VN')}</td>
                  <td><button className="admin-icon-button" onClick={() => openDetail(payment)} title="Xem chi tiết" aria-label={`Xem thanh toán ${payment.orderCode}`}><Eye size={16}/></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <div className="admin-empty"><b>Không tìm thấy thanh toán</b><p>Thử thay đổi từ khóa hoặc bộ lọc.</p></div>}
        <Pagination page={page} totalPages={totalPages} onChange={setPage}/>
      </div>

      {detail && (
        <div className="admin-modal-backdrop" onMouseDown={closeDetail}>
          <div className="admin-modal" onMouseDown={event => event.stopPropagation()}>
            <div className="admin-modal-head">
              <div><p>Chi tiết thanh toán</p><h3>{detail.orderCode}</h3></div>
              <button onClick={closeDetail} disabled={busy} aria-label="Đóng">×</button>
            </div>
            {error && <p role="alert" className="admin-error">{error}</p>}
            {message && <p role="status" className="admin-success">{message}</p>}
            <div className="admin-detail-grid">
              <div><small>Phương thức</small><b>{methodLabel(detail.method)}</b></div>
              <div><small>Trạng thái</small><PaymentStatus status={detail.status}/></div>
              <div><small>Số tiền</small><b>{money(Number(detail.amount))}</b></div>
              <div><small>Đã thanh toán</small><b>{detail.paidAt ? new Date(detail.paidAt).toLocaleString('vi-VN') : '—'}</b></div>
              <div><small>Mã giao dịch</small><b>{detail.transactionCode || '—'}</b></div>
              <div><small>Nhà cung cấp</small><b>{providerLabel(detail.provider)}</b></div>
            </div>
            {detail.status === 'PENDING' && detail.method === 'BANK_TRANSFER' && (
              <section className="admin-shipment-form">
                <h4>Đối chiếu chuyển khoản</h4>
                <label className="admin-field">Số tiền thực nhận
                  <input value={receivedAmount} onChange={event => setReceivedAmount(event.target.value)} inputMode="decimal" placeholder="Nhập số tiền đã nhận"/>
                </label>
                <div>
                  <button className="admin-primary-button" disabled={busy || !receivedAmount.trim()} onClick={() => updatePayment('PAID')}>Xác nhận đã nhận tiền</button>
                  <button className="admin-danger-button" disabled={busy} onClick={() => updatePayment('FAILED')}>Từ chối chuyển khoản</button>
                </div>
              </section>
            )}
            {detail.status === 'PENDING' && detail.method === 'COD' && (
              <section className="admin-shipment-form">
                <h4>Ghi nhận thu COD</h4>
                <p>Chỉ xác nhận sau khi giao hàng thành công; Backend sẽ đối chiếu số tiền với đơn hàng.</p>
                <label className="admin-field">Số tiền thực nhận
                  <input value={receivedAmount} onChange={event => setReceivedAmount(event.target.value)} inputMode="decimal" placeholder="Nhập số tiền đã nhận"/>
                </label>
                <button className="admin-primary-button" disabled={busy || !receivedAmount.trim()} onClick={() => updatePayment('PAID')}>Xác nhận đã thu COD</button>
              </section>
            )}
            {detail.status === 'PENDING' && detail.method === 'ONLINE' && (
              <p className="admin-muted">Thanh toán QR được xác nhận từ trang thanh toán của khách hàng.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
