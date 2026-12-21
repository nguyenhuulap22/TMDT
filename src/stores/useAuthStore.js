import { create } from 'zustand';
import { authService } from '../services/authService';
import { AUTH_SESSION_EXPIRED_EVENT } from '../services/authSession';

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

if (typeof window !== 'undefined') {
  window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, () => {
    useAuthStore.setState({ user: null });
  });
}
