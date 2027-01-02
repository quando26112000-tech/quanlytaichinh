# Hướng dẫn chi tiết kết nối Supabase, Khôi phục mật khẩu, Quản trị Admin & Đẩy lên GitCode

Ứng dụng **Quản lý tài chính** (phiên bản v2.0) hỗ trợ đồng thời 2 chế độ:
- **Chế độ Đám mây (Supabase)**: Đăng nhập đồng bộ trên iPhone, máy tính, phân quyền Admin/User, đồng bộ bảng thời gian thực (Realtime), khôi phục mật khẩu qua **Link Email**, **Mã OTP 6 số**, và **8 mã dự phòng dùng 1 lần**.
- **Chế độ Trình duyệt (khi chưa điền biến Supabase)**: Dữ liệu lưu trên máy, mật khẩu & mã khôi phục dự phòng đều được băm bằng **PBKDF2** (120.000 vòng).

---

## Phần 1. Tạo dự án & Chạy SQL thiết lập Database (kể cả khi DB vừa làm sạch)

1. Đăng nhập **https://supabase.com** → chọn dự án của bạn (hoặc bấm **New Project**).
2. Vào **SQL Editor** → bấm **New query**.
3. Mở file **`supabase/schema.sql`** trong mã nguồn (hoặc vào trong app → **Quản trị Admin** → bấm nút **Sao chép SQL**).
4. Dán toàn bộ nội dung SQL vào ô truy vấn → bấm **Run** (góc dưới bên phải).
5. Khi chạy xong, vào mục **Table Editor** sẽ thấy đủ **6 bảng** đã được bật bảo mật phân quyền dòng (**RLS**):
   - `public.profiles` — Hồ sơ người dùng & phân quyền (`user` / `admin`)
   - `public.user_ledgers` — Dữ liệu sổ tài chính tổng hợp (JSONB + bộ đếm phiên bản)
   - `public.transactions` — Bảng giao dịch dạng dòng chuẩn (xem/sửa trực tiếp trong Table Editor, tự đồng bộ về app!)
   - `public.user_recovery_codes` — Lưu bản băm PBKDF2 của 8 mã khôi phục dự phòng
   - `public.security_audit_logs` — Nhật ký bảo mật (chỉ ghi thêm, không ai sửa/xóa được)
   - `public.admin_announcements` — Thông báo Admin phát cho toàn bộ người dùng

> **Lưu ý khi bạn làm sạch database hoặc tạo lại bảng:**
> Chỉ cần chạy lại toàn bộ `supabase/schema.sql` (an toàn khi chạy nhiều lần), sau đó mở app → bấm nút **Đồng bộ ngay** (biểu tượng mũi tên xoay tròn trên thanh trên cùng) hoặc vào **Quản trị Admin → Database & Đồng bộ → Kiểm tra lại**.

---

## Phần 2. Khắc phục triệt để lỗi "Quên mật khẩu" (đặc biệt trên iPhone)

### Bước 2.1. Khai báo đúng Redirect URLs
1. Trong Supabase Dashboard, vào **Authentication → URL Configuration**.
2. Ở ô **Site URL**, nhập đúng địa chỉ web app đang chạy, ví dụ:
   - `https://ten-cua-ban.gitcode.io/quan-ly-tai-chinh/`
3. Ở mục **Redirect URLs**, bấm **Add URL** và thêm **đầy đủ cả 3 dạng**:
   - `https://ten-cua-ban.gitcode.io/quan-ly-tai-chinh/`
   - `https://ten-cua-ban.gitcode.io/quan-ly-tai-chinh/**`
   - `http://localhost:3000/**` (để test máy tính)

### Bước 2.2. Bật mã OTP 6 số trong email khôi phục (rất quan trọng cho iPhone!)
Trên iPhone, khi bấm link trong ứng dụng Gmail, đôi khi Gmail mở bằng trình duyệt riêng nên không tự vào Safari. Để xử lý triệt để, hãy thêm biến `{{ .Token }}` vào mẫu email khôi phục:
1. Vào **Authentication → Email Templates → Reset Password**.
2. Sửa nội dung email như mẫu sau:
   ```html
   <h2>Đặt lại mật khẩu - Quản lý tài chính</h2>
   <p>Nhấn vào liên kết sau để đặt mật khẩu mới:</p>
   <p><a href="{{ .ConfirmationURL }}">Đặt lại mật khẩu ngay</a></p>
   <p><strong>Hoặc nếu mở trên iPhone</strong>, hãy sao chép mã OTP 6 số dưới đây và dán vào tab <b>"Mã OTP 6 số"</b> trong ứng dụng:</p>
   <h1 style="letter-spacing: 6px; font-family: monospace;">{{ .Token }}</h1>
   ```
3. Bấm **Save**.

### Bước 2.3. Kiểm tra giới hạn gửi email (SMTP)
- Supabase mặc định chỉ cho phép gửi khoảng 2 email/giờ bằng SMTP thử nghiệm. Nếu sử dụng nhiều người dùng, nên cấu hình **Custom SMTP** tại **Project Settings → Authentication → SMTP Settings** (ví dụ: Resend, Brevo, hoặc Gmail App Password).

---

## Phần 3. Lấy khóa kết nối & Cấu hình biến môi trường

1. Trong Supabase Dashboard, vào **Project Settings → API**.
2. Sao chép 2 giá trị:
   - **Project URL** → dán vào `VITE_SUPABASE_URL`
   - **anon public key** (KHÔNG dùng `service_role` key trên frontend!) → dán vào `VITE_SUPABASE_ANON_KEY`
3. Tạo file `.env` ở thư mục gốc của project (tham khảo `.env.example`):
   ```env
   VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   ```

> **Quan trọng:** File `.env` đã nằm trong `.gitignore`, **không được đẩy khóa thật lên git công khai**. Với môi trường build trên GitCode / Vercel / Netlify, hãy thêm 2 biến này vào mục **Environment Variables / Secrets** trước khi build.

---

## Phần 4. Phân quyền Admin & Dùng Trung tâm Quản trị

- **Người dùng đăng ký đầu tiên** sau khi chạy `supabase/schema.sql` sẽ **tự động** được hệ thống gán quyền `admin`.
- Tất cả tài khoản sau đó mặc định là `user` (có cơ chế bảo vệ ở database nên người dùng thường không thể tự nâng quyền).
- Nếu muốn **nâng quyền Admin thủ công** cho một email bất kỳ, vào **SQL Editor** và chạy:
  ```sql
  update public.profiles
  set role = 'admin'
  where email = 'email-cua-ban@gmail.com';
  ```
- Sau khi có quyền Admin, menu bên trái (hoặc mục **Thêm** trên iPhone) sẽ hiện mục **Quản trị Admin** gồm 4 tab:
  1. **Database & Đồng bộ**: Kiểm tra trực tiếp cả 6 bảng `public.*`, số dòng hiện có, nút **Đồng bộ từ DB** và **Sao chép SQL**.
  2. **Người dùng**: Tìm kiếm, chuyển đổi quyền `user`/`admin`, khóa/mở tài khoản.
  3. **Thông báo**: Đăng/xóa thông báo toàn hệ thống (hiển thị ngay ở icon chuông của mọi người).
  4. **Nhật ký bảo mật**: Xem & xuất CSV lịch sử sự kiện bảo mật.

---

## Phần 5. Đồng bộ Realtime & Đưa dữ liệu mới từ Supabase lên App

- Khi bạn thêm/chỉnh một dòng trực tiếp trong **Supabase Table Editor → bảng `transactions`**:
  - Nhớ điền đúng `user_id` của tài khoản muốn hiển thị, `tx_date`, `type` (`INCOME` / `EXPENSE` / `TRANSFER`), `amount`, `currency`, `category`, `status` = `'POSTED'`.
  - Nhờ **Supabase Realtime**, app đang mở sẽ **tự động cập nhật** giao dịch mới (hoặc bấm nút **Đồng bộ ngay** góc trên bên phải).

---

## Phần 6. Kích hoạt 8 mã khôi phục dự phòng (Offline & Bảo mật nhiều lớp)

1. Đăng nhập vào app → vào mục **Bảo mật**.
2. Ở thẻ **Mã khôi phục dự phòng**, bấm **Tạo 8 mã dự phòng**.
3. Lưu lại 8 mã (mỗi mã gồm 8 ký tự dạng `ABCD-2345`) vào nơi an toàn (Ghi chú khóa bằng Face ID, 1Password, v.v.).
4. Mỗi mã **chỉ dùng được 1 lần** và chỉ lưu bản băm PBKDF2 trên database/trình duyệt. Khi quên mật khẩu, bạn có thể tạo lại bộ 8 mã mới bất kỳ lúc nào.

---

## Phần 7. Cách đưa code mới lên GitCode & Build bản web

1. Giải nén file **`quan-ly-tai-chinh-complete.zip`**.
2. Mở Terminal tại thư mục vừa giải nén và chạy:
   ```bash
   git init
   git add .
   git commit -m "Upgrade Quản lý tài chính v2.0 (Recovery, Admin, Realtime, iPhone UX)"
   git branch -M main
   git remote add origin https://gitcode.com/<ten-tai-khoan>/<ten-repo>.git
   git push -u origin main
   ```
   *(Nếu repo đã có sẵn trên GitCode, thay `git push -u origin main` bằng `git pull --rebase origin main && git push origin main` hoặc cập nhật trực tiếp từ nhánh repo cũ.)*
3. Khi build trên CI/CD (GitCode Pages / Vercel / Cloudflare Pages / Netlify):
   - **Build command**: `npm run build`
   - **Output directory**: `dist`
   - **Environment variables**: thêm `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` (Vite đóng gói các biến `VITE_*` ngay lúc build).
4. Sau khi deploy xong, mở lại web trên **iPhone (Safari)** → bấm nút **Chia sẻ (Share)** → **Thêm vào MH chính (Add to Home Screen)** để trải nghiệm mượt mà như ứng dụng gốc!

---

## Phần 8. Kiểm tra nhanh nếu gặp lỗi

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Màn hình đăng nhập hiện khung **vàng** *"Chưa có biến môi trường VITE_SUPABASE_URL..."* | Khi build lên GitCode/web, chưa điền biến môi trường `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (hoặc file `.env` không được upload) | Vào mục **Secrets / Environment Variables** của nền tảng build, thêm đủ 2 biến (dùng khóa **anon** hoặc **sb_publishable_***, KHÔNG dùng `service_role`), sau đó **build & deploy lại**. Khi kết nối thành công, khung trạng thái sẽ chuyển sang **màu xanh lá** |
| Báo *"Phát hiện khóa bí mật (service_role / sb_secret_)"* | Dán nhầm khóa quản trị bí mật vào `VITE_SUPABASE_ANON_KEY` | Vào Supabase **Project Settings → API**, sao chép đúng khóa công khai **anon public** (hoặc **publishable key** `sb_publishable_*`) |
| Tạo bảng mới xong app vẫn báo `0/6` hoặc `Chưa kết nối` | Chưa cấu hình `VITE_SUPABASE_*` lúc build hoặc lỗi quyền RLS | Xem khung chẩn đoán đầu tab **Database & Đồng bộ** trong **Quản trị Admin**. Nếu đang `LOCAL · missing_env` thì cần cấu hình biến môi trường rồi build lại. Nếu đang `CLOUD` mà lỗi bảng, bấm **Sao chép SQL** → chạy lại trong Supabase SQL Editor |
| Đăng nhập được rồi nhưng hiện khung **cảnh báo đồng bộ Supabase** | Bảng `profiles` / `user_ledgers` / `transactions` bị thiếu, sai quyền RLS, hoặc bảng cũ có kiểu `id` là `uuid` | App sẽ **tự khóa ghi đè** để bảo vệ dữ liệu cũ của bạn trên Supabase. Đọc đúng nguyên nhân ngay trên khung cảnh báo, chạy lại `supabase/schema.sql`, rồi bấm **Thử kết nối lại** |
| Link quên mật khẩu báo `expired` hoặc `404` | Chưa thêm đúng Redirect URL có subpath repo hoặc mở link PKCE trên trình duyệt khác | Thêm cả `.../ten-repo/` và `.../ten-repo/**` vào Supabase **Redirect URLs**, hoặc dùng tab **Mã OTP 6 số** (mượt nhất trên iPhone) |
| Đăng nhập được máy tính nhưng không được iPhone | App đang ở chế độ trình duyệt (`missing_env`), tài khoản chưa xác nhận Gmail, hoặc mở sai địa chỉ | Kiểm tra màn hình đăng nhập trên **cả 2 máy** đều phải hiện **khung xanh** *"Đã kết nối máy chủ Supabase (...)"*, xác nhận Gmail, rồi đăng nhập lại |
| Thêm giao dịch trực tiếp trong DB nhưng app chưa hiện | Thiếu `user_id` đúng hoặc chưa bật `status = 'POSTED'` | Kiểm tra `user_id` khớp với `profiles.user_id` và bấm nút **Đồng bộ ngay** |
| Lỗi `42703: column "tx_date" does not exist` hoặc `invalid input syntax for type uuid` | Đã có sẵn bảng `transactions` cũ với cấu trúc khác | Chạy lại bản `supabase/schema.sql` v2.1 mới nhất (tự động thêm cột thiếu, chép từ `date` sang `tx_date`, và cảnh báo nếu `id` là `uuid`). Nếu bảng cũ không chứa dữ liệu cần giữ và có `id` kiểu `uuid`, xóa bảng cũ rồi chạy lại `schema.sql` |
| Lỗi `Database error saving new user` khi đăng ký | Trigger `handle_new_user()` gặp bảng `profiles` cũ khác cấu trúc | Chạy lại bản `supabase/schema.sql` v2.1 (đã bọc an toàn để không bao giờ chặn tạo tài khoản) |

---

### Cách kiểm tra nhanh xem bản web đã thực sự nối Supabase chưa
1. Mở trang web trên **cả máy tính và iPhone**.
2. Ngay phía trên ô **Email / Mật khẩu** của màn hình **Đăng nhập tài khoản**, kiểm tra dòng trạng thái:
   - **Màu xanh lá** (`Đã kết nối máy chủ Supabase (xxx.supabase.co)`): Cả 2 thiết bị đang dùng chung cơ sở dữ liệu thật trên Supabase.
   - **Màu vàng** (`Chưa có biến môi trường...`): Bản web hiện tại chưa được build kèm biến môi trường Supabase nên tài khoản chỉ nằm cục bộ trong từng trình duyệt.
3. Sau khi đăng nhập, mở **Quản trị Admin → Database & Đồng bộ**: cả 6 bảng `public.*` phải hiện dấu tích xanh **Sẵn sàng**.

---

## 7. Nhập file CSV có sẵn (ví dụ `chitieu_2026.csv`) lên Supabase & App

File CSV của bạn có cấu trúc cột: `date, type, amount, category, note, wallet, user_id` (khác tên cột với bảng chuẩn `public.transactions` của ứng dụng: `tx_date, type CHỮ HOA, amount, category, description, counterparty, user_id`). Đó cũng là lý do trước đó khi chạy SQL trực tiếp trên bảng cũ đã gặp lỗi `column "tx_date" does not exist`.

### Cách 1 (Khuyên dùng — 1 phút, tự tạo ví & chống trùng)
1. Mở app đã có **khung xanh** (`Đã kết nối máy chủ Supabase`) và **Đăng nhập** đúng tài khoản của bạn.
2. Vào **Thu & Chi → Nhập CSV**.
3. Bấm **Chọn tệp CSV từ máy** → chọn file `chitieu_2026.csv`.
4. Kiểm tra màn hình xem trước:
   - Tổng số dòng hợp lệ (`1.320 giao dịch`, `2026-01-01 → 2026-12-20`).
   - Tự phát hiện **7 ví** (`MB Bank`, `Techcombank`, `TP Bank`, `Cash` → khớp sẵn `Tiền mặt`, `Vietcombank`, `TCBS`, `MOMO`) và tự tạo mới những ví chưa có.
   - Tích chọn sẵn mục lọc **Chuyển khoản nội bộ** (`159 dòng`) để cập nhật đúng số dư từng ví nhưng không cộng trùng vào Thu / Chi tháng.
   - Cột `user_id` trong file CSV được **bỏ qua vì lý do bảo mật RLS** — toàn bộ dữ liệu sẽ gắn đúng với tài khoản đang đăng nhập của bạn.
5. Bấm **Nhập 1.320 giao dịch & đồng bộ Database**. App sẽ ghi vào `user_ledgers` và đẩy theo lô 200 dòng lên `public.transactions` (tải lại cùng file lần 2 sẽ tự bỏ qua `1.320` dòng trùng).
6. Bấm **Xem toàn bộ giao dịch →** để kiểm tra.

### Cách 2 (Nhập trực tiếp trên Supabase Dashboard → SQL Editor)
Nếu bạn muốn nạp CSV trực tiếp vào Supabase trước rồi mới kéo về app:

1. Trên **Supabase Dashboard → Table Editor → New Table**, tạo bảng tạm tên `public.csv_import_tmp` với các cột đúng như file CSV (`date text`, `type text`, `amount numeric`, `category text`, `note text`, `wallet text`, `user_id text`), rồi bấm **Insert → Import data from CSV** để tải file `chitieu_2026.csv` lên.
2. Vào **SQL Editor → New Query**, dán câu lệnh sau (nhớ thay `EMAIL_CUA_BAN@gmail.com` bằng email tài khoản đang đăng nhập trên app):

```sql
insert into public.transactions (
  id, user_id, workspace_id, tx_date, type, amount, currency,
  category, description, counterparty, status
)
select
  'imp-' || md5(
    coalesce(t.date,'') || '|' || coalesce(t.type,'') || '|' ||
    coalesce(t.amount::text,'') || '|' || coalesce(t.category,'') || '|' ||
    coalesce(t.note,'') || '|' || coalesce(t.wallet,'') || '|' ||
    row_number() over (order by t.date, t.wallet, t.amount)
  ),
  u.id,
  'ws-personal',
  t.date::date,
  case
    when lower(t.type) = 'income' then 'INCOME'
    when lower(t.type) = 'transfer' then 'TRANSFER'
    else 'EXPENSE'
  end,
  abs(coalesce(t.amount, 0)),
  'VND',
  coalesce(nullif(trim(t.category), ''), 'Khác'),
  coalesce(nullif(trim(t.note), ''), coalesce(t.category, '')),
  coalesce(nullif(trim(t.wallet), ''), 'CSV Import'),
  'POSTED'
from public.csv_import_tmp t
cross join (
  select id from auth.users where lower(email) = lower('EMAIL_CUA_BAN@gmail.com') limit 1
) u
on conflict (user_id, id) do nothing;

-- Dọn bảng tạm sau khi chuyển xong
drop table if exists public.csv_import_tmp;
```

3. Quay lại app → mở **Quản trị Admin → Database & Đồng bộ → Đồng bộ ngay** (hoặc tải lại trang). App sẽ kéo toàn bộ giao dịch về, tự map cột `counterparty` về đúng từng ví (`MB Bank`, `TCBS`, `MOMO`...) và tính lại số dư!

### Nếu đã nhập trên app nhưng vào Supabase vẫn không thấy dữ liệu
1. Kiểm tra khung trạng thái ở ngay đầu tab **Thu & Chi → Nhập CSV**:
   - **Khung vàng ("Đang ở chế độ lưu trên trình duyệt")**: Bản web bạn đang mở **chưa có biến môi trường `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` khi build**, nên dữ liệu chỉ nằm trong trình duyệt đó và **không ghi vào Supabase**.
   - **Khung đỏ ("Chưa đồng bộ được lên Supabase")**: Đọc chính xác lỗi PostgreSQL hiển thị ngay trong khung đỏ. Với các bảng `transactions` cũ (từng dùng cột `date`, `note`, `wallet`, `type` chữ thường hoặc `id` kiểu `uuid`), hãy sao chép & chạy lại **`supabase/schema.sql` bản v2.2** (tự động gỡ `NOT NULL` trên cột cũ và chuẩn hóa ràng buộc `type`), rồi quay lại tab **Nhập CSV** bấm **Thử đẩy lại / Đẩy toàn bộ dòng hiện có lên Supabase**.
   - **Khung xanh**: Dữ liệu được ghi vào cả 2 bảng `public.user_ledgers` và `public.transactions`. Nếu kiểm tra trong Table Editor, hãy đảm bảo đang mở đúng **Project** khớp với hostname hiển thị trên khung xanh.


