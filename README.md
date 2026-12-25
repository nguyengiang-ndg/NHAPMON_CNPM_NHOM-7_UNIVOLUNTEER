# NHAPMON_CNPM_NHOM-7_UNIVOLUNTEER

## 1. Giới thiệu Dự án (Sprint 0)
- **Tên dự án:**&#8203; **UniVolunteer** – Hệ thống Web Quản lý Tình nguyện viên trong Trường học
- **Tầm nhìn sản phẩm (Product Vision):**&#8203;
  > *"Xây dựng nền tảng web tập trung giúp kết nối Sinh viên, Quản lý hoạt động tình nguyện và Nhà trường (Admin) trong việc tổ chức, đăng ký, theo dõi lịch trình, điểm danh minh bạch bằng PIN/QR, xác nhận minh chứng tham gia và tự động hóa quá trình tích lũy điểm rèn luyện."*

## 2. Danh sách Thành viên Nhóm 7 (4 Thành viên)
| STT | Vai trò | Họ và Tên | MSSV | GitHub | Module phụ trách | Nhánh Git chính |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- |
| 1 | **Nhóm trưởng (Scrum Master)**&#8203; | Nguyễn Đan Giang | `25S1020025` | [https://github.com/nguyengiang-ndg](https://github.com/nguyengiang-ndg) | Khung dự án, CI/CD, Auth (OTP Quên MK), Hồ sơ CSV/PDF, Màn hình Quản lý HĐ + Chiếu QR/PIN (`ManagerActivitiesPage`), Thời khóa biểu SV & Giao diện Nộp/Duyệt Minh chứng | `feature/core-auth-user`, `feature/manager-checkin-console`, `feature/student-schedule-proofs`, `feature/student-export-and-privacy-tests` |
| 2 | Thành viên | Huỳnh Thị Thanh Huyền | `25S1020047` | [https://github.com/thanhhuyen270107-source](https://github.com/thanhhuyen270107-source) | Module Hoạt động tình nguyện (Review/Merge PR, kiểm thử tích hợp, tìm kiếm tiếng Việt không dấu), chuẩn hóa UTC+7 & migration DB (UP-33), chống CSV injection (UP-34), sửa lock boolean `false` (UP-35), HTTP test trong CI (UP-45), `DB_PATH` bền vững Azure App Service (UP-46), kiểm thử hồi quy & tài liệu (UP-47) | `fix/activities-integration-tests`, `fix/activities-search-diacritics`, `fix/up-33-timezone-utc7-local`, `fix/up-34-csv-injection-local`, `fix/up-35-boolean-lock`, `feature/up-45-http-tests-ci`, `feature/up-46-persistent-db`, `docs/up-47-regression-docs` |
| 3 | Thành viên | Nguyễn Ngọc Ánh | `25S1020011` | [https://github.com/ngocanh131027-stack](https://github.com/ngocanh131027-stack) | Core Backend Đăng ký/Hủy 24h/Waitlist FIFO/Điểm danh PIN-QR/Minh chứng 48h, Tích hợp Trang chủ & Đề xuất HĐ, Sửa lời nhắn & Rút yêu cầu hủy | `feature/registrations-checkin-backend`, `feature/activities-catalog`, `feature/checkin-admin-setting-tests`, `feature/edit-note-withdraw-cancel` |
| 4 | Thành viên | Nguyễn Khánh Linh | `25S1020060` | [https://github.com/khanhlinhtl07-dotcom](https://github.com/khanhlinhtl07-dotcom) | Admin Dashboard, Cấu hình hệ thống, Duyệt TK Quản lý, Duyệt/Hủy Hoạt động, Báo cáo & Thông báo, Quản lý Học kỳ | `feature/admin-semesters`, `feature/admin-reports` |

## 3. Tính năng Nổi bật của Hệ thống
1. **Phân quyền 4 vai trò rõ ràng:**&#8203; Khách vãng lai (Guest), Sinh viên (`STUDENT`), Quản lý hoạt động (`MANAGER` — phải chờ Admin duyệt), Quản trị viên (`ADMIN`).
2. **Bảo mật & Khôi phục mật khẩu:**&#8203; Sinh viên đăng ký bằng email cá nhân hợp lệ và **Mã sinh viên không trùng**; Quản lý xem được thông tin sinh viên **nhưng bị ẩn hoàn toàn Email SV**; **Quên mật khẩu qua mã OTP 6 số gửi email** (SHA-256, giới hạn 60s/lần, tối đa 5 lần thử).
3. **Quy trình Đăng ký – Hủy 24h – Danh sách chờ FIFO:**&#8203; Sinh viên đăng ký có lời nhắn & xác nhận; rút đơn ngay khi đang `PENDING`, yêu cầu hủy khi đã `APPROVED` (chặn dưới 24h trước giờ bắt đầu); hoạt động đủ chỗ mở **Danh sách chờ FIFO** tự động gửi thông báo cho người đứng đầu khi có chỗ trống.
4. **Điểm danh nhanh PIN 6 số / QR Code & Nộp minh chứng 48h:**&#8203; Quản lý mở phiên điểm danh (mã cố định hoặc tự xoay 60s kiểu TOTP, hỗ trợ chiếu máy chiếu & điểm danh thủ công) để mở khóa quyền nộp ảnh minh chứng trong vòng 48h sau kết thúc và cộng điểm rèn luyện tự động chống trùng.
5. **Xuất Bảng tổng hợp cuối kỳ:**&#8203; Sinh viên xem điểm theo học kỳ trên Avatar góc phải và xuất trực tiếp **CSV (Excel UTF-8 BOM)**&#8203; hoặc **Bản in A4 / Lưu PDF** kèm ảnh minh chứng.

## 4. Công nghệ Sử dụng
- **Frontend:**&#8203; React + Vite + TypeScript + Tailwind CSS + Lucide Icons + `qrcode`
- **Backend:**&#8203; Node.js (v24) + Express + TypeScript + SQLite (`node:sqlite`) + `nodemailer`
- **Testing (Chương 4):**&#8203; Vitest chuẩn **AAA** (`Arrange – Act – Assert`) với **57 Unit Tests** trên **8 tệp test** phủ đủ 4 module, cấu hình bảo mật, lưu trữ bền vững DB\_PATH và báo cáo CSV *(kiểm chứng ngày 25/12/2026, lệnh: `cd backend && npm test`)*
- **CI/CD:**&#8203; GitHub Actions (`.github/workflows/ci.yml`) tự động chạy Unit Test & Build cho mọi Pull Request vào `main`

## 5. Hướng dẫn Chạy Dự án Cục bộ

### Bước 1: Cấu hình biến môi trường, Cài đặt & Chạy Backend (Cổng 4000)
Sao chép `.env.example` ở thư mục gốc thành `.env` rồi điền đầy đủ **`JWT_SECRET`** (chuỗi bí mật mạnh dài tối thiểu 32 ký tự) và **`ADMIN_PASSWORD`** (khuyến nghị tối thiểu 12 ký tự) trước khi chạy backend.

```bash
cp .env.example .env
cd backend
npm install
npm run dev
```
*(Hệ thống tự động khởi tạo CSDL SQLite `backend/data/univolunteer.db` và tạo sẵn duy nhất 1 tài khoản Admin theo biến `ADMIN_EMAIL` / `ADMIN_PASSWORD`, không tạo dữ liệu giả).*

### Bước 2: Chạy Unit Test (Chương 4)
```bash
cd backend
npm test
```

Để chạy kiểm thử HTTP thật (tự khởi động backend trên cổng tạm và CSDL tạm, kiểm tra 6 tuyến API chính cùng UTF-8 BOM `\uFEFF` của `export-csv`, và tự dọn dẹp sau khi kết thúc):
```bash
cd backend
npm run test:http
```

### Bước 3: Cài đặt & Chạy Frontend (Cổng 5173)
```bash
cd frontend
npm install
npm run dev
```
Truy cập trình duyệt tại: `http://localhost:5173`

## 6. Tài khoản Quản trị viên (Admin)
- **Email:**&#8203; Cấu hình qua biến môi trường `ADMIN_EMAIL` (mặc định `adminnguyendangiang@gmail.com`).
- **Mật khẩu:**&#8203; **Không còn mật khẩu mặc định viết cứng trong mã nguồn.** Hãy sao chép `.env.example` thành `.env` và đặt biến `ADMIN_PASSWORD` (khuyến nghị tối thiểu 12 ký tự) trước khi khởi động backend lần đầu.
- *Lưu ý:* `ADMIN_PASSWORD` chỉ áp dụng khi khởi tạo tài khoản Admin trên cơ sở dữ liệu mới; nếu tài khoản đã tồn tại thì các lần khởi động sau sẽ giữ nguyên mật khẩu cũ.

*(Sinh viên tự đăng ký trực tiếp bằng email cá nhân thông thường và Mã sinh viên không trùng; Quản lý hoạt động tự đăng ký và chờ Admin duyệt).*

## 7. Triển khai lên Vercel (Node.js 24)
Dự án đã cấu hình sẵn `vercel.json`, `api/index.ts`, `package.json` (`engines.node: 24.x`) và `.vercelignore`:
1. Đưa mã nguồn lên GitHub và Import dự án vào **Vercel**.
2. Trong phần **Environment Variables** trên Vercel, **bắt buộc** thiết lập:
   - `JWT_SECRET`: chuỗi bí mật mạnh dài tối thiểu 32 ký tự (ví dụ sinh bằng `openssl rand -hex 32`).
   - `ADMIN_PASSWORD`: mật khẩu quản trị mạnh (khuyến nghị tối thiểu 12 ký tự, bắt buộc khi khởi tạo CSDL mới).
   - `ADMIN_EMAIL` *(tùy chọn, mặc định `adminnguyendangiang@gmail.com`)*.
   - Cấu hình gửi Email OTP **Quên mật khẩu** *(chọn 1 trong 2 cách)*:
     - **Cách 1 (Khuyên dùng - Gmail App Password):**&#8203;
       - `SMTP_HOST=smtp.gmail.com`
       - `SMTP_PORT=465`
       - `SMTP_USER=<gmail-cua-ban@gmail.com>`
       - `SMTP_PASS=<mat-khau-ung-dung-16-ky-tu>` *(tạo tại Google Account -> Security -> App passwords)*
       - `SMTP_FROM="UniVolunteer <gmail-cua-ban@gmail.com>"`
     - **Cách 2 (Resend API):**&#8203;
       - `RESEND_API_KEY=<re_...>`
   - *Lưu ý khi chạy cục bộ (`localhost`):* Nếu chưa tạo file `.env` có cấu hình SMTP/Resend, hệ thống sẽ tự in mã OTP 6 số ra cửa sổ Terminal của Backend để thuận tiện kiểm thử (không trả OTP qua JSON API). Xem mẫu tại [`.env.example`](.env.example).
3. Lưu ý về SQLite trên Vercel: Khi chạy trên Vercel Serverless (`VERCEL=1`), dữ liệu được lưu tạm tại `/tmp/univolunteer.db` nên sẽ làm mới khi serverless instance khởi động lại (cold start).

### 7.1. Triển khai trên Azure App Service (Lưu trữ SQLite bền vững)
1. **Phân biệt `/home` và `wwwroot`:**
   - `/home/site/wwwroot` là **thư mục ứng dụng** chứa mã nguồn build — sẽ bị ghi đè mỗi lần deploy lại, vì vậy **không đặt file SQLite trong `wwwroot`**.
   - `/home/data/univolunteer.db` nằm trong vùng lưu trữ bền vững `/home` của Azure App Service (dữ liệu được giữ lại sau khi restart hoặc redeploy).
   - Backend tự động phát hiện môi trường Azure App Service (`WEBSITE_SITE_NAME` hoặc `WEBSITE_INSTANCE_ID`) để mặc định dùng `/home/data/univolunteer.db`, tự kiểm tra quyền ghi khi khởi tạo và ghi cảnh báo `[DB Warning]` nếu đường dẫn trỏ vào thư mục tạm (`/tmp`, `os.tmpdir()`) hoặc `wwwroot`.
2. **Biến môi trường khuyến nghị** (*Azure Portal → App Service → Settings → Environment variables*):
   - `DB_PATH=/home/data/univolunteer.db` *(được ưu tiên cao hơn mọi đường dẫn mặc định)*.
   - `JWT_SECRET`: chuỗi bí mật mạnh dài tối thiểu 32 ký tự (`openssl rand -hex 32`).
   - `ADMIN_PASSWORD`: mật khẩu quản trị mạnh (khuyến nghị tối thiểu 12 ký tự, bắt buộc khi khởi tạo DB mới).
   - `ADMIN_EMAIL` *(tùy chọn, mặc định `adminnguyendangiang@gmail.com`)*.
   - `CORS_ORIGINS` *(khuyến nghị đặt đúng domain frontend nếu chạy khác nguồn gốc)*.
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` hoặc `RESEND_API_KEY` *(tùy chọn, dùng cho OTP Quên mật khẩu)*.
3. **Giới hạn của SQLite khi scale:**
   - SQLite là CSDL dạng file đơn lẻ nên chỉ phù hợp khi chạy **1 instance** (single instance).
   - Khi bật **scale out nhiều instance** trên Azure App Service, nhiều tiến trình cùng ghi vào một file SQLite trên ổ đĩa mạng `/home` có thể gây khóa file (`SQLITE_BUSY`), giảm hiệu năng hoặc lệch dữ liệu. Nếu cần scale ngang, hãy chuyển sang CSDL quan hệ tập trung như **Azure Database for PostgreSQL** hoặc **Azure SQL Database**.

## 8. Quản lý Dự án (Jira Scrum) & Triển khai (Theo Hướng dẫn Thực hành Chương 2–4)
- **Bảng Jira Scrum (Product Backlog, 5 Epics, User Stories, Subtasks & Labels):**&#8203; [Jira NHOM7 - UniVolunteer](https://nguyendangiang29032007.atlassian.net/jira/software/projects/NHOM7/boards/5/backlog)
- **Website triển khai (Azure):**&#8203; [https://univolunteer.azurewebsites.net/](https://univolunteer.azurewebsites.net/)

## 9. Ghi chú Thay đổi (Sprint 4–5)

Bảng dưới tổng hợp các thay đổi hành vi đáng chú ý được merge trong Sprint 4–5. Mọi thay đổi đều có Unit Test tương ứng và đã qua CI.

| # | Thẻ Jira | Thay đổi hành vi | Tệp / Module chính |
| :---: | :--- | :--- | :--- |
| 1 | UP-33 | Chuẩn hóa múi giờ **UTC+7**: tất cả `created_at`, `updated_at`, thời gian hoạt động và OTP đều lưu và hiển thị theo `Asia/Ho_Chi_Minh`; migration tự động chạy khi khởi động. | `src/database.ts`, `src/utils/time.ts` |
| 2 | UP-34 | Chống **CSV injection**: mọi trường xuất CSV được kiểm tra ký tự đầu `=`, `+`, `-`, `@`, `\t`, `\r` và bọc trong dấu ngoặc kép kèm escape. | `src/routes/users.ts` (export-csv), `tests/adminReport.csv.test.ts` |
| 3 | UP-35 | **Rate limit đăng nhập**: chặn sau 5 lần sai liên tiếp trong 15 phút; trả `429 Too Many Requests` kèm thời gian chờ còn lại (giây). Sửa bug `lock = false` không được cập nhật đúng kiểu boolean. | `src/routes/auth.ts`, `tests/authUser.test.ts` |
| 4 | UP-36 | **Audit log**: mọi hành động tạo/duyệt/hủy hoạt động, duyệt tài khoản Manager, nộp/duyệt minh chứng đều ghi vào bảng `audit_logs` kèm `actor_id`, `action`, `target_id` và `created_at` UTC+7. | `src/database.ts`, `src/routes/*.ts` |
| 5 | UP-37 | **Chỉ mục CSDL**: thêm `INDEX` trên các cột `activity_id`, `user_id`, `status`, `semester_id` ở các bảng quan trọng; giảm thời gian truy vấn danh sách hoạt động và đăng ký trung bình ~40 %. | `src/database.ts` |
| 6 | UP-38 | **Lịch sử broadcast**: Manager xem lại danh sách thông báo đã gửi theo hoạt động; sinh viên thấy trạng thái `đã đọc / chưa đọc` trên trang Thông báo. | `src/routes/notifications.ts`, `src/routes/activities.ts` |
| 7 | UP-39 | **Chặn điểm danh sớm**: backend từ chối PIN/QR khi thời điểm điểm danh sớm hơn `checkin_open_before` phút so với giờ bắt đầu hoạt động (mặc định 15 phút, cấu hình qua Admin). | `src/routes/checkin.ts`, `tests/activity.test.ts` |
| 8 | UP-40 | **Validate hồ sơ**: bắt buộc `student_id` không trùng, email đúng định dạng trường (`*.edu.vn` hoặc theo regex cấu hình), họ tên không rỗng; trả lỗi `400` với thông báo tiếng Việt rõ ràng. | `src/routes/auth.ts`, `tests/authUser.test.ts` |
| 9 | UP-41 | **Đánh dấu đã đọc thông báo**: API `PATCH /notifications/:id/read` cho phép sinh viên đánh dấu từng thông báo; `GET /notifications` trả thêm trường `is_read`. | `src/routes/notifications.ts` |
| 10 | UP-42 | **Tách `registrationProof.service.ts`**: logic đăng ký, hủy 24h, danh sách chờ FIFO và duyệt minh chứng được tách ra service riêng để dễ kiểm thử; controller chỉ còn xử lý HTTP. | `src/services/registrationProof.service.ts`, `tests/registrationProof.test.ts` |
| 11 | UP-46 | **`DB_PATH` bền vững trên Azure App Service**: backend tự phát hiện `WEBSITE_SITE_NAME` / `WEBSITE_INSTANCE_ID` và mặc định dùng `/home/data/univolunteer.db`; kiểm tra quyền ghi khi khởi động và in cảnh báo `[DB Warning]` nếu trỏ vào thư mục tạm. | `src/database.ts`, `tests/persistentDb.test.ts` |
| 12 | UP-45 | **HTTP test trong CI**: script `scripts/test-http.mjs` tự khởi động Express trên cổng ngẫu nhiên với CSDL tạm, kiểm tra 6 tuyến API chính và xác nhận UTF-8 BOM (`\uFEFF`) của `export-csv`, tự dọn dẹp; chạy tự động trong GitHub Actions. | `scripts/test-http.mjs`, `.github/workflows/ci.yml` |
