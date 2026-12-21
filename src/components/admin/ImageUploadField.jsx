import React from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import {
  createAsyncLock,
  createImageAssetId,
  getImageUploadError,
  getImageFileIdentity,
  uploadImageIfNeeded
} from '../../services/imageUpload';
import { useObjectUrl } from '../../hooks/useObjectUrl';
import SafeImage from '../SafeImage';

export default function ImageUploadField({
  label,
  folder,
  uploader,
  value,
  onChange,
  onAssetUploaded,
  onUploadStateChange,
  onPendingChange,
  accept = 'image/jpeg,image/png,image/webp',
  allowedTypes,
  disabled = false
}) {
  const [file, setFile] = React.useState(null);
  const [asset, setAsset] = React.useState(null);
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const previewUrl = useObjectUrl(file);
  const uploadLockRef = React.useRef(null);
  const assetRef = React.useRef(null);
  const assetFileIdentityRef = React.useRef('');
  const assetIdRef = React.useRef('');
  const pendingRef = React.useRef(false);
  const onPendingChangeRef = React.useRef(onPendingChange);
  if (!uploadLockRef.current) uploadLockRef.current = createAsyncLock();

  React.useEffect(() => {
    onPendingChangeRef.current = onPendingChange;
  }, [onPendingChange]);

  React.useEffect(() => () => {
    if (pendingRef.current) onPendingChangeRef.current?.(false);
  }, []);

  const setPending = pending => {
    pendingRef.current = pending;
    onPendingChange?.(pending);
  };

  const upload = async (selectedFile, reusableAsset = asset) => {
    if (!selectedFile || uploadLockRef.current.locked) return;
    const validationError = getImageUploadError(selectedFile);
    if (validationError || (allowedTypes && !allowedTypes.includes(selectedFile.type))) {
      setFile(null);
      setAsset(null);
      assetRef.current = null;
      assetFileIdentityRef.current = '';
      assetIdRef.current = '';
      setPending(false);
      setNotice('');
      setError(validationError || 'Định dạng ảnh không được hỗ trợ cho trường này.');
      return;
    }

    return uploadLockRef.current.run(async () => {
      setUploading(true);
      onUploadStateChange?.(true);
      setError('');
      setNotice('');
      try {
        const uploaded = await uploadImageIfNeeded({
          file: selectedFile,
          folder,
          asset: reusableAsset,
          currentUrl: value,
          assetId: assetIdRef.current,
          uploader
        });
        assetRef.current = uploaded;
        assetFileIdentityRef.current = getImageFileIdentity(selectedFile);
        setAsset(uploaded);
        onChange(uploaded.secure_url);
        onAssetUploaded?.(uploaded);
        setPending(false);
        setNotice(`Đã tải ${selectedFile.name} lên Cloudinary.`);
      } catch (uploadError) {
        setError(uploadError.message || 'Không thể tải ảnh lên.');
      } finally {
        setUploading(false);
        onUploadStateChange?.(false);
      }
    });
  };

  const chooseFile = event => {
    const selectedFile = event.currentTarget.files?.[0] || null;
    event.currentTarget.value = '';
    if (!selectedFile) return;

    const validationError = getImageUploadError(selectedFile);
    if (validationError || (allowedTypes && !allowedTypes.includes(selectedFile.type))) {
      setFile(null);
      setAsset(null);
      assetRef.current = null;
      assetFileIdentityRef.current = '';
      assetIdRef.current = '';
      setPending(false);
      setNotice('');
      setError(validationError || 'Định dạng ảnh không được hỗ trợ cho trường này.');
      return;
    }
    const identity = getImageFileIdentity(selectedFile);
    setFile(selectedFile);
    if (assetRef.current
      && assetFileIdentityRef.current === identity
      && assetRef.current.secure_url === value) {
      setAsset(assetRef.current);
      setError('');
      setNotice('Ảnh đã được tải lên trước đó; không tải trùng.');
      setPending(false);
      onChange(assetRef.current.secure_url);
      return;
    }

    assetRef.current = null;
    assetFileIdentityRef.current = '';
    assetIdRef.current = createImageAssetId();
    setAsset(null);
    setPending(true);
    setError('');
    setNotice('Xem trước sẵn sàng; xác nhận để tải lên.');
  };

  return (
    <div className="mt-2">
      <span className="mt-1 inline-flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-2 font-normal">
        <Upload size={14} />
        <input
          type="file"
          accept={accept}
          disabled={disabled || uploading}
          onChange={chooseFile}
          className="min-w-0 flex-1 text-[10px]"
        />
      </span>
      {(file || value) && (
        <div className="mt-2 flex items-center gap-2">
          {previewUrl || value
            ? <SafeImage src={previewUrl || value} alt={`${label} preview`} className="h-16 w-16 rounded-lg border object-contain" />
            : <ImagePlus size={18} />}
          <div className="min-w-0 text-[10px] font-normal">
            {file && <span className="block truncate">{file.name}</span>}
            {uploading && <span role="status" className="block text-[#806a8c]">Đang tải lên...</span>}
            {error && <span role="alert" className="block text-rose-700">{error}</span>}
            {notice && <span role="status" className="block text-emerald-700">{notice}</span>}
            {file && !asset && (
              <button type="button" disabled={disabled || uploading} onClick={() => upload(file, null)} className="mt-1 underline">
                {error ? 'Thử tải lại' : 'Tải ảnh lên'}
              </button>
            )}
          </div>
        </div>
      )}
      {!file && error && <span role="alert" className="mt-1 block text-[10px] text-rose-700">{error}</span>}
    </div>
  );
}
