# IdolCraft — Your Idol, Your Style

Frontend prototype thương mại điện tử React + Vite, dùng Mock Data và LocalStorage, sẵn sàng cấu hình kết nối FastAPI.

## Chạy dự án

```bash
npm install
npm run dev
npm run build
```

## Cấu hình xác thực email đăng ký

Email OTP được gửi bằng Gmail SMTP từ backend. Để bật gửi email thật:

1. Bật xác minh 2 bước cho tài khoản Gmail của website, sau đó tạo **App Password** trong phần bảo mật Tài khoản Google.
2. Điền địa chỉ Gmail gửi và App Password vào `backend/.env`:

   ```env
   GMAIL_USER=your-owner@gmail.com
   GMAIL_APP_PASSWORD=your-16-character-app-password
   ```

   Không dùng mật khẩu Gmail thông thường, không gửi App Password qua chat và không đưa `backend/.env` lên GitHub.
3. Chạy migration bổ sung an toàn và khởi động backend:

   ```powershell
   cd backend
   npx prisma migrate deploy
   npm start
   ```

4. Khởi động frontend bằng `npm run dev`, đăng ký bằng một email bạn có thể truy cập, rồi nhập mã 6 chữ số nhận được. Mã hết hạn sau 5 phút; có thể yêu cầu gửi lại sau 60 giây.

Không có thông tin Gmail thật trong repository. Việc gửi email thực tế chỉ có thể kiểm thử sau khi bạn tự cấu hình các biến môi trường trên máy.
