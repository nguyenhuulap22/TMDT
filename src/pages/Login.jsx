import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/useAuthStore';
import { useShopStore } from '../stores/useShopStore';

export default function Login() {
  const [form,setForm]=React.useState({email:'',password:''});
  const [remember,setRemember]=React.useState(true);
  const [show,setShow]=React.useState(false);
  const [error,setError]=React.useState('');
  const [busy,setBusy]=React.useState(false);
  const loginWithBackend=useAuthStore(state=>state.loginWithBackend);
  const switchUser=useShopStore(state=>state.switchUser);
  const navigate=useNavigate();
  const location=useLocation();

  const submit=async event=>{
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const requested=location.state?.from;
      const user=await loginWithBackend(form.email,form.password,remember);
      switchUser(user);
      const redirect=user.role==='admin'
        ? requested?.startsWith('/admin') ? requested : '/admin'
        : requested || '/';
      navigate(redirect,{
        replace:true,
        ...(location.state?.checkoutState ? { state: location.state.checkoutState } : {})
      });
    } catch (loginError) { setError(loginError.message || 'Đăng nhập thất bại.'); }
    finally { setBusy(false); }
  };

  return <main className="auth-page"><section className="auth-art"><Link to="/" className="auth-brand"><span>✿</span><div><b>IDOLMATE</b><small>YOUR IDOL, YOUR STYLE</small></div></Link><div className="auth-art-copy"><p>Chào mừng trở lại</p><h1>Thế giới mascot<br/>của riêng bạn.</h1></div></section>
    <section className="auth-form-wrap"><div className="auth-form"><p className="auth-mobile-brand">✿ IDOLMATE</p><h1>Đăng nhập</h1><p className="auth-subtitle">Tiếp tục hành trình cùng mascot idol của bạn.</p>
      {location.state?.message&&<div role="status" className="auth-success">{location.state.message}</div>}
      {error&&<div role="alert" className="auth-error">{error}</div>}
      <form onSubmit={submit}>
        <label>Email<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="ban@email.com" required/></label>
        <label>Mật khẩu<div className="auth-password"><input type={show?'text':'password'} value={form.password} onChange={e=>setForm({...form,password:e.target.value})} placeholder="Nhập mật khẩu" required/><button type="button" onClick={()=>setShow(!show)} aria-label={show?'Ẩn mật khẩu':'Hiện mật khẩu'}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></label>
        <Link className="auth-forgot-link" to="/forgot-password">Quên mật khẩu?</Link>
        <label className="auth-check"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)} /> Ghi nhớ đăng nhập</label>
        <button disabled={busy} className="auth-submit">{busy?'Đang đăng nhập...':'Đăng nhập'}</button>
      </form>
      <p className="auth-switch">Chưa có tài khoản? <Link to="/register" state={location.state}>Đăng ký ngay</Link></p>
      <p className="auth-note">Đăng nhập bảo mật qua tài khoản IDOLMATE.</p>
    </div></section>
  </main>;
}
