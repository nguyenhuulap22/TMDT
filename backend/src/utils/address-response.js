export function toAddressResponse(address) {
  return {
    id: address.addressId.toString(),
    recipientName: address.recipientName,
    phone: address.phone,
    province: address.province,
    district: address.district,
    ward: address.ward,
    streetAddress: address.streetAddress,
    isDefault: address.isDefault,
    createdAt: address.createdAt.toISOString(),
    updatedAt: address.updatedAt.toISOString()
  };
}
