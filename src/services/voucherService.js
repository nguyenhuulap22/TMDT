import {
  vouchers
} from '../data/mockData';
export const voucherService = {
  validate: async (code, total) => {
    const v = vouchers.find(x => x.code.toLowerCase() === code.toLowerCase());
    if (!v || total < v.min) return null;
    return v
  }
};
