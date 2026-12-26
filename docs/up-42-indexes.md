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
```

## Sau khi thêm chỉ mục

```text
notifications theo user
  plan : SEARCH notifications USING INDEX idx_notifications_user_created (user_id=?)
  time : 0.071 ms/lần
registrations theo activity + status
  plan : SEARCH registrations USING COVERING INDEX idx_registrations_activity_status (activity_id=? AND status=?)
  time : 0.006 ms/lần
activities APPROVED theo start_time
  plan : SEARCH activities USING INDEX idx_activities_status_start (status=?)
  time : 2.066 ms/lần
activities theo manager
  plan : SEARCH activities USING COVERING INDEX idx_activities_manager (manager_id=?)
  time : 0.004 ms/lần
registrations theo student + status
  plan : SEARCH registrations USING COVERING INDEX idx_registrations_student_status (student_id=? AND status=?)
  time : 0.004 ms/lần
waitlist theo activity + status
  plan : SEARCH activity_waitlists USING COVERING INDEX idx_waitlists_activity_status (activity_id=? AND status=?)
  time : 0.004 ms/lần
OTP theo user + used
  plan : SEARCH password_reset_otps USING INDEX idx_password_reset_otps_user (user_id=? AND used=?)
  time : 0.004 ms/lần
```

## Chỉ mục đã thêm

| Chỉ mục | Bảng (cột) | Truy vấn phục vụ |
| :--- | :--- | :--- |
| idx_activities_status_start | activities(status, start_time) | danh sách hoạt động APPROVED theo thời gian |
| idx_activities_manager | activities(manager_id) | đếm/liệt kê hoạt động của một Manager |
| idx_registrations_student_status | registrations(student_id, status) | điểm rèn luyện, số hoạt động đã duyệt của SV |
| idx_registrations_activity_status | registrations(activity_id, status) | đếm đăng ký theo trạng thái của một hoạt động |
| idx_notifications_user_created | notifications(user_id, created_at) | thông báo của người dùng, mới nhất trước |
| idx_waitlists_activity_status | activity_waitlists(activity_id, status) | hàng chờ WAITING/NOTIFIED của hoạt động |
| idx_password_reset_otps_user | password_reset_otps(user_id, used) | tìm OTP còn hiệu lực của người dùng |

