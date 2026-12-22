import { apiClient, toApiError } from './apiClient';

async function request(action) {
  try {
    return await action();
  } catch (error) {
    throw toApiError(error);
  }
}

export const paymentService = {
  listAdmin: async ({ status, method, q, page = 1, limit = 10 } = {}) => {
    const response = await request(() => apiClient.get('/payments/admin', {
      params: {
        ...(status ? { status } : {}),
        ...(method ? { method } : {}),
        ...(q ? { q } : {}),
        page,
        limit
      }
    }));
    return response.data;
  },
  getAdmin: async paymentId => {
    const response = await request(() => apiClient.get(`/payments/admin/${paymentId}`));
    return response.data.payment;
  },
  getConfig: async () => {
    const response = await request(() => apiClient.get('/payments/config'));
    return response.data;
  },
  initializeOnlinePayment: async orderId => {
    const response = await request(() => apiClient.post(`/payments/orders/${orderId}/online`));
    return response.data.payment;
  },
  retryOnlinePayment: async orderId => {
    const response = await request(() => apiClient.post(`/payments/orders/${orderId}/online/retry`));
    return response.data.payment;
  },
  confirmOnlinePayment: async orderId => {
    const response = await request(() => apiClient.post(`/payments/orders/${orderId}/online/confirm`));
    return response.data.payment;
  },
  listForOrder: async orderId => {
    const response = await request(() => apiClient.get(`/payments/orders/${orderId}`));
    return response.data.payments || [];
  },
  submitBankTransfer: async (orderId, data) => {
    const response = await request(() => apiClient.post(`/payments/orders/${orderId}/bank-transfer`, data));
    return response.data.payment;
  },
  reviewBankTransfer: async (paymentId, data) => {
    const response = await request(() => apiClient.post(`/payments/admin/${paymentId}/bank-transfer/review`, data));
    return response.data.payment;
  },
  collectCod: async (paymentId, receivedAmount) => {
    const response = await request(() => apiClient.post(`/payments/admin/${paymentId}/cod/collect`, { receivedAmount }));
    return response.data.payment;
  }
};
