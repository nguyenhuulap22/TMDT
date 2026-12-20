import { API_SESSION_KEY, apiClient, mockDelay, toApiError } from './apiClient';
import { readJSON, removeStored, writeJSON } from '../utils/storage';

const usersKey = 'idolmate-users';
const sessionKey = 'idolmate-auth-session';
const legacySessionKey = 'idolcraft-session';

const demoUsers = [
  { id: 'admin-demo', name: 'IDOLMATE Admin', email: 'admin@idolmate.com', phone: '0900000001', role: 'admin', active: true, passwordHash: 'e86f78a8a3caf0b60d8e74e5942aa6d86dc150cd3c03338aef25b7d2d7e3acc7', createdAt: '2025-01-01T00:00:00.000Z' },
  { id: 'customer-demo', name: 'IDOLMATE Customer', email: 'customer@idolmate.com', phone: '0900000002', role: 'customer', active: true, passwordHash: '98ec654a8df28f8f0f8f02220483d46916b85017de0b74d8ec755c28cb8539a8', createdAt: '2025-01-01T00:00:00.000Z' }
];

async function hashPassword(password) {
  if (window.crypto?.subtle) {
    const bytes = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
    return Array.from(new Uint8Array(bytes)).map(value => value.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Trình duyệt không hỗ trợ cơ chế băm mật khẩu demo.');
}

const publicUser = user => {
  const { passwordHash, password, ...safe } = user;
  return safe;
};

function ensureUsers() {
  const stored = readJSON(usersKey, null);
  if (Array.isArray(stored)) return stored;
  writeJSON(usersKey, demoUsers);
  return demoUsers;
}

function saveUsers(users) {
  if (!writeJSON(usersKey, users)) throw new Error('Không thể lưu dữ liệu tài khoản.');
}

function readSession() {
  const local = readJSON(sessionKey, null);
  const session = readJSON(`${sessionKey}-session`, null, 'session');
  return local || session;
}

function readApiSession() {
  return readJSON(API_SESSION_KEY, null)
    || readJSON(API_SESSION_KEY, null, 'session');
}

export const authService = {
  ensureUsers,
  hashPassword,
  getUsers: () => ensureUsers().map(publicUser),
  getSession: () => {
    const apiUser = readApiSession()?.user;
    if (apiUser) return apiUser;
    const session = readSession();
    if (!session?.id) return null;
    const user = ensureUsers().find(item => item.id === session.id);
    return user ? publicUser(user) : null;
  },
  hasBackendSession: () => Boolean(readApiSession()?.token),
  login: async (email, password, remember = false) => {
    if (!email || !password) throw new Error('Vui lòng nhập email và mật khẩu.');
    const user = ensureUsers().find(item => item.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) throw new Error('Email hoặc mật khẩu không chính xác.');
    if (user.active === false) throw new Error('Tài khoản đang bị khóa.');
    const hash = await hashPassword(password);
    if (hash !== user.passwordHash) throw new Error('Email hoặc mật khẩu không chính xác.');
    const session = { id: user.id };
    removeStored(API_SESSION_KEY);
    removeStored(API_SESSION_KEY, 'session');
    removeStored(sessionKey);
    removeStored(`${sessionKey}-session`, 'session');
    if (remember) writeJSON(sessionKey, session);
    else writeJSON(`${sessionKey}-session`, session, 'session');
    writeJSON(legacySessionKey, publicUser(user), 'session');
    return mockDelay(publicUser(user));
  },
  loginWithBackend: async (email, password, remember = false) => {
    if (!email || !password) throw new Error('Vui lòng nhập email và mật khẩu.');

    let response;
    try {
      response = await apiClient.post('/auth/login', { email, password });
    } catch (error) {
      throw toApiError(error);
    }

    const { token, user: backendUser } = response.data || {};
    if (!token || !backendUser?.id || !backendUser?.role || !backendUser?.status) {
      throw new Error('Phản hồi đăng nhập Backend không hợp lệ.');
    }

    const user = {
      id: String(backendUser.id),
      name: backendUser.fullName,
      email: backendUser.email,
      phone: backendUser.phone || '',
      avatar: backendUser.avatarUrl || '',
      role: String(backendUser.role).toLowerCase(),
      active: backendUser.status === 'ACTIVE',
      status: backendUser.status
    };
    const storageType = remember ? 'local' : 'session';
    removeStored(API_SESSION_KEY, remember ? 'session' : 'local');
    if (!writeJSON(API_SESSION_KEY, { token, user }, storageType)) {
      throw new Error('Không thể lưu phiên đăng nhập Backend.');
    }

    removeStored(sessionKey);
    removeStored(`${sessionKey}-session`, 'session');
    removeStored(legacySessionKey, 'session');
    return user;
  },
  registerWithBackend: async (data, remember = true) => {
    let response;
    try {
      response = await apiClient.post('/auth/register', {
        email: data.email,
        username: data.username,
        password: data.password,
        fullName: data.name,
        phone: data.phone || null
      });
    } catch (error) {
      throw toApiError(error);
    }

    const { token, user: backendUser } = response.data || {};
    if (!token || !backendUser?.id || !backendUser?.role || !backendUser?.status) {
      throw new Error('Phản hồi đăng ký Backend không hợp lệ.');
    }

    const user = {
      id: String(backendUser.id),
      name: backendUser.fullName,
      email: backendUser.email,
      phone: backendUser.phone || '',
      avatar: backendUser.avatarUrl || '',
      role: String(backendUser.role).toLowerCase(),
      active: backendUser.status === 'ACTIVE',
      status: backendUser.status
    };
    const storageType = remember ? 'local' : 'session';
    removeStored(API_SESSION_KEY, remember ? 'session' : 'local');
    if (!writeJSON(API_SESSION_KEY, { token, user }, storageType)) {
      throw new Error('Không thể lưu phiên đăng ký Backend.');
    }
    removeStored(sessionKey);
    removeStored(`${sessionKey}-session`, 'session');
    removeStored(legacySessionKey, 'session');
    return user;
  },
  register: async data => {
    const users = ensureUsers();
    if (users.some(item => item.email.toLowerCase() === data.email.trim().toLowerCase())) throw new Error('Email đã được sử dụng.');
    if (data.password !== data.confirmPassword) throw new Error('Mật khẩu xác nhận không khớp.');
    const passwordHash = await hashPassword(data.password);
    const user = {
      id: `customer-${Date.now()}`,
      name: data.name.trim(),
      email: data.email.trim().toLowerCase(),
      phone: data.phone.trim(),
      role: 'customer',
      active: true,
      passwordHash,
      createdAt: new Date().toISOString()
    };
    saveUsers([user, ...users]);
    return mockDelay(publicUser(user));
  },
  updateUser: async (id, changes) => {
    const users = ensureUsers();
    const target = users.find(item => item.id === id);
    if (!target) throw new Error('Không tìm thấy tài khoản.');
    const { role, passwordHash, password, active, ...allowed } = changes;
    const next = users.map(item => item.id === id ? { ...item, ...allowed } : item);
    saveUsers(next);
    return mockDelay(publicUser(next.find(item => item.id === id)));
  },
  setActive: async (id, active) => {
    const users = ensureUsers();
    const next = users.map(item => item.id === id ? { ...item, active } : item);
    saveUsers(next);
    return mockDelay(publicUser(next.find(item => item.id === id)));
  },
  changePassword: async (id, currentPassword, newPassword) => {
    const users = ensureUsers();
    const target = users.find(item => item.id === id);
    if (!target) throw new Error('Không tìm thấy tài khoản.');
    if (await hashPassword(currentPassword) !== target.passwordHash) throw new Error('Mật khẩu hiện tại không đúng.');
    const newHash = await hashPassword(newPassword);
    const next = users.map(item => item.id === id ? { ...item, passwordHash: newHash } : item);
    saveUsers(next);
    return mockDelay(true);
  },
  logout: () => {
    removeStored(API_SESSION_KEY);
    removeStored(API_SESSION_KEY, 'session');
    removeStored(sessionKey);
    removeStored(`${sessionKey}-session`, 'session');
    removeStored(legacySessionKey, 'session');
  }
};
