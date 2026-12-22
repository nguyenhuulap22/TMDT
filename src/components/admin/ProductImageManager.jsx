import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ImagePlus,
  Star,
  Trash2,
  Upload
} from 'lucide-react';
import { productService } from '../../services/productService';
import { ensureCatalogImageLinked } from '../../services/productImageLink';
import { getProductImageFileError } from '../../services/productImageValidation';
import {
  createImageAssetId,
  uploadImageIfNeeded
} from '../../services/imageUpload';
import SafeImage from '../SafeImage';

function imageUrl(image) {
  return image.url || image.imageUrl || '';
}

function imageId(image) {
  return String(image.id ?? image.imageId ?? '');
}

const ProductImageManager = React.forwardRef(function ProductImageManager({
  productId,
  images = [],
  onImagesChange,
  onPendingCountChange,
  onUnlinkedUploadCountChange,
  onBusyChange
}, ref) {
  const [pendingImages, setPendingImages] = React.useState([]);
  const [busyUploadId, setBusyUploadId] = React.useState('');
  const [batchBusy, setBatchBusy] = React.useState(false);
  const [busyImageId, setBusyImageId] = React.useState('');
  const [loadingImages, setLoadingImages] = React.useState(Boolean(productId));
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const inputRef = React.useRef(null);
  const pendingRef = React.useRef(pendingImages);
  const onImagesChangeRef = React.useRef(onImagesChange);
  const uploadLocksRef = React.useRef(new Set());
  const actionLockRef = React.useRef(false);
  const batchLockRef = React.useRef(false);

  const reportPendingCounts = () => {
    onPendingCountChange?.(pendingRef.current.length);
    onUnlinkedUploadCountChange?.(
      pendingRef.current.filter(image => Boolean(image.uploadedUrl)).length
    );
  };

  React.useEffect(() => {
    pendingRef.current = pendingImages;
    reportPendingCounts();
  }, [pendingImages, onPendingCountChange, onUnlinkedUploadCountChange]);

  React.useEffect(() => {
    onBusyChange?.(Boolean(busyUploadId || batchBusy || busyImageId));
  }, [busyUploadId, batchBusy, busyImageId, onBusyChange]);

  React.useEffect(() => {
    onImagesChangeRef.current = onImagesChange;
  }, [onImagesChange]);

  React.useEffect(() => () => {
    pendingRef.current.forEach(image => URL.revokeObjectURL(image.previewUrl));
  }, []);

  const refreshImages = React.useCallback(async () => {
    if (!productId) return [];
    const result = await productService.getAdminCatalog(productId);
    const currentImages = result.data.images || [];
    onImagesChangeRef.current?.(currentImages);
    return currentImages;
  }, [productId]);

  React.useEffect(() => {
    let active = true;
    if (!productId) {
      setLoadingImages(false);
      return () => { active = false; };
    }

    setLoadingImages(true);
    setError('');
    productService.getAdminCatalog(productId)
      .then(result => {
        if (active) onImagesChangeRef.current?.(result.data.images || []);
      })
      .catch(loadError => {
        if (active) setError(loadError.message || 'Không thể tải ảnh sản phẩm từ Backend.');
      })
      .finally(() => {
        if (active) setLoadingImages(false);
      });

    return () => { active = false; };
  }, [productId]);

  const chooseImages = event => {
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    const accepted = [];
    const rejected = [];

    files.forEach(file => {
      const validationError = getProductImageFileError(file);
      if (validationError) {
        rejected.push(`${file.name}: ${validationError}`);
        return;
      }

      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        assetId: createImageAssetId(),
        uploadedUrl: '',
        status: 'ready',
        error: ''
      });
    });

    if (accepted.length) {
      pendingRef.current = [...pendingRef.current, ...accepted];
      setPendingImages(pendingRef.current);
      reportPendingCounts();
    }
    setError(rejected.join(' '));
    setNotice('');
  };

  const removePendingImage = id => {
    const image = pendingRef.current.find(item => item.id === id);
    if (!image || image.uploadedUrl) return;
    URL.revokeObjectURL(image.previewUrl);
    pendingRef.current = pendingRef.current.filter(item => item.id !== id);
    setPendingImages(pendingRef.current);
    reportPendingCounts();
  };

  const updatePendingImage = (id, changes) => {
    pendingRef.current = pendingRef.current.map(image => (
      image.id === id ? { ...image, ...changes } : image
    ));
    setPendingImages(pendingRef.current);
    reportPendingCounts();
  };

  const uploadPendingImage = async (image, inBatch = false, targetProductId = productId) => {
    if (!targetProductId) {
      setError('Trước tiên hãy lưu sản phẩm để ảnh được gắn đúng Product.');
      return false;
    }
    if (uploadLocksRef.current.has(image.id)) return false;

    uploadLocksRef.current.add(image.id);
    setBusyUploadId(image.id);
    if (!inBatch) onBusyChange?.(true);
    setError('');
    setNotice('');
    let uploadedAsset = image.uploadedAsset;
    let uploadedUrl = image.uploadedUrl;

    try {
      if (!uploadedAsset || uploadedAsset.secure_url !== uploadedUrl) {
        updatePendingImage(image.id, { status: 'uploading', error: '' });
        uploadedAsset = await uploadImageIfNeeded({
          file: image.file,
          folder: 'products',
          asset: uploadedAsset,
          currentUrl: uploadedUrl,
          assetId: image.assetId,
          uploader: productService.uploadCatalogImage
        });
        uploadedUrl = uploadedAsset.secure_url;
        updatePendingImage(image.id, {
          uploadedAsset,
          uploadedUrl,
          status: 'uploaded',
          error: ''
        });
      }

      updatePendingImage(image.id, { status: 'saving', error: '' });
      const confirmedImages = await ensureCatalogImageLinked(
        targetProductId,
        uploadedUrl,
        productService
      );

      onImagesChangeRef.current?.(confirmedImages);
      pendingRef.current = pendingRef.current.filter(item => item.id !== image.id);
      setPendingImages(pendingRef.current);
      reportPendingCounts();
      URL.revokeObjectURL(image.previewUrl);
      setNotice(`Đã lưu ảnh ${image.file.name} vào sản phẩm.`);
      return true;
    } catch (uploadError) {
      updatePendingImage(image.id, {
        uploadedAsset,
        uploadedUrl,
        status: uploadedUrl ? 'uploaded' : 'error',
        error: uploadError.message || 'Không thể lưu ảnh sản phẩm.'
      });
      return false;
    } finally {
      uploadLocksRef.current.delete(image.id);
      setBusyUploadId('');
      if (!inBatch) onBusyChange?.(false);
    }
  };

  const uploadAll = async targetProductId => {
    const targetId = targetProductId || productId;
    if (!targetId) {
      setError('Trước tiên hãy lưu sản phẩm để ảnh được gắn đúng Product.');
      return false;
    }
    if (batchLockRef.current || busyImageId) return false;
    batchLockRef.current = true;
    setBatchBusy(true);
    onBusyChange?.(true);
    let allImagesSaved = true;
    try {
      for (const image of [...pendingRef.current]) {
        if (!await uploadPendingImage(image, true, targetId)) allImagesSaved = false;
      }
      return allImagesSaved;
    } finally {
      batchLockRef.current = false;
      setBatchBusy(false);
      onBusyChange?.(false);
    }
  };

  React.useImperativeHandle(ref, () => ({
    uploadPendingImages: uploadAll
  }), [uploadAll]);

  const runImageAction = async (id, operation, successMessage) => {
    if (!productId || busyImageId || actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyImageId(id);
    onBusyChange?.(true);
    setError('');
    setNotice('');
    try {
      await operation();
      await refreshImages();
      setNotice(successMessage);
    } catch (actionError) {
      setError(actionError.message || 'Không thể cập nhật ảnh sản phẩm.');
    } finally {
      actionLockRef.current = false;
      setBusyImageId('');
      onBusyChange?.(false);
    }
  };

  const setPrimary = image => runImageAction(
    imageId(image),
    () => productService.updateCatalogImage(productId, imageId(image), { isPrimary: true }),
    'Đã cập nhật ảnh đại diện.'
  );

  const moveImage = (imageIndex, direction) => {
    const orderedImages = [...images].sort(
      (left, right) => Number(left.displayOrder || 0) - Number(right.displayOrder || 0)
    );
    const targetIndex = imageIndex + direction;
    if (targetIndex < 0 || targetIndex >= orderedImages.length) return;
    [orderedImages[imageIndex], orderedImages[targetIndex]] = [
      orderedImages[targetIndex],
      orderedImages[imageIndex]
    ];
    runImageAction(
      'order',
      () => productService.reorderCatalogImages(
        productId,
        orderedImages.map(imageId)
      ),
      'Đã cập nhật thứ tự ảnh.'
    );
  };

  const deleteImage = image => {
    if (!window.confirm('Xóa ảnh này khỏi sản phẩm?')) return;
    runImageAction(
      imageId(image),
      () => productService.removeCatalogImage(productId, imageId(image)),
      'Đã xóa ảnh khỏi sản phẩm.'
    );
  };

  const orderedImages = [...images].sort(
    (left, right) => Number(left.displayOrder || 0) - Number(right.displayOrder || 0)
  );
  const isBusy = Boolean(busyUploadId || batchBusy || busyImageId);

  return (
    <section className="category-form-wide rounded-xl border border-[#eadfe7] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <b className="text-sm">Hình ảnh sản phẩm</b>
          <p className="text-xs text-[#806a8c] mt-1">
            JPG, JPEG, PNG hoặc WebP · tối đa 5 MB mỗi ảnh
          </p>
        </div>
        <button
          type="button"
          className="category-upload-button"
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus size={15} /> Chọn ảnh
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={chooseImages}
          className="sr-only"
        />
      </div>

      {!productId && (
        <p className="mt-2 text-xs text-[#806a8c]">
          Lưu sản phẩm trước khi upload để ảnh được gắn đúng Product.
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-[#b42318]">{error}</p>}
      {notice && <p role="status" className="mt-3 text-sm text-[#24724a]">{notice}</p>}

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {loadingImages && (
          <p className="col-span-full py-3 text-center text-sm text-[#806a8c]">
            Đang tải danh sách ảnh...
          </p>
        )}
        {!loadingImages && !orderedImages.length && (
          <p className="col-span-full py-3 text-sm text-[#806a8c]">
            Sản phẩm chưa có ảnh đã lưu.
          </p>
        )}
        {orderedImages.map((image, index) => (
          <article
            key={imageId(image)}
            className="overflow-hidden rounded-xl border border-[#eadfe7] bg-white"
          >
            <div className="aspect-square bg-[#faf6f8]">
              <SafeImage
                src={imageUrl(image)}
                alt={`Ảnh sản phẩm ${index + 1}`}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="space-y-2 p-2">
              {image.isPrimary ? (
                <span className="flex items-center gap-1 text-xs font-semibold text-[#9b5b7d]">
                  <Check size={14} /> Ảnh đại diện
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setPrimary(image)}
                  className="flex items-center gap-1 text-xs text-[#5f5266] disabled:opacity-50"
                >
                  <Star size={14} /> Đặt làm ảnh đại diện
                </button>
              )}
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-[#806a8c]">Thứ tự {index + 1}</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    title="Chuyển lên"
                    aria-label="Chuyển ảnh lên"
                    disabled={isBusy || index === 0}
                    onClick={() => moveImage(index, -1)}
                    className="rounded border p-1 disabled:opacity-40"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    title="Chuyển xuống"
                    aria-label="Chuyển ảnh xuống"
                    disabled={isBusy || index === orderedImages.length - 1}
                    onClick={() => moveImage(index, 1)}
                    className="rounded border p-1 disabled:opacity-40"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    title="Xóa khỏi sản phẩm"
                    aria-label="Xóa ảnh"
                    disabled={isBusy}
                    onClick={() => deleteImage(image)}
                    className="rounded border p-1 text-[#b42318] disabled:opacity-40"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          </article>
        ))}

        {pendingImages.map(image => (
          <article
            key={image.id}
            className="overflow-hidden rounded-xl border border-dashed border-[#bd9ab0] bg-[#fffafd]"
          >
            <div className="aspect-square bg-[#faf6f8]">
              <SafeImage
                src={image.previewUrl}
                alt={`Xem trước ${image.file.name}`}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="space-y-2 p-2">
              <p className="truncate text-xs font-medium" title={image.file.name}>
                {image.file.name}
              </p>
              <p role={image.error ? 'alert' : 'status'} className={`min-h-8 text-[11px] ${
                image.error ? 'text-[#b42318]' : 'text-[#806a8c]'
              }`}>
                {image.error || ({
                  ready: 'Chờ upload',
                  uploading: 'Đang upload lên Cloudinary...',
                  uploaded: 'Đã upload; chờ lưu ProductImage',
                  saving: 'Đang xác nhận với Backend...'
                }[image.status] || '')}
              </p>
              <div className="flex items-center justify-between gap-2">
                {!image.uploadedUrl && (
                  <button
                    type="button"
                    disabled={isBusy || !productId}
                    onClick={() => uploadPendingImage(image)}
                    className="flex items-center gap-1 text-xs text-[#5f5266] disabled:opacity-50"
                  >
                    <Upload size={13} /> Thử upload
                  </button>
                )}
                {image.uploadedUrl && (
                  <button
                    type="button"
                    disabled={isBusy || !productId}
                    onClick={() => uploadPendingImage(image)}
                    className="flex items-center gap-1 text-xs text-[#5f5266] disabled:opacity-50"
                  >
                    <Check size={13} /> Thử lưu liên kết
                  </button>
                )}
                <button
                  type="button"
                  disabled={isBusy || Boolean(image.uploadedUrl)}
                  onClick={() => removePendingImage(image.id)}
                  title={image.uploadedUrl ? 'Ảnh đã upload; hãy lưu liên kết trước' : 'Bỏ ảnh chờ'}
                  className="rounded border p-1 text-[#b42318] disabled:opacity-40"
                  aria-label="Bỏ ảnh chờ"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {pendingImages.length > 0 && (
        <button
          type="button"
          disabled={isBusy || !productId}
          onClick={uploadAll}
          className="category-upload-button mt-3 disabled:opacity-50"
        >
          <Upload size={15} />
          {busyUploadId ? 'Đang xử lý ảnh...' : `Upload ${pendingImages.length} ảnh`}
        </button>
      )}
    </section>
  );
});

export default ProductImageManager;
