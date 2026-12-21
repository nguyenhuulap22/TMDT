import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { authService } from '../services/authService';
import {
  getRegistrationPasswordError,
  getRegistrationPhoneError
} from '../services/registrationValidation';
import { useAuthStore } from '../stores/useAuthStore';
import { useShopStore } from '../stores/useShopStore';

export default function Register() {
  const [form,setForm]=React.useState({name:'',username:'',email:'',phone:'',password:'',confirmPassword:'',terms:false});
  const [show,setShow]=React.useState(false);
  const [errors,setErrors]=React.useState({});
  const [busy,setBusy]=React.useState(false);
  const navigate=useNavigate();
  const setUser=useAuthStore(state=>state.setUser);
  const switchUser=useShopStore(state=>state.switchUser);
  const update=(key,value)=>setForm(previous=>({...previous,[key]:value}));

  const submit=async event=>{
    event.preventEvent?.();
    event.preventDefault();
    const next={};
    if(form.name.trim().length<2)next.name='Vui lòng nhập họ và tên.';
    if(!form.username.trim())next.username='Vui lòng nhập username.';
    if(!/^\S+@\S+\.\S+$/.test(form.email))next.email='Email không đúng định dạng.';
    const phoneError=getRegistrationPhoneError(form.phone);
    if(phoneError)next.phone=phoneError;
    const passwordError=getRegistrationPasswordError(form.password);
    if(passwordError)next.password=passwordError;
    if(form.confirmPassword!==form.password)next.confirmPassword='Mật khẩu xác nhận không khớp.';
    if(!form.terms)next.terms='Vui lòng đồng ý với điều khoản sử dụng.';
    setErrors(next);
    if(Object.keys(next).length)return;
    setBusy(true);
    try {
      const user=await authService.registerWithBackend(form);
      setUser(user);
      switchUser(user);
      navigate('/account',{replace:true});
    }
    catch(error){ setErrors({email:error.message}); }
    finally { setBusy(false); }
  };

  const field=(key,label,type='text',placeholder='')=> <label>{label}<input type={type} value={form[key]} onChange={e=>update(key,e.target.value)} placeholder={placeholder}/>{errors[key]&&<small className="auth-field-error">{errors[key]}</small>}</label>;
  return <main className="auth-page register-page"><section className="auth-art"><Link to="/" className="auth-brand"><span>✿</span><div><b>IDOLMATE</b><small>YOUR IDOL, YOUR STYLE</small></div></Link><div className="auth-art-copy"><p>Tạo tài khoản</p><h1>Nhân vật của bạn,<br/>thế giới của bạn.</h1></div></section>
    <section className="auth-form-wrap"><div className="auth-form register-form"><p className="auth-mobile-brand">✿ IDOLMATE</p><h1>Đăng ký</h1><p className="auth-subtitle">Tạo tài khoản customer để bắt đầu trải nghiệm.</p>
      <form onSubmit={submit}>
        {field('name','Họ và tên','text','Tên của bạn')}
        {field('username','Username','text','Tên đăng nhập')}
        {field('email','Email','email','ban@email.com')}
        {field('phone','Số điện thoại','tel','0901234567')}
        <label>Mật khẩu<div className="auth-password"><input type={show?'text':'password'} value={form.password} onChange={e=>update('password',e.target.value)} placeholder="Tối thiểu 8 ký tự"/><button type="button" onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>{errors.password&&<small className="auth-field-error">{errors.password}</small>}</label>
        {field('confirmPassword','Xác nhận mật khẩu','password','Nhập lại mật khẩu')}
        <label className="auth-check auth-terms"><input type="checkbox" checked={form.terms} onChange={e=>update('terms',e.target.checked)} /> Đồng ý với điều khoản sử dụng.{errors.terms&&<small className="auth-field-error">{errors.terms}</small>}</label>
        <button disabled={busy} className="auth-submit">{busy?'Đang tạo tài khoản...':'Tạo tài khoản'}</button>
      </form>
      <p className="auth-switch">Đã có tài khoản? <Link to="/login">Đăng nhập</Link></p>
    </div></section>
  </main>;
}
