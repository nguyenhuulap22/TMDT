import {
  create
} from 'zustand';
import {
  cartService
} from '../services/cartService';
import { readJSON, writeJSON } from '../utils/storage';
const initialSession = readJSON('idolmate-auth-session', null) || readJSON('idolmate-auth-session-session', null, 'session');
const initialCartKey = initialSession?.id ? `idolcraft-cart:${initialSession.id}` : 'idolcraft-cart';

export const useShopStore = create((set, get) => ({
  cart: readJSON(initialCartKey, readJSON('idolcraft-cart', [])),
  favorites: readJSON(initialSession?.id ? `idolcraft-favorites:${initialSession.id}` : 'idolcraft-favorites', []),
  toast: '',
  notify: (toast) => {
    set({
      toast
    });
    setTimeout(() => set({
      toast: ''
    }), 2600)
  },
  add: (product, qty = 1) => {
    const cart = [...get().cart],
      idx = cart.findIndex(x => x.id === product.id && x.kind === product.kind);
    if (product.kind === 'blindbox' && (!Number.isInteger(qty) || qty < 1
      || qty + (idx >= 0 ? cart[idx].qty : 0) > product.stock)) {
      get().notify('Số lượng vượt quá tồn kho Blind Box hiện có.');
      return;
    }
    if (idx >= 0) cart[idx] = {
      ...cart[idx],
      qty: cart[idx].qty + qty
    };
    else cart.push({
      ...product,
      qty
    });
    set({
      cart
    });
    cartService.save(cart);
    get().notify('Đã thêm vào giỏ hàng ✨')
  },
  updateQty: (id, qty) => {
    const item = get().cart.find(x => x.id === id);
    if (item?.kind === 'blindbox' && qty > item.stock) {
      get().notify(`Chỉ còn ${item.stock} sản phẩm trong kho.`);
      qty = item.stock;
    }
    const cart = get().cart.map(x => x.id === id ? {
      ...x,
      qty
    } : x).filter(x => x.qty > 0);
    set({
      cart
    });
    cartService.save(cart)
  },
  remove: (id) => {
    const cart = get().cart.filter(x => x.id !== id);
    set({
      cart
    });
    cartService.save(cart)
  },
  toggleFavorite: (id) => {
    const favorites = get().favorites.includes(id) ? get().favorites.filter(x => x !== id) : [...get().favorites, id];
    const session = readJSON('idolmate-auth-session', null) || readJSON('idolmate-auth-session-session', null, 'session');
    writeJSON(session?.id ? `idolcraft-favorites:${session.id}` : 'idolcraft-favorites', favorites);
    set({
      favorites
    })
  },
  clear: () => {
    set({
      cart: []
    });
    cartService.save([])
  },
  switchUser: user => {
    const guest = readJSON('idolcraft-cart', []);
    const targetKey = user ? `idolcraft-cart:${user.id}` : 'idolcraft-cart';
    const existing = readJSON(targetKey, []);
    const merged = existing.length ? [...existing] : [];
    guest.forEach(item => {
      const duplicate = merged.findIndex(x => x.id === item.id && x.kind === item.kind);
      if (duplicate >= 0) merged[duplicate] = { ...merged[duplicate], qty: merged[duplicate].qty + item.qty };
      else merged.push(item);
    });
    writeJSON(targetKey, merged);
    if (user) writeJSON('idolcraft-cart', []);
    set({
      cart: merged,
      favorites: readJSON(user ? `idolcraft-favorites:${user.id}` : 'idolcraft-favorites', [])
    });
  }
}));
