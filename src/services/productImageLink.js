export async function ensureCatalogImageLinked(productId, url, catalogService) {
  const latest = await catalogService.getAdminCatalog(productId);
  const images = latest.data.images || [];
  const alreadyLinked = images.some(image => (
    (image.url || image.imageUrl) === url
  ));

  if (!alreadyLinked) {
    await catalogService.addCatalogImage(productId, url, images.length === 0);
  }

  const confirmed = await catalogService.getAdminCatalog(productId);
  const confirmedImages = confirmed.data.images || [];
  if (!confirmedImages.some(image => (image.url || image.imageUrl) === url)) {
    throw new Error('Chưa xác nhận được ảnh trong danh sách ProductImage. Hãy thử lưu lại.');
  }
  return confirmedImages;
}
