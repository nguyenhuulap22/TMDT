import { create } from 'zustand';
import { authService } from '../services/authService';

export const useAuthStore = create(set => ({
  user: authService.getSession(),
  login: async (email, password, remember) => {
    const result = await authService.login(email, password, remember);
    const user = result?.data || result;
    set({ user });
    return user;
  },
  loginWithBackend: async (email, password, remember) => {
    const user = await authService.loginWithBackend(email, password, remember);
    set({ user });
    return user;
  },
  setUser: user => set({ user }),
  logout: () => {
    authService.logout();
    set({ user: null });
  }
}));
