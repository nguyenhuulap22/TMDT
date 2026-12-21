import { apiClient, toApiError } from './apiClient';

async function request(action) {
  try {
    const response = await action();
    return response.data;
  } catch (error) {
    throw toApiError(error);
  }
}

export const dashboardService = {
  getOverview: () => request(() => apiClient.get('/dashboard/overview')),
  getTrends: ({ groupBy = 'day', periods } = {}) => request(() => (
    apiClient.get('/dashboard/trends', {
      params: { groupBy, ...(periods === undefined ? {} : { periods }) }
    })
  ))
};
