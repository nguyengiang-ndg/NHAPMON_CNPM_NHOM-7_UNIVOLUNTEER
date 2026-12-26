# UniVolunteer – Nền tảng quản lý hoạt động tình nguyện


## Giới thiệu

- Nhóm: Nhóm 7
- Đề tài: Nền tảng quản lý hoạt động tình nguyện (UniVolunteer)
- Mô tả: UniVolunteer là nền tảng web giúp kết nối sinh viên, quản lý hoạt động tình nguyện và nhà trường trong việc tổ chức, đăng ký, theo dõi lịch trình và ghi nhận điểm rèn luyện. Sinh viên tìm kiếm hoạt động, đăng ký hoặc hủy theo quy định (chặn hủy trong vòng 24 giờ trước khi hoạt động bắt đầu), nhận thông báo và nộp minh chứng sau khi tham gia. Quản lý hoạt động tạo và theo dõi hoạt động, điểm danh bằng mã PIN/QR và duyệt minh chứng của sinh viên. Quản trị viên duyệt tài khoản quản lý, duyệt hoặc hủy hoạt động, quản lý học kỳ, gửi thông báo toàn trường và theo dõi báo cáo. Hệ thống tự động cộng điểm rèn luyện chống trùng và hỗ trợ xuất bảng tổng hợp CSV/PDF.
- Công nghệ: React + Vite + TypeScript + Tailwind CSS (frontend); Node.js 24 + Express + TypeScript + SQLite (`node:sqlite`) + nodemailer (backend); Vitest (kiểm thử); GitHub Actions (CI/CD); Azure App Service (triển khai).
- Link Jira: https://nguyendangiang29032007.atlassian.net/jira/software/projects/NHOM7/boards/5/backlog
- Website: https://univolunteer.azurewebsites.net/

## Cài đặt và chạy

1. Yêu cầu: Node.js 24.x và npm (không cần cài hệ quản trị CSDL riêng vì backend dùng SQLite tích hợp trong Node qua `node:sqlite`); trình duyệt hiện đại. Tùy chọn: Gmail App Password hoặc Resend API nếu muốn gửi email OTP quên mật khẩu thật.
2. Cài thư viện: ở thư mục gốc chạy `cp .env.example .env` rồi điền `JWT_SECRET` (tối thiểu 32 ký tự) và `ADMIN_PASSWORD` (tối thiểu 12 ký tự); sau đó chạy `cd backend && npm install` và `cd frontend && npm install`.
3. Tạo cơ sở dữ liệu: không cần chạy script SQL — backend tự tạo CSDL SQLite `backend/data/univolunteer.db` cùng toàn bộ bảng và tài khoản Admin (theo `ADMIN_EMAIL` / `ADMIN_PASSWORD`) ở lần khởi động đầu tiên. Trên Azure App Service, CSDL mặc định nằm tại `/home/data/univolunteer.db` (đổi được bằng biến `DB_PATH`).
4. Chạy chương trình: chạy `cd backend && npm run dev` (cổng 4000) và `cd frontend && npm run dev` (cổng 5173), mở trình duyệt tại `http://localhost:5173`. Chạy kiểm thử: `cd backend && npm test` (69 test / 9 tệp) và `npm run test:http` (kiểm thử HTTP thật).
5. Tài khoản dùng thử: dùng tài khoản cá nhân của các thành viên trong nhóm — 01 tài khoản Quản trị viên (ADMIN, email `adminnguyendangiang@gmail.com`, mật khẩu đặt qua biến `ADMIN_PASSWORD` khi khởi tạo CSDL) và các tài khoản Sinh viên / Quản lý hoạt động của 4 thành viên (email đăng ký là email cá nhân ghi ở mục Thành viên).

## Thành viên

| Mã SV | Họ và tên | GitHub | Email commit | Vai trò |
|---|---|---|---|---|
| 25S1020025 | Nguyễn Đan Giang | nguyengiang-ndg | nguyendangiang29032007@gmail.com | Nhóm trưởng (Scrum Master) |
| 25S1020011 | Nguyễn Ngọc Ánh | ngocanh131027-stack | ngoc.anh131027@gmail.com | Thành viên |
| 25S1020060 | Nguyễn Khánh Linh | khanhlinhtl07-dotcom | khanhlinhtl07@gmail.com | Thành viên |
| 25S1020047 | Huỳnh Thị Thanh Huyền | thanhhuyen270107-source | thanhhuyen270107@gmail.com, you@example.com | Thành viên |

## Phân công và đóng góp

| Mã SV | Họ và tên | Nhiệm vụ chính | PR tiêu biểu | Đóng góp (%) |
|---|---|---|---|---|
| 25S1020025 | Nguyễn Đan Giang | Khung dự án, CI/CD, xác thực & OTP quên mật khẩu, xuất hồ sơ CSV/PDF, màn hình quản lý hoạt động và điểm danh QR/PIN, thời khóa biểu sinh viên & nộp/duyệt minh chứng, chỉ mục CSDL, chặn brute-force đăng nhập | #17, #20, #21, #45, #48, #82, #83 | 100 |
| 25S1020011 | Nguyễn Ngọc Ánh | Core backend đăng ký/hủy 24h/waitlist FIFO/điểm danh PIN-QR/minh chứng 48h, trang chủ & đề xuất hoạt động, sửa lời nhắn & rút yêu cầu hủy, chặn điểm danh sớm, validate hồ sơ, tách registrationProof.service.ts | #18, #19, #29, #30, #68, #69, #71 | 99 |
| 25S1020060 | Nguyễn Khánh Linh | Admin Dashboard, cấu hình hệ thống, duyệt tài khoản quản lý, duyệt/hủy hoạt động, báo cáo & thông báo toàn trường, quản lý học kỳ, sửa lỗi broadcast | #22, #28, #31, #34, #51 | 98 |
| 25S1020047 | Huỳnh Thị Thanh Huyền | Module hoạt động tình nguyện, kiểm thử tích hợp, tìm kiếm tiếng Việt không dấu, chuẩn hóa UTC+7, chống CSV injection, sửa lock boolean, HTTP test trong CI, DB_PATH bền vững trên Azure, kiểm thử hồi quy & tài liệu | #24, #32, #59, #60, #61, #64, #65, #67 | 97 |

Ghi chú: commit f181a62 (PR #24, tác giả "Your Name <you@example.com>") là của Huỳnh Thị Thanh Huyền (25S1020047), được tạo khi máy cô ấy còn cấu hình email git mặc định you@example.com. Không có trường hợp nào khác.

## 1. Giới thiệu Dự án (Sprint 0)
- **Tên dự án:**&#8203; **UniVolunteer** – Nền tảng quản lý hoạt động tình nguyện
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
- **Testing (Chương 4):**&#8203; Vitest chuẩn **AAA** (`Arrange – Act – Assert`) với **69 Unit Tests** trên **9 tệp test** phủ đủ 4 module, cấu hình bảo mật, lưu trữ bền vững DB\_PATH và báo cáo CSV *(kiểm chứng ngày 26/12/2026, lệnh: `cd backend && npm test`)*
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

Bảng dưới tổng hợp các thay đổi hành vi đáng chú ý đã được merge trong Sprint 4–5. Các thay đổi logic đều có Unit Test tương ứng và đã qua CI; riêng UP-32 (CORS) và UP-37 (cập nhật README) không có test riêng.

| # | Thẻ Jira | Thay đổi hành vi | Tệp / Module chính | PR |
| :-: | :------- | :--------------- | :----------------- | :-: |
| 1 | UP-31 | **Chặn điểm danh sớm**: từ chối điểm danh khi hoạt động chưa bắt đầu — HTTP 400 kèm mã `CHECKIN_NOT_STARTED`; vô hiệu hoá nút điểm danh trên giao diện. | `backend/src/services/registrationProof.core.ts`, `backend/src/services/registrationProof.service.ts`, `backend/src/routes/registrationProof.routes.ts`, `frontend/src/pages/student/StudentSchedulePage.tsx`, `backend/tests/registrationProof.test.ts` | #68 |
| 2 | UP-32 | **Giới hạn CORS** theo biến `CORS_ORIGINS` (mặc định chỉ cho phép `http://localhost:5173`, `http://127.0.0.1:5173`). | `backend/src/app.ts`, `.env.example` | #45 |
| 3 | UP-33 | **Chuẩn hoá giờ Việt Nam (UTC+7)** ở tầng CSDL: mặc định `datetime('now', '+7 hours')` cho các cột thời gian, ghi UTC+7 cho các câu UPDATE và migration `migrateTimestampsToUtc7` chạy một lần khi khởi động (bảng `schema_migrations`). | `backend/src/db/database.ts`, `backend/src/services/registrationProof.service.ts`, `backend/src/services/adminReport.service.ts` | #59 |
| 4 | UP-34 | **Chống CSV injection**: `escapeCsvCell` thêm tiền tố `'` cho ô bắt đầu bằng `=`, `+`, `-`, `@` (kể cả khi có khoảng trắng/tab/xuống dòng phía trước), bọc nháy kép và nhân đôi nháy kép khi ô chứa `,`, `"` hoặc xuống dòng; dùng chung cho cả 3 đường xuất CSV. | `backend/src/utils/helpers.ts`, `backend/src/services/adminReport.service.ts`, `backend/tests/adminReport.test.ts`, `backend/tests/adminReport.csv.test.ts` | #60 |
| 5 | UP-35 | **Khoá/mở khoá tài khoản hiểu đúng boolean**: `parseBooleanFlag` thay cho `Boolean(req.body.lock)` nên chuỗi `"false"` không còn bị hiểu là `true`. | `backend/src/routes/adminReport.routes.ts`, `backend/src/utils/helpers.ts`, `backend/tests/adminReport.test.ts` | #61 |
| 6 | UP-36 | **Bắt buộc bí mật cấu hình**: `JWT_SECRET` (tối thiểu 32 ký tự) và `ADMIN_PASSWORD` (tối thiểu 12 ký tự) phải đặt qua biến môi trường; bỏ mật khẩu Admin viết cứng trong mã nguồn. | `backend/src/utils/helpers.ts`, `backend/src/server.ts`, `backend/src/db/seed.ts`, `api/index.ts`, `.env.example`, `backend/tests/securityConfig.test.ts`, `backend/tests/authUser.test.ts` | #48 |
| 7 | UP-37 | **Cập nhật số lượng unit test thực tế** trong README. | `README.md` | #55 |
| 8 | UP-39 | **Sửa 3 lỗi thông báo toàn trường**: lọc đúng đối tượng `ALL`, chặn gửi trùng tiêu đề/chuỗi rỗng, chuẩn hoá lỗi HTTP cho `POST /admin/broadcasts` và reset lỗi khi đóng `BroadcastModal`. | `backend/src/services/adminReport.service.ts`, `backend/src/routes/adminReport.routes.ts`, `frontend/src/components/BroadcastModal.tsx`, `backend/tests/adminReport.test.ts` | #51 |
| 9 | UP-40 | **Tách `registrationProof.service.ts`** (hơn 1.100 dòng) thành `registrationProof.core.ts`, `registrationProof.review.ts`, `registrationProof.query.ts`; giữ nguyên chữ ký các hàm được export. | `backend/src/services/registrationProof.core.ts`, `backend/src/services/registrationProof.review.ts`, `backend/src/services/registrationProof.query.ts`, `backend/src/services/registrationProof.service.ts`, `backend/src/routes/registrationProof.routes.ts` | #69 |
| 10 | UP-42 | **Thêm 7 chỉ mục `CREATE INDEX IF NOT EXISTS`** cho các cột truy vấn nóng (activities, registrations, notifications, activity_waitlists, password_reset_otps); kèm script đo `EXPLAIN QUERY PLAN` và báo cáo trước/sau. | `backend/src/db/database.ts`, `backend/scripts/explain-indexes.cjs`, `docs/up-42-indexes.md` | #82 |
| 11 | UP-45 | **Đưa kiểm thử HTTP vào CI**: `backend/scripts/test-http.mjs` tự khởi động backend trên cổng tạm với CSDL tạm, kiểm tra 6 tuyến API chính và UTF-8 BOM của `export-csv`, tự dọn dẹp; chạy tự động sau `npm test` trong GitHub Actions. | `backend/scripts/test-http.mjs`, `.github/workflows/ci.yml`, `backend/package.json`, `README.md` | #64 |
| 12 | UP-46 | **CSDL bền vững trên Azure App Service**: tự phát hiện `WEBSITE_SITE_NAME`/`WEBSITE_INSTANCE_ID` để dùng `/home/data/univolunteer.db` (ưu tiên `DB_PATH`), kiểm tra quyền ghi khi khởi tạo và cảnh báo `[DB Warning]` nếu trỏ vào thư mục tạm hoặc `wwwroot`. | `backend/src/db/database.ts`, `backend/tests/persistentDb.test.ts`, `README.md` | #65 |
| 13 | UP-49 | **Chặn brute-force đăng nhập**: bộ đếm trong bộ nhớ theo cặp `email` + `IP` (5 lần sai / 15 phút, cửa sổ trượt), vượt ngưỡng trả HTTP 429 kèm `Retry-After`; chỉ tính lỗi 401; đăng nhập đúng thì đặt lại bộ đếm. | `backend/src/utils/loginRateLimiter.ts`, `backend/src/routes/auth.routes.ts`, `backend/tests/loginRateLimit.test.ts` | #83 |
| 14 | UP-51 | **Validate hồ sơ**: họ tên 2–100 ký tự không chứa ký tự công thức (`=`, `+`, `-`, `@`), số điện thoại 10 chữ số, mã sinh viên 6–20 chữ và số; áp dụng khi đăng ký và cập nhật hồ sơ (HTTP 400 kèm thông báo theo từng trường). | `backend/src/utils/profileValidators.ts`, `backend/src/services/authUser.service.ts`, `backend/tests/authUser.test.ts` | #71 |
