const databaseName = 'idolmate-mascot3d-demo';
const storeName = 'assets';
const objectUrls = new Map();

function openDatabase() {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB không khả dụng để lưu tệp Mascot Studio demo.'));
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Không thể mở kho tệp Mascot Studio demo.'));
  });
}

export async function saveMockAsset(key, file) {
  const database = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).put(file, key);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('Không thể lưu tệp Mascot Studio demo.'));
      transaction.onabort = () => reject(transaction.error || new Error('Lưu tệp Mascot Studio demo đã bị hủy.'));
    });
  } finally {
    database.close();
  }
  const previousUrl = objectUrls.get(key);
  if (previousUrl) URL.revokeObjectURL(previousUrl);
  const url = URL.createObjectURL(file);
  objectUrls.set(key, url);
  return url;
}

export async function getMockAssetUrl(key) {
  if (!key) return '';
  if (objectUrls.has(key)) return objectUrls.get(key);
  const database = await openDatabase();
  let file;
  try {
    file = await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readonly');
      const request = transaction.objectStore(storeName).get(key);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('Không thể đọc tệp Mascot Studio demo.'));
    });
  } finally {
    database.close();
  }
  if (!file) return '';
  const url = URL.createObjectURL(file);
  objectUrls.set(key, url);
  return url;
}
