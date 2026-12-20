import { apiClient, toApiError } from './apiClient';

export const shipmentService = {
  prepare: async (orderId, shipment) => {
    try {
      const response = await apiClient.post(`/shipments/admin/orders/${orderId}`, shipment);
      return response.data.shipment;
    } catch (error) {
      throw toApiError(error);
    }
  }
};
