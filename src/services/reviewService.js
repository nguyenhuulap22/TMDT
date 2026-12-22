import { apiClient, toApiError } from './apiClient';

async function request(action) {
  try {
    const response = await action();
    return response.data;
  } catch (error) {
    throw toApiError(error);
  }
}

export const reviewService = {
  listProduct: (productId, params = {}) => request(() => (
    apiClient.get(`/reviews/products/${encodeURIComponent(productId)}`, { params })
  )),
  listBlindBox: (seriesId, params = {}) => request(() => (
    apiClient.get(`/reviews/blind-boxes/${encodeURIComponent(seriesId)}`, { params })
  )),
  listMine: (params = {}) => request(() => apiClient.get('/reviews/mine', { params })),
  listMineAll: async () => {
    const firstPage = await request(() => apiClient.get('/reviews/mine', {
      params: { page: 1, limit: 100 }
    }));
    const remainingPages = await Promise.all(Array.from(
      { length: Math.max(0, firstPage.totalPages - 1) },
      (_, index) => request(() => apiClient.get('/reviews/mine', {
        params: { page: index + 2, limit: 100 }
      }))
    ));
    return [firstPage, ...remainingPages].flatMap(result => result.reviews || []);
  },
  create: payload => request(() => apiClient.post('/reviews', payload)),
  update: (id, payload) => request(() => (
    apiClient.patch(`/reviews/mine/${encodeURIComponent(id)}`, payload)
  )),
  deleteMine: id => request(() => (
    apiClient.delete(`/reviews/mine/${encodeURIComponent(id)}`)
  )),
  report: payload => request(() => apiClient.post('/review-reports', payload)),
  listMineReports: (params = {}) => request(() => (
    apiClient.get('/review-reports/mine', { params })
  )),
  listAdmin: (params = {}) => request(() => apiClient.get('/reviews/admin', { params })),
  moderate: (id, payload) => request(() => (
    apiClient.patch(`/reviews/admin/${encodeURIComponent(id)}/status`, payload)
  )),
  listAdminReports: (params = {}) => request(() => (
    apiClient.get('/review-reports/admin', { params })
  )),
  processReport: (id, status) => request(() => (
    apiClient.patch(`/review-reports/admin/${encodeURIComponent(id)}/status`, { status })
  )),
  listEligibleOrderItems: async () => {
    const response = await request(() => apiClient.get('/reviews/eligible-order-items'));
    return response.items || [];
  }
};
