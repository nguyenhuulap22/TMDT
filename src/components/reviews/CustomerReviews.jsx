import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { authService } from '../../services/authService';
import { reviewService } from '../../services/reviewService';

const pageSize = 8;
const statusNames = {
  PENDING: 'Đang chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối'
};

function RatingInput({ value, onChange, readOnly = false }) {
  return (
    <div className="review-rating-input" role="group" aria-label="Chọn số sao">
      {[1, 2, 3, 4, 5].map(rating => (
        <button
          key={rating}
          type="button"
          aria-label={`${rating} sao`}
          aria-pressed={value === rating}
          disabled={readOnly}
          onClick={() => onChange(rating)}
        >
          <Star size={20} fill={rating <= value ? '#e4b35f' : 'none'} color="#e4b35f" />
        </button>
      ))}
    </div>
  );
}

export default function CustomerReviews() {
  const [reviews, setReviews] = React.useState([]);
  const [eligibleItems, setEligibleItems] = React.useState([]);
  const [allReviewedItems, setAllReviewedItems] = React.useState([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [selectedItem, setSelectedItem] = React.useState('');
  const [draft, setDraft] = React.useState({ rating: 5, comment: '' });
  const [editingId, setEditingId] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');
  const [message, setMessage] = React.useState('');

  const load = React.useCallback(async () => {
    if (!authService.hasBackendSession()) {
      setLoading(false);
      setError('Đánh giá cần tài khoản đã đăng nhập với Backend.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [reviewResult, orderItems, allReviews] = await Promise.all([
        reviewService.listMine({ page, limit: pageSize }),
        reviewService.listEligibleOrderItems(),
        reviewService.listMineAll()
      ]);
      setReviews(reviewResult.reviews || []);
      setTotal(reviewResult.total || 0);
      setTotalPages(reviewResult.totalPages || 0);
      setEligibleItems(orderItems);
      setAllReviewedItems(allReviews.map(review => review.orderItem.id));
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải đánh giá của bạn.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  React.useEffect(() => { load(); }, [load]);

  const reviewedOrderItems = new Set(allReviewedItems);
  const availableItems = eligibleItems.filter(item => !reviewedOrderItems.has(item.id));

  const resetDraft = () => {
    setEditingId('');
    setSelectedItem('');
    setDraft({ rating: 5, comment: '' });
  };

  const submit = async event => {
    event.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const payload = {
        rating: draft.rating,
        comment: draft.comment.trim() || null
      };
      if (editingId) {
        await reviewService.update(editingId, payload);
        setMessage('Đã gửi lại đánh giá để Admin kiểm duyệt.');
      } else {
        await reviewService.create({ ...payload, orderItemId: selectedItem });
        setMessage('Đã gửi đánh giá. Nội dung sẽ hiển thị sau khi được duyệt.');
      }
      resetDraft();
      await load();
    } catch (saveError) {
      setError(saveError.message || 'Không thể lưu đánh giá.');
    } finally {
      setSaving(false);
    }
  };

  const beginEdit = review => {
    setEditingId(review.id);
    setSelectedItem(review.orderItem.id);
    setDraft({ rating: review.rating, comment: review.comment || '' });
    setMessage('');
    setError('');
  };

  return (
    <section className="customer-reviews">
      <div className="account-page-head">
        <p>Tài khoản</p>
        <h1>Đánh giá của tôi</h1>
        <span>Chỉ sản phẩm trong đơn đã giao mới đủ điều kiện đánh giá.</span>
      </div>

      {message && <p className="account-message" role="status">{message}</p>}
      {error && <p className="account-message account-error" role="alert">{error}</p>}

      {authService.hasBackendSession() && (
        <form className="account-card customer-review-form" onSubmit={submit}>
          <h2>{editingId ? 'Chỉnh sửa đánh giá' : 'Viết đánh giá'}</h2>
          {!editingId && (
            <label>
              Sản phẩm đã nhận
              <select
                required
                value={selectedItem}
                onChange={event => setSelectedItem(event.target.value)}
              >
                <option value="">Chọn sản phẩm trong đơn đã giao</option>
                {availableItems.map(item => (
                  <option value={item.id} key={item.id}>
                    {item.name} · {item.orderCode}
                  </option>
                ))}
              </select>
            </label>
          )}
          {editingId && (
            <p className="customer-review-product">
              {reviews.find(review => review.id === editingId)?.product.name}
            </p>
          )}
          <label>Đánh giá của bạn</label>
          <RatingInput
            value={draft.rating}
            onChange={rating => setDraft(current => ({ ...current, rating }))}
          />
          <label>
            Nhận xét
            <textarea
              value={draft.comment}
              maxLength={10000}
              rows={4}
              placeholder="Chia sẻ trải nghiệm của bạn"
              onChange={event => setDraft(current => ({ ...current, comment: event.target.value }))}
            />
          </label>
          <p className="review-form-note">Ảnh minh họa chưa hỗ trợ cho tài khoản khách hàng.</p>
          <div className="customer-review-actions">
            {editingId && <button type="button" onClick={resetDraft}>Hủy sửa</button>}
            <button disabled={saving || (!editingId && !selectedItem)}>
              {saving ? 'Đang gửi...' : editingId ? 'Gửi lại để duyệt' : 'Gửi đánh giá'}
            </button>
          </div>
        </form>
      )}

      <div className="customer-review-list">
        <div className="customer-review-list-head">
          <h2>Đánh giá đã gửi</h2>
          <span>{total} đánh giá</span>
        </div>
        {loading ? (
          <div className="account-empty">Đang tải đánh giá...</div>
        ) : reviews.length ? (
          <>
            {reviews.map(review => (
              <article className="customer-review-card" key={review.id}>
                <div className="customer-review-card-head">
                  <div>
                    <Link to={`/product/${encodeURIComponent(review.product.slug)}`}>{review.product.name}</Link>
                    <small>Đơn hàng: {review.orderItem.name}</small>
                  </div>
                  <span className={`review-status review-status-${review.status.toLowerCase()}`}>
                    {statusNames[review.status] || review.status}
                  </span>
                </div>
                <RatingInput value={review.rating} readOnly onChange={() => {}} />
                <p>{review.comment || 'Chưa có nhận xét.'}</p>
                {review.status === 'REJECTED' && review.moderationReason && (
                  <p className="review-rejection-reason">
                    Lý do từ chối: {review.moderationReason}
                  </p>
                )}
                <div className="customer-review-card-foot">
                  <time>{new Date(review.updatedAt).toLocaleDateString('vi-VN')}</time>
                  {review.status !== 'APPROVED' && (
                    <button onClick={() => beginEdit(review)}>
                      {review.status === 'REJECTED' ? 'Chỉnh sửa và gửi lại' : 'Chỉnh sửa'}
                    </button>
                  )}
                </div>
              </article>
            ))}
            {totalPages > 1 && (
              <div className="review-pagination">
                <button disabled={page <= 1} onClick={() => setPage(current => current - 1)} aria-label="Trang trước">
                  <ChevronLeft size={17} />
                </button>
                <span>Trang {page} / {totalPages}</span>
                <button disabled={page >= totalPages} onClick={() => setPage(current => current + 1)} aria-label="Trang sau">
                  <ChevronRight size={17} />
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="account-empty">
            {eligibleItems.length
              ? 'Bạn chưa gửi đánh giá nào.'
              : 'Chưa có sản phẩm đủ điều kiện đánh giá.'}
          </div>
        )}
      </div>
    </section>
  );
}
