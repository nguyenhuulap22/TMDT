const labels = {
  PENDING: 'Chờ chuẩn bị vận đơn',
  PREPARING: 'Đang chuẩn bị',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao thành công',
  FAILED: 'Giao thất bại',
  RETURNED: 'Đã hoàn về',
  CANCELLED: 'Đã hủy vận đơn'
};

export function shipmentStatusLabel(status) {
  return labels[status] || status || 'Chưa có cập nhật';
}
