# ClassFocus V2.0 – AI-Powered Digital Classroom Control

**Focus Better. Learn Smarter.**  
**Giáo viên làm chủ lớp học – Học sinh làm chủ sự tập trung.**

- **Tác giả:** Nguyễn Thị Hà An
- **Đơn vị:** Tổ STEM & Công nghệ – FPT Schools Hà Nam
- **Định hướng:** AI-Educamp – Digital School

## 1. Bốn module cốt lõi
1. **Smart Monitor:** Lưới quan sát màn hình 2×2 đến 6×6, WebRTC Screen Capture theo thời gian thực, xem toàn màn hình và điều phối từng laptop.
2. **Smart Web:** Theo dõi tên miền đang mở, thống kê biểu đồ, 3 chế độ truy cập (`Free`, `Restricted`, `Focus` + `Assessment`), thư viện chính sách mẫu, kiểm tra xung đột và trang thông báo thân thiện.
3. **Smart Control:** Mở website đồng loạt (`Quick Launch`), gửi thông báo nhanh (`Quick Message`), trình chiếu màn hình giáo viên (`WebRTC Broadcast`), khóa/mở khóa và theo dõi vòng đời lệnh (`Pending → Sent → Acknowledged → Executed / Failed / Expired`).
4. **Smart AI (Gemini API):** Phân loại website theo ngữ cảnh bài học, tạo bộ chính sách thông minh (`AI Policy Generator`), cảnh báo thời gian thực (`AI Live Insights`), trợ lý hội thoại (`ClassFocus Copilot`) và tổng hợp báo cáo cuối tiết.

## 2. Cấu trúc mã nguồn & Đồng bộ thời gian thực
- `server.ts`, `server/`: Máy chủ Express, WebSocket (`/ws`), WebRTC signaling, hàng đợi **Phòng chờ – Waiting Room** (chấp nhận từng em / chấp nhận tất cả / từ chối / khóa tiếp nhận), tự động kết thúc phiên khi hết thời lượng, và tích hợp Gemini API.
- `src/`: Ứng dụng React + TypeScript + Tailwind CSS v4:
  - **Trang chủ:** Hai lựa chọn rõ ràng **Tôi là giáo viên – Teacher** (đăng nhập Firebase Google / tài khoản phân quyền) và **Tôi là học sinh – Student** (tham gia bằng Họ tên + Mã phiên 6 ký tự + Mã thiết bị), kèm **Demo Mode** tách biệt hoàn toàn.
  - **Giáo viên tạo phiên học:** Sinh mã phiên 6 ký tự, QR Code, đường dẫn tham gia trực tiếp (`?join=CODE`), thời gian hết hạn và nút **Trình chiếu toàn màn hình**.
  - **Student Connected UI & 5 trạng thái trung thực:** Hiển thị rõ 5 bước xác thực (`Đã tham gia phiên học`, `Đã kết nối Extension`, `Đã cấp quyền chia sẻ màn hình`, `Đã áp dụng chính sách website`, `Đã kết nối công cụ quản lý laptop`). Không dùng `localStorage` để đồng bộ giữa các laptop.
- `src/lib/firebase.ts`, `firestore.rules`, `firebase-blueprint.json`: Kết nối **Firebase Auth + Cloud Firestore** để đồng bộ phiên học và danh sách học sinh/trạng thái giữa các laptop cùng với WebSocket thời gian thực.
- `extension/`: Chrome/Edge Extension **Manifest V3** hoàn chỉnh (`manifest.json`, `background.js`, `content-bridge.js`, `policy-manager.js`, `connection-manager.js`, `popup.*`, `blocked.*`, `icons/`). Học sinh chỉ cần cài **1 lần duy nhất**; khi tham gia phiên học và được giáo viên duyệt, `content-bridge.js` tự động liên kết phiên học với Service Worker của Extension.
- `docs/TWO_LAPTOP_DEMO.md`: Hướng dẫn triển khai website, cài đặt Extension và kịch bản kiểm thử thực tế trên 2 laptop.

## 3. Triển khai Website & Chạy cục bộ
### Chạy phát triển (Development)
```bash
npm install
npm run dev
```
Truy cập `http://localhost:3000`.

### Triển khai Production (Cloud Run / Node.js Server)
```bash
npm run build
npm start
```
Cấu hình biến môi trường (tham khảo `.env.example`):
- `GEMINI_API_KEY`: Khóa Gemini API cho các tính năng Smart AI.
- `ADMIN_PASSCODE`: (Tùy chọn) Mật khẩu cho vai trò Quản trị viên IT.
- `VEYON_CONNECTOR_URL`: (Tùy chọn) Endpoint nội bộ của công cụ quản lý thiết bị Veyon trong mạng LAN phòng máy.
- Firebase (`firebase-applet-config.json`, `firestore.rules`): Đã cấu hình sẵn Firebase Auth (Google Sign-In cho giáo viên) và Cloud Firestore. Khuyến nghị rà soát kỹ `firestore.rules` trên Firebase Console trước khi mở rộng triển khai đại trà toàn trường.

## 4. Trạng thái hoàn thiện & Giới hạn kỹ thuật trung thực
- **Đã hoàn thành đầy đủ:** Trang chủ phân vai rõ ràng, đăng nhập giáo viên bằng Firebase Auth + JWT backend, tạo phiên & trình chiếu mã QR toàn màn hình, Phòng chờ (Waiting Room) duyệt/từ chối/khóa tiếp nhận, kết nối 2 laptop thời gian thực qua WebSocket + Firestore (không giả lập, tự chuyển `Offline` khi rớt mạng và kiểm tra phiên còn hiệu lực khi kết nối lại), Chrome/Edge Extension MV3 tự động liên kết phiên, WebRTC Screen Share & Teacher Broadcast, Gemini AI Integration, và dọn dẹp toàn bộ chính sách khi kết thúc phiên.
- **Phân biệt rõ 3 lớp quyền:** (1) Tham gia phiên học chỉ đưa học sinh vào Phòng chờ xem bài & nhận thông báo; (2) Kết nối Extension MV3 mới cho phép theo dõi tab học tập & áp dụng chính sách website trong trình duyệt; (3) Quản lý toàn bộ laptop ở mức hệ điều hành chỉ khả dụng khi phòng máy cài đặt công cụ OS như Veyon/MDM (`VEYON_CONNECTOR_URL`) — hệ thống **không bao giờ** tự cấp quyền kiểm soát OS chỉ từ mã phiên học.

