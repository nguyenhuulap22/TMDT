import { apiClient, toApiError } from './apiClient';

async function request(action) {
  try {
    return await action();
  } catch (error) {
    throw toApiError(error);
  }
}

export const shipmentService = {
  prepare: async (orderId, shipment) => {
    const response = await request(() => apiClient.post(`/shipments/admin/orders/${orderId}`, shipment));
    return response.data.shipment;
  },
  update: async (shipmentId, shipment) => {
    const response = await request(() => apiClient.patch(`/shipments/admin/${shipmentId}`, shipment));
    return response.data.shipment;
  },
  getForCustomer: async orderId => {
    const response = await request(() => apiClient.get(`/shipments/orders/${orderId}`));
    return response.data;
  },
  getForAdmin: async orderId => {
    const response = await request(() => apiClient.get(`/shipments/admin/orders/${orderId}`));
    return response.data.shipment;
  }
};
