import {
  create
} from 'zustand';
import {
  cartService
} from '../services/cartService';
import { readJSON, writeJSON } from '../utils/storage';
export const useShopStore = create((set, get) => ({
  cart: readJSON('idolcraft-cart', []),
  favorites: readJSON('idolcraft-favorites', []),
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
    writeJSON('idolcraft-favorites', favorites);
    set({
      favorites
    })
  },
  clear: () => {
    set({
      cart: []
    });
    cartService.save([])
  }
}));
