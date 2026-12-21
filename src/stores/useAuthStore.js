import { create } from 'zustand';
import { authService } from '../services/authService';

export const useAuthStore = create(set => ({
  user: authService.getSession(),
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
