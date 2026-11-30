# Hướng dẫn triển khai & Kiểm thử thực tế trên 2 Laptop (Live Mode)

Tài liệu này hướng dẫn từng bước để triển khai ClassFocus V2.0, cài đặt **ClassFocus Student Connect (Manifest V3)** một lần duy nhất trên máy học sinh, và kiểm thử kết nối thời gian thực giữa **2 laptop khác nhau** qua Internet/LAN (không sử dụng `localStorage`).

---

## Phần A: Chuẩn bị & Triển khai Website

1. **Triển khai máy chủ web (Node.js / Cloud Run):**
   - Đảm bảo biến môi trường `GEMINI_API_KEY` đã được thiết lập (tùy chọn `ADMIN_PASSCODE`, `VEYON_CONNECTOR_URL`).
   - Chạy `npm run build && npm start` (cổng mặc định `3000`).
   - Firebase Auth & Cloud Firestore đã liên kết qua `firebase-applet-config.json` và `firestore.rules`. Hãy rà soát lại `firestore.rules` và bật Google Sign-In + Authorized Domains trong Firebase Console cho tên miền triển khai.
2. **Thiết bị kiểm thử:**
   - **Laptop 1 (Giáo viên):** Mở Chrome/Edge truy cập URL website đã triển khai.
   - **Laptop 2 (Học sinh):** Mở Chrome/Edge (phiên bản hỗ trợ Manifest V3) truy cập cùng URL website.

---

## Phần B: Cài đặt Extension `ClassFocus Student Connect` (Chỉ cài 1 lần trên Laptop Học sinh)

1. Trên **Laptop 2 (Học sinh)**, mở trang **Tôi là học sinh – Student** (hoặc giáo viên tải từ mục **Kết nối thiết bị → Tải Browser Extension (.zip)** ở đường dẫn `/api/extension/download`).
2. Nhấn **Tải Extension (.zip)** và giải nén thành thư mục `classfocus-extension` trên máy học sinh.
3. Mở tab mới truy cập `chrome://extensions` (Chrome) hoặc `edge://extensions` (Microsoft Edge).
4. Bật công tắc **Developer mode (Chế độ dành cho nhà phát triển)**.
5. Nhấn **Load unpacked (Tải tiện ích đã giải nén)** → chọn thư mục vừa giải nén.
6. Kiểm tra thấy thẻ **ClassFocus Student Connect (MV3)** xuất hiện ở trạng thái **Bật**. Từ các tiết học sau, học sinh **không cần cài lại**.

---

## Phần C: Quy trình Kiểm thử 2 Laptop Thật (End-to-End)

### Bước 1: Giáo viên tạo phiên học & trình chiếu mã (Laptop 1)
1. Tại Trang chủ, nhấn **Tôi là giáo viên – Teacher**.
2. Đăng nhập bằng tài khoản Google giáo viên (`annth3@fpt.edu.vn`) hoặc tài khoản nội bộ đã phân quyền.
3. Vào **Phiên học trực tiếp → Tạo phiên học mới**: nhập Tên lớp (`11A1`), Môn học (`Coding`), Chủ đề (`Vibe Coding – Green Environment`), Thời lượng (`45 phút`), Số lượng dự kiến (`30`), Chế độ kiểm soát (`Restricted` hoặc `Focus`).
4. Nhấn **Tạo phiên học & Sinh mã QR**:
   - Kiểm tra hệ thống sinh **Mã phiên 6 ký tự**, **QR Code**, **Đường dẫn tham gia trực tiếp** (`?join=XXXXXX`) và **Thời gian hết hạn**.
   - Nhấn **Sao chép mã** hoặc **Trình chiếu toàn màn hình** để chiếu lên bảng lớp học.

### Bước 2: Học sinh gửi yêu cầu tham gia & Phòng chờ (Laptop 2 → Laptop 1)
1. Trên **Laptop 2**, tại Trang chủ nhấn **Tôi là học sinh – Student** (hoặc mở link `?join=XXXXXX` / quét QR).
2. Nhập **Họ và tên** (ví dụ: `Nguyễn Minh Anh`) và **Mã phiên 6 ký tự** → nhấn **Tham gia lớp học**.
3. **Kiểm tra trạng thái trung thực:**
   - Laptop 2 chuyển sang màn hình **Phòng chờ – Waiting Room** (chưa hiển thị `Đã kết nối`, chưa áp dụng chính sách web, chưa có quyền điều khiển laptop).
   - Laptop 1 hiển thị yêu cầu của `Nguyễn Minh Anh` trong bảng **Phòng chờ – Waiting Room**.
4. Giáo viên thử các thao tác Phòng chờ trên **Laptop 1**:
   - Nhấn **Chấp nhận** (hoặc **Chấp nhận tất cả thiết bị hợp lệ**) → Laptop 2 xuất hiện ngay trên **Teacher Command Center** theo thời gian thực.
   - Thử bật **Khóa tiếp nhận thành viên mới** → Thử nhập mã từ một tab ẩn danh/laptop khác → Hệ thống từ chối rõ ràng với thông báo phiên đang khóa tiếp nhận.

### Bước 3: Tự động liên kết Extension & 5 trạng thái xác thực (Laptop 2)
1. Ngay khi được giáo viên chấp nhận, trang học sinh trên **Laptop 2** tự động giao tiếp với `content-bridge.js` của Extension để ghép cặp phiên (`/api/extension/pair`) mà không cần học sinh tự cấu hình lại máy chủ.
2. Quan sát **5 thẻ trạng thái** trên giao diện học sinh:
   - `Đã tham gia phiên học`: **Xanh** (đã được duyệt).
   - `Đã kết nối Extension`: **Xanh** sau khi Extension xác nhận kết nối Service Worker & chính sách.
   - `Đã áp dụng chính sách website`: **Xanh** khi `declarativeNetRequest` áp dụng xong quy tắc của phiên.
   - `Đã cấp quyền chia sẻ màn hình`: **Chưa cấp** cho tới khi học sinh chủ động nhấn nút **Chia sẻ màn hình** và chọn cửa sổ/màn hình trên hộp thoại trình duyệt.
   - `Đã kết nối công cụ quản lý laptop`: Luôn hiển thị **Chưa kết nối (Giới hạn trình duyệt)** nếu không có Veyon Connector cấp hệ điều hành — tuyệt đối không tự bật xanh chỉ vì nhập mã phiên.

### Bước 4: Học sinh chuyển tab học tập & Giáo viên điều phối thời gian thực
1. Trên **Laptop 2**, học sinh mở tab mới truy cập `https://scratch.mit.edu`, giữ trang ClassFocus chạy nền (hoặc thu nhỏ).
2. Quan sát **Laptop 1 (Teacher Command Center)**:
   - Hiển thị tên miền `scratch.mit.edu` theo thời gian thực.
   - Giáo viên bật **Focus Mode** trong **Smart Web** → Laptop 2 mở trang ngoài Allowlist (như `poki.com`) sẽ bị chuyển tới trang nhắc nhở thân thiện của Extension.
   - Giáo viên gửi **Thông báo giáo viên** hoặc **Quick Launch** mở tài liệu học → Tab mới mở trên Laptop 2 và thông báo hiển thị ngay trên giao diện học sinh.

### Bước 5: Mất kết nối (Offline) & Kết nối lại (Reconnect)
1. Tạm tắt Wi-Fi trên **Laptop 2** (hoặc đóng trình duyệt học sinh) khoảng 15–20 giây.
2. **Laptop 1** chuyển trạng thái thiết bị đó sang **Offline**.
3. Bật lại Wi-Fi trên **Laptop 2**: Extension và trang học sinh tự kiểm tra phiên còn hiệu lực hay chưa trước khi khôi phục chính sách và chuyển lại **Online / Đã kết nối**.

### Bước 6: Kết thúc phiên học & Dọn dẹp hoàn toàn
1. Trên **Laptop 1**, nhấn **Kết thúc phiên học** (hoặc chờ hết thời lượng phiên học).
2. Xác nhận trên **Laptop 2**:
   - Thông báo **Phiên học đã kết thúc** hiển thị rõ ràng.
   - Extension tự động dừng theo dõi website, gỡ toàn bộ quy tắc chặn tạm thời, tắt WebRTC Screen Share (nếu đang bật) và ngắt liên kết phiên.
   - Hệ thống sinh **Báo cáo cuối tiết** trên Laptop 1.

