import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Flag, Star } from 'lucide-react';
import { authService } from '../../services/authService';
import { reviewService } from '../../services/reviewService';

const pageSize = 5;

function Stars({ value }) {
  return (
    <span className="review-stars" aria-label={`${value} trên 5 sao`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          size={15}
          fill={index < value ? '#e4b35f' : 'none'}
          color={index < value ? '#e4b35f' : '#cfc5d0'}
        />
      ))}
    </span>
  );
}

export default function ProductReviews({ productId, seriesId, onSummaryChange }) {
  const [result, setResult] = React.useState(null);
  const [page, setPage] = React.useState(1);
  const [sort, setSort] = React.useState('newest');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [reportId, setReportId] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [reportDetails, setReportDetails] = React.useState('');
  const [reportBusy, setReportBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [ownReviewIds, setOwnReviewIds] = React.useState(new Set());
  const [reportedReviewIds, setReportedReviewIds] = React.useState(new Set());
  const [ownReviewsLoaded, setOwnReviewsLoaded] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    if (!authService.hasBackendSession() || authService.getSession()?.role !== 'customer') {
      setOwnReviewIds(new Set());
      setOwnReviewsLoaded(true);
      return () => { active = false; };
    }

    setOwnReviewsLoaded(false);
    Promise.all([
      reviewService.listMineAll(),
      reviewService.listMineReports({ page: 1, limit: 100 })
    ]).then(([reviews, reports]) => {
      if (!active) return;
      setOwnReviewIds(new Set(reviews.map(review => review.id)));
      setReportedReviewIds(new Set((reports.reports || []).map(report => report.review.id)));
    }).catch(loadError => {
      if (active) setError(loadError.message || 'Không thể xác minh đánh giá của bạn.');
    }).finally(() => {
      if (active) setOwnReviewsLoaded(true);
    });
    return () => { active = false; };
  }, [productId, seriesId]);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const sortOptions = sort === 'newest'
      ? { sortBy: 'createdAt', sortOrder: 'desc' }
      : { sortBy: 'rating', sortOrder: sort === 'rating-asc' ? 'asc' : 'desc' };
    const loadReviews = seriesId
      ? reviewService.listBlindBox(seriesId, { page, limit: pageSize, ...sortOptions })
      : reviewService.listProduct(productId, { page, limit: pageSize, ...sortOptions });
    loadReviews.then(data => {
      if (!active) return;
      setResult(data);
      onSummaryChange?.(data.summary);
    }).catch(loadError => {
      if (active) setError(loadError.message || 'Không thể tải đánh giá.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [productId, seriesId, page, sort, onSummaryChange]);

  const submitReport = async event => {
    event.preventDefault();
    if (!reportId || !reason) return;
    setReportBusy(true);
    setError('');
    setMessage('');
    try {
      await reviewService.report({
        reviewId: reportId,
        reason,
        ...(reportDetails.trim() ? { details: reportDetails.trim() } : {})
      });
      setReportedReviewIds(current => new Set([...current, reportId]));
      setMessage('Đã gửi báo cáo để Admin xem xét.');
      setReportId('');
      setReason('');
      setReportDetails('');
    } catch (reportError) {
      setError(reportError.message || 'Không thể gửi báo cáo.');
    } finally {
      setReportBusy(false);
    }
  };

  const summary = result?.summary;
  return (
    <section className="product-reviews" aria-labelledby="product-reviews-title">
      <div className="product-reviews-heading">
        <div>
          <p>Trải nghiệm khách hàng</p>
          <h2 id="product-reviews-title">{seriesId ? 'Đánh giá bộ sưu tập' : 'Đánh giá sản phẩm'}</h2>
        </div>
        {authService.hasBackendSession() ? (
          <Link to="/account/reviews" className="review-write-link">Viết đánh giá</Link>
        ) : (
          <Link to="/login" className="review-write-link">Đăng nhập để đánh giá</Link>
        )}
      </div>

      {error && <p className="review-alert" role="alert">{error}</p>}
      {message && <p className="review-success" role="status">{message}</p>}

      <div className="review-summary">
        <div className="review-average">
          <strong>{summary ? Number(summary.averageRating).toFixed(1) : '—'}</strong>
          <Stars value={Math.round(summary?.averageRating || 0)} />
          <span>{summary?.count ?? '—'} đánh giá đã duyệt</span>
        </div>
        <div className="review-breakdown">
          {[5, 4, 3, 2, 1].map(rating => {
            const count = summary?.ratingCounts?.[rating] || 0;
            const percent = summary?.count ? (count / summary.count) * 100 : 0;
            return (
              <div key={rating}>
                <span>{rating} sao</span>
                <span className="review-meter"><i style={{ width: `${percent}%` }} /></span>
                <small>{count}</small>
              </div>
            );
          })}
        </div>
        <label className="review-sort">
          Sắp xếp
          <select value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}>
            <option value="newest">Mới nhất</option>
            <option value="rating-desc">Sao cao đến thấp</option>
            <option value="rating-asc">Sao thấp đến cao</option>
          </select>
        </label>
      </div>

      {loading ? (
        <p className="review-empty">Đang tải đánh giá...</p>
      ) : result?.reviews?.length ? (
        <>
          <div className="review-list">
            {result.reviews.map(review => (
              <article className="review-card" key={review.id}>
                <div className="review-card-head">
                  <Stars value={review.rating} />
                  <time dateTime={review.createdAt}>
                    {new Date(review.createdAt).toLocaleDateString('vi-VN')}
                  </time>
                </div>
                <p>{review.comment || 'Khách hàng chưa để lại nhận xét.'}</p>
                {authService.hasBackendSession()
                  && authService.getSession()?.role === 'customer'
                  && ownReviewsLoaded
                  && !ownReviewIds.has(review.id) && (
                  reportedReviewIds.has(review.id) ? (
                    <button className="review-report-trigger" type="button" disabled>
                      <Flag size={14} /> Đã gửi báo cáo
                    </button>
                  ) : (
                    <button
                      className="review-report-trigger"
                      type="button"
                      onClick={() => {
                        setReportId(reportId === review.id ? '' : review.id);
                        setReason('');
                        setReportDetails('');
                      }}
                    >
                      <Flag size={14} /> Báo cáo đánh giá
                    </button>
                  )
                )}
              </article>
            ))}
          </div>
          {reportId && (
            <div className="review-report-backdrop" role="presentation" onMouseDown={() => {
              if (!reportBusy) setReportId('');
            }}>
              <form
                className="review-report-form"
                onSubmit={submitReport}
                onMouseDown={event => event.stopPropagation()}
              >
                <h3>Báo cáo đánh giá</h3>
                <label>
                  Lý do
                  <select
                    value={reason}
                    required
                    onChange={event => setReason(event.target.value)}
                  >
                    <option value="">Chọn lý do</option>
                    <option value="Spam">Spam</option>
                    <option value="Quảng cáo">Quảng cáo</option>
                    <option value="Xúc phạm">Xúc phạm</option>
                    <option value="Thông tin sai lệch">Thông tin sai lệch</option>
                    <option value="Không liên quan đến sản phẩm">Không liên quan đến sản phẩm</option>
                    <option value="Vi phạm quyền riêng tư">Vi phạm quyền riêng tư</option>
                    <option value="Lý do khác">Lý do khác</option>
                  </select>
                </label>
                <label>
                  Mô tả bổ sung
                  <textarea
                    value={reportDetails}
                    maxLength={255}
                    rows={4}
                    placeholder="Mô tả ngắn gọn..."
                    onChange={event => setReportDetails(event.target.value)}
                  />
                </label>
                <div className="review-report-actions">
                  <button type="button" onClick={() => setReportId('')} disabled={reportBusy}>
                    Hủy
                  </button>
                  <button disabled={reportBusy || !reason}>
                    {reportBusy ? 'Đang gửi...' : 'Gửi báo cáo'}
                  </button>
                </div>
              </form>
            </div>
          )}
          {result.totalPages > 1 && (
            <div className="review-pagination">
              <button disabled={page <= 1} onClick={() => setPage(current => current - 1)} aria-label="Trang trước">
                <ChevronLeft size={17} />
              </button>
              <span>Trang {page} / {result.totalPages}</span>
              <button disabled={page >= result.totalPages} onClick={() => setPage(current => current + 1)} aria-label="Trang sau">
                <ChevronRight size={17} />
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="review-empty">Chưa có đánh giá được duyệt cho sản phẩm này.</p>
      )}
    </section>
  );
}
