import assert from 'node:assert/strict';
import test from 'node:test';
import { shipmentStatusLabel } from './shipmentStatus.js';

test('maps shipment states to clear customer-facing delivery labels', () => {
  assert.deepEqual(
    ['PENDING', 'PREPARING', 'SHIPPING', 'DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED']
      .map(shipmentStatusLabel),
    [
      'Chờ chuẩn bị vận đơn',
      'Đang chuẩn bị',
      'Đang giao',
      'Đã giao thành công',
      'Giao thất bại',
      'Đã hoàn về',
      'Đã hủy vận đơn'
    ]
  );
});
