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

## Mascot Studio 3D

- `/studio-3d` chỉ dùng Mascot Studio 3D; `/studio` chuyển tiếp sang Studio 3D và giữ query string. Studio giữ nguyên mô hình gốc và chỉ có ba nhóm: Nhân vật, Trang phục, Phụ kiện.
- Quản lý mascot tại `/admin/mascots`; quản lý GLB trang phục/phụ kiện, mascot tương thích, điểm gắn mặc định, màu và tồn kho tại `/admin/accessories`. File mascot nhận GLB 2.0 tối đa 50 MB; ảnh PNG/JPEG/WebP tối đa 5 MB. Frontend kiểm tra phần mở rộng, MIME, magic bytes, version và kích thước; Backend vẫn phải xác thực lại nội dung file và giới hạn dung lượng.
- Studio, cửa hàng và trang Admin lấy mascot/sản phẩm từ API, không dùng catalog giả thay cho dữ liệu Backend. Mascot có `available_in` là `store`, `studio` hoặc `both`; sản phẩm 3D trong Studio cần GLB, danh sách `compatible_mascot_ids_3d` và `attachment_points_3d`. Mỗi sản phẩm được Admin tải lên phải dùng GLB thực tế; không sinh model thay thế.
- Studio cho phép gắn nhiều sản phẩm, đổi màu theo tên vật liệu đã khai báo, kéo/xoay/đổi tỷ lệ bằng chuột, xoay mascot và điều chỉnh zoom. Giá thiết kế tính từ giá mascot và từng sản phẩm; thiết kế đã lưu gửi đến Backend, cấu hình có thể được thêm vào giỏ.

### Mascot API contract

Workspace này chỉ chứa frontend; Backend FastAPI/MySQL không có trong repo. Các route sau là hợp đồng mà Backend cần triển khai để bật đầy đủ tính năng:

- `GET /mascots?purpose=store|studio&include_hidden=false` trả danh sách mascot; `purpose=store` phải gồm mascot có `available_in` là `store` hoặc `both`; tương tự cho Studio. Mỗi phần tử cần có `id`, `name`, `description`, `price`, `stock_quantity`, `available_in`, boolean `active`, `model_url_3d`, `thumbnail_url`, `available_accessory_groups` và `anchors`. `GET /mascots/{id}` trả một mascot.
- `POST /mascots` và `PUT /mascots/{id}` nhận `multipart/form-data`: `metadata` là JSON; `model_file` là GLB tùy chọn khi sửa; `image_file` là ảnh tùy chọn khi sửa. Tạo mới bắt buộc có cả hai file. `PATCH /mascots/{id}` nhận `{ "active": boolean }` để ẩn/hiện.
- `GET /products?for_mascot_studio=true&include_hidden=false` trả sản phẩm 3D và các trường tương thích/điểm gắn. `POST /products` và `PUT /products/{id}` nhận `metadata` JSON cùng file `model_file`/`image_file` dạng multipart. Các sản phẩm này phải được phản ánh trong catalog cửa hàng Backend hiện có.
- `GET /designs`, `GET /designs/{id}`, `POST /designs`, `PUT /designs/{id}` lưu/tải thiết kế, gồm `mascot_id`, các SKU/variant, màu, position/rotation/scale và ảnh xem trước. Backend cần xác thực quyền, giá, tồn kho, mascot tương thích và nội dung/kích thước file; lưu metadata, file và thay đổi trạng thái vào cơ sở dữ liệu/kho asset.

Đặt `VITE_API_BASE_URL` trỏ đến API Backend. Các luồng Mascot 3D luôn gọi API; khi thử nghiệm giỏ hàng/đơn hàng với dữ liệu Backend, đặt `VITE_USE_MOCK=false`. Nếu Backend chưa triển khai các route trên, Admin/Studio sẽ hiển thị lỗi API thay vì thay bằng dữ liệu mẫu.

## Cấu trúc

`src/data` chứa mock schema; `src/services` tách service theo module; `src/stores` quản lý trạng thái; `src/components` chứa UI dùng lại; `src/pages` chứa màn hình. Thiết kế và giỏ hàng được lưu cục bộ trên trình duyệt. Backend FastAPI/MySQL là giai đoạn tiếp theo; mọi xác thực và giá trị giao dịch phải được xác minh phía server khi tích hợp thật.
