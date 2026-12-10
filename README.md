# Hệ thống Quản Lý Chi Tiêu Cá Nhân

Ứng dụng quản lý tài chính cá nhân hiện đại (Tiếng Việt, VNĐ, múi giờ `Asia/Ho_Chi_Minh`), đồng bộ dữ liệu trực tuyến với **Google Sheets** và tích hợp **AI Chatbot** (Google Gemini) hỗ trợ nhập liệu tự nhiên & hỏi đáp thống kê.

## Kiến trúc & Công nghệ

- **Frontend** (`frontend/`): React + Vite + TypeScript + Tailwind CSS + Lucide React + Recharts. Deploy trên **Cloudflare Pages**.
- **Backend** (`backend/`): Cloudflare Workers + Hono + Zod. Giao tiếp trực tiếp Google Sheets REST API v4 (Service Account JWT qua Web Crypto API) & Gemini API.
- **Shared** (`shared/`): TypeScript types dùng chung giữa Frontend và Backend.

## Hướng dẫn cài đặt & chạy Local

### 1. Cài đặt dependencies
```bash
npm install
```

### 2. Cấu hình Google Sheets & Gemini API
1. Tạo một Google Spreadsheet mới và lấy **Spreadsheet ID** từ URL (`https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`).
2. Tạo **Google Cloud Service Account** (bật Google Sheets API), tải JSON key và lấy `client_email` + `private_key`.
3. **Chia sẻ (Share)** Google Spreadsheet cho `client_email` với quyền **Người chỉnh sửa (Editor)**.
4. Lấy **Gemini API Key** từ Google AI Studio.

### 3. Cấu hình biến môi trường Backend
Sao chép `backend/.dev.vars.example` thành `backend/.dev.vars` và điền đầy đủ giá trị:
```env
APP_PASSCODE=123456
JWT_SECRET=chuoi-bi-mat-dai-it-nhat-32-ky-tu
GOOGLE_SPREADSHEET_ID=...
GOOGLE_SERVICE_ACCOUNT_EMAIL=...
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
GEMINI_API_KEY=...
CORS_ORIGIN=http://localhost:5173
```

### 4. Khởi chạy Development
Mở 2 terminal:
```bash
# Terminal 1: Backend Cloudflare Workers (port 8787)
npm run dev:backend

# Terminal 2: Frontend Vite (port 5173)
npm run dev:frontend
```
Sau khi đăng nhập bằng `APP_PASSCODE`, vào **Cài đặt** → nhấn **Khởi tạo / Kiểm tra Google Sheets** để hệ thống tự động tạo 7 sheet (`Transactions`, `Categories`, `Accounts`, `Budgets`, `Goals`, `Settings`, `Transfers`) và dữ liệu danh mục/tài khoản mặc định.

## Kiểm thử & Build
```bash
# Kiểm tra TypeScript toàn bộ monorepo
npm run typecheck

# Chạy unit test nghiệp vụ tài chính
cd backend && node --test tests/finance.test.ts

# Build Frontend production
npm run build:frontend
```

## Triển khai Production (Cloudflare Workers + Pages)

### 1. Deploy Backend lên Cloudflare Workers
```bash
cd backend
npx wrangler secret put APP_PASSCODE
npx wrangler secret put JWT_SECRET
npx wrangler secret put GOOGLE_SPREADSHEET_ID
npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_EMAIL
npx wrangler secret put GOOGLE_PRIVATE_KEY
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put CORS_ORIGIN   # URL Cloudflare Pages của bạn
npm run deploy
```

### 2. Deploy Frontend lên Cloudflare Pages
- Build command: `npm --workspace=frontend run build`
- Build output directory: `frontend/dist`
- Environment variable: `VITE_API_URL=https://<your-worker-subdomain>.workers.dev`
