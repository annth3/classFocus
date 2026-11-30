# Hướng dẫn cấu hình Firebase & Gemini API cho triển khai mở rộng

## 1. Cấu hình Gemini API (Phía máy chủ)

ClassFocus V2.0 gọi Gemini API (`gemini-4-hydrogen`) thông qua `@google/genai` SDK hoàn toàn ở phía máy chủ (`/server/gemini.ts`).

1. Truy cập Google AI Studio → **Settings > Secrets** (hoặc file `.env` khi chạy local).
2. Thêm biến môi trường:
   ```env
   GEMINI_API_KEY="your_api_key_here"
   ```
3. Các endpoint AI khả dụng:
   - `POST /api/ai/classify`: Phân loại website theo ngữ cảnh bài học.
   - `POST /api/ai/generate-policy`: Tạo Allowlist / Blocklist / Conditional Websites có giải thích.
   - `POST /api/ai/copilot`: Trợ lý hội thoại ClassFocus Copilot.
   - `POST /api/ai/session-report`: Tổng hợp báo cáo cuối tiết.

## 2. Cấu hình Firebase (Khi triển khai hạ tầng đám mây quy mô toàn trường)

Phiên bản hiện tại tích hợp sẵn máy chủ Express + WebSocket + lưu trữ dữ liệu cục bộ (`data/classfocus-db.json`) để chạy ngay lập tức trên Google AI Studio hoặc mạng LAN trường học. Khi mở rộng lên Firebase:

1. Tạo project trên [Firebase Console](https://console.firebase.google.com).
2. Bật **Firebase Authentication** (Google Sign-In và Email/Password).
3. Khởi tạo **Cloud Firestore** và **Firebase Realtime Database**.
4. Triển khai bộ quy tắc bảo mật từ thư mục `/firebase/`:
   - `firebase/firestore.rules` (chặn truy cập chéo giữa các trường/lớp và chặn học sinh tự nâng quyền thành Admin).
   - `firebase/database.rules.json` (quản lý trạng thái Online/Offline theo thời gian thực).
5. Không đưa Private Key hoặc Service Account JSON lên trình duyệt; sử dụng `firebase-admin` ở phía backend Express.
