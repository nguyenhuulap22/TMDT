import { apiClient, toApiError } from './apiClient';

const addressKey = address => [
  address.recipientName,
  address.phone,
  address.province,
  address.district || '',
  address.ward,
  address.streetAddress
].map(value => String(value || '').trim().toLowerCase()).join('|');

export const addressService = {
  listBackend: async () => {
    try {
      const response = await apiClient.get('/addresses');
      return response.data.addresses || [];
    } catch (error) {
      throw toApiError(error);
    }
  },
  createBackend: async address => {
    try {
      const response = await apiClient.post('/addresses', address);
      return response.data.address;
    } catch (error) {
      throw toApiError(error);
    }
  },
  updateBackend: async (id, changes) => {
    try {
      const response = await apiClient.patch(`/addresses/${encodeURIComponent(id)}`, changes);
      return response.data.address;
    } catch (error) {
      throw toApiError(error);
    }
  },
  deleteBackend: async id => {
    try {
      return await apiClient.delete(`/addresses/${encodeURIComponent(id)}`);
    } catch (error) {
      throw toApiError(error);
    }
  },
  setDefaultBackend: async id => {
    try {
      const response = await apiClient.patch(`/addresses/${encodeURIComponent(id)}/default`);
      return response.data.address;
    } catch (error) {
      throw toApiError(error);
    }
  },
  getOrCreateCheckoutAddress: async (form, selectedAddressId) => {
    const candidate = {
      recipientName: form.name.trim(),
      phone: form.phone.trim(),
      province: form.city.trim(),
      district: form.district.trim() || null,
      ward: form.ward.trim(),
      streetAddress: form.address.trim()
    };

    try {
      const addresses = await addressService.listBackend();
      if (selectedAddressId) {
        const selected = addresses.find(address => String(address.id) === String(selectedAddressId));
        if (!selected) throw new Error('Địa chỉ đã chọn không còn tồn tại. Hãy tải lại hoặc chọn địa chỉ khác.');
        return String(selected.id);
      }
      const existing = addresses.find(address => addressKey(address) === addressKey(candidate));
      if (existing) return String(existing.id);
      const address = await addressService.createBackend(candidate);
      return String(address.id);
    } catch (error) {
      throw toApiError(error);
    }
  }
};
