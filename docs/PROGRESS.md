# Tiến độ triển khai dự án Quản lý Chi tiêu Cá nhân

- **Giai đoạn 1 (Phân tích & Kiến trúc)**: Hoàn thành.
- **Giai đoạn 2 (UI/UX & 10 trang Frontend)**: Hoàn thành (`frontend/` với React + Vite + Tailwind + Recharts + Light/Dark Mode).
- **Giai đoạn 3 (Backend Cloudflare Workers & Google Sheets API)**: Hoàn thành (`backend/src/services/sheets.service.ts` hỗ trợ Service Account JWT qua Web Crypto API + `batchGet`/append/update/delete + `/api/sheets/init` khởi tạo 7 sheets).
- **Giai đoạn 4 (Quản lý Giao dịch & Tài khoản)**: Hoàn thành (CRUD giao dịch, lọc đa điều kiện, phân trang, tính số dư tài khoản động, chuyển tiền nội bộ `Transfers`).
- **Giai đoạn 5 (Dashboard & Báo cáo thống kê)**: Hoàn thành (5 thẻ thống kê, 4 biểu đồ Recharts, bộ lọc thời gian, báo cáo Ngày/Tháng/Quý/Năm & xuất CSV).
- **Giai đoạn 6 (AI Chatbot)**: Hoàn thành (Gemini API parse JSON, chuẩn hóa tiền Việt, Auto Save, chống trùng `idempotency_key`, xác nhận khi thiếu thông tin, Q&A từ dữ liệu thật).
- **Giai đoạn 7 (Ngân sách & Mục tiêu tiết kiệm)**: Hoàn thành (cảnh báo 80%/100%/vượt mức, tiến độ mục tiêu & nạp tiết kiệm).
- **Giai đoạn 8 (Kiểm thử & Tài liệu)**: Hoàn thành (`npm run typecheck`, `npm run build:frontend`, unit test `backend/tests/finance.test.ts`, và `README.md`).
- **Giai đoạn 9 (Deploy)**: Sẵn sàng cấu hình Secrets & deploy lên Cloudflare Workers / Pages theo hướng dẫn trong `README.md`.
