import { apiClient, toApiError } from './apiClient';

async function request(requestPromise) {
  try {
    const response = await requestPromise;
    return response.data;
  } catch (error) {
    throw toApiError(error);
  }
}

export const customerService = {
  listAdmin: params => request(apiClient.get('/users/admin/customers', { params })),
  getAdmin: id => request(apiClient.get(`/users/admin/customers/${encodeURIComponent(id)}`)),
  updateStatus: (id, status) => request(apiClient.patch(
    `/users/admin/customers/${encodeURIComponent(id)}/status`,
    { status }
  ))
};
