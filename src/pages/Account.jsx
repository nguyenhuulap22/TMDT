import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MapPin, Package, Palette, Heart, LockKeyhole, UserRound, LogOut } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { authService } from '../services/authService';
import { orderService } from '../services/orderService';
import { designService } from '../services/designService';
import { getMascot3DCharacter, mascot3dDesignService } from '../services/mascot3dService';
import { readJSON, writeJSON } from '../utils/storage';
import { money } from '../components/common';

const tabs=[['profile','Hồ sơ cá nhân',UserRound],['addresses','Địa chỉ giao hàng',MapPin],['orders','Đơn hàng của tôi',Package],['designs','Mascot của tôi',Palette],['favorites','Sản phẩm yêu thích',Heart],['password','Đổi mật khẩu',LockKeyhole]];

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
      {tab==='addresses'&&<Addresses user={user}/>}
      {tab==='orders'&&<Orders user={user}/>}
      {tab==='designs'&&<Mascots/>}
      {tab==='favorites'&&<Favorites/>}
      {tab==='password'&&<Password user={user}/>}
    </section>
  </main>;
}

function Profile({user,setUser}){
  const [form,setForm]=React.useState({...user,dob:user.dob||'',gender:user.gender||''});
  const [message,setMessage]=React.useState('');
  const save=async event=>{event.preventDefault();try{const result=await authService.updateUser(user.id,{name:form.name,phone:form.phone,dob:form.dob,gender:form.gender,avatar:form.avatar});setUser(result?.data||result);setMessage('Đã lưu hồ sơ cá nhân.')}catch(error){setMessage(error.message)}};
  const upload=event=>{const file=event.target.files?.[0];if(!file)return;if(file.size>512*1024){setMessage('Ảnh đại diện tối đa 512 KB.');return}const reader=new FileReader();reader.onload=()=>setForm({...form,avatar:reader.result});reader.readAsDataURL(file)};
  return <div><PageHead eyebrow="Tài khoản" title="Hồ sơ cá nhân" text="Quản lý thông tin hiển thị của bạn."/>{message&&<p className="account-message">{message}</p>}<form className="account-card account-profile" onSubmit={save}><div className="account-avatar">{form.avatar?<img src={form.avatar} alt="Ảnh đại diện"/>:<span>{form.name?.[0]||'U'}</span>}<label><input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload}/>Đổi ảnh</label></div><div className="account-fields"><Field label="Họ và tên" value={form.name} onChange={value=>setForm({...form,name:value})}/><Field label="Số điện thoại" value={form.phone||''} onChange={value=>setForm({...form,phone:value})}/><label>Email<input value={user.email} disabled/></label><Field label="Ngày sinh" type="date" value={form.dob||''} onChange={value=>setForm({...form,dob:value})}/><label>Giới tính<select value={form.gender||''} onChange={e=>setForm({...form,gender:e.target.value})}><option value="">Chọn giới tính</option><option>Nữ</option><option>Nam</option><option>Khác</option></select></label></div><button className="account-primary">Lưu thay đổi</button></form></div>;
}

function Addresses({user}) {
  const key=`idolmate-addresses:${user.id}`;
  const [items,setItems]=React.useState(readJSON(key,[]));
  const [draft,setDraft]=React.useState(null);
  const [message,setMessage]=React.useState('');
  const save=event=>{event.preventDefault();if(!draft.name||!draft.phone||!draft.address){setMessage('Vui lòng nhập đầy đủ thông tin địa chỉ.');return}const next=draft.id?items.map(item=>item.id===draft.id?draft:item):[...items,{...draft,id:`address-${Date.now()}`}];if(draft.default)next.forEach(item=>item.default=item.id=== (draft.id||next[next.length-1].id));writeJSON(key,next);setItems(next);setDraft(null);setMessage('Đã lưu địa chỉ.')}
  const remove=id=>{const next=items.filter(item=>item.id!==id);writeJSON(key,next);setItems(next)};
  const setDefault=id=>{const next=items.map(item=>({...item,default:item.id===id}));writeJSON(key,next);setItems(next)};
  return <div><PageHead eyebrow="Tài khoản" title="Địa chỉ giao hàng" text="Thêm và quản lý địa chỉ nhận hàng."/><button className="account-primary" onClick={()=>setDraft({name:'',phone:'',address:'',default:!items.length})}>+ Thêm địa chỉ</button>{draft&&<form className="account-card account-address-form" onSubmit={save}><Field label="Người nhận" value={draft.name} onChange={value=>setDraft({...draft,name:value})}/><Field label="Số điện thoại" value={draft.phone} onChange={value=>setDraft({...draft,phone:value})}/><Field label="Địa chỉ" value={draft.address} onChange={value=>setDraft({...draft,address:value})}/><label className="account-check"><input type="checkbox" checked={Boolean(draft.default)} onChange={e=>setDraft({...draft,default:e.target.checked})}/>Địa chỉ mặc định</label>{message&&<p className="account-message">{message}</p>}<div><button type="button" onClick={()=>setDraft(null)}>Hủy</button><button>Lưu địa chỉ</button></div></form>}<div className="account-address-list">{items.map(item=><article key={item.id}><div><b>{item.name}{item.default&&<span>Mặc định</span>}</b><p>{item.phone}</p><p>{item.address}</p></div><div><button onClick={()=>setDraft(item)}>Sửa</button><button onClick={()=>remove(item.id)}>Xóa</button>{!item.default&&<button onClick={()=>setDefault(item.id)}>Chọn mặc định</button>}</div></article>)}</div></div>;
}

function Orders({user}) {
  const navigate=useNavigate();
  const [orders,setOrders]=React.useState([]);
  const [status,setStatus]=React.useState('Tất cả');
  const [query,setQuery]=React.useState('');
  const [cancelOrder,setCancelOrder]=React.useState(null);
  const [reason,setReason]=React.useState('');
  const [message,setMessage]=React.useState('');
  const load=React.useCallback(()=>{orderService.list().then(result=>{const list=(result.data||result||[]).map(orderService.normalizeOrder);setOrders(list.filter(order=>order.userId===user.id||(!order.userId&&(order.email===user.email||order.customer===user.name))))})},[user]);
  React.useEffect(()=>{load();const refresh=()=>load();window.addEventListener('storage',refresh);window.addEventListener('idolmate-orders-updated',refresh);return()=>{window.removeEventListener('storage',refresh);window.removeEventListener('idolmate-orders-updated',refresh)}},[load]);
  const cancel=async()=>{if(!cancelOrder||!reason.trim())return;try{await orderService.cancelByCustomer(cancelOrder.id,user,reason);setCancelOrder(null);setReason('');setMessage('Đã hủy đơn hàng.');load()}catch(error){setMessage(error.message)}};
  const statuses=['Tất cả','Chờ xác nhận','Đã xác nhận','Đang chuẩn bị hàng','Đang giao hàng','Đã giao hàng','Đã hủy'];
  const filtered=orders.filter(order=>(status==='Tất cả'||order.deliveryStatus===status)&&(!query||`${order.id} ${(order.items||[]).map(item=>item.name).join(' ')}`.toLowerCase().includes(query.toLowerCase())));
  return (
    <div>
      <PageHead eyebrow="Tài khoản" title="Đơn hàng của tôi" text="Theo dõi, tìm kiếm và quản lý đơn hàng."/>
      <div className="order-history-tools">
        <input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Tìm mã đơn hoặc tên sản phẩm"/>
        <div className="order-status-tabs">{statuses.map(item=><button key={item} onClick={()=>setStatus(item)} className={status===item?'active':''}>{item}</button>)}</div>
      </div>
      {message&&<p className="account-message">{message}</p>}
      <div className="account-order-list">
        {filtered.map(order=>{
          const first=(order.items||[])[0];
          const quantity=(order.items||[]).reduce((sum,item)=>sum+Number(item.qty||0),0);
          return (
            <article className="order-history-card" key={order.id}>
              <div className="order-history-head">
                <div><b>{order.id}</b><small>{order.createdAt?new Date(order.createdAt).toLocaleString('vi-VN'):order.date}</small></div>
                <div><Status value={order.paymentStatus||'Chưa thanh toán'}/><Status value={order.deliveryStatus||order.status}/></div>
              </div>
              <div className="order-history-product">
                {first&&<img src={first.preview_image||first.image_url||first.image||''} alt="" onError={event=>event.currentTarget.style.display='none'}/>}
                <div><b>{first?.name||'Sản phẩm'}</b>{(order.items||[]).length>1&&<small>+{order.items.length-1} sản phẩm khác</small>}<span>Số lượng: {quantity}</span>{order.voucher&&<small>Voucher {order.voucher.code} · -{money(order.voucher.discount||0)}</small>}</div>
                <strong>{money(order.total)}</strong>
              </div>
              <div className="order-history-actions">
                <button onClick={()=>navigate(`/orders/${order.id}`)}>Xem chi tiết</button>
                <button onClick={()=>navigate(`/orders/${order.id}`)}>Theo dõi đơn hàng</button>
                {order.deliveryStatus==='Chờ xác nhận'&&<button className="danger" onClick={()=>setCancelOrder(order)}>Hủy đơn</button>}
                <button onClick={()=>navigate('/shop')}>Mua lại</button>
              </div>
            </article>
          );
        })}
        {!filtered.length&&<div className="account-empty">Không có đơn hàng phù hợp.</div>}
      </div>
      {cancelOrder&&<div className="order-modal-backdrop" onMouseDown={()=>setCancelOrder(null)}><div className="order-modal" onMouseDown={event=>event.stopPropagation()}><h2>Hủy đơn {cancelOrder.id}</h2><textarea value={reason} onChange={event=>setReason(event.target.value)} placeholder="Lý do hủy đơn"/><div><button onClick={()=>setCancelOrder(null)}>Không hủy</button><button disabled={!reason.trim()} onClick={cancel}>Xác nhận hủy</button></div></div></div>}
    </div>
  );
}

function Status({value}){const danger=String(value).includes('hủy')||String(value).includes('thất bại');const success=String(value).includes('Đã')||String(value).includes('thành công');return <span className={`order-status-badge ${danger?'danger':success?'success':'pending'}`}>{value}</span>}

function Mascots() {
  const [designs, setDesigns] = React.useState([]);
  const [legacyDesigns, setLegacyDesigns] = React.useState([]);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    designService.list()
      .then(result => setLegacyDesigns(result.data || result || []))
      .catch(loadError => setError(loadError.message || 'Không thể tải thiết kế cũ.'));
    try {
      setDesigns(mascot3dDesignService.list());
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải thiết kế 3D.');
    }
  }, []);
  return (
    <div>
      <PageHead eyebrow="Tài khoản" title="Mascot của tôi" text="Thiết kế mascot 3D đã lưu trên thiết bị."/>
      {error && <p role="alert" className="account-message">{error}</p>}
      {designs.length ? (
        <div className="account-address-list">
          {designs.map(item => (
            <article key={item.id}>
              <div><b>{item.name}</b><p>{getMascot3DCharacter(item.mascot_id).name} · {money(item.total)}</p></div>
              <Link to={`/studio-3d?id=${item.id}`}>Mở thiết kế</Link>
            </article>
          ))}
        </div>
      ) : <div className="account-empty">Chưa có thiết kế 3D nào. <Link to="/studio-3d">Tạo mascot ngay</Link></div>}
      {legacyDesigns.length > 0 && (
        <section className="mt-6">
          <h2 className="font-bold">Thiết kế 2D cũ · chỉ lưu trữ</h2>
          <div className="account-address-list mt-3">
            {legacyDesigns.map(item => <article key={item.id}><b>{item.name || 'Thiết kế cũ'}</b><span>Được giữ nguyên, không chỉnh sửa trong Studio 3D</span></article>)}
          </div>
        </section>
      )}
    </div>
  );
}
function Favorites(){const ids=readJSON('idolcraft-favorites',[]);return <div><PageHead eyebrow="Tài khoản" title="Sản phẩm yêu thích" text="Danh sách sản phẩm bạn đã lưu."/><div className="account-empty">{ids.length?`${ids.length} sản phẩm yêu thích.`:'Chưa có sản phẩm yêu thích.'}</div></div>}
function Password({user}){const [form,setForm]=React.useState({current:'',next:'',confirm:''});const [message,setMessage]=React.useState('');const submit=async event=>{event.preventDefault();if(form.next.length<8){setMessage('Mật khẩu mới tối thiểu 8 ký tự.');return}if(form.next!==form.confirm){setMessage('Mật khẩu xác nhận không khớp.');return}try{await authService.changePassword(user.id,form.current,form.next);setMessage('Đổi mật khẩu thành công.');setForm({current:'',next:'',confirm:''})}catch(error){setMessage(error.message)}};return <div><PageHead eyebrow="Bảo mật" title="Đổi mật khẩu" text="Cập nhật mật khẩu đăng nhập."/><form className="account-card account-password" onSubmit={submit}><Field label="Mật khẩu hiện tại" type="password" value={form.current} onChange={value=>setForm({...form,current:value})}/><Field label="Mật khẩu mới" type="password" value={form.next} onChange={value=>setForm({...form,next:value})}/><Field label="Xác nhận mật khẩu mới" type="password" value={form.confirm} onChange={value=>setForm({...form,confirm:value})}/>{message&&<p className="account-message">{message}</p>}<button className="account-primary">Đổi mật khẩu</button></form></div>}

function PageHead({eyebrow,title,text}){return <div className="account-page-head"><p>{eyebrow}</p><h1>{title}</h1><span>{text}</span></div>}
function Field({label,value,onChange,type='text'}){return <label>{label}<input type={type} value={value} onChange={e=>onChange(e.target.value)} required={type!=='date'}/></label>}
