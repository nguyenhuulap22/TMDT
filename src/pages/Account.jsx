import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MapPin, Package, Palette, Heart, LockKeyhole, UserRound, LogOut, Star } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { authService } from '../services/authService';
import { getRegistrationPasswordError } from '../services/registrationValidation';
import { orderService } from '../services/orderService';
import { designService } from '../services/designService';
import { addressService } from '../services/addressService';
import { money } from '../components/common';
import CustomerReviews from '../components/reviews/CustomerReviews';
import { useShopStore } from '../stores/useShopStore';

const tabs=[['profile','Hồ sơ cá nhân',UserRound],['addresses','Địa chỉ giao hàng',MapPin],['orders','Đơn hàng của tôi',Package],['reviews','Đánh giá của tôi',Star],['designs','Mascot của tôi',Palette],['favorites','Sản phẩm yêu thích',Heart],['password','Đổi mật khẩu',LockKeyhole]];

export default function Account(){
  const user=useAuthStore(state=>state.user);
  const setUser=useAuthStore(state=>state.setUser);
  const logout=useAuthStore(state=>state.logout);
  const location=useLocation();
  const requested=location.pathname.split('/')[2];
  const [tab,setTab]=React.useState(tabs.some(item=>item[0]===requested)?requested:'profile');
  React.useEffect(()=>{if(tabs.some(item=>item[0]===requested))setTab(requested)},[requested]);

  return <main className="account-dashboard container">
    <aside className="account-sidebar"><div className="account-user"><div>{user.name?.[0]||'U'}</div><b>{user.name}</b><small>{user.email}</small></div>
      <nav>{tabs.map(([id,label,Icon])=><Link key={id} to={id==='profile'?'/account':`/account/${id}`} onClick={()=>setTab(id)} className={tab===id?'active':''}><Icon size={17}/>{label}</Link>)}</nav>
      <button className="account-logout" onClick={()=>{logout();window.location.href='/';}}><LogOut size={17}/>Đăng xuất</button>
    </aside>
    <section className="account-content">
      {tab==='profile'&&<Profile user={user} setUser={setUser}/>}
      {tab==='addresses'&&<Addresses/>}
      {tab==='orders'&&<Orders user={user}/>}
      {tab==='reviews'&&<CustomerReviews/>}
      {tab==='designs'&&<Mascots/>}
      {tab==='favorites'&&<Favorites/>}
      {tab==='password'&&<Password user={user}/>}
    </section>
  </main>;
}

function Profile({user,setUser}){
  const [form,setForm]=React.useState({name:user.name||'',phone:user.phone||''});
  const [message,setMessage]=React.useState('');
  const [emailVerifiedAt,setEmailVerifiedAt]=React.useState(user.emailVerifiedAt||null);
  const [loading,setLoading]=React.useState(true);
  const [saving,setSaving]=React.useState(false);
  const [error,setError]=React.useState('');
  React.useEffect(()=>{
    let active=true;
    authService.getProfileBackend().then(profile=>{
      if(!active)return;
      setForm({name:profile.name||'',phone:profile.phone||''});
      setEmailVerifiedAt(profile.emailVerifiedAt);
      setUser(profile);
    }).catch(loadError=>{
      if(active)setError(loadError.message||'Không thể tải hồ sơ tài khoản.');
    }).finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[setUser]);
  const save=async event=>{
    event.preventDefault();
    setError('');
    setMessage('');
    if(!form.name.trim())return setError('Vui lòng nhập họ và tên.');
    if(form.phone.trim().length>15)return setError('Số điện thoại không được vượt quá 15 ký tự.');
    setSaving(true);
    try{
      const profile=await authService.updateUser(user.id,{fullName:form.name.trim(),phone:form.phone.trim()||null});
      setUser(profile);
      setMessage('Đã lưu hồ sơ cá nhân.');
    }catch(saveError){
      setError(saveError.message||'Không thể lưu hồ sơ.');
    }finally{
      setSaving(false);
    }
  };
  return <div>
    <PageHead eyebrow="Tài khoản" title="Hồ sơ cá nhân" text="Quản lý thông tin được phép chỉnh sửa."/>
    {message&&<p role="status" className="account-message">{message}</p>}
    {error&&<p role="alert" className="account-message account-error">{error}</p>}
    {loading?<div className="account-empty">Đang tải hồ sơ...</div>:<form className="account-card account-profile" onSubmit={save}>
      <div className="account-avatar"><span>{form.name?.[0]||'U'}</span></div>
      <div className="account-fields">
        <Field label="Họ và tên" value={form.name} onChange={value=>setForm({...form,name:value})}/>
        <label>Số điện thoại<input type="tel" maxLength="15" value={form.phone} onChange={event=>setForm({...form,phone:event.target.value})}/></label>
        <label>Email<input value={user.email} disabled/></label>
        <label>Xác minh email<input value={emailVerifiedAt?'Đã xác minh':'Chưa xác minh'} disabled/></label>
      </div>
      <button className="account-primary" disabled={saving}>{saving?'Đang lưu...':'Lưu thay đổi'}</button>
    </form>}
  </div>;
}

function Addresses() {
  const [items,setItems]=React.useState([]);
  const [draft,setDraft]=React.useState(null);
  const [message,setMessage]=React.useState('');
  const [error,setError]=React.useState('');
  const [loading,setLoading]=React.useState(true);
  const [saving,setSaving]=React.useState(false);
  const load=React.useCallback(async()=>{
    setLoading(true);
    setError('');
    try{
      setItems(await addressService.listBackend());
    }catch(loadError){
      setError(loadError.message||'Không thể tải địa chỉ.');
    }finally{
      setLoading(false);
    }
  },[]);
  React.useEffect(()=>{load()},[load]);
  const save=async event=>{
    event.preventDefault();
    setMessage('');
    setError('');
    const fields={
      recipientName:draft.recipientName.trim(),
      phone:draft.phone.trim(),
      province:draft.province.trim(),
      district:draft.district.trim()||null,
      ward:draft.ward.trim(),
      streetAddress:draft.streetAddress.trim()
    };
    if(Object.entries(fields).some(([key,value])=>key!=='district'&&!value)){
      setError('Vui lòng nhập đầy đủ thông tin địa chỉ bắt buộc.');
      return;
    }
    setSaving(true);
    try{
      let saved;
      if(draft.id){
        saved=await addressService.updateBackend(draft.id,fields);
        if(draft.isDefault&&!items.find(item=>item.id===draft.id)?.isDefault){
          saved=await addressService.setDefaultBackend(draft.id);
        }
      }else{
        saved=await addressService.createBackend({...fields,isDefault:Boolean(draft.isDefault)});
      }
      setDraft(null);
      setMessage('Đã lưu địa chỉ.');
      await load();
      return saved;
    }catch(saveError){
      setError(saveError.message||'Không thể lưu địa chỉ.');
    }finally{
      setSaving(false);
    }
  };
  const remove=async address=>{
    if(!window.confirm(address.isDefault
      ? 'Xóa địa chỉ mặc định? Hệ thống sẽ chọn địa chỉ khác làm mặc định; nếu không có địa chỉ thay thế thì không thể xóa.'
      : 'Bạn có chắc muốn xóa địa chỉ này?'))return;
    setError('');
    setMessage('');
    try{
      await addressService.deleteBackend(address.id);
      setMessage('Đã xóa địa chỉ.');
      await load();
    }catch(deleteError){
      setError(deleteError.message||'Không thể xóa địa chỉ.');
    }
  };
  const setDefault=async address=>{
    setError('');
    setMessage('');
    try{
      await addressService.setDefaultBackend(address.id);
      setMessage('Đã chọn địa chỉ mặc định.');
      await load();
    }catch(defaultError){
      setError(defaultError.message||'Không thể chọn địa chỉ mặc định.');
    }
  };
  const emptyDraft={recipientName:'',phone:'',province:'',district:'',ward:'',streetAddress:'',isDefault:!items.length};
  return <div>
    <PageHead eyebrow="Tài khoản" title="Địa chỉ giao hàng" text="Địa chỉ được lưu trong tài khoản; đơn hàng cũ giữ nguyên địa chỉ snapshot."/>
    {message&&<p role="status" className="account-message">{message}</p>}
    {error&&<p role="alert" className="account-message account-error">{error}</p>}
    <button className="account-primary" onClick={()=>{setMessage('');setError('');setDraft(emptyDraft)}}>+ Thêm địa chỉ</button>
    {draft&&<form className="account-card account-address-form" onSubmit={save}>
      <Field label="Người nhận" value={draft.recipientName} onChange={value=>setDraft({...draft,recipientName:value})}/>
      <label>Số điện thoại<input required maxLength="15" value={draft.phone} onChange={event=>setDraft({...draft,phone:event.target.value})}/></label>
      <label>Tỉnh / Thành phố<input required maxLength="100" value={draft.province} onChange={event=>setDraft({...draft,province:event.target.value})}/></label>
      <label>Quận / Huyện<input maxLength="100" value={draft.district||''} onChange={event=>setDraft({...draft,district:event.target.value})}/></label>
      <label>Phường / Xã<input required maxLength="100" value={draft.ward} onChange={event=>setDraft({...draft,ward:event.target.value})}/></label>
      <label className="account-address-street">Địa chỉ cụ thể<input required maxLength="255" value={draft.streetAddress} onChange={event=>setDraft({...draft,streetAddress:event.target.value})}/></label>
      <label className="account-check"><input type="checkbox" checked={Boolean(draft.isDefault)} onChange={event=>setDraft({...draft,isDefault:event.target.checked})}/>Đặt làm địa chỉ mặc định</label>
      <div><button type="button" disabled={saving} onClick={()=>setDraft(null)}>Hủy</button><button disabled={saving}>{saving?'Đang lưu...':'Lưu địa chỉ'}</button></div>
    </form>}
    {loading?<div className="account-empty">Đang tải địa chỉ...</div>:items.length?<div className="account-address-list">{items.map(item=><article key={item.id}>
      <div><b>{item.recipientName}{item.isDefault&&<span>Mặc định</span>}</b><p>{item.phone}</p><p>{[item.streetAddress,item.ward,item.district,item.province].filter(Boolean).join(', ')}</p></div>
      <div><button onClick={()=>{setError('');setMessage('');setDraft({...item})}}>Sửa</button><button onClick={()=>remove(item)}>Xóa</button>{!item.isDefault&&<button onClick={()=>setDefault(item)}>Chọn mặc định</button>}</div>
    </article>)}</div>:<div className="account-empty">Bạn chưa lưu địa chỉ giao hàng nào.</div>}
  </div>;
}

function Orders({user}) {
  const navigate=useNavigate();
  const [orders,setOrders]=React.useState([]);
  const [status,setStatus]=React.useState('Tất cả');
  const [query,setQuery]=React.useState('');
  const [cancelOrder,setCancelOrder]=React.useState(null);
  const [reason,setReason]=React.useState('');
  const [message,setMessage]=React.useState('');
  const [loading,setLoading]=React.useState(true);
  const [error,setError]=React.useState('');
  const load=React.useCallback(async()=>{
    setLoading(true);
    setError('');
    try {
      const result=await orderService.list();
      const list=(result.data||result||[]).map(orderService.normalizeOrder);
      setOrders(list.filter(order=>String(order.userId)===String(user.id)||(!order.userId&&(order.email===user.email||order.customer===user.name))));
    } catch(loadError) {
      setError(loadError.message||'Không thể tải đơn hàng.');
    } finally {
      setLoading(false);
    }
  },[user]);
  React.useEffect(()=>{load()},[load]);
  const cancel=async()=>{if(!cancelOrder||!reason.trim())return;try{await orderService.cancelByCustomer(cancelOrder.id,user,reason);setCancelOrder(null);setReason('');setMessage('Đã hủy đơn hàng.');load()}catch(error){setMessage(error.message)}};
  const statuses=['Tất cả','Chờ xác nhận','Đã xác nhận','Đang chuẩn bị hàng','Đang giao hàng','Đã giao hàng','Đã hủy'];
  const filtered=orders.filter(order=>(status==='Tất cả'||order.deliveryStatus===status)&&(!query||`${order.orderCode||order.id} ${(order.items||[]).map(item=>item.name).join(' ')}`.toLowerCase().includes(query.toLowerCase())));
  return (
    <div className="account-orders-page">
      <PageHead eyebrow="Tài khoản" title="Đơn hàng của tôi" text="Theo dõi, tìm kiếm và quản lý đơn hàng."/>
      <div className="account-orders-tools">
        <input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Tìm mã đơn hoặc tên sản phẩm"/>
        <div className="account-orders-filters">{statuses.map(item=><button key={item} onClick={()=>setStatus(item)} className={status===item?'active':''}>{item}</button>)}</div>
      </div>
      {message&&<p className="account-message">{message}</p>}
      <div className="account-orders-list">
        {loading&&<p className="account-message">Đang tải đơn hàng...</p>}
        {error&&<p role="alert" className="account-message account-error">{error}</p>}
        {!loading&&!error&&filtered.map(order=>{
          return (
            <article className="account-orders-card" key={order.id}>
              <div className="account-orders-head">
                <div className="account-orders-ident">
                  <b>{order.orderCode||order.id}</b>
                  <small>{order.createdAt?new Date(order.createdAt).toLocaleString('vi-VN'):order.date}</small>
                  <small className="account-orders-meta">{order.paymentMethod==='bank'?'Chuyển khoản':order.paymentMethod==='online'?'IDOLMATE Pay':'COD'}{order.shipment?.statusLabel?` · ${order.shipment.statusLabel}`:''}</small>
                </div>
                <div className="account-orders-statuses"><Status value={order.paymentStatus||'Chưa thanh toán'}/><Status value={order.deliveryStatus||order.status}/></div>
              </div>
              <div className="account-orders-products">
                {(order.items||[]).length?order.items.map((item,index)=>(
                  <div className="account-orders-product" key={item.id||index}>
                    {item.preview_image||item.image_url||item.image
                      ?<img src={item.preview_image||item.image_url||item.image} alt="" onError={event=>event.currentTarget.style.display='none'}/>
                      :<span className="account-orders-product-placeholder"/>}
                    <div><b>{item.name||'Sản phẩm'}</b><span>Số lượng: {item.qty}</span>{index===0&&order.voucher&&<small>Voucher {order.voucher.code} · -{money(order.voucher.discount||0)}</small>}</div>
                    <strong>{money(Number(item.price||0)*Number(item.qty||0))}</strong>
                  </div>
                )):<div className="account-orders-product"><span>Thông tin sản phẩm không khả dụng</span><strong>{money(order.total)}</strong></div>}
              </div>
              <div className="account-orders-footer">
                <strong className="account-orders-total">Tổng đơn: {money(order.total)}</strong>
                <div className="account-orders-actions">
                  {['Chờ xác nhận','Đã xác nhận'].includes(order.deliveryStatus)&&<button className="danger" onClick={()=>setCancelOrder(order)}>Hủy đơn</button>}
                  {order.deliveryStatus==='Đã giao hàng' && (order.items||[]).some(item=>item.variantId)&&
                    <button className="primary" onClick={()=>{
                      const item=(order.items||[]).find(value=>value.variantId);
                      navigate('/account/reviews',{state:{orderItemId:item?.id}});
                    }}>Đánh giá sản phẩm</button>}
                  <button onClick={()=>navigate('/shop')}>Mua lại</button>
                  <button onClick={()=>navigate(`/orders/${order.id}`)}>Theo dõi đơn hàng</button>
                  <button className="primary" onClick={()=>navigate(`/orders/${order.id}`)}>Xem chi tiết</button>
                </div>
              </div>
            </article>
          );
        })}
        {!loading&&!error&&!filtered.length&&<div className="account-empty">Không có đơn hàng phù hợp.</div>}
      </div>
      {cancelOrder&&<div className="order-modal-backdrop" onMouseDown={()=>setCancelOrder(null)}><div className="order-modal" onMouseDown={event=>event.stopPropagation()}><h2>Hủy đơn {cancelOrder.id}</h2><textarea value={reason} onChange={event=>setReason(event.target.value)} placeholder="Lý do hủy đơn"/><div><button onClick={()=>setCancelOrder(null)}>Không hủy</button><button disabled={!reason.trim()} onClick={cancel}>Xác nhận hủy</button></div></div></div>}
    </div>
  );
}

function Status({value}){const danger=String(value).includes('hủy')||String(value).includes('thất bại');const success=String(value).includes('Đã')||String(value).includes('thành công');return <span className={`account-orders-badge ${danger?'danger':success?'success':'pending'}`}>{value}</span>}

function Mascots(){
  const [items,setItems]=React.useState([]);
  const [loading,setLoading]=React.useState(true);
  const [error,setError]=React.useState('');
  React.useEffect(()=>{
    let active=true;
    designService.list({page:1,limit:100}).then(result=>{
      if(active)setItems(result.data||[]);
    }).catch(loadError=>{
      if(active)setError(loadError.message||'Không thể tải thiết kế Mascot.');
    }).finally(()=>{
      if(active)setLoading(false);
    });
    return()=>{active=false};
  },[]);
  return <div>
    <PageHead eyebrow="Tài khoản" title="Mascot của tôi" text="Thiết kế mascot đã lưu."/>
    <div className="account-empty">
      {loading?'Đang tải thiết kế...':error?<p role="alert">{error}</p>:items.length?items.map(item=><div key={item.id} className="flex items-center justify-between gap-3">
        <div><b>{item.designName||item.name}</b><small className="block">{item.sizeCmSnapshot?`${item.sizeCmSnapshot} cm`:''}</small></div>
        <Link to={`/studio?id=${item.id}`}>Mở Studio</Link>
      </div>):<>Chưa có thiết kế Mascot nào.<br/><Link to="/studio">Tạo mascot ngay</Link></>}
    </div>
  </div>;
}
function Favorites(){const ids=useShopStore(state=>state.favorites);return <div><PageHead eyebrow="Tài khoản" title="Sản phẩm yêu thích" text="Danh sách sản phẩm bạn đã lưu."/><div className="account-empty">{ids.length?`${ids.length} sản phẩm yêu thích.`:'Chưa có sản phẩm yêu thích.'}</div></div>}
function Password({user}){
  const setUser=useAuthStore(state=>state.setUser);
  const [form,setForm]=React.useState({current:'',next:'',confirm:''});
  const [message,setMessage]=React.useState('');
  const [error,setError]=React.useState('');
  const [saving,setSaving]=React.useState(false);
  const submit=async event=>{
    event.preventDefault();
    setMessage('');
    setError('');
    const passwordError=getRegistrationPasswordError(form.next);
    if(passwordError){setError(passwordError);return}
    if(form.next!==form.confirm){setError('Mật khẩu xác nhận không khớp.');return}
    setSaving(true);
    try{
      const updated=await authService.changePassword(user.id,form.current,form.next);
      setUser(updated);
      setMessage('Đổi mật khẩu thành công. Các phiên đăng nhập khác đã bị thu hồi.');
      setForm({current:'',next:'',confirm:''});
    }catch(changeError){
      setError(changeError.message||'Không thể đổi mật khẩu.');
    }finally{
      setSaving(false);
    }
  };
  return <div>
    <PageHead eyebrow="Bảo mật" title="Đổi mật khẩu" text="Nhập mật khẩu hiện tại để xác nhận thay đổi."/>
    {message&&<p role="status" className="account-message">{message}</p>}
    {error&&<p role="alert" className="account-message account-error">{error}</p>}
    <form className="account-card account-password" onSubmit={submit}>
      <Field label="Mật khẩu hiện tại" type="password" value={form.current} onChange={value=>setForm({...form,current:value})}/>
      <Field label="Mật khẩu mới" type="password" value={form.next} onChange={value=>setForm({...form,next:value})}/>
      <Field label="Xác nhận mật khẩu mới" type="password" value={form.confirm} onChange={value=>setForm({...form,confirm:value})}/>
      <button className="account-primary" disabled={saving}>{saving?'Đang cập nhật...':'Đổi mật khẩu'}</button>
    </form>
  </div>;
}

function PageHead({eyebrow,title,text}){return <div className="account-page-head"><p>{eyebrow}</p><h1>{title}</h1><span>{text}</span></div>}
function Field({label,value,onChange,type='text'}){return <label>{label}<input type={type} value={value} onChange={e=>onChange(e.target.value)} required={type!=='date'}/></label>}
