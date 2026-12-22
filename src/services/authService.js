import { API_SESSION_KEY, apiClient, toApiError } from './apiClient';
import { readJSON, removeStored, writeJSON } from '../utils/storage';

function readApiSession() {
  return readJSON(API_SESSION_KEY, null)
    || readJSON(API_SESSION_KEY, null, 'session');
}

function mapBackendUser(user) {
  return {
    id: String(user.id),
    name: user.fullName,
    email: user.email,
    phone: user.phone || '',
    avatar: user.avatarUrl || '',
    role: String(user.role).toLowerCase(),
    active: user.status === 'ACTIVE',
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt || null
  };
}

function saveBackendSession(token, user, preferredStorage) {
  const storageType = preferredStorage
    || (readJSON(API_SESSION_KEY, null) ? 'local' : 'session');
  removeStored(API_SESSION_KEY, storageType === 'local' ? 'session' : 'local');
  if (!writeJSON(API_SESSION_KEY, { token, user }, storageType)) {
    throw new Error('Không thể lưu phiên đăng nhập Backend.');
  }
}

function requireBackendSession() {
  if (!readApiSession()?.token) {
    throw new Error('Vui lòng đăng nhập tài khoản Backend.');
  }
}

export const authService = {
  getSession: () => readApiSession()?.user || null,
  hasBackendSession: () => Boolean(readApiSession()?.token),
  getProfileBackend: async () => {
    try {
      const response = await apiClient.get('/users/me');
      const user = mapBackendUser(response.data?.user || {});
      const session = readApiSession();
      if (session?.token) saveBackendSession(session.token, user);
      return user;
    } catch (error) {
      throw toApiError(error);
    }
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

    const user = mapBackendUser(backendUser);
    saveBackendSession(token, user, remember ? 'local' : 'session');
    return user;
  },
  startRegistration: async data => {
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

    const challenge = response.data || {};
    if (!challenge.challengeId || !challenge.challengeToken || !challenge.expiresAt) {
      throw new Error('Phản hồi gửi mã xác thực Backend không hợp lệ.');
    }
    return challenge;
  },
  resendRegistrationOtp: async challenge => {
    try {
      const response = await apiClient.post('/auth/register/resend', {
        challengeId: challenge.challengeId,
        challengeToken: challenge.challengeToken
      });
      return response.data || {};
    } catch (error) {
      throw toApiError(error);
    }
  },
  verifyRegistrationOtp: async (challenge, otp, data, remember = true) => {
    let response;
    try {
      response = await apiClient.post('/auth/register/verify', {
        challengeId: challenge.challengeId,
        challengeToken: challenge.challengeToken,
        otp,
        registration: {
          email: data.email,
          username: data.username,
          password: data.password,
          fullName: data.name,
          phone: data.phone || null
        }
      });
    } catch (error) {
      throw toApiError(error);
    }

    const { token, user: backendUser } = response.data || {};
    if (!token || !backendUser?.id || !backendUser?.role || !backendUser?.status) {
      throw new Error('Phản hồi xác thực đăng ký Backend không hợp lệ.');
    }

    const user = mapBackendUser(backendUser);
    saveBackendSession(token, user, remember ? 'local' : 'session');
    return user;
  },
  requestPasswordReset: async email => {
    try {
      const response = await apiClient.post('/auth/password/forgot', { email });
      const challenge = response.data || {};
      if (!challenge.challengeId || !challenge.challengeToken || !challenge.expiresAt) {
        throw new Error('Không thể bắt đầu yêu cầu đặt lại mật khẩu.');
      }
      return challenge;
    } catch (error) {
      throw toApiError(error);
    }
  },
  resendPasswordResetOtp: async challenge => {
    try {
      const response = await apiClient.post('/auth/password/forgot/resend', {
        challengeId: challenge.challengeId,
        challengeToken: challenge.challengeToken
      });
      return response.data || {};
    } catch (error) {
      throw toApiError(error);
    }
  },
  verifyPasswordResetOtp: async (challenge, otp) => {
    try {
      const response = await apiClient.post('/auth/password/forgot/verify', {
        challengeId: challenge.challengeId,
        challengeToken: challenge.challengeToken,
        otp
      });
      const resetToken = response.data?.resetToken;
      if (!resetToken) throw new Error('Mã xác thực chưa được xác nhận.');
      return resetToken;
    } catch (error) {
      throw toApiError(error);
    }
  },
  resetPassword: async (challenge, resetToken, password) => {
    try {
      await apiClient.post('/auth/password/reset', {
        challengeId: challenge.challengeId,
        challengeToken: challenge.challengeToken,
        resetToken,
        password
      });
    } catch (error) {
      throw toApiError(error);
    }
  },
  updateUser: async (id, changes) => {
    requireBackendSession();
    const payload = {
      ...(changes.fullName !== undefined || changes.name !== undefined
        ? { fullName: changes.fullName ?? changes.name }
        : {}),
      ...(changes.phone !== undefined ? { phone: changes.phone || null } : {}),
      ...(changes.avatarUrl !== undefined || changes.avatar !== undefined
        ? { avatarUrl: changes.avatarUrl ?? changes.avatar }
        : {}),
      ...(changes.username !== undefined ? { username: changes.username } : {})
    };
    try {
      const response = await apiClient.patch('/users/me', payload);
      const user = mapBackendUser(response.data?.user || {});
      const session = readApiSession();
      if (session?.token) saveBackendSession(session.token, user);
      return user;
    } catch (error) {
      throw toApiError(error);
    }
  },
  changePassword: async (id, currentPassword, newPassword) => {
    requireBackendSession();
    try {
      const response = await apiClient.patch('/users/me/password', {
        currentPassword,
        newPassword
      });
      const token = response.data?.token;
      const user = mapBackendUser(response.data?.user || {});
      if (!token || !user.id) {
        throw new Error('Phản hồi đổi mật khẩu Backend không hợp lệ.');
      }
      saveBackendSession(token, user);
      return user;
    } catch (error) {
      throw toApiError(error);
    }
  },
  logout: () => {
    removeStored(API_SESSION_KEY);
    removeStored(API_SESSION_KEY, 'session');
  }
};
