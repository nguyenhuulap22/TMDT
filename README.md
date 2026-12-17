# IdolCraft — Your Idol, Your Style

Frontend prototype thương mại điện tử React + Vite, dùng Mock Data và LocalStorage, sẵn sàng cấu hình kết nối FastAPI.

## Chạy dự án

```bash
npm install
npm run dev
npm run build
```

Tạo `.env` từ `.env.example`. Mặc định `VITE_USE_MOCK=true`.

## Tài khoản demo

- Admin: `admin@idolmate.com` / `Admin@123`
- Customer: `customer@idolmate.com` / `Customer@123`

Các tài khoản này chỉ dùng cho môi trường demo Frontend. Mật khẩu được băm bằng SHA-256 trước khi lưu; đây không phải cơ chế bảo mật production và không thay thế xác thực/hash + phân quyền phía Backend.

Frontend lưu tài khoản, phiên đăng nhập và dữ liệu demo trong LocalStorage/sessionStorage. Không sử dụng thông tin cá nhân hoặc mật khẩu thật để kiểm thử.

## Blind Box

Trang `/shop?category=blind-box` có ba bộ sưu tập mẫu; mỗi bộ gồm sáu mascot thường và một Secret Edition. Random Box trong chế độ Mock chỉ thêm hộp niêm phong vào giỏ hàng, không rút thăm hoặc lưu kết quả nhân vật. Tỷ lệ Secret hiển thị công khai; Full Set có thể thay một mascot thường theo tỷ lệ này. Quản lý bộ sưu tập, nhân vật, giá, tồn kho và đơn Blind Box tại `/admin/blind-box`.

## Marketing và Voucher

- Trang quản lý: `/admin/promotions` (chỉ Admin).
- Mã mẫu: `WELCOME10`, `IDOL50`, `FREESHIP`, `BLINDBOX15`, `STUDIO20`.
- Voucher được lưu trong LocalStorage; lượt dùng chỉ ghi nhận khi đơn hàng tạo thành công và hoàn lại khi đơn được hủy hợp lệ.
- Giảm giá, phí vận chuyển và snapshot Voucher được lưu cùng đơn hàng.
- Logic Marketing/Role/giới hạn Voucher trên Frontend chỉ phục vụ prototype; production cần kiểm tra và lưu giao dịch trên Backend.

## Danh mục sản phẩm

- Quản lý tại `/admin/categories` (chỉ Admin); sáu danh mục hệ thống có ID ổn định, danh mục mới được lưu trong LocalStorage.
- Có thể cập nhật tên, mô tả, ảnh/biểu tượng, thứ tự và trạng thái; ẩn danh mục sẽ loại sản phẩm khỏi Shop và chặn đơn mới mà không thay đổi sản phẩm hay đơn hàng đã lưu.
- Không thể xóa danh mục còn sản phẩm hoặc Voucher tham chiếu. Mascot Studio và Blind Box là các luồng đặc biệt; bộ sưu tập Blind Box vẫn được quản lý tại `/admin/blind-box`.
- Vai trò, tồn kho và dữ liệu LocalStorage chỉ phục vụ demo; kiểm tra quyền và giao dịch cần được thực hiện ở Backend khi triển khai thật.

## Cấu trúc

`src/data` chứa mock schema; `src/services` tách service theo module; `src/stores` quản lý trạng thái; `src/components` chứa UI dùng lại; `src/pages` chứa màn hình. Thiết kế và giỏ hàng được lưu cục bộ trên trình duyệt. Backend FastAPI/MySQL là giai đoạn tiếp theo; mọi xác thực và giá trị giao dịch phải được xác minh phía server khi tích hợp thật.
