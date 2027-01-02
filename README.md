# Quản lý tài chính — Theo dõi Thu Chi & Sổ Kế toán Chuẩn kép

Ứng dụng web quản lý tài chính cá nhân & kế toán chuẩn kép (React + TypeScript + Vite + Tailwind CSS), hoạt động 100% phía trình duyệt và lưu dữ liệu cục bộ trên `localStorage`.

## Yêu cầu môi trường

- **Node.js** `>= 20` (đi kèm `npm`)
- **Git**

## Cài đặt & chạy trên máy (Local)

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

## Kiểm tra & Build bản hoàn chỉnh

```bash
npm run lint     # Kiểm tra kiểu TypeScript
npm test         # Chạy kiểm thử logic kế toán & đa tiền tệ
npm run build    # Xuất thư mục dist/ sẵn sàng triển khai
npm run preview  # Xem thử bản build production
```

## Đưa mã nguồn lên GitCode & cập nhật phiên bản mới

### Lần đầu đưa lên GitCode
1. Tạo một repository mới (trống) trên **GitCode**.
2. Tại thư mục dự án trên máy, khởi tạo Git và đẩy code lên:

```bash
git init
git add .
git commit -m "Initial commit: Quan ly tai chinh"
git branch -M main
git remote add origin <URL_REPO_GITCODE_CUA_BAN>
git push -u origin main
```

### Cập nhật code mới lên GitCode đã có sẵn
Sau khi thay thế/cập nhật mã nguồn mới vào thư mục dự án trên máy (giữ nguyên thư mục `.git`):

```bash
git status
git add .
git commit -m "Upgrade Supabase cross-device sync and auth security"
git push origin main
```

## Kết nối Supabase (Đăng nhập đa thiết bị & Bảo mật nâng cao)

1. Tạo project mới trên [supabase.com](https://supabase.com) (Region Singapore).
2. Vào **SQL Editor → New query**, copy toàn bộ nội dung file `supabase/schema.sql` và bấm **Run** để tạo bảng `user_ledgers`, bảng `security_audit_logs` (chỉ ghi thêm, không sửa/xóa) và bật bảo mật **RLS (`FORCE ROW LEVEL SECURITY`)**.
3. Vào **Authentication → Sign In / Providers → Email** bật Email/Password, và trong **Authentication → URL Configuration** điền URL web vào **Site URL** và **Redirect URLs**.
4. Vào **Project Settings → API**, lấy `Project URL` và `anon / public key`, khai báo vào `.env` (hoặc mục **Environment Variables** trên nền tảng deploy web):
   - `VITE_SUPABASE_URL=...`
   - `VITE_SUPABASE_ANON_KEY=...`
5. Build lại bản web (`npm install && npm run build`) và xuất bản thư mục `dist`. File `vite.config.ts` đã cấu hình sẵn `base: './'`.

