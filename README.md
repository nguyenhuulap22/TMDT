# IdolCraft — Your Idol, Your Style

Frontend prototype thương mại điện tử React + Vite, dùng Mock Data và LocalStorage, sẵn sàng cấu hình kết nối FastAPI.

## Chạy dự án

```bash
npm install
npm run dev
npm run build
```

Tạo `.env` từ `.env.example`. Mặc định `VITE_USE_MOCK=true`. Đăng nhập demo chấp nhận email và mật khẩu bất kỳ (không dùng dữ liệu nhạy cảm). Admin demo: mở `/admin`.

## Cấu trúc

`src/data` chứa mock schema; `src/services` tách service theo module; `src/stores` quản lý trạng thái; `src/components` chứa UI dùng lại; `src/pages` chứa màn hình. Thiết kế và giỏ hàng được lưu cục bộ trên trình duyệt. Backend FastAPI/MySQL là giai đoạn tiếp theo; mọi xác thực và giá trị giao dịch phải được xác minh phía server khi tích hợp thật.
