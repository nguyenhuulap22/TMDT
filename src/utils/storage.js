function getStorage(type) {
  if (typeof window === 'undefined') return null;
  try {
    return type === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

export function readJSON(key, fallback = [], type = 'local') {
  try {
    const value = getStorage(type)?.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value, type = 'local') {
  try {
    getStorage(type)?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStored(key, type = 'local') {
  try {
    getStorage(type)?.removeItem(key);
  } catch {
    // Storage can be unavailable in private or restricted preview contexts.
  }
}
