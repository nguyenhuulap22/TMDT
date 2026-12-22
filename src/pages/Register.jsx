import React from 'react';
import { Eye, EyeOff, MailCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { authService } from '../services/authService';
import {
  getRegistrationPasswordError,
  getRegistrationPhoneError
} from '../services/registrationValidation';
import { useAuthStore } from '../stores/useAuthStore';
import { useShopStore } from '../stores/useShopStore';

const OTP_LENGTH = 6;

function formatCountdown(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = String(seconds % 60).padStart(2, '0');
  return `${minutes}:${remainder}`;
}

export default function Register() {
  const [form, setForm] = React.useState({
    name: '',
    username: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    terms: false
  });
  const [show, setShow] = React.useState(false);
  const [errors, setErrors] = React.useState({});
  const [busy, setBusy] = React.useState(false);
  const [challenge, setChallenge] = React.useState(null);
  const [otp, setOtp] = React.useState('');
  const [otpError, setOtpError] = React.useState('');
  const [expirySeconds, setExpirySeconds] = React.useState(0);
  const [resendSeconds, setResendSeconds] = React.useState(0);
  const otpInputs = React.useRef([]);
  const navigate = useNavigate();
  const setUser = useAuthStore(state => state.setUser);
  const switchUser = useShopStore(state => state.switchUser);
  const notify = useShopStore(state => state.notify);
  const update = (key, value) => setForm(previous => ({ ...previous, [key]: value }));

  React.useEffect(() => {
    if (!challenge) return undefined;
    otpInputs.current[0]?.focus();
    const updateCountdowns = () => {
      setExpirySeconds(Math.max(
        0,
        Math.ceil((Date.parse(challenge.expiresAt) - Date.now()) / 1000)
      ));
      setResendSeconds(Math.max(
        0,
        Math.ceil((Date.parse(challenge.resendAvailableAt) - Date.now()) / 1000)
      ));
    };
    updateCountdowns();
    const timer = window.setInterval(updateCountdowns, 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  const submit = async event => {
    event.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Vui lòng nhập họ và tên.';
    if (!form.username.trim()) next.username = 'Vui lòng nhập username.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) next.email = 'Email không đúng định dạng.';
    const phoneError = getRegistrationPhoneError(form.phone);
    if (phoneError) next.phone = phoneError;
    const passwordError = getRegistrationPasswordError(form.password);
    if (passwordError) next.password = passwordError;
    if (form.confirmPassword !== form.password) {
      next.confirmPassword = 'Mật khẩu xác nhận không khớp.';
    }
    if (!form.terms) next.terms = 'Vui lòng đồng ý với điều khoản sử dụng.';
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    setOtpError('');
    try {
      const nextChallenge = await authService.startRegistration(form);
      setChallenge(nextChallenge);
      setOtp('');
      setErrors({});
    } catch (error) {
      setErrors({ email: error.message });
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async event => {
    event.preventDefault();
    if (!challenge || otp.length !== OTP_LENGTH) {
      setOtpError('Vui lòng nhập đủ 6 chữ số.');
      return;
    }
    if (!expirySeconds) {
      setOtpError('Mã xác thực đã hết hạn. Hãy gửi lại mã mới.');
      return;
    }

    setBusy(true);
    setOtpError('');
    try {
      const user = await authService.verifyRegistrationOtp(challenge, otp, form);
      setUser(user);
      switchUser(user);
      notify('Đăng ký tài khoản thành công!');
      navigate('/', { replace: true });
    } catch (error) {
      setOtpError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const resendOtp = async () => {
    if (!challenge || resendSeconds > 0 || busy) return;
    setBusy(true);
    setOtpError('');
    try {
      const updatedChallenge = await authService.resendRegistrationOtp(challenge);
      setChallenge(previous => ({ ...previous, ...updatedChallenge }));
      setOtp('');
      otpInputs.current[0]?.focus();
    } catch (error) {
      setOtpError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const updateOtp = (index, value) => {
    const digits = value.replace(/\D/g, '').slice(0, OTP_LENGTH - index);
    const next = Array.from({ length: OTP_LENGTH }, (_, position) => otp[position] || '');
    if (!digits) {
      next[index] = '';
    } else {
      [...digits].forEach((digit, offset) => {
        next[index + offset] = digit;
      });
    }
    setOtp(next.join(''));
    if (digits) {
      const nextIndex = Math.min(index + digits.length, OTP_LENGTH - 1);
      window.requestAnimationFrame(() => otpInputs.current[nextIndex]?.focus());
    }
  };

  const pasteOtp = event => {
    const digits = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!digits) return;
    event.preventDefault();
    setOtp(digits);
    const nextIndex = Math.min(digits.length, OTP_LENGTH - 1);
    window.requestAnimationFrame(() => otpInputs.current[nextIndex]?.focus());
  };

  const field = (key, label, type = 'text', placeholder = '') => (
    <label key={key}>
      {label}
      <input
        type={type}
        value={form[key]}
        onChange={event => update(key, event.target.value)}
        placeholder={placeholder}
      />
      {errors[key] && <small className="auth-field-error">{errors[key]}</small>}
    </label>
  );

  return (
    <main className="auth-page register-page">
      <section className="auth-art">
        <Link to="/" className="auth-brand">
          <span>✿</span>
          <div><b>IDOLMATE</b><small>YOUR IDOL, YOUR STYLE</small></div>
        </Link>
        <div className="auth-art-copy">
          <p>Tạo tài khoản</p>
          <h1>Nhân vật của bạn,<br />thế giới của bạn.</h1>
        </div>
      </section>
      <section className="auth-form-wrap">
        <div className="auth-form register-form">
          <p className="auth-mobile-brand">✿ IDOLMATE</p>
          {challenge ? (
            <>
              <div className="registration-otp-icon"><MailCheck size={24} /></div>
              <h1>Xác thực email</h1>
              <p className="auth-subtitle">
                Nhập mã 6 chữ số đã gửi đến <b>{challenge.email}</b>.
              </p>
              <form onSubmit={verifyOtp}>
                <div className="registration-otp-inputs" aria-label="Mã xác thực gồm 6 chữ số">
                  {Array.from({ length: OTP_LENGTH }, (_, index) => (
                    <input
                      key={index}
                      ref={element => { otpInputs.current[index] = element; }}
                      aria-label={`Chữ số ${index + 1}`}
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      inputMode="numeric"
                      maxLength={1}
                      pattern="[0-9]*"
                      value={otp[index] || ''}
                      onChange={event => updateOtp(index, event.target.value)}
                      onPaste={pasteOtp}
                      onFocus={event => event.currentTarget.select()}
                      onKeyDown={event => {
                        if (event.key === 'Backspace' && !otp[index] && index > 0) {
                          event.preventDefault();
                          const next = Array.from(
                            { length: OTP_LENGTH },
                            (_, position) => otp[position] || ''
                          );
                          next[index - 1] = '';
                          setOtp(next.join(''));
                          window.requestAnimationFrame(() => otpInputs.current[index - 1]?.focus());
                        } else if (event.key === 'ArrowLeft' && index > 0) {
                          otpInputs.current[index - 1]?.focus();
                        } else if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
                          otpInputs.current[index + 1]?.focus();
                        }
                      }}
                    />
                  ))}
                </div>
                <p className="registration-otp-countdown">
                  Mã hết hạn sau <b>{formatCountdown(expirySeconds)}</b>
                </p>
                {otpError && <p className="auth-error" role="alert">{otpError}</p>}
                <button
                  disabled={busy || otp.length !== OTP_LENGTH || !expirySeconds}
                  className="auth-submit"
                >
                  {busy ? 'Đang xác thực...' : 'Xác thực và tạo tài khoản'}
                </button>
              </form>
              <button
                type="button"
                className="registration-otp-resend"
                disabled={busy || resendSeconds > 0}
                onClick={resendOtp}
              >
                {resendSeconds > 0
                  ? `Gửi lại mã sau ${formatCountdown(resendSeconds)}`
                  : 'Gửi lại mã xác thực'}
              </button>
            </>
          ) : (
            <>
              <h1>Đăng ký</h1>
              <p className="auth-subtitle">Tạo tài khoản customer để bắt đầu trải nghiệm.</p>
              <form onSubmit={submit}>
                {field('name', 'Họ và tên', 'text', 'Tên của bạn')}
                {field('username', 'Username', 'text', 'Tên đăng nhập')}
                {field('email', 'Email', 'email', 'ban@email.com')}
                {field('phone', 'Số điện thoại', 'tel', '0901234567')}
                <label>
                  Mật khẩu
                  <div className="auth-password">
                    <input
                      type={show ? 'text' : 'password'}
                      value={form.password}
                      onChange={event => update('password', event.target.value)}
                      placeholder="Tối thiểu 8 ký tự"
                    />
                    <button type="button" onClick={() => setShow(!show)}>
                      {show ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {errors.password && <small className="auth-field-error">{errors.password}</small>}
                </label>
                {field('confirmPassword', 'Xác nhận mật khẩu', 'password', 'Nhập lại mật khẩu')}
                <label className="auth-check auth-terms">
                  <input
                    type="checkbox"
                    checked={form.terms}
                    onChange={event => update('terms', event.target.checked)}
                  />
                  <span>Đồng ý với điều khoản sử dụng.</span>
                  {errors.terms && <small className="auth-field-error">{errors.terms}</small>}
                </label>
                <button disabled={busy} className="auth-submit">
                  {busy ? 'Đang gửi mã xác thực...' : 'Tiếp tục bằng email'}
                </button>
              </form>
            </>
          )}
          <p className="auth-switch">Đã có tài khoản? <Link to="/login">Đăng nhập</Link></p>
        </div>
      </section>
    </main>
  );
}
