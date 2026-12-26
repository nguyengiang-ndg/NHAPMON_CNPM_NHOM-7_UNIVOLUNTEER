// Đo EXPLAIN QUERY PLAN và thời gian truy vấn nóng trên CSDL in-memory có dữ liệu mẫu.
// Chạy: cd backend && npm run build && node scripts/explain-indexes.cjs
const { createDatabase } = require('../dist/db/database.js');

const db = createDatabase(':memory:');
db.exec('PRAGMA foreign_keys = OFF');

const insertActivity = db.prepare(
  `INSERT INTO activities (manager_id, title, description, cover_image, location, start_time, end_time, registration_deadline, max_participants, training_points, status)
   VALUES (?, ?, 'Mô tả', 'img.png', 'Hà Nội', ?, ?, ?, 50, 5, ?)`
);
for (let i = 0; i < 1000; i += 1) {
  const day = String((i % 28) + 1).padStart(2, '0');
  const status = i % 4 === 0 ? 'PENDING_APPROVAL' : 'APPROVED';
  insertActivity.run(
    (i % 20) + 1,
    'Hoạt động ' + i,
    `2026-12-${day}T08:00:00.000Z`,
    `2026-12-${day}T11:00:00.000Z`,
    `2026-12-${day}T06:00:00.000Z`,
    status
  );
}

const insertReg = db.prepare('INSERT INTO registrations (activity_id, student_id, status) VALUES (?, ?, ?)');
for (let i = 0; i < 4000; i += 1) {
  insertReg.run((Math.floor(i / 50) % 1000) + 1, (i % 50) + 1, i % 3 === 0 ? 'PENDING' : 'APPROVED');
}

const insertNotif = db.prepare("INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, 'Nội dung', 'INFO')");
for (let i = 0; i < 4000; i += 1) {
  insertNotif.run((i % 50) + 1, 'Thông báo ' + i);
}

const insertWait = db.prepare("INSERT INTO activity_waitlists (activity_id, student_id, status) VALUES (?, ?, 'WAITING')");
for (let i = 0; i < 1000; i += 1) {
  insertWait.run((i % 1000) + 1, 1000 + i);
}

const insertProof = db.prepare("INSERT INTO proof_submissions (registration_id, image_url, status) VALUES (?, 'p.png', ?)");
for (let i = 1; i <= 1000; i += 1) {
  insertProof.run(i, i % 2 === 0 ? 'SUBMITTED' : 'CONFIRMED');
}

const insertOtp = db.prepare(
  "INSERT INTO password_reset_otps (user_id, email, otp_hash, expires_at, used) VALUES (?, ?, 'hash', '2026-12-31T00:00:00.000Z', 0)"
);
for (let i = 0; i < 500; i += 1) {
  insertOtp.run((i % 50) + 1, `sv${i % 50}@school.edu.vn`);
}

const queries = [
  ['notifications theo user', 'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', [7]],
  ['registrations theo activity + status', "SELECT COUNT(*) AS cnt FROM registrations WHERE activity_id = ? AND status IN ('APPROVED', 'CANCEL_REQUESTED')", [42]],
  ['activities APPROVED theo start_time', "SELECT * FROM activities WHERE status = 'APPROVED' ORDER BY start_time ASC", []],
  ['activities theo manager', 'SELECT COUNT(*) AS cnt FROM activities WHERE manager_id = ?', [5]],
  ['registrations theo student + status', "SELECT COUNT(*) AS cnt FROM registrations WHERE student_id = ? AND status = 'APPROVED'", [9]],
  ['waitlist theo activity + status', "SELECT COUNT(*) AS cnt FROM activity_waitlists WHERE activity_id = ? AND status IN ('WAITING', 'NOTIFIED')", [42]],
  ['OTP theo user + used', 'SELECT * FROM password_reset_otps WHERE user_id = ? AND used = 0 ORDER BY id DESC LIMIT 1', [7]]
];

for (const [label, sql, params] of queries) {
  const plan = db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .all(...params)
    .map((r) => r.detail)
    .join(' | ');
  const stmt = db.prepare(sql);
  const started = performance.now();
  for (let i = 0; i < 200; i += 1) stmt.all(...params);
  const ms = (performance.now() - started) / 200;
  console.log(`${label}\n  plan : ${plan}\n  time : ${ms.toFixed(3)} ms/lần`);
}