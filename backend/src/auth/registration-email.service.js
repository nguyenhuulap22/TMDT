import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';

let transporter;

function getTransporter() {
  if (!env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) {
    throw new HttpError(503, 'Gmail SMTP is not configured');
  }

  transporter ??= nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: env.GMAIL_USER,
      pass: env.GMAIL_APP_PASSWORD.replace(/\s+/g, '')
    }
  });
  return transporter;
}

function emailHtml(otp, { title, description, subject }) {
  return `<!doctype html>
<html lang="vi">
  <body style="margin:0;background:#fff9f4;font-family:Arial,sans-serif;color:#44364d">
    <div style="max-width:520px;margin:32px auto;padding:32px 24px;background:#fff;border:1px solid #f1e4eb;border-radius:20px">
      <div style="color:#a75f88;font-size:13px;font-weight:700;letter-spacing:2px">✿ IDOLMATE</div>
      <h1 style="margin:24px 0 8px;font-size:24px">${title}</h1>
      <p style="margin:0;color:#786d7d;font-size:15px;line-height:1.6">${description}</p>
      <div style="margin:24px 0;padding:18px;border-radius:14px;background:#fcf4f8;text-align:center">
        <span style="color:#a75f88;font-size:32px;font-weight:700;letter-spacing:10px">${otp}</span>
      </div>
      <p style="margin:0;color:#786d7d;font-size:13px;line-height:1.6">Mã có hiệu lực trong 5 phút và chỉ dùng một lần. Không chia sẻ mã này với bất kỳ ai.</p>
      <p style="margin:24px 0 0;color:#a49aa6;font-size:12px">Nếu bạn không yêu cầu tạo tài khoản, hãy bỏ qua email này.</p>
    </div>
  </body>
</html>`;
}

async function sendOtpEmail({ to, otp, subject, title, description, text }) {
  const mailer = getTransporter();
  try {
    await mailer.sendMail({
      from: { name: 'IDOLMATE', address: env.GMAIL_USER },
      to,
      subject,
      text: `${text} ${otp}. Mã có hiệu lực trong 5 phút và chỉ dùng một lần.`,
      html: emailHtml(otp, { title, description })
    });
  } catch (error) {
    console.error(`Unable to deliver ${subject.toLowerCase()} email:`, error.message);
    throw new HttpError(502, 'Không thể gửi email. Vui lòng thử lại sau.');
  }
}

export function sendRegistrationOtpEmail({ to, otp }) {
  return sendOtpEmail({
    to,
    otp,
    subject: 'Mã xác thực email IDOLMATE',
    title: 'Xác thực email của bạn',
    description: 'Nhập mã bên dưới để hoàn tất tạo tài khoản IDOLMATE.',
    text: 'Mã xác thực IDOLMATE của bạn là'
  });
}

export function sendPasswordResetOtpEmail({ to, otp }) {
  return sendOtpEmail({
    to,
    otp,
    subject: 'Mã đặt lại mật khẩu IDOLMATE',
    title: 'Đặt lại mật khẩu',
    description: 'Nhập mã bên dưới để xác thực yêu cầu đặt lại mật khẩu IDOLMATE.',
    text: 'Mã đặt lại mật khẩu IDOLMATE của bạn là'
  });
}
