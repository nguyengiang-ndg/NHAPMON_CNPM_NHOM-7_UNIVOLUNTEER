import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

export interface SqliteRunResult {
  changes: number;
  lastInsertRowid: number | bigint;
}

export interface SqliteStatement {
  run(...params: unknown[]): SqliteRunResult;
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
}

export interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

interface NodeSqliteModule {
  DatabaseSync: new (location: string) => SqliteDatabase;
}

const sqliteMod = (
  process as unknown as {
    getBuiltinModule: (name: string) => NodeSqliteModule | undefined;
  }
).getBuiltinModule('node:sqlite');

if (!sqliteMod?.DatabaseSync) {
  throw new Error('Runtime không hỗ trợ node:sqlite. Yêu cầu Node.js >= 22.5 / Node.js 24 LTS.');
}

const DatabaseSync = sqliteMod.DatabaseSync;

let sharedDb: SqliteDatabase | null = null;

export function isAzureAppService(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.WEBSITE_SITE_NAME?.trim() || env.WEBSITE_INSTANCE_ID?.trim());
}

export function resolveDefaultDbPath(env: NodeJS.ProcessEnv = process.env): string {
  const configuredPath = env.DB_PATH?.trim();
  if (configuredPath) {
    return configuredPath;
  }
  if (env.VERCEL === '1') {
    return '/tmp/univolunteer.db';
  }
  if (isAzureAppService(env)) {
    const homeDir = env.HOME?.trim();
    if (homeDir && !/[\\/]wwwroot(?:[\\/]|$)/i.test(homeDir)) {
      if (homeDir.startsWith('/')) {
        return path.posix.join(homeDir, 'data', 'univolunteer.db');
      }
      return path.join(homeDir, 'data', 'univolunteer.db');
    }
    return '/home/data/univolunteer.db';
  }
  return path.resolve(__dirname, '../../data/univolunteer.db');
}

export function warnIfEphemeralDbPath(targetPath: string): boolean {
  if (!targetPath || targetPath === ':memory:') {
    return false;
  }

  const normalized = targetPath.replace(/\\/g, '/').toLowerCase();
  const normalizedTmpDir = path.resolve(os.tmpdir()).replace(/\\/g, '/').toLowerCase().replace(/\/$/, '');
  const resolvedNormalized = path.resolve(targetPath).replace(/\\/g, '/').toLowerCase();

  const isWwwroot = /(?:^|\/)wwwroot(?:\/|$)/.test(normalized);
  if (isWwwroot) {
    console.warn(
      `[DB Warning] Đường dẫn CSDL SQLite "${targetPath}" nằm trong thư mục ứng dụng (wwwroot). Dữ liệu có thể bị mất khi deploy lại hoặc lệch khi scale. Hãy đặt DB_PATH=/home/data/univolunteer.db trên Azure App Service.`
    );
    return true;
  }

  const isTempDir =
    normalized === '/tmp' ||
    normalized.startsWith('/tmp/') ||
    normalized.startsWith('/var/tmp/') ||
    resolvedNormalized === normalizedTmpDir ||
    resolvedNormalized.startsWith(`${normalizedTmpDir}/`);

  if (isTempDir) {
    console.warn(
      `[DB Warning] Đường dẫn CSDL SQLite "${targetPath}" nằm trong thư mục tạm. Dữ liệu có thể bị mất khi khởi động lại tiến trình hoặc deploy lại. Hãy đặt DB_PATH trỏ tới thư mục lưu trữ bền vững (ví dụ /home/data/univolunteer.db).`
    );
    return true;
  }

  return false;
}

export function createDatabase(dbPath?: string): SqliteDatabase {
  const target = dbPath?.trim() || resolveDefaultDbPath();
  if (target !== ':memory:') {
    warnIfEphemeralDbPath(target);
    const dir = path.dirname(target);
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      if (fs.existsSync(target)) {
        fs.accessSync(target, fs.constants.W_OK);
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Không có quyền ghi vào đường dẫn CSDL SQLite "${target}" (thư mục: "${dir}"). Vui lòng kiểm tra quyền ghi hoặc cấu hình lại biến môi trường DB_PATH. Chi tiết: ${detail}`
      );
    }
  }

  const db = new DatabaseSync(target);
  db.exec('PRAGMA foreign_keys = ON;');
  if (target !== ':memory:' && process.env.VERCEL !== '1') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  initSchema(db);
  return db;
}

export function initSchema(db: SqliteDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('STUDENT', 'MANAGER', 'ADMIN')),
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('PENDING', 'ACTIVE', 'REJECTED', 'LOCKED')),
      full_name TEXT NOT NULL,
      dob TEXT,
      phone TEXT NOT NULL,
      student_code TEXT UNIQUE,
      address TEXT,
      avatar_url TEXT,
      reject_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours'))
    );

    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      manager_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      cover_image TEXT NOT NULL,
      location TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      registration_deadline TEXT NOT NULL,
      max_participants INTEGER NOT NULL CHECK(max_participants > 0),
      training_points INTEGER NOT NULL CHECK(training_points >= 0),
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK(status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCEL_REQUESTED', 'CANCELLED')),
      reject_reason TEXT,
      cancel_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      FOREIGN KEY (manager_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      note_to_manager TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCEL_REQUESTED', 'CANCELLED')),
      cancel_reason TEXT,
      reject_reason TEXT,
      registered_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      UNIQUE(activity_id, student_id),
      FOREIGN KEY (activity_id) REFERENCES activities(id),
      FOREIGN KEY (student_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS proof_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_id INTEGER NOT NULL UNIQUE,
      image_url TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK(status IN ('SUBMITTED', 'CONFIRMED', 'REJECTED')),
      reject_reason TEXT,
      submitted_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      reviewed_at TEXT,
      FOREIGN KEY (registration_id) REFERENCES registrations(id)
    );

    CREATE TABLE IF NOT EXISTS point_histories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      activity_id INTEGER NOT NULL,
      registration_id INTEGER NOT NULL UNIQUE,
      points INTEGER NOT NULL,
      semester TEXT NOT NULL,
      awarded_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      FOREIGN KEY (student_id) REFERENCES users(id),
      FOREIGN KEY (activity_id) REFERENCES activities(id),
      FOREIGN KEY (registration_id) REFERENCES registrations(id)
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL,
      sender_role TEXT NOT NULL CHECK(sender_role IN ('STUDENT', 'MANAGER')),
      target_type TEXT NOT NULL CHECK(target_type IN ('ACTIVITY', 'USER', 'PROOF', 'OTHER')),
      target_id INTEGER,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
      admin_response TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      FOREIGN KEY (reporter_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'INFO',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_reset_otps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS activity_waitlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      note_to_manager TEXT,
      status TEXT NOT NULL DEFAULT 'WAITING' CHECK(status IN ('WAITING', 'NOTIFIED', 'PROMOTED', 'CANCELLED')),
      notified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      UNIQUE(activity_id, student_id),
      FOREIGN KEY (activity_id) REFERENCES activities(id),
      FOREIGN KEY (student_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attendance_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      manager_id INTEGER NOT NULL,
      mode TEXT NOT NULL DEFAULT 'STATIC' CHECK(mode IN ('STATIC', 'ROTATING')),
      pin_code TEXT,
      secret TEXT NOT NULL,
      rotate_seconds INTEGER NOT NULL DEFAULT 60,
      is_active INTEGER NOT NULL DEFAULT 1,
      opened_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      expires_at TEXT NOT NULL,
      closed_at TEXT,
      FOREIGN KEY (activity_id) REFERENCES activities(id),
      FOREIGN KEY (manager_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      activity_id INTEGER NOT NULL,
      registration_id INTEGER NOT NULL UNIQUE,
      student_id INTEGER NOT NULL,
      session_id INTEGER,
      method TEXT NOT NULL CHECK(method IN ('PIN', 'QR', 'MANUAL')),
      checked_in_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      checked_in_by INTEGER,
      FOREIGN KEY (activity_id) REFERENCES activities(id),
      FOREIGN KEY (registration_id) REFERENCES registrations(id),
      FOREIGN KEY (student_id) REFERENCES users(id),
      FOREIGN KEY (session_id) REFERENCES attendance_sessions(id),
      FOREIGN KEY (checked_in_by) REFERENCES users(id)
    );
CREATE TABLE IF NOT EXISTS semesters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours'))
    );
    CREATE TABLE IF NOT EXISTS broadcast_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      target_role TEXT NOT NULL CHECK(target_role IN ('ALL', 'STUDENT', 'MANAGER')),
      created_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')));

    -- UP-42: chỉ mục cho các cột truy vấn nóng (idempotent, chạy an toàn trên CSDL cũ)
    CREATE INDEX IF NOT EXISTS idx_activities_status_start ON activities(status, start_time);
    CREATE INDEX IF NOT EXISTS idx_activities_manager ON activities(manager_id);
    CREATE INDEX IF NOT EXISTS idx_registrations_student_status ON registrations(student_id, status);
    CREATE INDEX IF NOT EXISTS idx_registrations_activity_status ON registrations(activity_id, status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_waitlists_activity_status ON activity_waitlists(activity_id, status);
    CREATE INDEX IF NOT EXISTS idx_password_reset_otps_user ON password_reset_otps(user_id, used);
        -- UP-43: bảng nhật ký thao tác quản trị (audit_logs) và chỉ mục
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id INTEGER,
      metadata TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
      FOREIGN KEY (actor_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id);

  `);

  db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value, description) VALUES (?, ?, ?)`
  ).run(
    'PROOF_WINDOW_HOURS',
    '48',
    'Thời gian tối đa (giờ) cho phép sinh viên nộp ảnh minh chứng sau khi hoạt động kết thúc (mặc định 48h = 2 ngày)'
  );

  db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value, description) VALUES (?, ?, ?)`
  ).run(
    'MAX_TRAINING_POINTS_PER_ACTIVITY',
    '20',
    'Điểm rèn luyện tối đa cho mỗi hoạt động tình nguyện'
  );

  db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value, description) VALUES (?, ?, ?)`
  ).run(
    'CANCEL_CUTOFF_HOURS',
    '24',
    'Số giờ tối thiểu trước thời gian bắt đầu hoạt động để sinh viên đã duyệt được gửi yêu cầu hủy'
  );

  db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value, description) VALUES (?, ?, ?)`
  ).run(
    'REQUIRE_CHECKIN_FOR_PROOF',
    '1',
    'Bắt buộc sinh viên điểm danh có mặt (PIN/QR hoặc Quản lý xác nhận) trước khi nộp ảnh minh chứng (1 = Bật, 0 = Tắt)'
  );
  migrateTimestampsToUtc7(db);
}

export function getDb(): SqliteDatabase {
  if (!sharedDb) {
    sharedDb = createDatabase();
  }
  return sharedDb;
}
const UTC7_TIMESTAMP_COLUMNS: Array<[string, string]> = [
  ['users', 'created_at'],
  ['activities', 'created_at'],
  ['registrations', 'registered_at'],
  ['registrations', 'updated_at'],
  ['proof_submissions', 'submitted_at'],
  ['point_histories', 'awarded_at'],
  ['reports', 'created_at'],
  ['reports', 'updated_at'],
  ['notifications', 'created_at'],
  ['password_reset_otps', 'created_at'],
  ['activity_waitlists', 'created_at'],
  ['activity_waitlists', 'updated_at'],
  ['attendance_sessions', 'opened_at'],
  ['attendance_records', 'checked_in_at'],
  ['semesters', 'created_at'],
  ['broadcast_notifications', 'created_at'],
];

function migrateTimestampsToUtc7(db: SqliteDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now', '+7 hours'))
    );
  `);

  const applied = db
    .prepare('SELECT 1 AS ok FROM schema_migrations WHERE name = ?')
    .get('utc7_timestamps_v1');
  if (applied) return;

  const oldTables = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table'")
    .all()
    .filter((row: { sql?: unknown }) => {
      const sql = String(row.sql ?? '');
      return sql.includes("datetime('now')") && !sql.includes('+7 hours');
    });
  if (oldTables.length === 0) return;

  db.exec('BEGIN');
  try {
    for (const [table, column] of UTC7_TIMESTAMP_COLUMNS) {
      db.exec(
        `UPDATE ${table} SET ${column} = datetime(${column}, '+7 hours') WHERE ${column} IS NOT NULL`
      );
    }
    db.prepare('INSERT INTO schema_migrations (name) VALUES (?)').run('utc7_timestamps_v1');
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
