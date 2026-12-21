import assert from 'node:assert/strict';
import test from 'node:test';
import { paymentStatusLabel } from './paymentStatus.js';

test('maps each backend payment state to a distinct customer-facing label', () => {
  assert.deepEqual(
    ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED', 'CANCELLED'].map(paymentStatusLabel),
    [
      'Chưa thanh toán',
      'Chờ xác nhận thanh toán',
      'Đã thanh toán',
      'Thanh toán thất bại',
      'Đã hoàn tiền',
      'Đã hủy thanh toán'
    ]
  );
});
