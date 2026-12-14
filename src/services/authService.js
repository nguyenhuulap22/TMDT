import {
  mockDelay
} from './apiClient';
import { removeStored, writeJSON } from '../utils/storage';
export const authService = {
  login: async (email, password) => {
    if (!email || !password) throw new Error('Vui lòng nhập email và mật khẩu.');
    const user = {
      name: email.split('@')[0].replace(/[._]/g, ' '),
      email
    };
    writeJSON('idolcraft-session', user, 'session');
    return mockDelay(user)
  },
  register: async data => mockDelay({
    name: data.name,
    email: data.email
  }),
  logout: () => removeStored('idolcraft-session', 'session')
};
