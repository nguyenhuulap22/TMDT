import { apiClient, mockDelay, toApiError } from './apiClient';
import { readJSON, writeJSON } from '../utils/storage';
import { authService } from './authService';
import { canonicalCategoryId, categoryService } from './categoryService';

const voucherKey = 'idolmate-vouchers';
const usageKey = 'idolmate-voucher-usages';
const initializedKey = 'idolmate-vouchers-initialized';

const dateOnly = offset => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
};

const seeds = [
  { id: 'v-welcome10', code: 'WELCOME10', name: 'Ưu đãi khách hàng mới', description: 'Giảm 10% cho đơn hàng đầu tiên.', type: 'percent', value: 10, maxDiscount: 50000, minSubtotal: 150000, startDate: dateOnly(-30), endDate: dateOnly(180), totalLimit: 1000, usedCount: 0, perCustomerLimit: 1, scopeType: 'all', scopeIds: [], newCustomerOnly: true, active: true, public: true },
  { id: 'v-idol50', code: 'IDOL50', name: 'Ưu đãi mua sắm', description: 'Giảm trực tiếp 50.000đ cho đơn đủ điều kiện.', type: 'fixed', value: 50000, maxDiscount: 50000, minSubtotal: 399000, startDate: dateOnly(-30), endDate: dateOnly(180), totalLimit: 1000, usedCount: 0, perCustomerLimit: 2, scopeType: 'all', scopeIds: [], newCustomerOnly: false, active: true, public: true },
  { id: 'v-freeship', code: 'FREESHIP', name: 'Miễn phí vận chuyển', description: 'Miễn phí vận chuyển theo mức phí thực tế.', type: 'shipping', value: 100, maxDiscount: null, minSubtotal: 299000, startDate: dateOnly(-30), endDate: dateOnly(180), totalLimit: 1000, usedCount: 0, perCustomerLimit: 3, scopeType: 'all', scopeIds: [], newCustomerOnly: false, active: true, public: true },
  { id: 'v-blindbox15', code: 'BLINDBOX15', name: 'Ưu đãi Blind Box', description: 'Giảm 15% cho Random, Select và Full Set.', type: 'percent', value: 15, maxDiscount: 100000, minSubtotal: 0, startDate: dateOnly(-30), endDate: dateOnly(180), totalLimit: 500, usedCount: 0, perCustomerLimit: 2, scopeType: 'category', scopeIds: ['blind-box'], newCustomerOnly: false, active: true, public: true },
  { id: 'v-studio20', code: 'STUDIO20', name: 'Ưu đãi Mascot Studio', description: 'Giảm 20% cho Mascot thiết kế cá nhân hóa.', type: 'percent', value: 20, maxDiscount: 100000, minSubtotal: 0, startDate: dateOnly(-30), endDate: dateOnly(180), totalLimit: 500, usedCount: 0, perCustomerLimit: 2, scopeType: 'category', scopeIds: ['design'], newCustomerOnly: false, active: true, public: true }
];

function ensureVouchers() {
  if (!readJSON(initializedKey, false)) {
    writeJSON(initializedKey, true);
    if (!readJSON(voucherKey, null)) writeJSON(voucherKey, seeds);
  }
  return readJSON(voucherKey, seeds);
}

const toCategory = item => canonicalCategoryId(item.category
  || (item.kind === 'blindbox' ? 'blind-box' : item.kind === 'design' ? 'custom' : item.category_id));

const eligibleSubtotal = (cart, voucher) => {
  if (!voucher.scopeType || voucher.scopeType === 'all') return cart.reduce((sum,item)=>sum+item.price*item.qty,0);
  if (voucher.scopeType === 'category') return cart.filter(item => {
    const categoryId = toCategory(item);
    const category = categoryService.getById(categoryId);
    return (voucher.scopeIds || []).some(id => canonicalCategoryId(id) === categoryId)
      && category?.active !== false;
  }).reduce((sum,item)=>sum+item.price*item.qty,0);
  if (voucher.scopeType === 'product') return cart.filter(item=>voucher.scopeIds.includes(item.id||item.product_id)).reduce((sum,item)=>sum+item.price*item.qty,0);
  return 0;
};

function isPubliclyAvailable(voucher, today) {
  if (!voucher.active || !voucher.public) return false;
  if (voucher.startDate && today < voucher.startDate) return false;
  if (voucher.endDate && today > voucher.endDate) return false;
  if (Number(voucher.totalLimit || 0) > 0 && Number(voucher.usedCount || 0) >= Number(voucher.totalLimit)) return false;
  if (voucher.scopeType !== 'category') return true;
  const scopedCategories = (voucher.scopeIds || []).map(id => categoryService.getById(id)).filter(Boolean);
  return scopedCategories.some(category => category.active !== false);
}

async function validateBackend(code) {
  try {
    const response = await apiClient.post('/coupons/validate', { code });
    const result = response.data;
    if (!result.valid) {
      return { valid: false, code: result.code, message: result.message };
    }
    return {
      valid: true,
      voucher: result.coupon,
      snapshot: {
        voucherId: result.coupon.id,
        code: result.coupon.code,
        name: result.coupon.name,
        type: result.coupon.type,
        value: Number(result.coupon.value),
        maxDiscount: result.coupon.maxDiscount,
        minSubtotal: Number(result.coupon.minSubtotal || 0),
        scopeType: result.coupon.scopeType,
        scopeIds: result.coupon.scopeIds || []
      },
      subtotal: Number(result.subtotal),
      discount: Number(result.discountAmount),
      shippingDiscount: 0,
      totalAfterDiscount: Number(result.totalAfterDiscount)
    };
  } catch (error) {
    throw toApiError(error);
  }
}

export const voucherService = {
  key: voucherKey,
  ensureVouchers,
  list: async () => mockDelay(ensureVouchers()),
  listPublic: async () => {
    if (authService.hasBackendSession()) {
      try {
        const response = await apiClient.get('/coupons');
        return (response.data.coupons || []).map(voucher => ({
          ...voucher,
          value: Number(voucher.value || 0),
          minSubtotal: Number(voucher.minSubtotal || 0)
        }));
      } catch (error) {
        throw toApiError(error);
      }
    }
    const today = new Date().toISOString().slice(0, 10);
    return mockDelay(ensureVouchers().filter(voucher => isPubliclyAvailable(voucher, today)));
  },
  save: async voucher => {
    const session = authService.getSession();
    if (session?.role !== 'admin') throw new Error('Chỉ Admin được quản lý Voucher.');
    const list = ensureVouchers();
    const code = String(voucher.code||'').trim().toUpperCase();
    if (!code) throw new Error('Mã Voucher không được bỏ trống.');
    if (list.some(item=>item.id!==voucher.id&&item.code.toUpperCase()===code)) throw new Error('Mã Voucher đã tồn tại.');
    if (Number(voucher.value)<=0) throw new Error('Giá trị giảm phải lớn hơn 0.');
    if (voucher.type==='percent'&&Number(voucher.value)>100) throw new Error('Tỷ lệ giảm không được vượt quá 100%.');
    if (voucher.startDate&&voucher.endDate&&voucher.endDate<voucher.startDate) throw new Error('Ngày kết thúc phải sau ngày bắt đầu.');
    if (Number(voucher.totalLimit)<0) throw new Error('Giới hạn lượt sử dụng không hợp lệ.');
    if (Number(voucher.perCustomerLimit)<0) throw new Error('Giới hạn theo khách hàng không hợp lệ.');
    const saved={...voucher,id:voucher.id||`v-${Date.now()}`,code,name:voucher.name?.trim()||code,value:Number(voucher.value),maxDiscount:voucher.maxDiscount===''||voucher.maxDiscount==null?null:Number(voucher.maxDiscount),minSubtotal:Number(voucher.minSubtotal||0),totalLimit:Number(voucher.totalLimit||0),perCustomerLimit:Number(voucher.perCustomerLimit||1),usedCount:Number(voucher.usedCount||0),active:voucher.active!==false,public:voucher.public!==false};
    const next=saved.id&&list.some(item=>item.id===saved.id)?list.map(item=>item.id===saved.id?saved:item):[saved,...list];
    if (!writeJSON(voucherKey,next)) throw new Error('Không thể lưu Voucher.');
    return mockDelay(saved);
  },
  remove: async id => {
    const session = authService.getSession();
    if (session?.role !== 'admin') throw new Error('Chỉ Admin được quản lý Voucher.');
    const list=ensureVouchers();
    const target=list.find(item=>item.id===id);
    if (!target) throw new Error('Không tìm thấy Voucher.');
    if (Number(target.usedCount||0)>0) {
      const next=list.map(item=>item.id===id?{...item,active:false}:item);
      writeJSON(voucherKey,next);
      return mockDelay({...target,active:false,archived:true});
    }
    const next=list.filter(item=>item.id!==id);
    writeJSON(voucherKey,next);
    return mockDelay(true);
  },
  validate: async (code, cart, shipping=0, user=null) => {
    if (authService.hasBackendSession()) return validateBackend(code);
    const normalized=String(code||'').trim().toUpperCase();
    if(!normalized) return {valid:false,code:'missing',message:'Vui lòng nhập mã giảm giá.'};
    const voucher=ensureVouchers().find(item=>item.code.toUpperCase()===normalized);
    if(!voucher)return{valid:false,code:'not-found',message:'Mã giảm giá không tồn tại.'};
    if(!voucher.active)return{valid:false,code:'inactive',message:'Voucher này đang tạm dừng.'};
    const today=new Date().toISOString().slice(0,10);
    if(voucher.startDate&&today<voucher.startDate)return{valid:false,code:'not-started',message:'Voucher chưa đến thời gian sử dụng.'};
    if(voucher.endDate&&today>voucher.endDate)return{valid:false,code:'expired',message:'Voucher đã hết hạn.'};
    if(Number(voucher.usedCount||0)>=Number(voucher.totalLimit||0)&&Number(voucher.totalLimit||0)>0)return{valid:false,code:'usage-limit',message:'Voucher đã hết lượt sử dụng.'};
    if(!voucher.public&&!user)return{valid:false,code:'private',message:'Voucher này dành riêng cho tài khoản được xác định.'};
    if(voucher.newCustomerOnly&&user){
      const orders=(readJSON('idolcraft-orders',[]));
      const hasValid=orders.some(order=>order.userId===user.id&&order.status!=='Đã hủy');
      if(hasValid)return{valid:false,code:'new-customer',message:'Voucher chỉ dành cho khách hàng mua lần đầu.'};
    }
    if(user){
      const usage=readJSON(usageKey,[]).filter(item=>item.voucherId===voucher.id&&item.userId===user.id&&!item.restored);
      if(usage.length>=Number(voucher.perCustomerLimit||1))return{valid:false,code:'customer-limit',message:'Bạn đã sử dụng hết số lượt cho phép.'};
    }
    const subtotal=cart.reduce((sum,item)=>sum+item.price*item.qty,0);
    if(subtotal<Number(voucher.minSubtotal||0))return{valid:false,code:'min-subtotal',message:`Đơn hàng chưa đủ điều kiện tối thiểu ${new Intl.NumberFormat('vi-VN').format(voucher.minSubtotal)}đ.`};
    const eligible=eligibleSubtotal(cart,voucher);
    if(eligible<=0)return{valid:false,code:'scope',message:'Sản phẩm trong giỏ không thuộc phạm vi áp dụng.'};
    let productDiscount=0;
    let shippingDiscount=0;
    if(voucher.type==='percent')productDiscount=Math.round(eligible*Number(voucher.value)/100);
    if(voucher.type==='fixed')productDiscount=Math.min(Number(voucher.value),eligible);
    if(voucher.type==='shipping')shippingDiscount=Math.min(Number(shipping||0),Number(voucher.maxDiscount||shipping||0));
    if(voucher.maxDiscount!=null&&voucher.type!=='shipping')productDiscount=Math.min(productDiscount,Number(voucher.maxDiscount));
    return{valid:true,voucher,snapshot:{voucherId:voucher.id,code:voucher.code,name:voucher.name,type:voucher.type,value:voucher.value,maxDiscount:voucher.maxDiscount,minSubtotal:voucher.minSubtotal,scopeType:voucher.scopeType,scopeIds:voucher.scopeIds||[]},discount:Math.min(productDiscount,eligible),shippingDiscount};
  },
  calculateCart: (cart, shipping=0, voucherSnapshot=null) => {
    const subtotal=cart.reduce((sum,item)=>sum+item.price*item.qty,0);
    const discount=voucherSnapshot?.discount||0;
    const shippingDiscount=voucherSnapshot?.shippingDiscount||0;
    return{subtotal,shipping:Math.max(0,shipping-shippingDiscount),discount,shippingDiscount,total:Math.max(0,subtotal+Math.max(0,shipping-shippingDiscount)-discount)};
  },
  recordUsage: async (order) => {
    if(!order.voucher?.voucherId||!order.userId)return;
    const usage=readJSON(usageKey,[]);
    if(usage.some(item=>item.orderId===order.id))return;
    writeJSON(usageKey,[{voucherId:order.voucher.voucherId,userId:order.userId,orderId:order.id,discount:order.voucher.discount||order.discount||0,usedAt:new Date().toISOString(),restored:false},...usage]);
    const list=ensureVouchers();
    writeJSON(voucherKey,list.map(item=>item.id===order.voucher.voucherId?{...item,usedCount:Number(item.usedCount||0)+1}:item));
  },
  restoreUsage: async order => {
    if(!order.voucher?.voucherId)return;
    const usage=readJSON(usageKey,[]);
    if(usage.some(item=>item.orderId===order.id&&item.restored))return;
    const next=usage.map(item=>item.orderId===order.id&&!item.restored?{...item,restored:true,restoredAt:new Date().toISOString()}:item);
    writeJSON(usageKey,next);
    const list=ensureVouchers();
    writeJSON(voucherKey,list.map(item=>item.id===order.voucher.voucherId?{...item,usedCount:Math.max(0,Number(item.usedCount||0)-1)}:item));
  },
  stats: () => {
    const list=ensureVouchers();
    const usage=readJSON(usageKey,[]);
    const today=new Date().toISOString().slice(0,10);
    return{total:list.length,active:list.filter(v=>v.active&&(!v.endDate||v.endDate>=today)).length,expired:list.filter(v=>v.endDate&&v.endDate<today).length,usageCount:usage.filter(item=>!item.restored).length,totalDiscount:usage.filter(item=>!item.restored).reduce((sum,item)=>sum+Number(item.discount||0),0)};
  }
};
