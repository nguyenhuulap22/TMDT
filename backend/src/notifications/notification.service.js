export async function createNotification(transaction, notification) {
  return transaction.notification.create({
    data: {
      ...notification,
      isRead: false,
      createdAt: notification.createdAt ?? new Date()
    }
  });
}

const statusLabels = {
  PENDING: 'đang chờ xử lý',
  CONFIRMED: 'đã được xác nhận',
  PROCESSING: 'đang được xử lý',
  PREPARING: 'đang được chuẩn bị',
  SHIPPING: 'đang được giao',
  DELIVERED: 'đã giao thành công',
  FAILED: 'gặp sự cố',
  CANCELLED: 'đã bị hủy',
  RETURNED: 'đã được hoàn trả',
  PAID: 'đã thanh toán',
  UNPAID: 'chưa được thanh toán'
};

export async function createStatusNotification(transaction, {
  userId,
  notificationType,
  referenceType,
  referenceId,
  title,
  subject,
  status,
  createdAt
}) {
  const label = statusLabels[status] ?? status;
  return createNotification(transaction, {
    userId,
    notificationType,
    title,
    message: `${subject} ${label}.`,
    referenceType,
    referenceId,
    createdAt
  });
}
