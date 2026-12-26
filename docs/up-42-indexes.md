# UP-42 — Kết quả EXPLAIN QUERY PLAN trước/sau khi thêm chỉ mục

## Cách đo

- CSDL in-memory tạo bằng `createDatabase(':memory:')`, dữ liệu mẫu: 1.000 activities,
  4.000 registrations, 4.000 notifications, 1.000 activity_waitlists,
  1.000 proof_submissions, 500 password_reset_otps.
- Script: `backend/scripts/explain-indexes.cjs` (chạy: `cd backend && npm run build && node scripts/explain-indexes.cjs`).
- Thời gian là trung bình 200 lần chạy mỗi truy vấn trên cùng máy.

## Trước khi thêm chỉ mục (main tại 66f7172)

```text
notifications theo user
  plan : SCAN notifications | USE TEMP B-TREE FOR ORDER BY
  time : 0.216 ms/lần
registrations theo activity + status
  plan : SEARCH registrations USING INDEX sqlite_autoindex_registrations_1 (activity_id=?)
  time : 0.008 ms/lần
activities APPROVED theo start_time
  plan : SCAN activities | USE TEMP B-TREE FOR ORDER BY
  time : 1.896 ms/lần
activities theo manager
  plan : SCAN activities
  time : 0.041 ms/lần
registrations theo student + status
  plan : SCAN registrations
  time : 0.155 ms/lần
waitlist theo activity + status
  plan : SEARCH activity_waitlists USING INDEX sqlite_autoindex_activity_waitlists_1 (activity_id=?)
  time : 0.004 ms/lần
OTP theo user + used
  plan : SCAN password_reset_otps
  time : 0.007 ms/lần
