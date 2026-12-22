import React from 'react';
import { Eye, EyeOff, MailCheck, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { authService } from '../services/authService';
import { getRegistrationPasswordError } from '../services/registrationValidation';

const OTP_LENGTH = 6;

function formatCountdown(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function ForgotPassword() {
  const [step, setStep] = React.useState('email');
  const [email, setEmail] = React.useState('');
  const [challenge, setChallenge] = React.useState(null);
  const [otp, setOtp] = React.useState('');
  const [resetToken, setResetToken] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmation, setConfirmation] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmation, setShowConfirmation] = React.useState(false);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [expirySeconds, setExpirySeconds] = React.useState(0);
  const [resendSeconds, setResendSeconds] = React.useState(0);
  const otpInputs = React.useRef([]);
  const navigate = useNavigate();

  React.useEffect(() => {
    if (!challenge) return undefined;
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

  React.useEffect(() => {
    if (step === 'otp') otpInputs.current[0]?.focus();
  }, [step, challenge]);

  const requestCode = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const nextChallenge = await authService.requestPasswordReset(email);
      setChallenge(nextChallenge);
      setOtp('');
      setStep('otp');
    } catch (requestError) {
      setError(requestError.message || 'Không thể gửi yêu cầu. Vui lòng thử lại.');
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
      [...digits].forEach((digit, offset) => { next[index + offset] = digit; });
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

  const verifyOtp = async event => {
    event.preventDefault();
    if (!challenge || otp.length !== OTP_LENGTH || !expirySeconds || busy) return;
    setBusy(true);
    setError('');
    try {
      const verifiedResetToken = await authService.verifyPasswordResetOtp(challenge, otp);
      setResetToken(verifiedResetToken);
      setStep('password');
    } catch (verifyError) {
      setError(verifyError.message || 'Mã xác thực không đúng.');
    } finally {
      setBusy(false);
    }
  };

  const resendOtp = async () => {
    if (!challenge || resendSeconds > 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      const updatedChallenge = await authService.resendPasswordResetOtp(challenge);
      setChallenge(previous => ({ ...previous, ...updatedChallenge }));
      setOtp('');
      otpInputs.current[0]?.focus();
    } catch (resendError) {
      setError(resendError.message || 'Không thể gửi lại mã. Vui lòng thử lại sau.');
    } finally {
      setBusy(false);
    }
  };

  const submitNewPassword = async event => {
    event.preventDefault();
    if (!challenge || !resetToken || busy) return;
    const passwordError = getRegistrationPasswordError(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (confirmation !== password) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await authService.resetPassword(challenge, resetToken, password);
      navigate('/login', {
        replace: true,
        state: { message: 'Đặt lại mật khẩu thành công!' }
      });
    } catch (resetError) {
      setError(resetError.message || 'Không thể đặt lại mật khẩu. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page register-page">
      <section className="auth-art">
        <Link to="/" className="auth-brand">
          <span>✿</span>
          <div><b>IDOLMATE</b><small>YOUR IDOL, YOUR STYLE</small></div>
        </Link>
        <div className="auth-art-copy">
          <p>Khôi phục tài khoản</p>
          <h1>Mật khẩu mới,<br />bắt đầu mới.</h1>
        </div>
      </section>
      <section className="auth-form-wrap">
        <div className="auth-form register-form password-reset-form">
          <p className="auth-mobile-brand">✿ IDOLMATE</p>
          {step === 'email' && (
            <>
              <h1>Quên mật khẩu?</h1>
              <p className="auth-subtitle">Nhập email đã đăng ký để nhận mã xác thực.</p>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <form onSubmit={requestCode}>
                <label>
                  Email
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={event => setEmail(event.target.value)}
                    placeholder="ban@email.com"
                    required
                  />
                </label>
                <button disabled={busy} className="auth-submit">
                  {busy ? 'Đang gửi...' : 'Gửi mã xác thực'}
                </button>
              </form>
            </>
          )}
          {step === 'otp' && (
            <>
              <div className="registration-otp-icon"><MailCheck size={24} /></div>
              <h1>Xác thực email</h1>
              <p className="auth-subtitle">
                Nếu email đã đăng ký, mã xác thực sẽ được gửi đến hộp thư của bạn.
              </p>
              {error && <p className="auth-error" role="alert">{error}</p>}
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
                <button
                  disabled={busy || otp.length !== OTP_LENGTH || !expirySeconds}
                  className="auth-submit"
                >
                  {busy ? 'Đang xác thực...' : 'Xác nhận mã'}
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
              <button type="button" className="auth-text-button" onClick={() => setStep('email')}>
                Đổi địa chỉ email
              </button>
            </>
          )}
          {step === 'password' && (
            <>
              <div className="registration-otp-icon"><ShieldCheck size={24} /></div>
              <h1>Tạo mật khẩu mới</h1>
              <p className="auth-subtitle">Chọn mật khẩu mới cho tài khoản IDOLMATE của bạn.</p>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <form onSubmit={submitNewPassword}>
                <label>
                  Mật khẩu mới
                  <div className="auth-password">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={event => setPassword(event.target.value)}
                      placeholder="Tối thiểu 8 ký tự"
                      required
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                      onClick={() => setShowPassword(value => !value)}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </label>
                <label>
                  Xác nhận mật khẩu
                  <div className="auth-password">
                    <input
                      type={showConfirmation ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmation}
                      onChange={event => setConfirmation(event.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      required
                    />
                    <button
                      type="button"
                      aria-label={showConfirmation ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                      onClick={() => setShowConfirmation(value => !value)}
                    >
                      {showConfirmation ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </label>
                <button disabled={busy} className="auth-submit">
                  {busy ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}
                </button>
              </form>
            </>
          )}
          <p className="auth-switch"><Link to="/login">Quay lại đăng nhập</Link></p>
        </div>
      </section>
    </main>
  );
}
