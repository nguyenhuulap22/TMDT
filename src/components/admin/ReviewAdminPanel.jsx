import React from 'react';
import { ChevronLeft, ChevronRight, Search, Star } from 'lucide-react';
import { reviewService } from '../../services/reviewService';

const pageSize = 10;
const reviewStatusNames = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối'
};
const reportStatusNames = {
  PENDING: 'Chờ xử lý',
  ACCEPTED: 'Đã chấp nhận',
  REJECTED: 'Đã từ chối'
};

function PageControls({ page, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;
  return (
    <div className="review-pagination">
      <button disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Trang trước">
        <ChevronLeft size={17} />
      </button>
      <span>Trang {page} / {totalPages}</span>
      <button disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} aria-label="Trang sau">
        <ChevronRight size={17} />
      </button>
    </div>
  );
}

function Rating({ value }) {
  return (
    <span className="admin-review-rating">
      <Star size={14} fill="#e4b35f" color="#e4b35f" />
      {value}/5
    </span>
  );
}

export default function ReviewAdminPanel() {
  const [tab, setTab] = React.useState('reviews');
  const [status, setStatus] = React.useState('PENDING');
  const [queryInput, setQueryInput] = React.useState('');
  const [query, setQuery] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [result, setResult] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState('');
  const [rejectionReasons, setRejectionReasons] = React.useState({});
  const [error, setError] = React.useState('');
  const [message, setMessage] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: pageSize, ...(status ? { status } : {}) };
      if (tab === 'reviews') {
        setResult(await reviewService.listAdmin({
          ...params,
          ...(query ? { q: query } : {})
        }));
      } else {
        setResult(await reviewService.listAdminReports(params));
      }
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải dữ liệu đánh giá.');
    } finally {
      setLoading(false);
    }
  }, [page, query, status, tab]);

  React.useEffect(() => { load(); }, [load]);

  const runAction = async (id, action, successMessage) => {
    setBusyId(id);
    setError('');
    setMessage('');
    try {
      await action();
      setMessage(successMessage);
      await load();
    } catch (actionError) {
      setError(actionError.message || 'Không thể hoàn tất thao tác.');
    } finally {
      setBusyId('');
    }
  };

  const submitSearch = event => {
    event.preventDefault();
    setPage(1);
    setQuery(queryInput.trim());
  };

  const changeTab = nextTab => {
    setTab(nextTab);
    setPage(1);
    setStatus(nextTab === 'reviews' ? 'PENDING' : 'PENDING');
    setQuery('');
    setQueryInput('');
    setMessage('');
  };

  const items = tab === 'reviews' ? result?.reviews || [] : result?.reports || [];
  return (
    <section className="admin-page admin-review-page">
      <div className="admin-page-toolbar">
        <div>
          <p>Kiểm duyệt nội dung</p>
          <h2>Đánh giá & báo cáo</h2>
        </div>
      </div>
      <div className="admin-review-tabs">
        <button className={tab === 'reviews' ? 'active' : ''} onClick={() => changeTab('reviews')}>
          Đánh giá sản phẩm
        </button>
        <button className={tab === 'reports' ? 'active' : ''} onClick={() => changeTab('reports')}>
          Báo cáo vi phạm
        </button>
      </div>

      <div className="admin-table-tools admin-review-tools">
        {tab === 'reviews' ? (
          <form onSubmit={submitSearch}>
            <Search size={16} />
            <input
              value={queryInput}
              onChange={event => setQueryInput(event.target.value)}
              placeholder="Tìm sản phẩm, người đánh giá hoặc nội dung"
              maxLength={150}
            />
            <button type="submit">Tìm</button>
          </form>
        ) : <span>Quản lý báo cáo do khách hàng gửi</span>}
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}>
          <option value="PENDING">{tab === 'reviews' ? 'Chờ duyệt' : 'Chờ xử lý'}</option>
          <option value={tab === 'reviews' ? 'APPROVED' : 'ACCEPTED'}>
            {tab === 'reviews' ? 'Đã duyệt' : 'Đã chấp nhận'}
          </option>
          <option value="REJECTED">{tab === 'reviews' ? 'Từ chối' : 'Đã từ chối'}</option>
        </select>
      </div>

      {message && <p className="admin-success" role="status">{message}</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}
      {loading ? (
        <div className="admin-loading">Đang tải dữ liệu...</div>
      ) : items.length ? (
        <div className="admin-review-list">
          {tab === 'reviews' ? items.map(review => (
            <article className="admin-review-card" key={review.id}>
              <div className="admin-review-card-head">
                <div>
                  <b>{review.product?.name || review.series?.name || review.orderItem.name}</b>
                  <small>{review.customer.name} (@{review.customer.username}) · Đơn: {review.orderItem.name}</small>
                </div>
                <span className={`review-status review-status-${review.status.toLowerCase()}`}>
                  {reviewStatusNames[review.status]}
                </span>
              </div>
              <Rating value={review.rating} />
              <p>{review.comment || 'Không có nhận xét.'}</p>
              {review.moderationReason && (
                <small className="review-rejection-reason">Lý do đã lưu: {review.moderationReason}</small>
              )}
              <time>{new Date(review.createdAt).toLocaleString('vi-VN')}</time>
              {review.status === 'PENDING' && (
                <div className="admin-review-actions">
                  <button
                    disabled={busyId === review.id}
                    onClick={() => runAction(
                      review.id,
                      () => reviewService.moderate(review.id, { status: 'APPROVED' }),
                      'Đã duyệt đánh giá.'
                    )}
                  >
                    Duyệt
                  </button>
                  <label>
                    Lý do từ chối
                    <input
                      value={rejectionReasons[review.id] || ''}
                      maxLength={500}
                      onChange={event => setRejectionReasons(current => ({
                        ...current,
                        [review.id]: event.target.value
                      }))}
                    />
                  </label>
                  <button
                    className="reject"
                    disabled={busyId === review.id || !rejectionReasons[review.id]?.trim()}
                    onClick={() => runAction(
                      review.id,
                      () => reviewService.moderate(review.id, {
                        status: 'REJECTED',
                        reason: rejectionReasons[review.id].trim()
                      }),
                      'Đã từ chối đánh giá.'
                    )}
                  >
                    Từ chối
                  </button>
                </div>
              )}
              {review.status === 'REJECTED' && (
                <div className="admin-review-actions">
                  <button
                    disabled={busyId === review.id}
                    onClick={() => runAction(
                      review.id,
                      () => reviewService.moderate(review.id, { status: 'APPROVED' }),
                      'Đã khôi phục đánh giá.'
                    )}
                  >
                    Khôi phục đánh giá
                  </button>
                </div>
              )}
            </article>
          )) : items.map(report => (
            <article className="admin-review-card" key={report.id}>
              <div className="admin-review-card-head">
                <div>
                  <b>{report.review.product?.name || report.review.series?.name || 'Đánh giá sản phẩm'}</b>
                  <small>{report.reporter.username} báo cáo · {new Date(report.createdAt).toLocaleString('vi-VN')}</small>
                </div>
                <span className={`review-status review-status-${report.status.toLowerCase()}`}>
                  {reportStatusNames[report.status]}
                </span>
              </div>
              <div className="admin-reported-review">
                <Rating value={report.review.rating} />
                <p>{report.review.comment || 'Không có nhận xét.'}</p>
              </div>
              <p><b>Lý do báo cáo:</b> {report.reason}</p>
              {report.processedAt && (
                <small>Đã xử lý {new Date(report.processedAt).toLocaleString('vi-VN')} bởi {report.processedBy?.username || 'Admin'}</small>
              )}
              {report.status === 'PENDING' && (
                <div className="admin-review-actions">
                  <button
                    className="reject"
                    disabled={busyId === report.id}
                    onClick={() => runAction(
                      report.id,
                      () => reviewService.processReport(report.id, 'ACCEPTED'),
                      'Đã chấp nhận báo cáo và ẩn đánh giá.'
                    )}
                  >
                    Chấp nhận & ẩn đánh giá
                  </button>
                  <button
                    disabled={busyId === report.id}
                    onClick={() => runAction(
                      report.id,
                      () => reviewService.processReport(report.id, 'REJECTED'),
                      'Đã từ chối báo cáo.'
                    )}
                  >
                    Từ chối báo cáo
                  </button>
                </div>
              )}
              {report.status === 'ACCEPTED' && report.review.status === 'REJECTED' && (
                <div className="admin-review-actions">
                  <button
                    disabled={busyId === report.review.id}
                    onClick={() => runAction(
                      report.review.id,
                      () => reviewService.moderate(report.review.id, { status: 'APPROVED' }),
                      'Đã khôi phục đánh giá.'
                    )}
                  >
                    Khôi phục đánh giá
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="admin-empty">
          <b>Không có dữ liệu</b>
          <p>Không tìm thấy đánh giá hoặc báo cáo phù hợp.</p>
        </div>
      )}
      <PageControls
        page={page}
        totalPages={result?.totalPages || 0}
        onPageChange={setPage}
      />
    </section>
  );
}
