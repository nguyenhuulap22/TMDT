import { apiClient, toApiError } from './apiClient';

async function request(action) {
  try {
    return await action();
  } catch (error) {
    throw toApiError(error);
  }
}

export const paymentService = {
  getConfig: async () => {
    const response = await request(() => apiClient.get('/payments/config'));
    return response.data.bankTransfer;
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
