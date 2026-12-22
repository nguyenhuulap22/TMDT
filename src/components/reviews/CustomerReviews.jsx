import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Star, Trash2 } from 'lucide-react';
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
  const location = useLocation();
  const navigate = useNavigate();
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
  const [tab, setTab] = React.useState('pending');
  const [deletingId, setDeletingId] = React.useState('');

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
      const requestedOrderItemId = location.state?.orderItemId;
      if (requestedOrderItemId
        && orderItems.some(item => item.id === String(requestedOrderItemId))) {
        setSelectedItem(String(requestedOrderItemId));
        setTab('pending');
        navigate(location.pathname, { replace: true, state: null });
      }
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải đánh giá của bạn.');
    } finally {
      setLoading(false);
    }
  }, [page, location.pathname, location.state, navigate]);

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
        setTab('reviewed');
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

  const deleteReview = async reviewId => {
    if (deletingId) return;
    setDeletingId(reviewId);
    setError('');
    setMessage('');
    try {
      await reviewService.deleteMine(reviewId);
      setMessage('Đã xóa đánh giá.');
      await load();
    } catch (deleteError) {
      setError(deleteError.message || 'Không thể xóa đánh giá.');
    } finally {
      setDeletingId('');
    }
  };

  return (
    <section className="customer-reviews">
      <div className="account-page-head">
        <p>Tài khoản</p>
        <h1>Đánh giá của tôi</h1>
      </div>

      {message && <p className="account-message" role="status">{message}</p>}
      {error && <p className="account-message account-error" role="alert">{error}</p>}

      <div className="customer-review-tabs">
        <button type="button" className={tab === 'pending' ? 'active' : ''} onClick={() => setTab('pending')}>
          Chờ đánh giá <span>{availableItems.length}</span>
        </button>
        <button type="button" className={tab === 'reviewed' ? 'active' : ''} onClick={() => setTab('reviewed')}>
          Đã đánh giá <span>{total}</span>
        </button>
      </div>

      {tab === 'pending' ? (
        <div className="customer-review-pending-list">
          {loading ? (
            <div className="account-empty">Đang tải sản phẩm...</div>
          ) : availableItems.length ? availableItems.map(item => (
            <article className="customer-review-item" key={item.id}>
              {item.imageUrl
                ? <img src={item.imageUrl} alt={item.name} />
                : <span className="customer-review-item-placeholder">✿</span>}
              <div>
                <b>{item.name}</b>
                <small>Ngày nhận: {item.deliveredAt ? new Date(item.deliveredAt).toLocaleDateString('vi-VN') : 'Đã giao hàng'}</small>
              </div>
              <button type="button" onClick={() => {
                setTab('pending');
                setSelectedItem(item.id);
                setEditingId('');
                setDraft({ rating: 5, comment: '' });
              }}>Đánh giá</button>
            </article>
          )) : (
            <div className="account-empty">Không có sản phẩm chờ đánh giá.</div>
          )}
          {!editingId && selectedItem && (
            <form className="account-card customer-review-form" onSubmit={submit}>
              <h2>Viết đánh giá</h2>
              <p className="customer-review-product">
                {availableItems.find(item => item.id === selectedItem)?.name || 'Sản phẩm đã nhận'}
              </p>
              <div className="review-rating-label">
                {[['1', 'Rất không hài lòng'], ['2', 'Không hài lòng'], ['3', 'Bình thường'], ['4', 'Hài lòng'], ['5', 'Rất hài lòng']].map(([value, label]) => (
                  <span key={value} className={draft.rating === Number(value) ? 'active' : ''}>{value} sao · {label}</span>
                ))}
              </div>
              <RatingInput value={draft.rating} onChange={rating => setDraft(current => ({ ...current, rating }))} />
              <label>
                Nhận xét
                <textarea value={draft.comment} maxLength={10000} rows={4} placeholder="Chia sẻ trải nghiệm của bạn" onChange={event => setDraft(current => ({ ...current, comment: event.target.value }))} />
              </label>
              <div className="customer-review-actions">
                <button type="button" onClick={resetDraft}>Hủy</button>
                <button disabled={saving}>{saving ? 'Đang gửi...' : 'Gửi đánh giá'}</button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <div className="customer-review-list">
          {editingId && (
            <form className="account-card customer-review-form" onSubmit={submit}>
              <h2>Chỉnh sửa đánh giá</h2>
              <p className="customer-review-product">
                {(() => {
                  const review = reviews.find(item => item.id === editingId);
                  return review?.product?.name || review?.series?.name || review?.orderItem.name;
                })()}
              </p>
              <RatingInput value={draft.rating} onChange={rating => setDraft(current => ({ ...current, rating }))} />
              <label>
                Nhận xét
                <textarea value={draft.comment} maxLength={10000} rows={4} onChange={event => setDraft(current => ({ ...current, comment: event.target.value }))} />
              </label>
              <div className="customer-review-actions">
                <button type="button" onClick={resetDraft}>Hủy sửa</button>
                <button disabled={saving}>{saving ? 'Đang lưu...' : 'Gửi lại để duyệt'}</button>
              </div>
            </form>
          )}
          {loading ? (
            <div className="account-empty">Đang tải đánh giá...</div>
          ) : reviews.length ? reviews.map(review => (
            <article className="customer-review-card" key={review.id}>
              <div className="customer-review-card-head">
                <div>
                  {review.product?.slug ? (
                    <Link to={`/product/${encodeURIComponent(review.product.slug)}`}>{review.product.name}</Link>
                  ) : review.series ? (
                    <Link to={`/blind-box/${encodeURIComponent(review.series.id)}`}>{review.series.name}</Link>
                  ) : <b>{review.orderItem.name}</b>}
                  <small>{review.status === 'APPROVED' ? 'Đã mua hàng' : 'Đánh giá của đơn đã giao'} · {review.orderItem.name}</small>
                </div>
                <span className={`review-status review-status-${review.status.toLowerCase()}`}>{statusNames[review.status]}</span>
              </div>
              <RatingInput value={review.rating} readOnly onChange={() => {}} />
              <p>{review.comment || 'Chưa có nhận xét.'}</p>
              {review.status === 'REJECTED' && review.moderationReason && (
                <p className="review-rejection-reason">Lý do từ chối: {review.moderationReason}</p>
              )}
              <div className="customer-review-card-foot">
                <time>{new Date(review.updatedAt).toLocaleDateString('vi-VN')}</time>
                <div>
                  {review.status !== 'APPROVED' && <button onClick={() => beginEdit(review)}>Chỉnh sửa</button>}
                  <button
                    type="button"
                    className="customer-review-delete"
                    disabled={deletingId === review.id}
                    onClick={() => deleteReview(review.id)}
                    aria-label="Xóa đánh giá"
                  >
                    <Trash2 size={15} /> {deletingId === review.id ? 'Đang xóa...' : 'Xóa'}
                  </button>
                </div>
              </div>
            </article>
          )) : (
            <div className="account-empty">Chưa gửi đánh giá nào.</div>
          )}
        </div>
      )}
    </section>
  );
}
