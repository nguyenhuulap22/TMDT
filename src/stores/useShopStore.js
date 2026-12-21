import { create } from 'zustand';
import { authService } from '../services/authService';
import { cartService } from '../services/cartService';
import { readJSON, writeJSON } from '../utils/storage';

const initialSession = authService.getSession();
const initialBackendCustomer = initialSession?.role === 'customer' && cartService.hasBackendSession();
const guestFavoritesKey = 'idolcraft-favorites';

function favoritesForUser(user) {
  const key = user?.id ? `${guestFavoritesKey}:${user.id}` : guestFavoritesKey;
  const stored = readJSON(key, null);
  if (stored !== null) return Array.isArray(stored) ? stored : [];
  if (!user?.id) return [];

  const guestFavorites = readJSON(guestFavoritesKey, []);
  const favorites = Array.isArray(guestFavorites) ? guestFavorites : [];
  writeJSON(key, favorites);
  return favorites;
}

function remoteCartState(remote) {
  return {
    cart: remote.items,
    cartSubtotal: remote.subtotal,
    cartItemCount: remote.itemCount,
    cartLoading: false,
    cartError: ''
  };
}

function requireBackendCustomer(notify) {
  const user = authService.getSession();
  if (user?.role === 'customer' && cartService.hasBackendSession()) return true;
  notify('Vui lòng đăng nhập tài khoản khách hàng để sử dụng giỏ hàng.');
  return false;
}

export const useShopStore = create((set, get) => ({
  cart: initialBackendCustomer ? [] : cartService.readGuest(),
  cartSubtotal: initialBackendCustomer ? 0 : null,
  cartItemCount: initialBackendCustomer ? 0 : null,
  cartLoading: initialBackendCustomer,
  cartError: '',
  favorites: favoritesForUser(initialSession),
  toast: '',
  notify: toast => {
    set({ toast });
    setTimeout(() => set({ toast: '' }), 2600);
  },
  syncBackendCart: async () => {
    if (!requireBackendCustomer(get().notify)) {
      return { items: get().cart, subtotal: get().cartSubtotal ?? 0, itemCount: get().cartItemCount ?? 0 };
    }
    set({ cartLoading: true, cartError: '' });
    try {
      const remote = await cartService.get();
      set(remoteCartState(remote));
      return remote;
    } catch (error) {
      set({ cartLoading: false, cartError: error.message || 'Không thể tải giỏ hàng.' });
      throw error;
    }
  },
  addProduct: async (product, variantId, quantity = 1) => {
    if (!variantId) {
      get().notify('Sản phẩm chưa có biến thể để thêm vào giỏ.');
      return false;
    }
    if (!requireBackendCustomer(get().notify)) return false;
    try {
      const remote = await cartService.addProduct(variantId, quantity);
      set(remoteCartState(remote));
      get().notify(`Đã thêm ${product.name} vào giỏ hàng ✨`);
      return true;
    } catch (error) {
      get().notify(error.status === 401 || error.status === 403
        ? 'Vui lòng đăng nhập tài khoản khách hàng để thêm sản phẩm.'
        : error.message || 'Không thể thêm sản phẩm vào giỏ hàng.');
      return false;
    }
  },
  addDesign: async (designId, designName, quantity = 1) => {
    if (!requireBackendCustomer(get().notify)) return false;
    try {
      const remote = await cartService.addDesign(designId, quantity);
      set(remoteCartState(remote));
      get().notify(`Đã thêm ${designName || 'Mascot thiết kế'} vào giỏ hàng.`);
      return true;
    } catch (error) {
      get().notify(error.message || 'Không thể thêm Mascot vào giỏ hàng.');
      return false;
    }
  },
  addBlindBox: async item => {
    if (!requireBackendCustomer(get().notify)) return false;
    try {
      const remote = await cartService.addBlindBox(item);
      set(remoteCartState(remote));
      get().notify('Đã thêm Blind Box vào giỏ hàng.');
      return { success: true };
    } catch (error) {
      get().notify(error.message || 'Không thể thêm Blind Box vào giỏ hàng.');
      return { success: false, error: error.message || 'Không thể thêm Blind Box vào giỏ hàng.' };
    }
  },
  updateQty: async (id, quantity) => {
    const item = get().cart.find(value => value.id === id);
    if (item?.backendCart) {
      try {
        const remote = quantity <= 0
          ? await cartService.removeItem(id)
          : await cartService.updateItem(id, quantity);
        set(remoteCartState(remote));
      } catch (error) {
        get().notify(error.message || 'Không thể cập nhật số lượng.');
      }
      return;
    }
    const cart = get().cart.map(value => value.id === id ? { ...value, qty: quantity } : value)
      .filter(value => value.qty > 0);
    set({ cart, cartSubtotal: null, cartItemCount: null });
    try {
      cartService.saveGuest(cart);
    } catch (error) {
      get().notify(error.message);
    }
  },
  remove: async id => {
    const item = get().cart.find(value => value.id === id);
    if (item?.backendCart) {
      try {
        const remote = await cartService.removeItem(id);
        set(remoteCartState(remote));
      } catch (error) {
        get().notify(error.message || 'Không thể xóa mặt hàng khỏi giỏ.');
      }
      return;
    }
    const cart = get().cart.filter(value => value.id !== id);
    set({ cart, cartSubtotal: null, cartItemCount: null });
    try {
      cartService.saveGuest(cart);
    } catch (error) {
      get().notify(error.message);
    }
  },
  toggleFavorite: id => {
    const favorites = get().favorites.includes(id)
      ? get().favorites.filter(value => value !== id)
      : [...get().favorites, id];
    const session = authService.getSession();
    if (!writeJSON(session?.id ? `${guestFavoritesKey}:${session.id}` : guestFavoritesKey, favorites)) {
      get().notify('Không thể lưu danh sách yêu thích trên thiết bị.');
      return;
    }
    set({ favorites });
  },
  clear: async () => {
    if (get().cart.some(item => item.backendCart) && requireBackendCustomer(get().notify)) {
      try {
        const remote = await cartService.clearRemote();
        set(remoteCartState(remote));
      } catch (error) {
        get().notify(error.message || 'Không thể xóa giỏ hàng.');
      }
      return;
    }
    set({ cart: [], cartSubtotal: 0, cartItemCount: 0 });
    try {
      cartService.saveGuest([]);
    } catch (error) {
      get().notify(error.message);
    }
  },
  switchUser: user => {
    const isCustomer = user?.role === 'customer' && cartService.hasBackendSession();
    const cart = isCustomer ? [] : user ? [] : cartService.readGuest();
    set({
      cart,
      cartSubtotal: isCustomer ? 0 : null,
      cartItemCount: isCustomer ? 0 : null,
      cartLoading: isCustomer,
      cartError: '',
      favorites: favoritesForUser(user)
    });
  }
}));
