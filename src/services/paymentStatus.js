const labels = {
  UNPAID: 'Chưa thanh toán',
  PENDING: 'Chờ xác nhận thanh toán',
  PAID: 'Đã thanh toán',
  FAILED: 'Thanh toán thất bại',
  REFUNDED: 'Đã hoàn tiền',
  CANCELLED: 'Đã hủy thanh toán'
};

export function paymentStatusLabel(status) {
  return labels[status] || 'Chưa thanh toán';
}
